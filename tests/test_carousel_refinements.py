from __future__ import annotations

import base64
import io
import json
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from src.brand.playbook_store import build_writer_system_prompt, load_carousel_models
from src.brand.seed_references import ensure_default_carousel_references
from src.data.media_inspector import inspect_media_file
from src.db.database import PipelineDatabase
from src.render.remotion_runner import _stage_payload_media, render_carousel
from src.script.schemas import CarouselDeck, CarouselSlide
from src.web.api import PROJECT_ROOT, create_app


def _make_png_bytes(width: int, height: int, rgba: tuple[int, int, int, int], transparent_corner: bool = False) -> bytes:
    img = Image.new("RGBA", (width, height), rgba)
    if transparent_corner:
        img.putpixel((0, 0), (0, 0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_media_inspector_distinguishes_transparent_logo_from_opaque_screenshot(tmp_path: Path) -> None:
    logo_path = tmp_path / "marca_empresa.png"
    logo_path.write_bytes(_make_png_bytes(400, 200, (10, 200, 80, 255), transparent_corner=True))

    screen_path = tmp_path / "Screenshot 2026-11-16 at 16.54.40.png"
    screen_path.write_bytes(_make_png_bytes(900, 600, (15, 23, 42, 255), transparent_corner=False))

    portrait_path = tmp_path / "ceo.png"
    portrait_path.write_bytes(_make_png_bytes(600, 900, (30, 40, 50, 255), transparent_corner=False))

    logo_meta = inspect_media_file(logo_path, original_url="https://cdn.example.com/a/NVIDIA_logo.svg.png", label="Nvidia")
    assert logo_meta["width"] == 400
    assert logo_meta["height"] == 200
    assert logo_meta["aspect_ratio"] == 2.0
    assert logo_meta["orientation"] == "wide"
    assert logo_meta["has_alpha"] is True
    assert logo_meta["media_type"] == "logo"

    screen_meta = inspect_media_file(screen_path, label="Screenshot 2026-11-16")
    assert screen_meta["has_alpha"] is False
    assert screen_meta["media_type"] == "screenshot"

    portrait_meta = inspect_media_file(portrait_path, label="Executivo")
    assert portrait_meta["orientation"] == "portrait"
    assert portrait_meta["media_type"] == "portrait"

    neutral_path = tmp_path / "edificio.png"
    neutral_path.write_bytes(_make_png_bytes(800, 600, (40, 50, 60, 255), transparent_corner=False))
    # Company name alone without logo keyword or transparency stays generic photo (no hardcoded company bias)
    neutral_meta = inspect_media_file(neutral_path, label="Nvidia")
    assert neutral_meta["media_type"] == "photo"


def test_database_recalibrates_legacy_media_and_seeds_carousel_refs(tmp_path: Path) -> None:
    db_file = tmp_path / "test_pipeline.db"
    db = PipelineDatabase(db_path=db_file)
    db.save_media_asset(
        label="Nvidia",
        url="https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/NVIDIA_logo.svg/960px-NVIDIA_logo.svg.png",
        source="wikimedia",
        media_type="photo",
    )
    db.save_media_asset(
        label="Screenshot 2026-11-16 at 16.54.40",
        url="/media/media_test_screen.png",
        source="upload",
        media_type="photo",
    )

    reloaded = PipelineDatabase(db_path=db_file)
    recalibrated = reloaded.recalibrate_legacy_media_types()
    assert recalibrated >= 2
    assets = {a["label"]: a for a in reloaded.list_media_assets()}
    assert assets["Nvidia"]["media_type"] == "logo"
    assert assets["Screenshot 2026-11-16 at 16.54.40"]["media_type"] == "screenshot"

    seeded_first = ensure_default_carousel_references(reloaded)
    assert seeded_first >= 3
    seeded_again = ensure_default_carousel_references(reloaded)
    assert seeded_again == 0


def test_schemas_support_new_carousel_models_and_neutral_cvm() -> None:
    slides = [
        CarouselSlide(
            index=1,
            archetype="cover_hook",
            kicker="MERCADO GLOBAL",
            headline="Crise expõe ==risco de liderança== no setor",
            body_text="Quando um único executivo concentra a confiança do mercado, qualquer saída gera volatilidade imediata.",
            media_layout="framed_card",
            media_images=[
                {"url": "/media/marca.png", "media_type": "logo", "fit_mode": "overlay_pill"},
            ],
        ),
        CarouselSlide(
            index=2,
            archetype="editorial_statement",
            kicker="CONTEXTO",
            headline="Sucessão importa no valuation",
            body_text="Investidores precificam **previsibilidade institucional** antes mesmo do próximo trimestre operacional.",
            media_layout="split_columns",
            media_images=[
                {"url": "/media/selo.png", "media_type": "logo", "fit_mode": "overlay_circle"},
                {"url": "/media/grafico.png", "media_type": "chart", "fit_mode": "contain"},
            ],
        ),
        CarouselSlide(
            index=3,
            archetype="media_focus",
            kicker="EVIDÊNCIA",
            headline="Repercussão nos registros públicos",
            body_text="Documentos recentes reforçaram o peso da execução operacional.",
            media_layout="media_pair",
        ),
        CarouselSlide(
            index=4,
            archetype="quote_highlight",
            kicker="TESE",
            headline="Análise de Mercado",
            body_text="Capital exige governança sólida acima de nomes individuais no comando.",
            media_layout="split_card_text",
        ),
        CarouselSlide(
            index=5,
            archetype="editorial_statement",
            kicker="LIÇÃO",
            headline="Diversificação reduz choque",
            body_text="Carteiras equilibradas diluem eventos específicos de uma companhia.",
            media_layout="rounded_landscape_card",  # legacy alias still accepted
        ),
        CarouselSlide(
            index=6,
            archetype="closing_cta",
            kicker="CONCLUSÃO",
            headline="Processo acima de manchete",
            body_text="Salve este conteúdo educativo para acompanhar teses de mercado com calma.",
        ),
    ]
    deck = CarouselDeck(
        topic="Governança corporativa Nvidia",
        visual_style="editorial_grifado",
        caption_style="didatico_direto",
        footer_tag="MERCADO GLOBAL • EDUCAÇÃO",
        slides=slides,
        instagram_caption="Entenda o risco de pessoa-chave em grandes empresas globais.",
    )
    assert deck.visual_style == "editorial_grifado"
    assert deck.caption_style == "didatico_direto"
    assert deck.slides[0].source_note is None
    assert "cvm resolução 20/2021" in deck.instagram_caption.lower()
    assert "banco central do brasil" not in deck.instagram_caption.lower()

    prompt = build_writer_system_prompt(
        "carrossel",
        preferred_visual_style="editorial_grifado",
        preferred_caption_style="didatico_direto",
    )
    assert "editorial_grifado" in prompt
    assert "==trecho==" in prompt
    assert "didatico_direto" in prompt


def test_stage_media_preserves_dimensions_and_cleans_stale_slides(tmp_path: Path, monkeypatch) -> None:
    import src.render.remotion_runner as rr

    media_dir = tmp_path / "media"
    media_dir.mkdir(parents=True)
    logo_file = media_dir / "nvidia_logo_file.png"
    logo_file.write_bytes(_make_png_bytes(320, 160, (118, 185, 0, 255), transparent_corner=True))

    monkeypatch.setattr(rr, "MEDIA_DIR", media_dir)
    monkeypatch.setattr(rr, "REMOTION_DIR", tmp_path / "remotion")
    (tmp_path / "remotion" / "public").mkdir(parents=True)

    staged, runtime_dir = _stage_payload_media(
        deliverable_id=999,
        payload={
            "topic": "Nvidia",
            "slides": [
                {
                    "index": 1,
                    "media_images": [
                        {"url": "/media/nvidia_logo_file.png", "caption": "Nvidia", "media_type": "photo"}
                    ],
                }
            ],
        },
    )
    img_meta = staged["slides"][0]["media_images"][0]
    assert img_meta["width"] == 320
    assert img_meta["height"] == 160
    assert img_meta["has_alpha"] is True
    assert img_meta["media_type"] == "logo"
    assert runtime_dir.exists()

    exports_dir = tmp_path / "exports"
    out_dir = exports_dir / "2026-11-16" / "nvidia_d999" / "carrossel"
    out_dir.mkdir(parents=True)
    stale_7 = out_dir / "slide_07.png"
    stale_7.write_bytes(b"stale")
    stale_8 = out_dir / "slide_08.png"
    stale_8.write_bytes(b"stale")

    monkeypatch.setattr(rr, "EXPORTS_DIR", exports_dir)
    monkeypatch.setattr(rr, "make_export_dir", lambda topic, fmt, did: out_dir)

    def fake_run_remotion(mode: str, st_payload: dict, target: Path) -> None:
        for i in range(1, 7):
            (target / f"slide_{i:02d}.png").write_bytes(_make_png_bytes(100, 125, (10, 20, 30, 255)))

    monkeypatch.setattr(rr, "_run_remotion_job", fake_run_remotion)
    monkeypatch.setattr(rr, "build_carousel_preview_grid", lambda slides, path: path.write_bytes(b"grid"))

    render_carousel(
        deliverable={
            "id": 999,
            "payload": {
                "topic": "Nvidia",
                "slides": [],
                "instagram_caption": "Legenda",
            },
        },
        topic="Nvidia",
    )
    assert not stale_7.exists()
    assert not stale_8.exists()
    assert (out_dir / "slide_06.png").exists()


def test_api_meta_exports_cache_bust_and_ui_regressions(tmp_path: Path, monkeypatch) -> None:
    import src.web.api as api_mod

    db_file = tmp_path / "api_test.db"
    exports_dir = tmp_path / "exports"
    media_dir = tmp_path / "media"
    exports_dir.mkdir(parents=True)
    media_dir.mkdir(parents=True)

    monkeypatch.setattr(api_mod, "EXPORTS_DIR", exports_dir)
    monkeypatch.setattr(api_mod, "MEDIA_DIR", media_dir)

    app = create_app(db_path=db_file)
    client = TestClient(app)

    meta_resp = client.get("/api/meta")
    assert meta_resp.status_code == 200
    meta = meta_resp.json()
    models = meta["carousel_models"]
    style_ids = [s["id"] for s in models["carousel_styles"]]
    assert len(style_ids) == 5
    assert "editorial_grifado" in style_ids
    assert "social_thread" in style_ids
    assert "editorial_split_dark" in style_ids

    # Auto-detection on transparent PNG logo upload
    raw_b64 = base64.b64encode(_make_png_bytes(300, 120, (50, 180, 30, 255), transparent_corner=True)).decode()
    up_resp = client.post(
        "/api/media/upload",
        json={
            "filename": "marca_empresa.png",
            "label": "Logo Marca",
            "media_type": "auto",
            "data_url": f"data:image/png;base64,{raw_b64}",
        },
    )
    assert up_resp.status_code == 200
    assert up_resp.json()["asset"]["media_type"] == "logo"

    # Cache-busting on exports and no-store header
    sample_export = exports_dir / "demo.png"
    sample_export.write_bytes(_make_png_bytes(20, 20, (0, 0, 0, 255)))
    files_info = api_mod._list_export_files(exports_dir)
    assert len(files_info["images"]) == 1
    assert "?v=" in files_info["images"][0]["url"]

    exp_get = client.get("/exports/demo.png")
    assert exp_get.status_code == 200
    assert exp_get.headers.get("cache-control") == "no-store"

    # Regressions in CSS, HTML, JS & generic explanatory catalogs
    html_text = (PROJECT_ROOT / "web" / "index.html").read_text(encoding="utf-8")
    css_text = (PROJECT_ROOT / "web" / "styles.css").read_text(encoding="utf-8")
    js_text = (PROJECT_ROOT / "web" / "app.js").read_text(encoding="utf-8")
    assert "[hidden] {\n  display: none !important;\n}" in css_text
    assert ".media-thumb-card img.is-thumb-contain" in css_text
    assert ".media-thumb-card img.is-thumb-chart" in css_text
    assert 'job.state === "done" || deliv.status === "RENDERED"' not in js_text
    assert 'if (job.state === "done")' in js_text
    assert "Print / Tweet" not in js_text
    assert "Logo (Círculo flutuante)" not in js_text
    assert 'id="media-guide-dialog"' in html_text
    assert 'id="zoom-lightbox-dialog"' in html_text
    assert 'id="hover-zoom-preview"' not in html_text
    assert "openMediaGuide" in js_text
    assert "openLightbox" in js_text
    assert "bindHoverZoom" not in js_text
    assert "btn-zoom-pill" in js_text

    catalog = load_carousel_models()
    assert len(catalog.get("carousel_styles", [])) == 5
    assert len(catalog.get("media_types", [])) == 5
    assert all(m.get("visual_rule") for m in catalog["media_types"])
    assert len(catalog.get("media_fit_modes", [])) == 5
    assert len(catalog.get("carousel_archetypes", [])) == 10
    assert all(a.get("when_to_use") and a.get("visual_summary") for a in catalog["carousel_archetypes"])
    non_auto_captions = [c for c in catalog.get("caption_styles", []) if c["id"] != "auto"]
    assert len(non_auto_captions) == 3
    assert all(c.get("example_snippet") for c in non_auto_captions)
