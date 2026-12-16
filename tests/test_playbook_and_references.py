from __future__ import annotations

import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

import src.brand.playbook_store as playbook_store
import src.web.api as web_api
from src.data.bcb_client import BcbRates
from src.db.database import PipelineDatabase
from src.script.schemas import CarouselSlide, MediaImageItem, RadarPost, ReelsScene, SpokenSegment
from src.script.writers import _reconcile_deliverable_media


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
        fetched_at="2026-11-16T12:00:00+00:00",
    )


def test_idempotent_legacy_media_assets_migration(tmp_path: Path) -> None:
    db_path = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_path)
    conn.execute(
        """
        CREATE TABLE media_assets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            label TEXT NOT NULL,
            url TEXT NOT NULL UNIQUE,
            source TEXT NOT NULL DEFAULT 'upload',
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        "INSERT INTO media_assets (label, url, source, created_at) VALUES (?, ?, ?, ?)",
        ("Logo Antigo", "/media/old.png", "upload", "2026-11-01T00:00:00+00:00"),
    )
    conn.commit()
    conn.close()

    db = PipelineDatabase(db_path)
    assets = db.list_media_assets()
    assert len(assets) == 1
    assert assets[0]["label"] == "Logo Antigo"
    assert assets[0]["media_type"] == "photo"
    assert assets[0]["description"] is None


def test_playbook_prompt_reads_live_markdown_and_few_shot_refs(tmp_path: Path, monkeypatch) -> None:
    custom_playbook = tmp_path / "custom_playbook.md"
    custom_playbook.write_text(
        "## [global]\nREGRA CUSTOMIZADA GLOBAL: Zero clichês.\n\n## [carrossel]\nFLUXO CUSTOMIZADO CARROSSEL.\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(playbook_store, "PLAYBOOK_PATH", custom_playbook)

    prompt = playbook_store.build_writer_system_prompt(
        "carrossel",
        editorial_refs=[
            {
                "title": "Caso Nvidia & Governança",
                "theme_category": "empresas_e_mercados",
                "is_positive": True,
                "editorial_notes": "Equilíbrio entre capa forte e prints legíveis",
                "payload": {"slides": [{"index": 1, "archetype": "cover_hook"}]},
            },
            {
                "title": "Excesso de caixas",
                "theme_category": "empresas_e_mercados",
                "is_positive": False,
                "editorial_notes": "Evitar ícones 3D quando já há print real",
                "payload": {"slides": []},
            },
        ],
    )
    assert "REGRA CUSTOMIZADA GLOBAL" in prompt
    assert "FLUXO CUSTOMIZADO CARROSSEL" in prompt
    assert "EXEMPLO A SEGUIR" in prompt
    assert "ANTIPADRÃO (EVITAR)" in prompt
    assert "editorial_statement" in prompt


def test_schema_guardrail_and_media_type_reconciliation() -> None:
    slide = CarouselSlide(
        index=1,
        archetype="cover_hook",
        kicker="MERCADO",
        headline="Nvidia e liderança técnica",
        body_text="Por que **governança importa** para investidores.",
        prop_id="prop_tech_chip",
        media_images=[MediaImageItem(url="https://img.example/nvda.png", caption="Nvidia", media_type="logo")],
    )
    assert slide.prop_id is None

    radar = RadarPost(
        headline="Petróleo avança no pregão",
        hero_number="+4,2%",
        hero_label="Brent no dia",
        summary_lines=["Fretes marítimos reagem à oferta restrita."],
        prop_id="prop_oil_barrel",
        media_images=[MediaImageItem(url="/media/oil.png", media_type="chart")],
        instagram_caption="Nota factual.",
    )
    assert radar.prop_id is None

    scene = ReelsScene(
        index=1,
        tag="01 // GANCHO",
        headline="Impacto no setor",
        visual_component="MediaShowcase",
        prop_id="character_curious",
        media_images=[MediaImageItem(url="/media/tweet.png", media_type="screenshot")],
        spoken_segments=[SpokenSegment(display_text="Impacto direto.", spoken_text="Impacto direto.")],
    )
    assert scene.prop_id is None

    reconciled = _reconcile_deliverable_media(
        "carrossel",
        {
            "slides": [
                {
                    "index": 1,
                    "media_images": [{"url": "https://img.example/nvda.png", "caption": "Nvidia"}],
                    "prop_id": "prop_tech_chip",
                }
            ]
        },
        {
            "available_media_assets": [
                {"url": "https://img.example/nvda.png", "label": "Logo Nvidia", "media_type": "logo"}
            ]
        },
    )
    assert reconciled["slides"][0]["media_images"][0]["media_type"] == "logo"
    assert reconciled["slides"][0]["prop_id"] is None


def test_media_patch_references_crud_and_ai_context_injection(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(web_api, "fetch_recent_economic_headlines", lambda limit_per_feed=2: [])

    app = web_api.create_app(db_path=tmp_path / "refs_test.db")
    client = TestClient(app)

    # 1) Create brief + save & patch media metadata scoped to brief_id
    r_b = client.post(
        "/api/briefs",
        json={"topic": "Musk defende Jensen Huang na Nvidia", "use_deepseek": False, "force": True},
    )
    brief_id = r_b.json()["brief"]["id"]
    r_save = client.post(
        "/api/media",
        json={
            "label": "Tweet Musk",
            "url": "https://img.example/tweet.png",
            "source": "url",
            "media_type": "photo",
            "description": "Resposta pública sobre liderança",
            "brief_id": brief_id,
        },
    )
    assert r_save.status_code == 200
    asset = r_save.json()["asset"]
    assert asset["media_type"] == "photo"

    r_patch = client.patch(
        f"/api/media/{asset['id']}",
        json={"media_type": "screenshot", "description": "Print do X do Elon Musk apoiando petição"},
    )
    assert r_patch.status_code == 200
    patched = r_patch.json()["asset"]
    assert patched["media_type"] == "screenshot"
    assert patched["description"] == "Print do X do Elon Musk apoiando petição"

    # 2) Approve brief + draft deliverable, then save as editorial reference
    client.post(f"/api/briefs/{brief_id}/approve", json={"angle": 1})
    r_d = client.post(
        "/api/deliverables",
        json={"brief_id": brief_id, "format": "carrossel", "use_deepseek": False},
    )
    assert r_d.status_code == 200
    deliv = r_d.json()["deliverable"]

    r_ref = client.post(
        "/api/references",
        json={
            "deliverable_id": deliv["id"],
            "is_positive": True,
            "editorial_notes": "Ótima alternância entre lâmina limpa e print",
        },
    )
    assert r_ref.status_code == 200
    ref = r_ref.json()["reference"]
    assert ref["format"] == "carrossel"
    assert ref["theme_category"] == "empresas_e_mercados"
    assert ref["is_positive"] is True

    # 3) Verify new AI generation receives semantic media + few-shot reference via playbook_store
    captured: dict[str, str] = {}

    class _CapturingGeminiClient:
        def __init__(self, db=None):
            self.db = db

        def is_configured(self):
            return True

        def chat_json(self, system_prompt, user_prompt, schema_model, **kwargs):
            captured["system_prompt"] = system_prompt
            captured["user_prompt"] = user_prompt
            return schema_model.model_validate(deliv["payload"])

    monkeypatch.setattr(web_api, "GeminiClient", _CapturingGeminiClient)
    r_d2 = client.post(
        "/api/deliverables",
        json={"brief_id": brief_id, "format": "carrossel", "ai_provider": "gemini"},
    )
    assert r_d2.status_code == 200
    assert "Print do X do Elon Musk apoiando petição" in captured["user_prompt"]
    assert '"media_type": "screenshot"' in captured["user_prompt"]
    assert "Ótima alternância entre lâmina limpa e print" in captured["system_prompt"]

    # 4) List and delete reference
    r_refs = client.get("/api/references")
    assert len(r_refs.json()["references"]) == 1
    r_del = client.delete(f"/api/references/{ref['id']}")
    assert r_del.status_code == 200
    assert client.get("/api/references").json()["references"] == []
