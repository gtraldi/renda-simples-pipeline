from __future__ import annotations

import base64
from pathlib import Path

from fastapi.testclient import TestClient

import src.data.media_finder as media_finder
import src.web.api as web_api
from src.data.bcb_client import BcbRates
from src.data.news_radar import _is_relevant_finance_headline, _is_truncated_title


def _sample_rates() -> BcbRates:
    return BcbRates(
        selic_meta=13.75,
        cdi_annual=13.65,
        ipca_12m=4.60,
        ipca_month=0.38,
        poupanca_month=0.62,
        poupanca_annual_equiv=7.70,
        real_rate_cdi=8.65,
        reference_dates={
            "selic": "13/11/2026",
            "cdi": "13/11/2026",
            "ipca12m": "10/2026",
            "poupancaMes": "11/2026",
        },
        fetched_at="2026-11-13T12:00:00+00:00",
    )


def test_web_studio_flow_without_spending_deepseek(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(
        web_api,
        "fetch_recent_economic_headlines",
        lambda limit_per_feed=2: [{"source": "BCB", "title": "Selic mantida em 13,75%"}],
    )

    app = web_api.create_app(db_path=tmp_path / "studio_test.db")
    client = TestClient(app)

    # 1. Index + Meta + Radar
    r_home = client.get("/")
    assert r_home.status_code == 200
    assert "Renda Simples Studio" in r_home.text

    r_meta = client.get("/api/meta")
    assert r_meta.status_code == 200
    assert len(r_meta.json()["props"]) >= 7

    r_radar = client.get("/api/radar")
    assert r_radar.status_code == 200
    assert r_radar.json()["rates"]["selic_meta"] == 13.75

    # 2. Step 1: Create Brief from topic-only input (infers R$ 5.000 and 6 months)
    r_brief = client.post(
        "/api/briefs",
        json={"topic": "CDB 100% CDI vs Poupança com R$ 5 mil em 6 meses", "use_deepseek": False},
    )
    assert r_brief.status_code == 200
    brief = r_brief.json()["brief"]
    assert brief["status"] == "DRAFT"
    assert brief["principal_amount"] == 5000.0
    assert brief["months"] == 6
    assert len(brief["proposal"]["angles"]) == 3

    # 3. Step 2: Approve Brief + Generate Carousel Draft + Derive Radar Format
    r_app = client.post(
        f"/api/briefs/{brief['id']}/approve",
        json={"angle": 1, "notes": "Focar em liquidez"},
    )
    assert r_app.status_code == 200
    assert r_app.json()["brief"]["status"] == "APPROVED"

    r_car = client.post(
        "/api/deliverables",
        json={"brief_id": brief["id"], "format": "carrossel", "use_deepseek": False},
    )
    assert r_car.status_code == 200
    car = r_car.json()["deliverable"]
    assert car["format"] == "carrossel"

    r_rad = client.post(
        "/api/deliverables",
        json={"brief_id": brief["id"], "format": "radar", "use_deepseek": False},
    )
    assert r_rad.status_code == 200
    assert r_rad.json()["deliverable"]["format"] == "radar"

    # 4. Step 3: Manual edit ($0 cost) + validation guard (>25 words blocked)
    payload = car["payload"]
    payload["slides"][0]["headline"] = "Título editado manualmente na UI"
    r_patch_ok = client.patch(f"/api/deliverables/{car['id']}", json={"payload": payload})
    assert r_patch_ok.status_code == 200
    assert r_patch_ok.json()["deliverable"]["payload"]["slides"][0]["headline"] == "Título editado manualmente na UI"

    bad_payload = dict(payload)
    bad_payload["slides"] = [dict(s) for s in payload["slides"]]
    bad_payload["slides"][1]["body_text"] = " ".join(["palavra"] * 30)
    r_patch_err = client.patch(f"/api/deliverables/{car['id']}", json={"payload": bad_payload})
    assert r_patch_err.status_code == 422

    # 5. Calling AI edit-item while DeepSeek toggle is OFF must fail cleanly without hitting API
    r_ai_off = client.post(
        f"/api/deliverables/{car['id']}/edit-item",
        json={"index": 1, "instruction": "encurtar", "use_deepseek": False},
    )
    assert r_ai_off.status_code == 400

    # 6. History listing & delete
    r_hist = client.get("/api/briefs")
    assert r_hist.status_code == 200
    assert r_hist.json()["briefs"][0]["deliverables_count"] == 2

    r_del = client.delete(f"/api/briefs/{brief['id']}")
    assert r_del.status_code == 200
    assert r_del.json() == {"ok": True}
    assert client.get("/api/briefs").json()["briefs"] == []
    assert client.get(f"/api/briefs/{brief['id']}").status_code == 404


def test_news_radar_filters_truncated_and_offtopic_titles() -> None:
    assert _is_truncated_title("Mercado reduz projeções para inflação e crescimento da economia em 202")
    assert not _is_truncated_title("Selic mantida em 13,75% ao ano pelo Copom")
    assert not _is_relevant_finance_headline("Feriado 20 de novembro: veja o que é comemorado")
    assert not _is_relevant_finance_headline("Receita Federal apreende R$ 581 milhões em operação contra contrabando")
    assert not _is_relevant_finance_headline("Caixa começa a pagar parcela do Bolsa Família de novembro")
    assert _is_relevant_finance_headline("Boletim Focus reduz projeção de inflação (IPCA)")
    assert _is_relevant_finance_headline("Preço do barril de petróleo sobe com tensão geopolítica")


def test_broad_macro_topic_does_not_force_selic_or_cdb_simulation(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(web_api, "fetch_recent_economic_headlines", lambda limit_per_feed=2: [])

    app = web_api.create_app(db_path=tmp_path / "macro_test.db")
    client = TestClient(app)

    r_brief = client.post(
        "/api/briefs",
        json={"topic": "Dólar opera em alta e vai a R$ 5,72, com foco em prévia do PIB e fiscal", "use_deepseek": False},
    )
    assert r_brief.status_code == 200
    brief = r_brief.json()["brief"]
    assert brief["theme_category"] == "cambio_e_macro"
    assert brief["principal_amount"] == 10000.0  # Must NOT capture R$ 5,72 exchange rate as portfolio deposit
    assert "5.72" not in brief["proposal"]["core_thesis"]
    assert "Poupança" not in brief["proposal"]["core_thesis"]

    client.post(
        f"/api/briefs/{brief['id']}/approve",
        json={"angle": 1, "notes": "Vamos tentar trazer uma análise detalhada"},
    )
    r_car = client.post(
        "/api/deliverables",
        json={"brief_id": brief["id"], "format": "carrossel", "use_deepseek": False},
    )
    assert r_car.status_code == 200
    car = r_car.json()["deliverable"]
    assert car["payload"]["slides"][0]["headline"].startswith("Dólar opera em alta")
    assert "Vamos tentar" not in car["payload"]["slides"][0]["body_text"]
    assert "Poupança" not in car["payload"]["slides"][0]["headline"]


def test_dynamic_media_upload_suggestions_and_schema_attachment(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(web_api, "fetch_recent_economic_headlines", lambda limit_per_feed=2: [])
    monkeypatch.setattr(web_api, "MEDIA_DIR", tmp_path / "media")
    monkeypatch.setattr(
        media_finder,
        "_fetch_wikipedia_thumbnail",
        lambda q, lang="pt", timeout_s=4.5: {
            "url": f"https://example.org/{q.replace(' ', '_')}.jpg",
            "title": q,
            "caption": q,
            "source": "Wikipedia",
        },
    )

    entities = media_finder.extract_entity_queries(
        "Musk e nomes de peso defendem volta de Jensen Huang ao comando da Nvidia"
    )
    assert "Jensen Huang" in entities
    assert "Nvidia" in entities
    assert "Elon Musk" in entities

    app = web_api.create_app(db_path=tmp_path / "media_test.db")
    client = TestClient(app)

    tiny_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc```\x00\x00\x00\x05\x00\x01"
        b"\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    data_url = "data:image/png;base64," + base64.b64encode(tiny_png).decode("ascii")
    r_up = client.post("/api/media/upload", json={"filename": "nvidia.png", "data_url": data_url})
    assert r_up.status_code == 200
    media_url = r_up.json()["url"]
    assert media_url.startswith("/media/")

    r_brief = client.post(
        "/api/briefs",
        json={"topic": "Nvidia, Jensen Huang e Elon Musk no mercado de IA", "use_deepseek": False},
    )
    assert r_brief.status_code == 200
    brief_id = r_brief.json()["brief"]["id"]

    r_sug = client.get(f"/api/briefs/{brief_id}/media-suggestions")
    assert r_sug.status_code == 200
    assert len(r_sug.json()["items"]) >= 1

    client.post(f"/api/briefs/{brief_id}/approve", json={"angle": 1})
    r_car = client.post(
        "/api/deliverables",
        json={"brief_id": brief_id, "format": "carrossel", "use_deepseek": False},
    )
    assert r_car.status_code == 200
    car = r_car.json()["deliverable"]

    payload = car["payload"]
    payload["slides"][0]["prop_id"] = "prop_tech_chip"
    payload["slides"][0]["media_images"] = [{"url": media_url, "caption": "Nvidia"}]
    payload["slides"][0]["news_clipping"] = {
        "outlet": "G1 Economia",
        "headline": "Musk defende volta de Jensen Huang à Nvidia",
        "date_label": "16 nov 2026",
        "highlight_phrase": "Impacto no setor de semicondutores",
    }
    payload["slides"][0]["social_quote"] = {
        "author_name": "Elon Musk",
        "handle": "@elonmusk",
        "original_text": "Jensen Huang built an extraordinary company.",
        "translated_text": "Jensen Huang construiu uma empresa extraordinária.",
        "platform": "X",
    }

    r_patch = client.patch(f"/api/deliverables/{car['id']}", json={"payload": payload})
    assert r_patch.status_code == 200
    updated_slide = r_patch.json()["deliverable"]["payload"]["slides"][0]
    assert updated_slide["social_quote"]["translated_text"] == "Jensen Huang construiu uma empresa extraordinária."
    assert updated_slide["news_clipping"]["outlet"] == "G1 Economia"
    assert updated_slide["media_images"][0]["url"] == media_url

    # Refine endpoints block clearly when DeepSeek toggle is OFF and work cleanly when DeepSeek is mocked ON
    r_ref_brief_off = client.post(
        f"/api/briefs/{brief_id}/refine",
        json={"instruction": "Analisar relação xAI e Nvidia", "use_deepseek": False},
    )
    assert r_ref_brief_off.status_code == 400

    r_ref_deliv_off = client.post(
        f"/api/deliverables/{car['id']}/refine",
        json={"instruction": "Trazer cenário completo", "use_deepseek": False},
    )
    assert r_ref_deliv_off.status_code == 400

    monkeypatch.setattr(
        web_api,
        "refine_brief_proposal",
        lambda b, instr, deepseek: b["proposal"] and __import__(
            "src.script.schemas", fromlist=["BriefProposal"]
        ).BriefProposal.model_validate(
            {**b["proposal"], "core_thesis": f"Refinado: {instr}"}
        ),
    )
    r_ref_brief_on = client.post(
        f"/api/briefs/{brief_id}/refine",
        json={"instruction": "Focar em risco de governança", "use_deepseek": True},
    )
    assert r_ref_brief_on.status_code == 200
    assert r_ref_brief_on.json()["brief"]["proposal"]["core_thesis"] == "Refinado: Focar em risco de governança"

    monkeypatch.setattr(
        web_api,
        "refine_deliverable_with_ai",
        lambda brief, deliverable, instruction, deepseek: {
            **deliverable["payload"],
            "slides": [
                {**deliverable["payload"]["slides"][0], "headline": f"Ajustado: {instruction}"},
                *deliverable["payload"]["slides"][1:],
            ],
        },
    )
    r_ref_deliv_on = client.post(
        f"/api/deliverables/{car['id']}/refine",
        json={"instruction": "Explicar o porquê da defesa de Musk", "use_deepseek": True},
    )
    assert r_ref_deliv_on.status_code == 200
    assert r_ref_deliv_on.json()["deliverable"]["payload"]["slides"][0]["headline"] == "Ajustado: Explicar o porquê da defesa de Musk"

    # Gemini provider routes through GeminiClient without calling real API in test
    class _FakeGeminiClient:
        def __init__(self, db=None):
            self.db = db

        def is_configured(self):
            return True

        def chat_json(self, system_prompt, user_prompt, schema_model, **kwargs):
            from src.script.schemas import BriefAngle, BriefProposal

            return BriefProposal(
                core_thesis="Tese gerada via Gemini de testes.",
                implicit_technical_concepts=["Cadeia global", "Impacto em custos"],
                recommended_formats=["carrossel"],
                angles=[
                    BriefAngle(index=1, title="A1", hook="H1", thesis_focus="F1", recommended_primary_format="carrossel"),
                    BriefAngle(index=2, title="A2", hook="H2", thesis_focus="F2", recommended_primary_format="reels"),
                    BriefAngle(index=3, title="A3", hook="H3", thesis_focus="F3", recommended_primary_format="radar"),
                ],
            )

    monkeypatch.setattr(web_api, "GeminiClient", _FakeGeminiClient)
    r_gem = client.post(
        "/api/briefs",
        json={"topic": "Preço do barril de petróleo e fretes", "ai_provider": "gemini", "force": True},
    )
    assert r_gem.status_code == 200
    assert r_gem.json()["brief"]["proposal"]["core_thesis"] == "Tese gerada via Gemini de testes."


def test_media_bank_crud_and_per_slide_assignment(tmp_path: Path, monkeypatch) -> None:
    from src.db.database import PipelineDatabase

    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    db_file = tmp_path / "media_bank.db"
    app = web_api.create_app(db_path=db_file)
    db = PipelineDatabase(db_file)
    client = TestClient(app)

    # 1) UI no longer renders hardcoded topic-specific clipping/X-post forms
    js_res = client.get("/static/app.js")
    assert js_res.status_code == 200
    assert "Recorte de Manchete da Fonte" not in js_res.text
    assert "Post no X / Pronunciamento Traduzido" not in js_res.text
    assert "Banco de Imagens" in js_res.text

    # 2) Initial empty media bank
    r_list0 = client.get("/api/media")
    assert r_list0.status_code == 200
    assert r_list0.json()["assets"] == []

    # 3) Save uploaded image & external URL into Banco de Imagens
    tiny_png_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    r_up = client.post(
        "/api/media/upload",
        json={
            "filename": "slide1-chart.png",
            "label": "Gráfico Selic",
            "data_url": f"data:image/png;base64,{tiny_png_b64}",
        },
    )
    assert r_up.status_code == 200
    up_asset = r_up.json()["asset"]
    assert up_asset["label"] == "Gráfico Selic"
    assert up_asset["source"] == "upload"

    r_save_url = client.post(
        "/api/media",
        json={"label": "Logo Nvidia", "url": "https://example.com/nvda.png", "source": "url"},
    )
    assert r_save_url.status_code == 200
    url_asset = r_save_url.json()["asset"]
    assert url_asset["label"] == "Logo Nvidia"

    r_list = client.get("/api/media")
    assert len(r_list.json()["assets"]) == 2

    # 4) Assign different bank images separately to slide 1 and slide 2 of a carousel
    b_res = client.post(
        "/api/briefs",
        json={"topic": "Petróleo sobe e afeta combustíveis", "use_deepseek": False, "force": True},
    )
    brief_id = b_res.json()["brief"]["id"]
    client.post(f"/api/briefs/{brief_id}/approve", json={"angle": 1})
    d_res = client.post(
        "/api/deliverables",
        json={"brief_id": brief_id, "format": "carrossel", "use_deepseek": False},
    )
    deliv = d_res.json()["deliverable"]
    payload = deliv["payload"]
    payload["slides"][0]["media_images"] = [{"url": up_asset["url"], "caption": up_asset["label"]}]
    payload["slides"][1]["media_images"] = [{"url": url_asset["url"], "caption": url_asset["label"]}]

    p_res = client.patch(f"/api/deliverables/{deliv['id']}", json={"payload": payload})
    assert p_res.status_code == 200
    saved_slides = p_res.json()["deliverable"]["payload"]["slides"]
    assert saved_slides[0]["media_images"][0]["url"] == up_asset["url"]
    assert saved_slides[1]["media_images"][0]["url"] == url_asset["url"]

    # 5) Delete asset from Banco de Imagens
    r_del = client.delete(f"/api/media/{url_asset['id']}")
    assert r_del.status_code == 200
    remaining = client.get("/api/media").json()["assets"]
    assert [a["id"] for a in remaining] == [up_asset["id"]]
    assert db.list_media_assets()[0]["label"] == "Gráfico Selic"


def test_media_search_parses_natural_portuguese_multi_queries(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    parsed = media_finder.parse_media_queries(
        "Buscar logo Nvidia, Imagem de Elon Musk, e Imagem de Jensen Huang"
    )
    assert parsed == [("Nvidia", True), ("Elon Musk", False), ("Jensen Huang", False)]

    monkeypatch.setattr(
        media_finder,
        "_fetch_commons_thumbnail",
        lambda q, prefer_logo=False, timeout_s=4.5: {
            "url": f"https://commons.example/{q.lower().replace(' ', '_')}_{'logo' if prefer_logo else 'img'}.png",
            "title": f"Logo {q}" if prefer_logo else q,
            "caption": q,
            "source": "Wikimedia Commons",
        },
    )
    monkeypatch.setattr(
        media_finder,
        "_fetch_wikipedia_thumbnail",
        lambda q, lang="pt", timeout_s=4.5: {
            "url": f"https://wiki.example/{q.lower().replace(' ', '_')}.jpg",
            "title": q,
            "caption": q,
            "source": f"Wikipedia ({lang.upper()})",
        },
    )

    app = web_api.create_app(db_path=tmp_path / "search_test.db")
    client = TestClient(app)
    r = client.get(
        "/api/media/search",
        params={"q": "Buscar logo Nvidia, Imagem de Elon Musk, e Imagem de Jensen Huang"},
    )
    assert r.status_code == 200
    items = r.json()["items"]
    assert len(items) == 3
    assert items[0]["caption"] == "Nvidia"
    assert items[0]["source"] == "Wikimedia Commons"
    assert items[1]["caption"] == "Elon Musk"
    assert items[2]["caption"] == "Jensen Huang"


def test_editorial_archetypes_no_prop_picker_and_media_preservation(tmp_path: Path, monkeypatch) -> None:
    from src.script.writers import _reconcile_deliverable_media

    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    app = web_api.create_app(db_path=tmp_path / "editorial_test.db")
    client = TestClient(app)

    # Prop picker bar is removed from UI; AI decides 3D prop usage
    js_text = client.get("/static/app.js").text
    assert "Ilustração 3D da marca" not in js_text
    assert "buildPropPicker" not in js_text

    # Seed Banco de Imagens scoped to brief_id and verify mock general carousel leverages editorial archetypes + bank assets cleanly
    b_res = client.post(
        "/api/briefs",
        json={"topic": "Musk defende volta de Jensen Huang à Nvidia", "use_deepseek": False, "force": True},
    )
    brief_id = b_res.json()["brief"]["id"]
    client.post("/api/media", json={"label": "Jensen Huang", "url": "https://img.example/jensen.jpg", "source": "url", "brief_id": brief_id})
    client.post("/api/media", json={"label": "Logo Nvidia", "url": "https://img.example/nvda-logo.png", "source": "url", "brief_id": brief_id})
    client.post("/api/media", json={"label": "Tweet Musk", "url": "/media/tweet_musk.png", "source": "upload", "brief_id": brief_id})
    client.post(f"/api/briefs/{brief_id}/approve", json={"angle": 1})
    d_res = client.post(
        "/api/deliverables",
        json={"brief_id": brief_id, "format": "carrossel", "use_deepseek": False},
    )
    assert d_res.status_code == 200
    slides = d_res.json()["deliverable"]["payload"]["slides"]
    assert any(s["archetype"] in ("editorial_statement", "media_focus") for s in slides)
    assert slides[0]["prop_id"] is None
    assert len(slides[0]["media_images"]) >= 1

    # AI refinement reconciliation preserves existing media_images if LLM omits them and clears prop_id
    prev_payload = d_res.json()["deliverable"]["payload"]
    llm_dropped = {
        **prev_payload,
        "slides": [
            {**prev_payload["slides"][0], "media_images": [], "prop_id": "prop_tech_chip"},
            *prev_payload["slides"][1:],
        ],
    }
    reconciled = _reconcile_deliverable_media(
        "carrossel",
        llm_dropped,
        {"available_media_assets": []},
        prev_payload,
    )
    assert reconciled["slides"][0]["media_images"] == prev_payload["slides"][0]["media_images"]
    assert reconciled["slides"][0]["prop_id"] is None


def test_api_caches_live_rates_between_radar_and_brief_creation(tmp_path: Path, monkeypatch) -> None:
    calls = {"rates": 0, "news": 0}

    def _count_rates():
        calls["rates"] += 1
        return _sample_rates()

    def _count_news(limit_per_feed=2):
        calls["news"] += 1
        return [{"source": "BCB", "title": "Selic mantida em 13,75%"}]

    monkeypatch.setattr(web_api, "fetch_live_rates", _count_rates)
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(web_api, "fetch_recent_economic_headlines", _count_news)

    app = web_api.create_app(db_path=tmp_path / "cache_test.db")
    client = TestClient(app)

    assert client.get("/api/radar").status_code == 200
    assert calls == {"rates": 1, "news": 1}

    res_brief = client.post(
        "/api/briefs",
        json={"topic": "Impacto da Selic na renda fixa", "use_deepseek": False},
    )
    assert res_brief.status_code == 200
    assert calls == {"rates": 1, "news": 1}

    assert client.get("/api/radar?refresh=true").status_code == 200
    assert calls == {"rates": 2, "news": 2}


def test_news_radar_parses_valid_rss_skips_broken_xml_and_extracts_excerpt(monkeypatch) -> None:
    import src.data.news_radar as nr

    valid_rss = b"""<?xml version="1.0" encoding="UTF-8"?>
    <rss><channel>
      <item>
        <title>Copom mantem taxa Selic em 13,75% ao ano</title>
        <description>&lt;p&gt;Decisao unanime do banco central.&lt;/p&gt;</description>
        <pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate>
        <link>https://example.com/selic</link>
      </item>
      <item>
        <title>Previsao do tempo para o feriado no litoral</title>
        <description>Sol entre nuvens.</description>
        <link>https://example.com/clima</link>
      </item>
    </channel></rss>"""

    def _fake_get(url: str, **_kwargs):
        class _Resp:
            def raise_for_status(self) -> None:
                return None

            @property
            def content(self) -> bytes:
                if "g1.globo.com" in url:
                    return valid_rss
                return b"<broken><xml"

            @property
            def text(self) -> str:
                return (
                    "<p>Curto.</p>"
                    "<p>cdnConfig = {init: true}; window.foo = 12345678901234567890;</p>"
                    "<p>O Banco Central destacou que a inflacao de servicos segue pressionada neste trimestre.</p>"
                )

        return _Resp()

    monkeypatch.setattr(nr.requests, "get", _fake_get)
    headlines = nr.fetch_recent_economic_headlines(limit_per_feed=2)
    assert len(headlines) == 1
    assert "Selic" in headlines[0]["title"]
    assert headlines[0]["summary"] == "Decisao unanime do banco central."

    excerpt = nr.fetch_article_excerpt("https://example.com/selic")
    assert "Banco Central destacou" in excerpt
    assert "cdnConfig" not in excerpt


