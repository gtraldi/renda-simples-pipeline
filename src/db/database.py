from __future__ import annotations

import json
import re
import sqlite3
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator, Literal, Optional


BriefStatus = Literal["DRAFT", "APPROVED"]
DeliverableFormat = Literal["carrossel", "radar", "reels"]
DeliverableStatus = Literal[
    "SCRIPT_DRAFT",
    "SCRIPT_APPROVED",
    "NEEDS_REVISION",
    "RENDERED",
]

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "pipeline.db"


class WorkflowGateError(RuntimeError):
    """Raised when a workflow action violates mandatory human approval gates."""


class CooldownError(RuntimeError):
    """Raised when attempting to reuse a topic still inside the cooldown window."""


def slugify_topic(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", normalized.lower()).strip("-")
    return slug[:80] or "pauta"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class PipelineDatabase:
    def __init__(self, db_path: Path | str = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, timeout=30.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute("PRAGMA journal_mode = WAL;")
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS briefs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    topic TEXT NOT NULL,
                    topic_slug TEXT NOT NULL,
                    principal_amount REAL NOT NULL DEFAULT 10000.0,
                    months INTEGER NOT NULL DEFAULT 12,
                    bcb_snapshot_json TEXT NOT NULL,
                    math_snapshot_json TEXT NOT NULL,
                    news_context_json TEXT,
                    proposal_json TEXT NOT NULL,
                    selected_angle INTEGER,
                    approval_notes TEXT,
                    status TEXT NOT NULL DEFAULT 'DRAFT'
                        CHECK (status IN ('DRAFT', 'APPROVED')),
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS deliverables (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    brief_id INTEGER NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
                    format TEXT NOT NULL CHECK (format IN ('carrossel', 'radar', 'reels')),
                    payload_json TEXT NOT NULL,
                    voice_provider TEXT,
                    audio_path TEXT,
                    aligned_words_json TEXT,
                    export_dir TEXT,
                    status TEXT NOT NULL DEFAULT 'SCRIPT_DRAFT'
                        CHECK (status IN ('SCRIPT_DRAFT', 'SCRIPT_APPROVED', 'NEEDS_REVISION', 'RENDERED')),
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS topic_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    topic TEXT NOT NULL,
                    topic_slug TEXT NOT NULL,
                    brief_id INTEGER REFERENCES briefs(id) ON DELETE SET NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS cost_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    brief_id INTEGER REFERENCES briefs(id) ON DELETE SET NULL,
                    deliverable_id INTEGER REFERENCES deliverables(id) ON DELETE SET NULL,
                    provider TEXT NOT NULL,
                    operation TEXT NOT NULL,
                    units INTEGER NOT NULL DEFAULT 0,
                    estimated_usd REAL NOT NULL DEFAULT 0.0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS media_assets (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    label TEXT NOT NULL,
                    url TEXT NOT NULL UNIQUE,
                    source TEXT NOT NULL DEFAULT 'upload',
                    media_type TEXT NOT NULL DEFAULT 'photo'
                        CHECK (media_type IN ('photo', 'portrait', 'logo', 'screenshot', 'chart')),
                    description TEXT,
                    brief_id INTEGER REFERENCES briefs(id) ON DELETE SET NULL,
                    width INTEGER,
                    height INTEGER,
                    aspect_ratio REAL,
                    orientation TEXT,
                    has_alpha INTEGER,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS editorial_references (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    format TEXT NOT NULL CHECK (format IN ('carrossel', 'radar', 'reels')),
                    theme_category TEXT NOT NULL DEFAULT 'geral',
                    is_positive INTEGER NOT NULL DEFAULT 1,
                    editorial_notes TEXT,
                    payload_json TEXT NOT NULL,
                    source_deliverable_id INTEGER REFERENCES deliverables(id) ON DELETE SET NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            self._ensure_media_columns(conn)

    def _ensure_media_columns(self, conn: sqlite3.Connection) -> None:
        """Idempotent schema migration for pre-existing media_assets tables."""
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(media_assets)").fetchall()}
        if "media_type" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN media_type TEXT NOT NULL DEFAULT 'photo'")
        if "description" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN description TEXT")
        if "brief_id" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN brief_id INTEGER REFERENCES briefs(id) ON DELETE SET NULL")
        if "width" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN width INTEGER")
        if "height" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN height INTEGER")
        if "aspect_ratio" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN aspect_ratio REAL")
        if "orientation" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN orientation TEXT")
        if "has_alpha" not in cols:
            conn.execute("ALTER TABLE media_assets ADD COLUMN has_alpha INTEGER")

    def backfill_media_geometry(
        self,
        media_dir: Optional[Path] = None,
        fetch_remote: bool = False,
    ) -> int:
        """Backfills missing pixel geometry (`width`, `height`, `aspect_ratio`, `orientation`, `has_alpha`)."""
        from src.data.media_inspector import inspect_media_file, inspect_remote_media_url

        resolved_media_dir = Path(media_dir) if media_dir is not None else (Path(__file__).resolve().parents[2] / "data" / "media")
        updated = 0
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, label, url, media_type
                FROM media_assets
                WHERE width IS NULL OR height IS NULL OR aspect_ratio IS NULL
                """
            ).fetchall()
            for row in rows:
                url = str(row["url"] or "")
                meta: Optional[dict[str, Any]] = None
                if url.startswith("/media/"):
                    local_path = resolved_media_dir / Path(url).name
                    if local_path.exists():
                        inspected = inspect_media_file(
                            local_path,
                            original_url=url,
                            label=row["label"],
                            current_type=row["media_type"],
                        )
                        if inspected.get("width") and inspected.get("height"):
                            meta = inspected
                elif fetch_remote and url.startswith(("http://", "https://")):
                    meta = inspect_remote_media_url(
                        url,
                        label=row["label"],
                        current_type=row["media_type"],
                    )
                if meta and meta.get("width") and meta.get("height"):
                    has_alpha_int = None if meta.get("has_alpha") is None else (1 if meta["has_alpha"] else 0)
                    conn.execute(
                        """
                        UPDATE media_assets
                        SET width = ?, height = ?, aspect_ratio = ?, orientation = ?, has_alpha = ?
                        WHERE id = ?
                        """,
                        (
                            meta["width"],
                            meta["height"],
                            meta["aspect_ratio"],
                            meta.get("orientation"),
                            has_alpha_int,
                            row["id"],
                        ),
                    )
                    updated += 1
        return updated

    def recalibrate_legacy_media_types(self) -> int:
        """Recalibrates legacy default `photo` assets (e.g. logos and screenshots) using media_inspector."""
        from src.data.media_inspector import infer_media_type_hint

        updated = 0
        with self._connect() as conn:
            legacy_rows = conn.execute(
                "SELECT id, label, url, media_type FROM media_assets WHERE media_type = 'photo'"
            ).fetchall()
            for row in legacy_rows:
                inferred = infer_media_type_hint(
                    label=row["label"],
                    url=row["url"],
                    current_type=row["media_type"],
                )
                if inferred != "photo":
                    conn.execute(
                        "UPDATE media_assets SET media_type = ? WHERE id = ?",
                        (inferred, row["id"]),
                    )
                    updated += 1
        return updated

    def check_topic_cooldown(self, topic: str, cooldown_days: int = 7) -> Optional[dict[str, Any]]:
        if cooldown_days <= 0:
            return None
        slug = slugify_topic(topic)
        cutoff = (datetime.now(timezone.utc) - timedelta(days=cooldown_days)).isoformat()
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM topic_history
                WHERE topic_slug = ? AND created_at >= ?
                ORDER BY created_at DESC LIMIT 1
                """,
                (slug, cutoff),
            ).fetchone()
            return dict(row) if row else None

    def create_brief(
        self,
        topic: str,
        principal_amount: float,
        months: int,
        bcb_snapshot: dict[str, Any],
        math_snapshot: dict[str, Any],
        proposal: dict[str, Any],
        news_context: Optional[list[dict[str, Any]]] = None,
        cooldown_days: int = 7,
        force: bool = False,
    ) -> int:
        if not force:
            conflict = self.check_topic_cooldown(topic, cooldown_days=cooldown_days)
            if conflict:
                raise CooldownError(
                    f"Pauta '{topic}' já foi usada recentemente em {conflict['created_at']} "
                    f"(cooldown de {cooldown_days} dias). Use --force para ignorar."
                )

        now = _utc_now()
        slug = slugify_topic(topic)
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO briefs (
                    topic, topic_slug, principal_amount, months,
                    bcb_snapshot_json, math_snapshot_json, news_context_json,
                    proposal_json, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?)
                """,
                (
                    topic,
                    slug,
                    principal_amount,
                    months,
                    json.dumps(bcb_snapshot, ensure_ascii=False),
                    json.dumps(math_snapshot, ensure_ascii=False),
                    json.dumps(news_context or [], ensure_ascii=False),
                    json.dumps(proposal, ensure_ascii=False),
                    now,
                    now,
                ),
            )
            brief_id = int(cur.lastrowid)
            conn.execute(
                "INSERT INTO topic_history (topic, topic_slug, brief_id, created_at) VALUES (?, ?, ?, ?)",
                (topic, slug, brief_id, now),
            )
            return brief_id

    def get_brief(self, brief_id: int) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM briefs WHERE id = ?", (brief_id,)).fetchone()
            if not row:
                raise KeyError(f"Brief #{brief_id} não encontrado.")
            data = dict(row)
            data["bcb_snapshot"] = json.loads(data["bcb_snapshot_json"])
            data["math_snapshot"] = json.loads(data["math_snapshot_json"])
            data["news_context"] = json.loads(data["news_context_json"] or "[]")
            data["proposal"] = json.loads(data["proposal_json"])
            return data

    def list_briefs(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT
                    b.id,
                    b.topic,
                    b.topic_slug,
                    b.principal_amount,
                    b.months,
                    b.selected_angle,
                    b.approval_notes,
                    b.status,
                    b.created_at,
                    b.updated_at,
                    COUNT(d.id) AS deliverables_count
                FROM briefs b
                LEFT JOIN deliverables d ON d.brief_id = b.id
                GROUP BY b.id
                ORDER BY b.id DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def delete_brief(self, brief_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM topic_history WHERE brief_id = ?", (brief_id,))
            conn.execute("UPDATE media_assets SET brief_id = NULL WHERE brief_id = ?", (brief_id,))
            conn.execute("DELETE FROM briefs WHERE id = ?", (brief_id,))

    def approve_brief(self, brief_id: int, angle: int, notes: Optional[str] = None) -> dict[str, Any]:
        brief = self.get_brief(brief_id)
        angles = brief["proposal"].get("angles", [])
        if angle < 1 or angle > max(1, len(angles)):
            raise ValueError(f"Ângulo inválido: {angle}. Escolha entre 1 e {len(angles)}.")

        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE briefs
                SET status = 'APPROVED', selected_angle = ?, approval_notes = ?, updated_at = ?
                WHERE id = ?
                """,
                (angle, notes, now, brief_id),
            )
        return self.get_brief(brief_id)

    def update_brief_proposal(
        self,
        brief_id: int,
        proposal: dict[str, Any],
        notes: Optional[str] = None,
    ) -> dict[str, Any]:
        self.get_brief(brief_id)
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE briefs
                SET proposal_json = ?, approval_notes = COALESCE(?, approval_notes), updated_at = ?
                WHERE id = ?
                """,
                (json.dumps(proposal, ensure_ascii=False), notes, now, brief_id),
            )
        return self.get_brief(brief_id)

    def create_deliverable(
        self,
        brief_id: int,
        fmt: DeliverableFormat,
        payload: dict[str, Any],
    ) -> int:
        brief = self.get_brief(brief_id)
        if brief["status"] != "APPROVED":
            raise WorkflowGateError(
                f"Gate 1 bloqueado: Brief #{brief_id} está em '{brief['status']}'. "
                "Aprove o brief antes de gerar o roteiro."
            )

        now = _utc_now()
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO deliverables (
                    brief_id, format, payload_json, status, created_at, updated_at
                ) VALUES (?, ?, ?, 'SCRIPT_DRAFT', ?, ?)
                """,
                (brief_id, fmt, json.dumps(payload, ensure_ascii=False), now, now),
            )
            return int(cur.lastrowid)

    def get_deliverable(self, deliverable_id: int) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM deliverables WHERE id = ?", (deliverable_id,)).fetchone()
            if not row:
                raise KeyError(f"Deliverable #{deliverable_id} não encontrado.")
            data = dict(row)
            data["payload"] = json.loads(data["payload_json"])
            data["aligned_words"] = (
                json.loads(data["aligned_words_json"]) if data["aligned_words_json"] else None
            )
            return data

    def list_deliverables(self, brief_id: Optional[int] = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if brief_id is not None:
                rows = conn.execute(
                    "SELECT * FROM deliverables WHERE brief_id = ? ORDER BY id DESC", (brief_id,)
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM deliverables ORDER BY id DESC").fetchall()
            return [dict(r) for r in rows]

    def delete_deliverable(self, deliverable_id: int) -> None:
        self.get_deliverable(deliverable_id)
        with self._connect() as conn:
            conn.execute("DELETE FROM deliverables WHERE id = ?", (deliverable_id,))

    def update_deliverable_payload(self, deliverable_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        self.get_deliverable(deliverable_id)
        now = _utc_now()
        with self._connect() as conn:
            # Editing any item moves status back to SCRIPT_DRAFT so Gate 2 must re-confirm.
            conn.execute(
                """
                UPDATE deliverables
                SET payload_json = ?, status = 'SCRIPT_DRAFT', updated_at = ?
                WHERE id = ?
                """,
                (json.dumps(payload, ensure_ascii=False), now, deliverable_id),
            )
        return self.get_deliverable(deliverable_id)

    def approve_deliverable_script(self, deliverable_id: int) -> dict[str, Any]:
        self.get_deliverable(deliverable_id)
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                "UPDATE deliverables SET status = 'SCRIPT_APPROVED', updated_at = ? WHERE id = ?",
                (now, deliverable_id),
            )
        return self.get_deliverable(deliverable_id)

    def assert_ready_to_render(self, deliverable_id: int) -> dict[str, Any]:
        deliv = self.get_deliverable(deliverable_id)
        if deliv["status"] not in ("SCRIPT_APPROVED", "RENDERED"):
            raise WorkflowGateError(
                f"Gate 2 bloqueado: Deliverable #{deliverable_id} está em '{deliv['status']}'. "
                "Execute approve-script antes de renderizar."
            )
        return deliv

    def save_reels_audio_alignment(
        self,
        deliverable_id: int,
        voice_provider: str,
        audio_path: str,
        aligned_words: dict[str, Any],
    ) -> None:
        deliv = self.assert_ready_to_render(deliverable_id)
        if deliv["format"] != "reels":
            raise WorkflowGateError(
                f"Áudio/TTS proibido para formato '{deliv['format']}'. Somente 'reels' usa voice_engine."
            )
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE deliverables
                SET voice_provider = ?, audio_path = ?, aligned_words_json = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    voice_provider,
                    audio_path,
                    json.dumps(aligned_words, ensure_ascii=False),
                    now,
                    deliverable_id,
                ),
            )

    def mark_deliverable_rendered(self, deliverable_id: int, export_dir: str) -> dict[str, Any]:
        self.assert_ready_to_render(deliverable_id)
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                "UPDATE deliverables SET status = 'RENDERED', export_dir = ?, updated_at = ? WHERE id = ?",
                (export_dir, now, deliverable_id),
            )
        return self.get_deliverable(deliverable_id)

    def log_cost(
        self,
        provider: str,
        operation: str,
        units: int,
        estimated_usd: float,
        brief_id: Optional[int] = None,
        deliverable_id: Optional[int] = None,
    ) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO cost_logs (
                    brief_id, deliverable_id, provider, operation, units, estimated_usd, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (brief_id, deliverable_id, provider, operation, units, estimated_usd, _utc_now()),
            )

    def get_cost_summary(self) -> dict[str, Any]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT
                    provider,
                    COUNT(*) AS calls,
                    COALESCE(SUM(units), 0) AS total_units,
                    COALESCE(SUM(estimated_usd), 0.0) AS total_usd
                FROM cost_logs
                GROUP BY provider
                """
            ).fetchall()
            by_provider = [dict(r) for r in rows]
            total_usd = round(sum(float(r["total_usd"]) for r in by_provider), 6)
            return {"total_usd": total_usd, "by_provider": by_provider}

    def get_deliverable_cost_summary(
        self,
        brief_id: int,
        deliverable_id: Optional[int] = None,
    ) -> dict[str, Any]:
        with self._connect() as conn:
            if deliverable_id is not None:
                rows = conn.execute(
                    """
                    SELECT
                        provider,
                        COUNT(*) AS calls,
                        COALESCE(SUM(estimated_usd), 0.0) AS total_usd
                    FROM cost_logs
                    WHERE deliverable_id = ? OR (brief_id = ? AND deliverable_id IS NULL)
                    GROUP BY provider
                    """,
                    (deliverable_id, brief_id),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT
                        provider,
                        COUNT(*) AS calls,
                        COALESCE(SUM(estimated_usd), 0.0) AS total_usd
                    FROM cost_logs
                    WHERE brief_id = ?
                    GROUP BY provider
                    """,
                    (brief_id,),
                ).fetchall()
            by_provider = [dict(r) for r in rows]
            total_usd = round(sum(float(r["total_usd"]) for r in by_provider), 6)
            total_calls = sum(int(r["calls"]) for r in by_provider)
            return {
                "total_usd": total_usd,
                "calls": total_calls,
                "providers": [r["provider"] for r in by_provider],
                "by_provider": by_provider,
            }

    def _normalize_media_type(self, media_type: Optional[str]) -> str:
        allowed = {"photo", "portrait", "logo", "screenshot", "chart"}
        candidate = (media_type or "photo").strip().lower()
        return candidate if candidate in allowed else "photo"

    @staticmethod
    def _hydrate_media_row(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        if d.get("has_alpha") is not None:
            d["has_alpha"] = bool(d["has_alpha"])
        return d

    def _select_media_asset(self, conn: sqlite3.Connection, asset_id: int) -> dict[str, Any]:
        row = conn.execute(
            """
            SELECT m.*, b.topic AS brief_topic
            FROM media_assets m
            LEFT JOIN briefs b ON b.id = m.brief_id
            WHERE m.id = ?
            """,
            (asset_id,),
        ).fetchone()
        return self._hydrate_media_row(row)

    def get_media_asset_by_url(self, url: str) -> Optional[dict[str, Any]]:
        clean_url = (url or "").strip()
        if not clean_url:
            return None
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT m.*, b.topic AS brief_topic
                FROM media_assets m
                LEFT JOIN briefs b ON b.id = m.brief_id
                WHERE m.url = ?
                """,
                (clean_url,),
            ).fetchone()
            return self._hydrate_media_row(row) if row else None

    def save_media_asset(
        self,
        label: str,
        url: str,
        source: str = "upload",
        media_type: str = "photo",
        description: Optional[str] = None,
        brief_id: Optional[int] = None,
        width: Optional[int] = None,
        height: Optional[int] = None,
        aspect_ratio: Optional[float] = None,
        orientation: Optional[str] = None,
        has_alpha: Optional[bool] = None,
    ) -> dict[str, Any]:
        clean_label = (label or "Imagem").strip()[:100] or "Imagem"
        clean_url = url.strip()
        clean_type = self._normalize_media_type(media_type)
        clean_desc = (description or "").strip()[:240] or None
        has_alpha_int = None if has_alpha is None else (1 if has_alpha else 0)
        now = _utc_now()
        with self._connect() as conn:
            existing = conn.execute("SELECT * FROM media_assets WHERE url = ?", (clean_url,)).fetchone()
            if existing:
                conn.execute(
                    """
                    UPDATE media_assets
                    SET label = ?, media_type = ?, description = COALESCE(?, description),
                        brief_id = COALESCE(brief_id, ?),
                        width = COALESCE(?, width),
                        height = COALESCE(?, height),
                        aspect_ratio = COALESCE(?, aspect_ratio),
                        orientation = COALESCE(?, orientation),
                        has_alpha = COALESCE(?, has_alpha)
                    WHERE id = ?
                    """,
                    (
                        clean_label,
                        clean_type,
                        clean_desc,
                        brief_id,
                        width,
                        height,
                        aspect_ratio,
                        orientation,
                        has_alpha_int,
                        existing["id"],
                    ),
                )
                return self._select_media_asset(conn, existing["id"])
            cur = conn.execute(
                """
                INSERT INTO media_assets (
                    label, url, source, media_type, description, brief_id,
                    width, height, aspect_ratio, orientation, has_alpha, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    clean_label,
                    clean_url,
                    source,
                    clean_type,
                    clean_desc,
                    brief_id,
                    width,
                    height,
                    aspect_ratio,
                    orientation,
                    has_alpha_int,
                    now,
                ),
            )
            return self._select_media_asset(conn, int(cur.lastrowid))

    def update_media_asset(
        self,
        asset_id: int,
        label: Optional[str] = None,
        media_type: Optional[str] = None,
        description: Optional[str] = None,
        brief_id: Optional[int] = None,
    ) -> dict[str, Any]:
        with self._connect() as conn:
            existing = conn.execute("SELECT * FROM media_assets WHERE id = ?", (asset_id,)).fetchone()
            if not existing:
                raise KeyError(f"Mídia #{asset_id} não encontrada.")
            new_label = (label.strip()[:100] or existing["label"]) if label is not None else existing["label"]
            new_type = self._normalize_media_type(media_type) if media_type is not None else existing["media_type"]
            new_desc = (description.strip()[:240] or None) if description is not None else existing["description"]
            new_brief_id = brief_id if brief_id is not None else existing["brief_id"]
            conn.execute(
                "UPDATE media_assets SET label = ?, media_type = ?, description = ?, brief_id = ? WHERE id = ?",
                (new_label, new_type, new_desc, new_brief_id, asset_id),
            )
            return self._select_media_asset(conn, asset_id)

    def list_media_assets(
        self,
        limit: int = 80,
        brief_id: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if brief_id is not None:
                rows = conn.execute(
                    """
                    SELECT m.*, b.topic AS brief_topic
                    FROM media_assets m
                    LEFT JOIN briefs b ON b.id = m.brief_id
                    WHERE m.brief_id = ?
                    ORDER BY m.id DESC LIMIT ?
                    """,
                    (brief_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT m.*, b.topic AS brief_topic
                    FROM media_assets m
                    LEFT JOIN briefs b ON b.id = m.brief_id
                    ORDER BY m.id DESC LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
            return [self._hydrate_media_row(r) for r in rows]

    def delete_media_asset(self, asset_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM media_assets WHERE id = ?", (asset_id,))

    def _hydrate_reference(self, row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["is_positive"] = bool(d.get("is_positive", 1))
        d["payload"] = json.loads(d.pop("payload_json"))
        return d

    def save_editorial_reference(
        self,
        title: str,
        fmt: DeliverableFormat,
        payload: dict[str, Any],
        theme_category: str = "geral",
        is_positive: bool = True,
        editorial_notes: Optional[str] = None,
        source_deliverable_id: Optional[int] = None,
    ) -> dict[str, Any]:
        clean_title = (title or "Referência editorial").strip()[:140] or "Referência editorial"
        clean_cat = (theme_category or "geral").strip()[:60] or "geral"
        clean_notes = (editorial_notes or "").strip()[:500] or None
        now = _utc_now()
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO editorial_references (
                    title, format, theme_category, is_positive, editorial_notes,
                    payload_json, source_deliverable_id, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    clean_title,
                    fmt,
                    clean_cat,
                    1 if is_positive else 0,
                    clean_notes,
                    json.dumps(payload, ensure_ascii=False),
                    source_deliverable_id,
                    now,
                ),
            )
            row = conn.execute(
                "SELECT * FROM editorial_references WHERE id = ?", (cur.lastrowid,)
            ).fetchone()
            return self._hydrate_reference(row)

    def list_editorial_references(
        self,
        fmt: Optional[DeliverableFormat] = None,
        theme_category: Optional[str] = None,
        limit: int = 40,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if fmt:
            clauses.append("format = ?")
            params.append(fmt)
        if theme_category:
            clauses.append("theme_category = ?")
            params.append(theme_category)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM editorial_references {where} ORDER BY id DESC LIMIT ?",
                (*params, limit),
            ).fetchall()
            return [self._hydrate_reference(r) for r in rows]

    def select_few_shot_references(
        self,
        fmt: DeliverableFormat,
        theme_category: str,
        max_positive: int = 2,
        max_negative: int = 1,
    ) -> list[dict[str, Any]]:
        """Prioritizes matching theme_category refs for `fmt`, falling back to latest format refs."""
        with self._connect() as conn:
            pos_rows = conn.execute(
                """
                SELECT * FROM editorial_references
                WHERE format = ? AND is_positive = 1
                ORDER BY CASE WHEN theme_category = ? THEN 0 ELSE 1 END, id DESC
                LIMIT ?
                """,
                (fmt, theme_category, max_positive),
            ).fetchall()
            neg_rows = conn.execute(
                """
                SELECT * FROM editorial_references
                WHERE format = ? AND is_positive = 0
                ORDER BY CASE WHEN theme_category = ? THEN 0 ELSE 1 END, id DESC
                LIMIT ?
                """,
                (fmt, theme_category, max_negative),
            ).fetchall()
            return [self._hydrate_reference(r) for r in (*pos_rows, *neg_rows)]

    def delete_editorial_reference(self, ref_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM editorial_references WHERE id = ?", (ref_id,))
