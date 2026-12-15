from __future__ import annotations

import base64
import io
import json
import sqlite3
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import BaseModel, ValidationError

from src.brand.playbook_store import build_writer_system_prompt, load_carousel_models
from src.db.database import PipelineDatabase
from src.render.remotion_runner import _localize_media_url
from src.script.gemini_client import GeminiClient
from src.script.schemas import CarouselSlide, MediaImageItem
from src.script.writers import _build_reconciled_image, generate_deliverable_draft
from src.web import api as web_api


ROOT = Path(__file__).resolve().parents[1]


class _DummyOut(BaseModel):
    ok: bool
    note: str


def _make_png_bytes(width: int, height: int, rgba: tuple[int, int, int, int] = (20, 40, 80, 255)) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGBA", (width, height), rgba)
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_gemini_503_dual_model_backoff_recovers(monkeypatch) -> None:
    calls: list[str] = []
    sleeps: list[float] = []

    monkeypatch.setattr("src.script.gemini_client.time.sleep", lambda s: sleeps.append(s))

    gc = GeminiClient(api_key="test-key-123", primary_model="m-primary", fallback_model="m-fallback")
    monkeypatch.setattr(gc, "_build_client", lambda: object())

    def fake_run(client, model_name, user_input, system_instruction, temperature, previous_interaction_id=None):
        calls.append(model_name)
        if len(calls) <= 3:
            raise RuntimeError("503 UNAVAILABLE: high demand")
        return SimpleNamespace(
            id="int_ok",
            usage=SimpleNamespace(total_tokens=42),
            output_text='{"ok": true, "note": "recovered"}',
        )

    monkeypatch.setattr(gc, "_run_interaction", fake_run)
    res = gc.chat_json("sys", "usr", _DummyOut)
    assert res.ok is True
    assert res.note == "recovered"
    assert calls == ["m-primary", "m-fallback", "m-fallback", "m-fallback"]
    assert sleeps == [1.5, 3.0]


def test_media_assets_legacy_migration_and_geometry_backfill(tmp_path: Path, monkeypatch) -> None:
    media_dir = tmp_path / "media"
    media_dir.mkdir(parents=True, exist_ok=True)
    img_path = media_dir / "portrait_exec.png"
    img_path.write_bytes(_make_png_bytes(480, 800, (120, 80, 40, 255)))

    db_path = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_path)
    conn.execute(
        """
        CREATE TABLE media_assets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            brief_id INTEGER,
            label TEXT NOT NULL,
            url TEXT NOT NULL,
            source TEXT NOT NULL,
            media_type TEXT NOT NULL DEFAULT 'photo',
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        "INSERT INTO media_assets (label, url, source, media_type, created_at) VALUES (?, ?, ?, ?, ?)",
        ("Executivo", "/media/portrait_exec.png", "upload", "portrait", "2026-01-01T00:00:00Z"),
    )
    conn.commit()
    conn.close()

    db = PipelineDatabase(db_path)
    updated = db.backfill_media_geometry(media_dir=media_dir, fetch_remote=False)
    assert updated >= 1

    assets = db.list_media_assets()
    assert len(assets) == 1
    row = assets[0]
    assert row["width"] == 480
    assert row["height"] == 800
    assert row["orientation"] == "portrait"
    assert round(float(row["aspect_ratio"]), 3) == 0.6


def test_upload_persists_real_media_geometry_and_has_alpha(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", lambda: {"selic": 15.0, "cdi": 14.9, "ipca_12m": 4.5, "poupanca_anual": 6.17})
    media_dir = tmp_path / "media_uploads"
    media_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(web_api, "MEDIA_DIR", media_dir)

    app = web_api.create_app(db_path=tmp_path / "upload_geom.db")
    client = TestClient(app)

    wide_logo_b64 = base64.b64encode(_make_png_bytes(960, 176, (10, 20, 30, 0))).decode("ascii")
    res = client.post(
        "/api/media/upload",
        json={
            "filename": "nvidia_logo.png",
            "label": "Logo Nvidia",
            "media_type": "logo",
            "data_url": f"data:image/png;base64,{wide_logo_b64}",
        },
    )
    assert res.status_code == 200
    asset = res.json()["asset"]
    assert asset["width"] == 960
    assert asset["height"] == 176
    assert asset["orientation"] == "wide"
    assert asset["has_alpha"] == 1
    assert asset["aspect_ratio"] == 5.455


def test_schema_focal_zoom_wide_logo_pill_and_archetype_word_limits() -> None:
    wide_logo = MediaImageItem(
        url="/media/nvda.png",
        media_type="logo",
        fit_mode="overlay_circle",
        aspect_ratio=5.45,
        focal_x=40,
        focal_y=30,
        zoom=1.25,
    )
    assert wide_logo.fit_mode == "overlay_pill"
    assert wide_logo.focal_x == 40
    assert wide_logo.focal_y == 30
    assert wide_logo.zoom == 1.25

    words_38 = " ".join(["analise"] * 38)
    s_analytical = CarouselSlide(
        index=2,
        archetype="editorial_statement",
        kicker="CONTEXTO",
        headline="Título analítico claro",
        body_text=words_38,
    )
    assert len(s_analytical.body_text.split()) == 38

    words_26 = " ".join(["alerta"] * 26)
    with pytest.raises(ValidationError):
        CarouselSlide(
            index=2,
            archetype="context_alert",
            kicker="ALERTA",
            headline="Alerta enxuto",
            body_text=words_26,
        )

    words_48 = " ".join(["excesso"] * 48)
    with pytest.raises(ValidationError):
        CarouselSlide(
            index=2,
            archetype="quote_highlight",
            kicker="CITAÇÃO",
            headline="Citação",
            body_text=words_48,
        )


def test_anti_ai_prompt_styles_and_mock_cleanups() -> None:
    models = load_carousel_models()
    styles = models["carousel_styles"]
    assert len(styles) == 5
    primary = [s for s in styles if s.get("primary", True)]
    assert len(primary) == 5

    prompt = build_writer_system_prompt("carrossel")
    assert "valid_prop_ids" not in prompt
    assert "prop_id: null" in prompt

    class _NoopClient:
        pass

    brief = {
        "topic": "Banco do Brasil e dividendos no longo prazo",
        "theme_category": "geral",
        "proposal": {
            "core_thesis": "Dividendos exigem lucro recorrente.",
            "implicit_technical_concepts": ["ROE", "Payout", "Lucro recorrente"],
            "angles": [{"index": 1, "title": "Tese", "hook": "Gancho", "thesis_focus": "Foco"}],
        },
        "approved_angle_index": 1,
        "available_media_assets": [],
    }
    deck = generate_deliverable_draft(brief, "carrossel", _NoopClient(), mock_llm=True)  # type: ignore[arg-type]
    for s in deck.slides:
        assert s.prop_id is None
        if s.swipe_hook:
            assert "->" not in s.swipe_hook
            assert "→" not in s.swipe_hook


def test_app_shell_navbar_editorial_redesign_and_no_cyan() -> None:
    html_text = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    css_text = (ROOT / "web" / "styles.css").read_text(encoding="utf-8")
    js_text = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
    tokens_ts = (ROOT / "remotion" / "src" / "theme" / "tokens.ts").read_text(encoding="utf-8")
    brand_shell = (ROOT / "remotion" / "src" / "components" / "BrandShell.tsx").read_text(encoding="utf-8")
    slide_comp = (ROOT / "remotion" / "src" / "compositions" / "CarouselSlideComposition.tsx").read_text(encoding="utf-8")

    # No cyan Finclass accent anywhere in UI or Remotion
    models_text = (ROOT / "config" / "carousel_models.json").read_text(encoding="utf-8")
    unified_hero = (ROOT / "remotion" / "src" / "components" / "UnifiedHeroLayouts.tsx").read_text(encoding="utf-8")
    for blob in (css_text, js_text, tokens_ts, brand_shell, slide_comp, unified_hero, models_text):
        assert "38bdf8" not in blob.lower()

    # Cross-browser Safari topbar clearance + natural scroll + PlusJakarta italic
    assert 'id="studio-scroll"' in html_text
    assert "Plus+Jakarta+Sans:ital" in html_text
    assert "?v=21" in html_text

    assert "is-safari-macos" in css_text and "--browser-top-clearance" in css_text
    assert "flex-wrap: nowrap;" in css_text
    assert ".media-focal-box" in css_text
    assert ".postability-box" in css_text
    assert ".ls-matrix-row" in css_text

    # Remotion italic faces & official wordmarks & qualitative Numbered Matrix & UnifiedHeroLayouts
    assert '"italic"' in tokens_ts
    assert "05-renda-simples-light-theme-transparente.png" in brand_shell
    assert "06-renda-simples-dark-theme-transparente.png" in brand_shell
    assert "hasNumericData" in slide_comp
    assert "UnifiedHeroLayouts" in slide_comp


def test_reconciled_image_and_schema_coerce_explicit_none_focal_fields() -> None:
    reconciled = _build_reconciled_image(
        {"url": "/media/portrait.jpg", "focal_x": None, "focal_y": None, "zoom": None},
        {"media_type": "portrait", "width": 800, "height": 1200, "aspect_ratio": 0.667},
    )
    item = MediaImageItem.model_validate(reconciled)
    assert item.focal_x == 50
    assert item.focal_y == 25
    assert item.zoom == 1.0


def test_localize_assets_url_stages_safely_and_blocks_traversal(tmp_path: Path) -> None:
    runtime_dir = tmp_path / "deliv_999"
    staged = _localize_media_url("/assets/style_previews/editorial_clean.png", 999, runtime_dir)
    assert staged == "runtime/deliv_999/editorial_clean.png"
    assert (runtime_dir / "editorial_clean.png").is_file()

    blocked = _localize_media_url("/assets/../pyproject.toml", 999, runtime_dir)
    assert blocked == "/assets/../pyproject.toml"


def test_gemini_validation_retry_fallback_preserves_original_prompt(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = GeminiClient(
        api_key="test-key",
        primary_model="gemini-primary",
        fallback_model="gemini-fallback",
    )
    monkeypatch.setattr(client, "_build_client", lambda: SimpleNamespace())
    monkeypatch.setattr("src.script.gemini_client.time.sleep", lambda *_args: None)

    recorded_calls: list[dict[str, object]] = []

    def fake_run_interaction(**kwargs: object) -> SimpleNamespace:
        recorded_calls.append(dict(kwargs))
        call_no = len(recorded_calls)
        if call_no == 1:
            return SimpleNamespace(id="int-1", output_text='{"ok": true}', usage=None)
        if call_no == 2:
            raise RuntimeError("503 Service Unavailable")
        return SimpleNamespace(id="int-2", output_text='{"ok": true, "note": "fixed"}', usage=None)

    monkeypatch.setattr(client, "_run_interaction", fake_run_interaction)
    out = client.chat_json(
        system_prompt="System prompt.",
        user_prompt="ANALISE BANCO DO BRASIL BCB",
        schema_model=_DummyOut,
    )
    assert out.ok is True
    assert out.note == "fixed"
    assert len(recorded_calls) == 3
    assert recorded_calls[1]["model_name"] == "gemini-primary"
    assert recorded_calls[1]["previous_interaction_id"] == "int-1"
    assert recorded_calls[2]["model_name"] == "gemini-fallback"
    assert recorded_calls[2]["previous_interaction_id"] is None
    assert "ANALISE BANCO DO BRASIL BCB" in str(recorded_calls[2]["user_input"])


def test_live_preview_and_remotion_review_fixes_present() -> None:
    css_text = (ROOT / "web" / "styles.css").read_text(encoding="utf-8")
    js_text = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "web").glob("*.js")))
    dyn_tsx = (ROOT / "remotion" / "src" / "components" / "DynamicVisuals.tsx").read_text(encoding="utf-8")

    assert "@media (min-width: 1060px)" in css_text
    assert ".ls-cover-fullbleed-cell" in css_text
    assert ".ls-media-portrait-frame" in css_text
    assert "uh-photo-cell" in js_text
    assert "ls-media-portrait-frame" in js_text
    assert "tightRight" in dyn_tsx
    render_job_js = (ROOT / "remotion" / "render-job.mjs").read_text(encoding="utf-8")
    assert "composition: { ...composition, props: inputProps }" in render_job_js
    assert "#0b1322" not in dyn_tsx.lower()
    assert "#0b1322" not in js_text.lower()
    assert "#0b1322" not in css_text.lower()


def test_remote_media_ssrf_cap_and_remotion_timeout(tmp_path: Path, monkeypatch) -> None:
    import src.data.media_inspector as mi
    import src.render.remotion_runner as rr

    assert not mi._is_safe_public_url("http://127.0.0.1/a.png")
    assert not mi._is_safe_public_url("http://169.254.169.254/latest/meta-data/")
    assert not mi._is_safe_public_url("http://localhost:8000/a.png")
    assert not mi._is_safe_public_url("file:///etc/passwd")

    class _FakeResp:
        status_code = 200
        headers = {"content-type": "image/png"}

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def iter_content(self, chunk_size=65536):
            yield b"a" * 600
            yield b"b" * 600

    monkeypatch.setattr(mi, "_is_safe_public_url", lambda _url: True)
    monkeypatch.setattr(mi.requests, "get", lambda *a, **kw: _FakeResp())
    assert mi.fetch_remote_image_bytes("https://example.com/huge.png", max_bytes=1024) is None

    timeouts: list[float] = []

    def _fake_run(*_args, **kwargs):
        timeouts.append(kwargs.get("timeout"))
        return SimpleNamespace(returncode=0)

    monkeypatch.setattr(rr.subprocess, "run", _fake_run)
    rr._run_remotion_job("carousel", {"slides": []}, tmp_path / "car")
    rr._run_remotion_job("reels", {"scenes": []}, tmp_path / "reel.mp4")
    assert timeouts == [180, 300]


def test_deepseek_503_backoff_fences_schema_injection_and_validation_retry(monkeypatch) -> None:
    import src.script.deepseek_client as ds_mod

    client = ds_mod.DeepSeekClient(
        api_key="sk-test-key",
        primary_model="deepseek-primary",
        fallback_model="deepseek-fallback",
    )
    monkeypatch.setattr(ds_mod.time, "sleep", lambda _secs: None)

    recorded_calls: list[dict[str, object]] = []

    def fake_call_api(**kwargs: object):
        recorded_calls.append(dict(kwargs))
        call_no = len(recorded_calls)
        if call_no == 1:
            return '```json\n{"ok": true}\n```', {"prompt_tokens": 10, "completion_tokens": 5}
        if call_no == 2:
            raise RuntimeError("503 Service Unavailable")
        return '```json\n{"ok": true, "note": "fixed-by-deepseek"}\n```', {
            "prompt_tokens": 12,
            "completion_tokens": 8,
        }

    monkeypatch.setattr(client, "_call_api", fake_call_api)
    out = client.chat_json(
        system_prompt="System prompt.",
        user_prompt="ANALISE BANCO DO BRASIL BCB",
        schema_model=_DummyOut,
        model="gemini-3.5-flash-lite",
    )
    assert out.ok is True
    assert out.note == "fixed-by-deepseek"
    assert len(recorded_calls) == 3
    assert recorded_calls[0]["model"] == "deepseek-primary"
    for call in recorded_calls:
        msgs = call["messages"]
        assert "ESQUEMA JSON OBRIGATÓRIO" in msgs[0]["content"]
    assert len(recorded_calls[1]["messages"]) == 4
    assert recorded_calls[2]["model"] == "deepseek-fallback"
    assert "ANALISE BANCO DO BRASIL BCB" in str(recorded_calls[2]["messages"][1]["content"])


