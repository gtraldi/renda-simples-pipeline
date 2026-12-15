from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import src.web.api as web_api
from src.brand.seed_references import (
    ensure_default_carousel_references,
    sync_legacy_seeded_references,
)
from src.data.bcb_client import BcbRates
from src.data.media_finder import extract_entity_queries
from src.db.database import PipelineDatabase
from src.script.topic_context import classify_topic, infer_simulation_from_topic


ROOT = Path(__file__).resolve().parent.parent

FAKE_RATES = BcbRates(
    selic_meta=14.75,
    cdi_annual=14.65,
    ipca_12m=4.80,
    ipca_month=0.40,
    poupanca_month=0.67,
    poupanca_annual_equiv=8.30,
    real_rate_cdi=9.40,
    reference_dates={"selic_meta": "18/11/2026"},
    fetched_at="2026-11-18T12:00:00+00:00",
)


@pytest.fixture
def client_and_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(web_api, "fetch_live_rates", lambda *a, **kw: FAKE_RATES)
    db_path = tmp_path / "test_dynamic.db"
    app = web_api.create_app(db_path=db_path)
    return TestClient(app), PipelineDatabase(db_path), db_path


def test_topic_classification_and_brazilian_banks() -> None:
    assert classify_topic("Banco do Brasil") == "empresas_e_mercados"
    assert classify_topic("BBAS3 dividendos") == "empresas_e_mercados"
    assert classify_topic("Itaú lucro") == "empresas_e_mercados"
    assert classify_topic("Vale a pena deixar R$ 5.000 na Poupança ou no CDB?") == "renda_fixa_sim"

    assert infer_simulation_from_topic("Banco do Brasil com R$ 5.000 em 6 meses") == (5000.0, 6)
    assert infer_simulation_from_topic("Vale a pena deixar R$ 5.000 na Poupança ou no CDB?") == (5000.0, 12)

    assert extract_entity_queries("Banco do Brasil") == ["Banco do Brasil"]
    assert extract_entity_queries("BBAS3 dividendos") == ["Banco do Brasil"]
    assert extract_entity_queries("Itaú lucro") == ["Itaú Unibanco"]
    assert extract_entity_queries("Vale a pena deixar R$ 5.000 na Poupança ou no CDB?") == []
    assert extract_entity_queries("Vale S.A. dividendos VALE3") == ["Vale S.A."]


def test_media_isolation_blocks_musk_jensen_nvidia_leaks(client_and_db) -> None:
    client, db, _ = client_and_db

    # Create two briefs: an older unrelated brief and a new Banco do Brasil brief
    r_other = client.post("/api/briefs", json={"topic": "Nvidia e IA", "use_deepseek": False})
    assert r_other.status_code == 200
    other_bid = r_other.json()["brief"]["id"]

    r_bb = client.post("/api/briefs", json={"topic": "Banco do Brasil", "use_deepseek": False})
    assert r_bb.status_code == 200
    bb_brief = r_bb.json()["brief"]
    bb_bid = bb_brief["id"]
    assert client.post(f"/api/briefs/{bb_bid}/approve", json={"angle": 1}).status_code == 200

    # Pre-seed legacy unowned assets + cross-brief assets + a matching Banco do Brasil asset
    db.save_media_asset(
        label="Elon Musk no X",
        url="/assets/props/musk.png",
        source="upload",
        media_type="social_post",
        description="Elon Musk comentando",
        brief_id=None,
    )
    db.save_media_asset(
        label="Jensen Huang Nvidia keynote",
        url="/assets/props/jensen.png",
        source="upload",
        media_type="portrait",
        description="Jensen Huang falando da Nvidia",
        brief_id=other_bid,
    )
    db.save_media_asset(
        label="Screenshot 2026-11-16",
        url="/assets/props/legacy_ss.png",
        source="upload",
        media_type="headline_crop",
        description="Captura antiga Nvidia e Musk",
        brief_id=None,
    )
    bb_asset = db.save_media_asset(
        label="Sede Banco do Brasil BBAS3",
        url="/assets/props/bb_sede.png",
        source="upload",
        media_type="portrait",
        description="Banco do Brasil resultado trimestral",
        brief_id=bb_bid,
    )

    all_assets = db.list_media_assets()
    filtered = web_api.filter_media_assets_for_brief(all_assets, bb_brief)
    assert [a["id"] for a in filtered] == [bb_asset["id"]]

    ctx = web_api._build_generation_brief_context(db, db.get_brief(bb_bid), "carrossel")
    ctx_urls = [m["url"] for m in ctx["available_media_assets"]]
    assert ctx_urls == ["/assets/props/bb_sede.png"]

    for fmt in ("carrossel", "radar", "reels"):
        res = client.post(
            "/api/deliverables",
            json={
                "brief_id": bb_bid,
                "format": fmt,
                "use_deepseek": False,
                "visual_style": "finclass_highlight",
            },
        )
        assert res.status_code == 200
        dumped = json.dumps(res.json(), ensure_ascii=False).lower()
        for forbidden in ("musk", "jensen", "nvidia", "elon", "bcb", "poupança", "selic"):
            assert forbidden not in dumped, f"Leak '{forbidden}' in {fmt}: {dumped[:400]}"
        if fmt == "carrossel":
            assert res.json()["deliverable"]["payload"]["footer_tag"] == "EMPRESAS, AÇÕES & MERCADOS • EDUCAÇÃO"


def test_media_api_brief_id_scoping_roundtrip(client_and_db) -> None:
    client, _, _ = client_and_db
    b1 = client.post("/api/briefs", json={"topic": "Banco do Brasil", "use_deepseek": False}).json()["brief"]["id"]
    b2 = client.post("/api/briefs", json={"topic": "Itaú Unibanco", "use_deepseek": False}).json()["brief"]["id"]

    r1 = client.post(
        "/api/media",
        json={
            "label": "Logo BB",
            "url": "https://example.com/bb.png",
            "source": "web",
            "media_type": "logo",
            "brief_id": b1,
        },
    )
    assert r1.status_code == 200
    a1 = r1.json()["asset"]
    assert a1["brief_id"] == b1

    # PNG 1x1 upload bound to brief 2
    tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    r2 = client.post(
        "/api/media/upload",
        json={
            "filename": "itau_balanco.png",
            "data_url": tiny_png,
            "label": "Balanço Itaú",
            "media_type": "chart",
            "brief_id": b2,
        },
    )
    assert r2.status_code == 200
    a2 = r2.json()["asset"]
    assert a2["brief_id"] == b2

    scoped_b1 = client.get(f"/api/media?brief_id={b1}").json()["assets"]
    assert [a["id"] for a in scoped_b1] == [a1["id"]]

    reassigned = client.patch(f"/api/media/{a2['id']}", json={"brief_id": b1})
    assert reassigned.status_code == 200
    assert reassigned.json()["asset"]["brief_id"] == b1

    scoped_b1_after = client.get(f"/api/media?brief_id={b1}").json()["assets"]
    assert {a["id"] for a in scoped_b1_after} == {a1["id"], a2["id"]}


def test_sync_legacy_seeded_references_preserves_user_refs(tmp_path: Path) -> None:
    db_path = tmp_path / "legacy_refs.db"
    db = PipelineDatabase(db_path)

    with sqlite3.connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO editorial_references
            (title, format, theme_category, is_positive, editorial_notes, payload_json, source_deliverable_id, created_at)
            VALUES (?, 'carrossel', ?, 1, 'Legado seed', ?, NULL, '2026-11-16T00:00:00Z')
            """,
            (
                "Finclass Destaque — Card Emoldurado & Ritmo Direto",
                "mercado_empresas",
                json.dumps({"visual_style": "finclass_highlight", "slides": []}),
            ),
        )
        conn.execute(
            """
            INSERT INTO editorial_references
            (title, format, theme_category, is_positive, editorial_notes, payload_json, source_deliverable_id, created_at)
            VALUES (?, 'carrossel', ?, 1, 'Legado geral', ?, NULL, '2026-11-16T00:00:00Z')
            """,
            (
                "Thread Pura Breno & Matias — Narrativa Dinâmica Mista",
                "geral",
                json.dumps({"visual_style": "thread_minimal", "slides": []}),
            ),
        )
        conn.execute(
            """
            INSERT INTO editorial_references
            (title, format, theme_category, is_positive, editorial_notes, payload_json, source_deliverable_id, created_at)
            VALUES (?, 'carrossel', ?, 1, 'Minha ref', ?, 99, '2026-11-17T00:00:00Z')
            """,
            (
                "Minha Referência Custom",
                "empresas_e_mercados",
                json.dumps({"visual_style": "editorial_clean", "slides": []}),
            ),
        )
        conn.commit()

    updated = sync_legacy_seeded_references(db)
    assert updated >= 2

    refs = db.list_editorial_references()
    user_refs = [r for r in refs if r.get("source_deliverable_id") == 99]
    assert len(user_refs) == 1
    assert user_refs[0]["title"] == "Minha Referência Custom"

    seeded_cats = {r["theme_category"] for r in refs if r.get("source_deliverable_id") is None}
    assert seeded_cats <= {"empresas_e_mercados", "educacao_geral", "cambio_e_macro"}
    assert not any("musk" in r["title"].lower() or "nvidia" in r["title"].lower() for r in refs)

    # Idempotent default ensure should not re-add duplicates
    created = ensure_default_carousel_references(db)
    assert isinstance(created, int)
    assert len([r for r in db.list_editorial_references() if r.get("source_deliverable_id") is None]) == 3


def test_passo3_structured_carousel_patch_and_slide_bounds(client_and_db) -> None:
    client, _, _ = client_and_db
    bid = client.post("/api/briefs", json={"topic": "Banco do Brasil", "use_deepseek": False}).json()["brief"]["id"]
    client.post(f"/api/briefs/{bid}/approve", json={"angle": 1})
    deliv = client.post(
        "/api/deliverables",
        json={"brief_id": bid, "format": "carrossel", "use_deepseek": False, "visual_style": "finclass_highlight"},
    ).json()["deliverable"]
    did = deliv["id"]
    payload = deliv["payload"]
    slides = list(payload["slides"])
    assert 6 <= len(slides) <= 8

    # Customize structured fields + reorder + add a 7th middle slide
    extra_slide = {
        "index": 4,
        "archetype": "data_comparison",
        "kicker": "INDICADORES",
        "headline": "Margem, ROE e eficiência em números",
        "body_text": "Leitura comparativa com critérios objetivos.",
        "chart_items": [
            {"label": "ROE recorrente", "display_value": "21,2%", "value": 86, "accent": True},
            {"label": "Índice de eficiência", "display_value": "28,4%", "value": 42, "accent": False},
        ],
        "swipe_hook": "Compare",
    }
    slides[1]["archetype"] = "receipt_breakdown"
    slides[1]["receipt_rows"] = [
        {"label": "Receita Financeira", "value": "R$ 34 bi", "accent": False},
        {"label": "Lucro Líquido", "value": "R$ 9,5 bi", "accent": True},
    ]
    slides[2]["archetype"] = "step_by_step"
    slides[2]["steps"] = [
        {"number": "01", "title": "Carteira de Crédito", "detail": "Agronegócio e consignado."},
        {"number": "02", "title": "Inadimplência", "detail": "Acompanhamento acima de 90 dias."},
    ]
    slides[3]["archetype"] = "myth_vs_truth"
    slides[3]["myth_text"] = "Estatal nunca entrega retorno ao acionista."
    slides[3]["truth_text"] = "Governança e payout histórico definem o fluxo real."

    updated_slides = [slides[0], slides[2], slides[1], extra_slide, slides[3], slides[4], slides[5]]
    for idx, s in enumerate(updated_slides, start=1):
        s["index"] = idx

    res = client.patch(f"/api/deliverables/{did}", json={"payload": {**payload, "slides": updated_slides}})
    assert res.status_code == 200
    saved_slides = res.json()["deliverable"]["payload"]["slides"]
    assert len(saved_slides) == 7
    assert saved_slides[1]["steps"][0]["title"] == "Carteira de Crédito"
    assert saved_slides[2]["receipt_rows"][1]["value"] == "R$ 9,5 bi"
    assert saved_slides[3]["chart_items"][0]["display_value"] == "21,2%"
    assert saved_slides[4]["truth_text"].startswith("Governança")

    # Reject <6 slides and >8 slides
    r_too_few = client.patch(f"/api/deliverables/{did}", json={"payload": {**payload, "slides": updated_slides[:5]}})
    assert r_too_few.status_code == 422

    too_many = updated_slides + [dict(extra_slide, index=8), dict(extra_slide, index=9)]
    r_too_many = client.patch(f"/api/deliverables/{did}", json={"payload": {**payload, "slides": too_many}})
    assert r_too_many.status_code == 422


def test_frontend_and_config_editorial_guards() -> None:
    carousel_models = (ROOT / "config" / "carousel_models.json").read_text(encoding="utf-8")
    assert "`" not in carousel_models
    assert "->" not in carousel_models
    for bad in ("musk", "jensen", "nvidia", "elon"):
        assert bad not in carousel_models.lower()

    html_text = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    css_text = (ROOT / "web" / "styles.css").read_text(encoding="utf-8")
    js_text = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "web").glob("*.js")))

    assert 'id="hover-zoom-preview"' not in html_text
    assert 'id="zoom-lightbox-dialog"' in html_text
    assert 'id="media-guide-dialog"' in html_text
    assert 'position: sticky' in css_text
    assert '.guide-tabs' in css_text
    assert "bindHoverZoom" not in js_text and "hoverZoomCtrl" not in js_text
    assert "+ Adicionar lâmina" in js_text and "slide.chart_items" in js_text and "slide.receipt_rows" in js_text

    # No Musk / Jensen / Nvidia hardcoded strings in HTML or CSS, and only entity-matcher regexes allowed in JS
    for bad in ("musk", "jensen", "nvidia", "elon"):
        assert bad not in html_text.lower()
        assert bad not in css_text.lower()
    import re

    js_no_comments = re.sub(r"/\*[\s\S]*?\*/", "", js_text)
    non_matcher_js_lines = [
        line
        for line in js_no_comments.splitlines()
        if any(w in line.lower() for w in ("musk", "jensen", "nvidia", "elon"))
        and not line.strip().startswith("//")
        and "/\\b" not in line
    ]
    assert non_matcher_js_lines == [], f"Unexpected entity strings in web/app.js: {non_matcher_js_lines}"

    # Verify Remotion dark-contrast and raw-markup regressions stay fixed
    import json

    models_data = json.loads(carousel_models)
    for st in models_data.get("carousel_styles", []):
        note = st.get("reference_note", "")
        assert "==" not in note and "**" not in note and "*" not in note, f"Raw tokens in reference_note: {note}"

    assert "grid-template-columns: repeat(3, minmax(0, 1fr))" in css_text
    assert "myth_vs_truth" in js_text

    tsx_text = (ROOT / "remotion" / "src" / "compositions" / "CarouselSlideComposition.tsx").read_text(encoding="utf-8")
    assert 'slide.archetype === "closing_cta"' in tsx_text
    assert "<RichText text={slide.highlight_metric || slide.headline} strongColor={PALETTE.lime} />" in tsx_text
    assert "strongColor={isDarkTheme ? highlightBg : PALETTE.navy}" in tsx_text
    # Ensure no bare <RichText text={...} /> on headline or body_text without strongColor
    bare_rich = re.findall(r"<RichText\s+text=\{(?:slide\.headline|slide\.body_text)\}\s*/>", tsx_text)
    assert bare_rich == [], f"Unexpected bare RichText without strongColor: {bare_rich}"


def test_audit_fixes_and_prop_transparency():
    from PIL import Image

    js_text = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
    css_text = (ROOT / "web" / "styles.css").read_text(encoding="utf-8")
    html_text = (ROOT / "web" / "index.html").read_text(encoding="utf-8")

    # 1. Render button state synchronization across polling done / error / catch
    assert "function syncRenderButtonState(" in js_text
    assert 'btn.textContent = isRendering' in js_text
    assert '"Renderizar Novamente ($0 IA)"' in js_text
    assert '"Aprovar e Gerar Arquivos ($0 IA)"' in js_text
    poll_slice = js_text[js_text.index("function startRenderPolling"):js_text.index("function selectDeliverable")]
    assert poll_slice.count("syncRenderButtonState(") >= 3

    # 2. Keyboard focus retention on style cards, Auto card, slide actions, and lightbox boundaries
    assert "function syncStyleGridSelection(" in js_text
    assert 'querySelector(`[data-style-id="${CSS.escape(activeStyleId)}"]`)' in js_text
    assert 'document.activeElement?.closest("[data-style-id]")?.dataset?.styleId' in js_text
    assert 'if ($("btn-lightbox-prev").disabled)' in js_text or 'activeId === "btn-lightbox-prev" && prevBtn?.disabled' in js_text
    assert 'if ($("btn-lightbox-next").disabled)' in js_text or 'activeId === "btn-lightbox-next" && nextBtn?.disabled' in js_text

    # 3. Guide 4:5 proportional diagrams cover hero_backdrop, editorial_below, fit_auto, and auto without generic fallback
    diag_slice = js_text[js_text.index("function buildGuideDiagram45"):js_text.index("function switchGuideTab")]
    for key in ('"hero_backdrop"', '"editorial_below"', '"fit_auto"', '"auto"'):
        assert key in diag_slice, f"Missing Guide 4:5 diagram case: {key}"
    assert '"Bloco dinâmico"' not in js_text

    # 4. Hover zoom completely removed; dialogs open cleanly + guide tab focus ring inset
    assert "openHistoryDialog" in js_text and "openMediaBankDialog" in js_text
    assert "hideHoverPreview" not in js_text
    all_js_text = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "web").glob("*.js")))
    assert ".guide-tab-btn:focus-visible" in css_text and "outline-offset: -3px" in css_text
    assert "/static/app.js?v=" in html_text

    # 4b. Additional audit & UX polish guards
    assert "TRAILING_CONNECTORS_PT" in all_js_text
    assert "stepLightbox" in js_text
    assert "state.activeDeliverable.id !== deliverableId" in js_text
    assert ".media-subblock-actions" in css_text
    assert "minmax(min(360px, 100%), 1fr)" in css_text
    assert "--topbar-height" in css_text and "scroll-padding-top" in css_text
    assert "syncTopbarOffset" in js_text and "applyBrowserTopClearance" in js_text

    # Verify _trim_words never leaves dangling Portuguese connectors like 'e.'
    from src.script.writers import _trim_words

    assert _trim_words("Receita recorrente, margens operacionais e geração de caixa", 5) == "Receita recorrente, margens operacionais."
    assert _trim_words("Alocação de capital, dívida e retorno ao acionista", 5) == "Alocação de capital, dívida."

    # 5. Remotion dead prop components removed + dark cover shadow containment
    brand_shell = (ROOT / "remotion" / "src" / "components" / "BrandShell.tsx").read_text(encoding="utf-8")
    slide_comp = (ROOT / "remotion" / "src" / "compositions" / "CarouselSlideComposition.tsx").read_text(encoding="utf-8")
    assert "PropArtwork" not in brand_shell and "AnimatedCurvedArrow" not in brand_shell
    assert 'overflow: "hidden"' in slide_comp

    # 6. Prop PNG transparency check + assets/props <-> remotion/public/props byte parity
    assets_dir = ROOT / "assets" / "props"
    public_dir = ROOT / "remotion" / "public" / "props"
    asset_pngs = sorted(assets_dir.glob("*.png"))
    public_pngs = sorted(public_dir.glob("*.png"))
    assert len(asset_pngs) == 11
    assert [p.name for p in asset_pngs] == [p.name for p in public_pngs]

    for asset_path, public_path in zip(asset_pngs, public_pngs):
        assert asset_path.read_bytes() == public_path.read_bytes(), f"Desync between {asset_path} and {public_path}"
        with Image.open(asset_path) as img:
            rgba = img.convert("RGBA")
            w, h = rgba.size
            for cx, cy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
                assert rgba.getpixel((cx, cy))[3] == 0, f"Opaque corner in {asset_path.name} at {(cx, cy)}"
            raw = rgba.tobytes("raw", "RGBA")
            light_semi = sum(
                1
                for i in range(0, len(raw), 4)
                if 5 <= raw[i + 3] <= 180
                and min(raw[i], raw[i + 1], raw[i + 2]) > 160
                and max(raw[i], raw[i + 1], raw[i + 2]) - min(raw[i], raw[i + 1], raw[i + 2]) < 25
            )
            assert light_semi <= 400, f"Excessive light floor shadow pixels ({light_semi}) in {asset_path.name}"
            floor_dust = sum(
                1
                for y in range(int(h * 0.75), h)
                for x in range(w)
                if (lambda p: 0 < p[3] <= 55 and max(p[0], p[1], p[2]) <= 10)(rgba.getpixel((x, y)))
            )
            assert floor_dust == 0, f"Leftover floor dust ({floor_dust}px) in {asset_path.name}"

