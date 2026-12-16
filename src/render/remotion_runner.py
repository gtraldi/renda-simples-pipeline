from __future__ import annotations

import copy
import hashlib
import json
import math
import mimetypes
import re
import shutil
import subprocess
import threading
from datetime import date
from pathlib import Path
from typing import Any, Callable, Optional

from PIL import Image, ImageDraw

from src.data.media_inspector import fetch_remote_image_bytes, inspect_media_file
from src.db.database import DEFAULT_DB_PATH, PipelineDatabase, slugify_topic
from src.script.schemas import ReelsScript, resolve_bgm_filename


PROJECT_ROOT = Path(__file__).resolve().parents[2]
REMOTION_DIR = PROJECT_ROOT / "remotion"
EXPORTS_DIR = PROJECT_ROOT / "exports"
MEDIA_DIR = PROJECT_ROOT / "data" / "media"


_ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"}


def _localize_media_url(url: str, deliverable_id: int, runtime_dir: Path) -> str:
    if not url:
        return url
    runtime_dir.mkdir(parents=True, exist_ok=True)

    if url.startswith("/media/"):
        src = MEDIA_DIR / Path(url).name
        if src.exists():
            dst = runtime_dir / src.name
            shutil.copy2(src, dst)
            return f"runtime/deliv_{deliverable_id}/{src.name}"
        return url

    if url.startswith("/assets/"):
        assets_root = (PROJECT_ROOT / "assets").resolve()
        src = (PROJECT_ROOT / url.lstrip("/")).resolve()
        if src.is_file() and assets_root in src.parents:
            dst = runtime_dir / src.name
            shutil.copy2(src, dst)
            return f"runtime/deliv_{deliverable_id}/{src.name}"
        return url

    if url.startswith(("http://", "https://")):
        digest = hashlib.sha1(url.encode("utf-8")).hexdigest()[:12]
        fetched = fetch_remote_image_bytes(url, timeout_s=12.0)
        if fetched is None:
            return url
        raw_bytes, ctype = fetched
        ext = (mimetypes.guess_extension(ctype) or Path(url.split("?")[0]).suffix or ".jpg").lower()
        if ext == ".jpe":
            ext = ".jpg"
        if ext not in _ALLOWED_IMAGE_EXTS:
            ext = ".jpg"
        fname = f"remote_{digest}{ext}"
        (runtime_dir / fname).write_bytes(raw_bytes)
        return f"runtime/deliv_{deliverable_id}/{fname}"

    return url


def _resolve_staged_local_path(staged_url: str, deliverable_id: int, runtime_dir: Path) -> Optional[Path]:
    prefix = f"runtime/deliv_{deliverable_id}/"
    if staged_url.startswith(prefix):
        return runtime_dir / staged_url[len(prefix) :]
    if staged_url.startswith("/media/"):
        return MEDIA_DIR / Path(staged_url).name
    if staged_url.startswith("/assets/"):
        assets_root = (PROJECT_ROOT / "assets").resolve()
        src = (PROJECT_ROOT / staged_url.lstrip("/")).resolve()
        if src.is_file() and assets_root in src.parents:
            return src
    return None


def _stage_payload_media(deliverable_id: int, payload: dict[str, Any]) -> tuple[dict[str, Any], Path]:
    staged = copy.deepcopy(payload)
    runtime_dir = REMOTION_DIR / "public" / "runtime" / f"deliv_{deliverable_id}"
    db_assets_by_url: dict[str, dict[str, Any]] = {}
    if DEFAULT_DB_PATH.exists():
        try:
            db_assets_by_url = {
                str(a["url"]): a for a in PipelineDatabase(DEFAULT_DB_PATH).list_media_assets(limit=200)
            }
        except Exception:  # noqa: BLE001
            db_assets_by_url = {}

    containers: list[dict[str, Any]] = [staged]
    if isinstance(staged.get("slides"), list):
        containers.extend(staged["slides"])
    if isinstance(staged.get("scenes"), list):
        containers.extend(staged["scenes"])

    for item in containers:
        if isinstance(item.get("media_images"), list):
            for img in item["media_images"]:
                if isinstance(img, dict) and img.get("url"):
                    original_url = str(img["url"])
                    staged_url = _localize_media_url(original_url, deliverable_id, runtime_dir)
                    img["url"] = staged_url
                    local_file = _resolve_staged_local_path(staged_url, deliverable_id, runtime_dir)
                    if local_file and local_file.exists():
                        meta = inspect_media_file(
                            local_file,
                            original_url=original_url,
                            label=img.get("caption"),
                            current_type=img.get("media_type"),
                        )
                        img["width"] = meta["width"]
                        img["height"] = meta["height"]
                        img["aspect_ratio"] = meta["aspect_ratio"]
                        img["orientation"] = meta["orientation"]
                        img["has_alpha"] = meta["has_alpha"]
                        img["media_type"] = meta["media_type"]
                    elif original_url in db_assets_by_url:
                        db_meta = db_assets_by_url[original_url]
                        for key in ("width", "height", "aspect_ratio", "orientation", "has_alpha"):
                            if img.get(key) is None and db_meta.get(key) is not None:
                                img[key] = db_meta[key]
        sq = item.get("social_quote")
        if isinstance(sq, dict) and sq.get("avatar_url"):
            sq["avatar_url"] = _localize_media_url(sq["avatar_url"], deliverable_id, runtime_dir)

    return staged, runtime_dir


def make_export_dir(topic: str, fmt: str, deliverable_id: int) -> Path:
    today = date.today().isoformat()
    slug = slugify_topic(topic)[:45]
    out = EXPORTS_DIR / today / f"{slug}_d{deliverable_id}" / fmt
    out.mkdir(parents=True, exist_ok=True)
    return out


def build_carousel_preview_grid(slide_paths: list[Path], out_path: Path) -> Path:
    if not slide_paths:
        raise ValueError("Nenhuma lâmina fornecida para preview_grid.png.")

    thumb_w, thumb_h = 460, 575
    cols = min(4, len(slide_paths))
    rows = math.ceil(len(slide_paths) / cols)
    gap = 28
    pad = 36

    board_w = pad * 2 + cols * thumb_w + (cols - 1) * gap
    board_h = pad * 2 + rows * thumb_h + (rows - 1) * gap

    board = Image.new("RGB", (board_w, board_h), (11, 31, 58))
    draw = ImageDraw.Draw(board)

    for idx, spath in enumerate(slide_paths):
        r = idx // cols
        c = idx % cols
        x = pad + c * (thumb_w + gap)
        y = pad + r * (thumb_h + gap)
        with Image.open(spath) as im:
            resized = im.convert("RGB").resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
            board.paste(resized, (x, y))
        draw.rectangle([x, y, x + thumb_w, y + thumb_h], outline=(182, 242, 60), width=2)

    board.save(out_path, "PNG")
    return out_path


def _run_remotion_job(
    mode: str,
    props_payload: dict[str, Any],
    out_target: Path,
    preview_frames_dir: Optional[Path] = None,
    timeout_s: Optional[int] = None,
    on_progress: Optional[Callable[[int], None]] = None,
) -> None:
    tmp_props = out_target.parent / f".tmp_{mode}_props.json"
    if mode == "carousel":
        tmp_props = out_target / f".tmp_{mode}_props.json"
    tmp_props.parent.mkdir(parents=True, exist_ok=True)
    tmp_props.write_text(json.dumps(props_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    cmd = [
        "node",
        str(REMOTION_DIR / "render-job.mjs"),
        "--mode",
        mode,
        "--props",
        str(tmp_props),
        "--out",
        str(out_target),
    ]
    if preview_frames_dir is not None:
        cmd.extend(["--preview-frames-dir", str(preview_frames_dir)])

    eff_timeout = timeout_s or (300 if mode == "reels" else 180)
    if on_progress is None:
        try:
            subprocess.run(cmd, cwd=str(REMOTION_DIR), check=True, timeout=eff_timeout)
        finally:
            if tmp_props.exists():
                tmp_props.unlink()
        return

    tail_lines: list[str] = []
    timed_out = False
    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(REMOTION_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )

        def _kill_on_timeout() -> None:
            nonlocal timed_out
            timed_out = True
            try:
                proc.kill()
            except Exception:  # noqa: BLE001
                pass

        timer = threading.Timer(eff_timeout, _kill_on_timeout)
        timer.daemon = True
        timer.start()
        try:
            assert proc.stdout is not None
            for raw_line in proc.stdout:
                line = raw_line.strip()
                if not line:
                    continue
                m = re.match(r"^PROGRESS:(\d+)$", line)
                if m and on_progress is not None:
                    on_progress(max(0, min(100, int(m.group(1)))))
                else:
                    tail_lines.append(line)
                    if len(tail_lines) > 25:
                        tail_lines.pop(0)
            rc = proc.wait()
        finally:
            timer.cancel()

        if timed_out:
            raise subprocess.TimeoutExpired(cmd=cmd, timeout=eff_timeout)
        if rc != 0:
            snippet = " | ".join(tail_lines[-5:])[-500:]
            raise RuntimeError(f"Remotion falhou (exit {rc}): {snippet}")
    finally:
        if tmp_props.exists():
            tmp_props.unlink()


def render_carousel(deliverable: dict[str, Any], topic: str) -> Path:
    payload = deliverable["payload"]
    out_dir = make_export_dir(topic, "carrossel", deliverable["id"])
    for stale in out_dir.glob("slide_*.png"):
        stale.unlink(missing_ok=True)
    staged_payload, runtime_dir = _stage_payload_media(deliverable["id"], payload)

    try:
        _run_remotion_job("carousel", staged_payload, out_dir)
    finally:
        if runtime_dir.exists():
            shutil.rmtree(runtime_dir, ignore_errors=True)

    slides = sorted(out_dir.glob("slide_*.png"))
    build_carousel_preview_grid(slides, out_dir / "preview_grid.png")
    (out_dir / "caption.txt").write_text(payload["instagram_caption"], encoding="utf-8")
    (out_dir / "storyboard.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return out_dir


def render_radar(deliverable: dict[str, Any], topic: str) -> Path:
    payload = deliverable["payload"]
    out_dir = make_export_dir(topic, "radar", deliverable["id"])
    radar_png = out_dir / "radar.png"
    staged_payload, runtime_dir = _stage_payload_media(deliverable["id"], payload)

    try:
        _run_remotion_job("radar", staged_payload, radar_png)
    finally:
        if runtime_dir.exists():
            shutil.rmtree(runtime_dir, ignore_errors=True)

    (out_dir / "caption.txt").write_text(payload["instagram_caption"], encoding="utf-8")
    (out_dir / "radar.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return out_dir


def build_reels_remotion_props(
    staged_payload: dict[str, Any],
    alignment: dict[str, Any],
    audio_rel: str,
    show_safe_zone: bool = False,
) -> dict[str, Any]:
    """Serializes a clean, schema-validated Remotion props payload for Reels."""
    validated = ReelsScript.model_validate(staged_payload).model_dump()
    for sc in validated.get("scenes") or []:
        if isinstance(sc, dict):
            sc.pop("motion_canvas", None)
    return {
        "topic": validated["topic"],
        "reelPreset": validated["reel_preset"],
        "directionMode": validated["direction_mode"],
        "visualStyle": validated["visual_style"],
        "captionMode": validated["caption_mode"],
        "bgmTrack": resolve_bgm_filename(validated["bgm_track"]) or "none",
        "scenes": validated["scenes"],
        "alignment": alignment,
        "audioFile": audio_rel,
        "showSafeZone": show_safe_zone,
    }


def render_reels(
    deliverable: dict[str, Any],
    topic: str,
    audio_path: Path,
    alignment: dict[str, Any],
    out_dir: Path,
    show_safe_zone: bool = False,
    on_progress: Optional[Callable[[int], None]] = None,
) -> Path:
    payload = deliverable["payload"]
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / ("reel_safezone_check.mp4" if show_safe_zone else "reel_final.mp4")

    staged_payload, runtime_abs_dir = _stage_payload_media(deliverable["id"], payload)
    runtime_rel = f"runtime/deliv_{deliverable['id']}/master_narration.mp3"
    runtime_abs = REMOTION_DIR / "public" / runtime_rel
    runtime_abs.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(audio_path, runtime_abs)

    props_payload = build_reels_remotion_props(
        staged_payload=staged_payload,
        alignment=alignment,
        audio_rel=runtime_rel,
        show_safe_zone=show_safe_zone,
    )

    dyn_timeout = max(900, int(float(alignment.get("total_duration_s") or 60.0) * 12))
    try:
        _run_remotion_job(
            "reels",
            props_payload,
            out_mp4,
            preview_frames_dir=None,
            timeout_s=dyn_timeout,
            on_progress=on_progress,
        )
    finally:
        if runtime_abs_dir.exists():
            shutil.rmtree(runtime_abs_dir, ignore_errors=True)

    (out_dir / "caption.txt").write_text(payload["instagram_caption"], encoding="utf-8")
    (out_dir / "alignment.json").write_text(
        json.dumps(alignment, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return out_dir
