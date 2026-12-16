from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from src.brand.seed_references import DEFAULT_REELS_REFERENCES
from src.editor import voice_engine
from src.script.mock_writers import _mock_reels
from src.script.phonetic_normalizer import normalize_spoken_text
from src.script.schemas import ReelsScript
from src.web.api import create_app


def _sample_brief() -> dict[str, Any]:
    return {
        "id": 1,
        "topic": "Vale a pena deixar R$ 10.000 na Poupança ou no CDB 100% CDI por 12 meses?",
        "proposal": {
            "core_thesis": "Comparando o retorno líquido com liquidez diária, o CDB 100% CDI supera a Poupança.",
            "implicit_technical_concepts": ["Liquidez diária D+0", "Alíquota regressiva de IR", "Cobertura FGC"],
            "recommended_formats": ["reels"],
            "angles": [
                {
                    "index": 1,
                    "title": "Comparativo direto",
                    "hook": "Quanto fica na mesa na Poupança hoje?",
                    "thesis_focus": "Rendimento líquido",
                    "recommended_primary_format": "reels",
                },
                {
                    "index": 2,
                    "title": "Liquidez",
                    "hook": "D+0 sem perder rentabilidade",
                    "thesis_focus": "Liquidez diária",
                    "recommended_primary_format": "reels",
                },
                {
                    "index": 3,
                    "title": "Juro real",
                    "hook": "Selic vs IPCA",
                    "thesis_focus": "Poder de compra",
                    "recommended_primary_format": "reels",
                },
            ],
        },
        "selected_angle": 1,
        "bcb_snapshot": {
            "selic_meta": 13.75,
            "cdi_annual": 13.65,
            "ipca_12m": 4.63,
            "poupanca_annual_equiv": 8.34,
            "real_rate_cdi": 8.62,
        },
        "math_snapshot": {
            "inputs": {"principal": 10000.0, "monthly": 0.0, "months": 12},
            "ir_rate_pct": 17.5,
            "cdb": {"gross_profit": 1365.0, "ir_paid": 238.88, "net_profit": 1126.12, "net_total": 11126.12},
            "poupanca": {"net_profit": 834.0, "net_total": 10834.0},
            "cdb_vs_poupanca_diff": 292.12,
        },
    }


def test_reels_script_supports_new_svg_components_and_legacy_payloads() -> None:
    import sqlite3
    import json
    from src.render.motion_qa import audit_and_autofix_reels_payload
    from src.render.remotion_runner import build_reels_remotion_props

    # Legacy payload with direction_mode aliases & ClosingCTA validates cleanly
    legacy = ReelsScript.model_validate(DEFAULT_REELS_REFERENCES[0]["payload"])
    assert legacy.reel_preset == "editorial_news"
    assert legacy.direction_mode == "editorial_news"
    assert legacy.caption_mode == "progressive_clean"
    assert legacy.scenes[-1].act_type == "ClosingCTA"

    # Legacy alias normalization
    script = _mock_reels(_sample_brief(), visual_style="editorial_fullbleed", direction_mode="kinetic_punch")
    assert script.reel_preset == "motion_explainer"
    assert script.direction_mode == "motion_explainer"
    assert script.visual_style == "editorial_fullbleed"
    acts = {sc.act_type for sc in script.scenes}
    assert {"KineticContrast", "BreakingDataChart", "DominoChain", "StressFracture", "TerminalRiskPanel", "ClosingCTA"}.issubset(acts)
    assert script.scenes[-1].act_type == "ClosingCTA"
    assert all(sc.prop_id is None for sc in script.scenes)

    # Editorial news preset preserves attached media (60%-75%) with FullBleedEditorial, EvidenceSpotlight, MultiImageGrid
    editorial_brief = {
        **_sample_brief(),
        "available_media_assets": [
            {"url": "/media/foto_b3.jpg", "label": "B3 Pregão", "media_type": "photo"},
            {"url": "/media/print_bcb.png", "label": "Comunicado BCB", "media_type": "screenshot"},
            {"url": "/media/retrato_analista.jpg", "label": "Analista Mercado", "media_type": "portrait"},
        ],
    }
    ed_script = _mock_reels(editorial_brief, direction_mode="explainer_editorial")
    ed_fixed, ed_qa = audit_and_autofix_reels_payload(ed_script.model_dump(), brief=editorial_brief)
    assert ed_script.reel_preset == "editorial_news"
    assert 8 <= len(ed_script.scenes) <= 11
    assert {"FullBleedEditorial", "EvidenceSpotlight", "MultiImageGrid"}.issubset({sc.act_type for sc in ed_script.scenes})
    assert 60 <= ed_qa["media_coverage_pct"] <= 75
    assert 3.5 <= ed_qa["max_scene_duration_s"] <= 6.5
    assert 4.0 <= ed_qa["closing_cta_duration_s"] <= 5.5
    assert ed_qa["slow_scene_count"] == 0
    assert len(ed_fixed["scenes"][0]["media_images"]) == 1

    # TerminalRiskPanel strips invented % not present in brief/speech
    fixed_panel, _ = audit_and_autofix_reels_payload(
        {
            "reel_preset": "motion_explainer",
            "scenes": [
                {
                    "index": 1,
                    "tag": "01",
                    "headline": "Risco operacional",
                    "act_type": "TerminalRiskPanel",
                    "act_payload": {
                        "panel_title": "RISCO",
                        "rows": [{"label": "Concentração", "status": "85%", "severity": "danger_rose"}],
                        "intensity_label": "95%",
                    },
                    "spoken_segments": [{"display_text": "A concentração aumenta a sensibilidade.", "spoken_text": "A concentração aumenta a sensibilidade."}],
                },
                {
                    "index": 2,
                    "tag": "02",
                    "headline": "O que você acha?",
                    "act_type": "ClosingCTA",
                    "spoken_segments": [{"display_text": "Segue a Renda Simples.", "spoken_text": "Segue a Renda Simples."}],
                },
            ],
        }
    )
    assert "%" not in fixed_panel["scenes"][0]["act_payload"]["rows"][0]["status"]
    assert "%" not in fixed_panel["scenes"][0]["act_payload"]["intensity_label"]

    # Remotion props builder serializes clean typed contract
    props = build_reels_remotion_props(ed_script.model_dump(), {"fps": 60}, "runtime/audio.mp3")
    assert props["reelPreset"] == "editorial_news"
    assert props["directionMode"] == "editorial_news"
    assert props["scenes"][-1]["act_type"] == "ClosingCTA"

    # Existing SQLite reels deliverables (if local DB exists) must still validate without crashing
    db_file = Path(__file__).resolve().parents[1] / "data" / "pipeline.db"
    if db_file.exists():
        conn = sqlite3.connect(db_file)
        rows = conn.execute("SELECT payload_json FROM deliverables WHERE format='reels'").fetchall()
        conn.close()
        for (pj,) in rows:
            parsed_db = ReelsScript.model_validate(json.loads(pj))
            assert parsed_db.reel_preset in ("editorial_news", "motion_explainer")


def test_phonetic_normalizer_multilingual_overrides_without_spaced_acronyms() -> None:
    text = "O CDB 100% CDI e o Tesouro IPCA+ com resgate D+0 e P/L do S&P 500 rendem 13,5% a.a."
    out = normalize_spoken_text(text, multilingual_native=True)
    assert "CDB" in out
    assert "cê dê bê" not in out
    assert "IPCA mais" in out
    assert "D mais zero" in out
    assert "P sobre L" in out
    assert "S and P quinhentos" in out
    assert "ao ano" in out


def test_voice_profile_roundtrip(tmp_path: Path, monkeypatch: Any) -> None:
    profile_file = tmp_path / "voice_profile.json"
    monkeypatch.setattr(voice_engine, "VOICE_PROFILE_PATH", profile_file)

    saved = voice_engine.save_voice_profile(
        {
            "provider": "gemini",
            "model": "gemini-3.8-flash-tts",
            "voice_id": "pt-br-podcaster-1",
            "voice_label": "Podcaster 1 (pt-BR)",
            "style": "Ritmo documental claro.",
        }
    )
    loaded = voice_engine.load_voice_profile()
    assert loaded == saved
    assert loaded["voice_id"] == "pt-br-podcaster-1"


def test_reels_voice_and_deliverable_api_endpoints(tmp_path: Path, monkeypatch: Any) -> None:
    from src.data.bcb_client import BcbRates

    profile_file = tmp_path / "voice_profile.json"
    monkeypatch.setattr(voice_engine, "VOICE_PROFILE_PATH", profile_file)
    monkeypatch.setattr(
        "src.web.api.fetch_live_rates",
        lambda: BcbRates(
            selic_meta=13.75,
            cdi_annual=13.65,
            ipca_month=0.38,
            ipca_12m=4.63,
            poupanca_month=0.67,
            poupanca_annual_equiv=8.34,
            real_rate_cdi=8.62,
            fetched_at="2026-12-14T12:00:00Z",
            reference_dates={"selic": "14/12/2026"},
        ),
    )
    monkeypatch.setattr(
        "src.web.api.list_curated_gemini_ptbr_voices",
        lambda force_refresh=False: {
            "ptbr_voices": [{"id": "pt-br-advisor-10", "display_name": "Authoritative Advisor 10", "gender": "male", "language_code": "pt-BR", "type": "prebuilt"}],
            "custom_voices": [],
            "classic_voices": [],
        },
    )

    app = create_app(db_path=tmp_path / "studio.db")
    client = TestClient(app)

    r_voices = client.get("/api/reels/voices")
    assert r_voices.status_code == 200
    body = r_voices.json()
    assert "profile" in body
    assert body["gemini"]["ptbr_voices"][0]["id"] == "pt-br-advisor-10"

    r_put = client.put(
        "/api/reels/voice-profile",
        json={
            "provider": "gemini",
            "model": "gemini-3.8-flash-tts",
            "voice_id": "pt-br-advisor-10",
            "voice_label": "Authoritative Advisor 10 (pt-BR)",
            "style": "Dicção editorial clara.",
        },
    )
    assert r_put.status_code == 200
    assert r_put.json()["profile"]["voice_id"] == "pt-br-advisor-10"

    r_brief = client.post(
        "/api/briefs",
        json={"topic": "Vale a pena deixar R$ 10.000 na Poupança ou no CDB 100% CDI por 12 meses?", "force": True},
    )
    assert r_brief.status_code == 200
    brief_id = r_brief.json()["brief"]["id"]
    assert client.post(f"/api/briefs/{brief_id}/approve", json={"angle": 1}).status_code == 200

    r_deliv = client.post(
        "/api/deliverables",
        json={
            "brief_id": brief_id,
            "format": "reels",
            "visual_style": "editorial_grifado",
            "direction_mode": "explainer_editorial",
        },
    )
    assert r_deliv.status_code == 200
    payload = r_deliv.json()["deliverable"]["payload"]
    assert payload["reel_preset"] == "editorial_news"
    assert payload["direction_mode"] == "editorial_news"
    assert payload["visual_style"] == "editorial_grifado"
    assert payload["scenes"][-1]["act_type"] == "ClosingCTA"
    assert 8 <= len(payload["scenes"]) <= 11

    r_motion = client.post(
        "/api/deliverables",
        json={
            "brief_id": brief_id,
            "format": "reels",
            "reel_preset": "motion_explainer",
        },
    )
    assert r_motion.status_code == 200
    assert r_motion.json()["deliverable"]["payload"]["reel_preset"] == "motion_explainer"


def test_reels_visual_guide_and_step2_examples_wired() -> None:
    root = Path(__file__).resolve().parents[1]
    html = (root / "web" / "index.html").read_text(encoding="utf-8")
    reels_js = (root / "web" / "reels_ui.js").read_text(encoding="utf-8")

    assert 'id="guide-tab-btn-reels"' in html
    assert 'id="guide-panel-reels"' in html
    assert "export function populateReelsGuidePanel" in reels_js
    assert "export function renderReelsStep2Options" in reels_js
    assert "export function renderReelsEditor" in reels_js
    assert "bindHoverZoom" not in reels_js
    assert "hoverZoomCtrl" not in reels_js
    for forbidden in ("musk", "jensen", "nvidia", "elon"):
        assert forbidden not in reels_js.lower()


def test_voice_sample_disk_cache_hits_on_second_call(tmp_path: Path, monkeypatch: Any) -> None:
    monkeypatch.setattr(voice_engine, "VOICE_SAMPLES_DIR", tmp_path / "voice_samples")
    monkeypatch.setattr(voice_engine, "VOICE_PROFILE_PATH", tmp_path / "voice_profile.json")
    calls = {"n": 0}

    def fake_synth(text: str, out_mp3: Path, **kwargs: Any) -> list[Any]:
        calls["n"] += 1
        out_mp3.write_bytes(b"ID3fake-mp3-data")
        return []

    monkeypatch.setattr(voice_engine, "synthesize_gemini_tts", fake_synth)

    p1, hit1 = voice_engine.get_or_create_voice_preview(
        "Teste de cache de voz.",
        provider="gemini",
        voice_id="pt-br-advisor-10",
    )
    p2, hit2 = voice_engine.get_or_create_voice_preview(
        "Teste de cache de voz.",
        provider="gemini",
        voice_id="pt-br-advisor-10",
    )
    assert hit1 is False
    assert hit2 is True
    assert p1 == p2
    assert calls["n"] == 1
    assert voice_engine.has_cached_voice_sample("gemini", "pt-br-advisor-10", sample_text="Teste de cache de voz.") is True


def test_elevenlabs_removed_from_api_and_voices_annotate_cache(tmp_path: Path, monkeypatch: Any) -> None:
    monkeypatch.setattr(voice_engine, "VOICE_SAMPLES_DIR", tmp_path / "voice_samples")
    monkeypatch.setattr(voice_engine, "VOICE_PROFILE_PATH", tmp_path / "voice_profile.json")
    monkeypatch.setattr(
        "src.web.api.list_curated_gemini_ptbr_voices",
        lambda force_refresh=False: {
            "ptbr_voices": [{"id": "pt-br-advisor-10", "display_name": "Authoritative Advisor 10", "gender": "male", "language_code": "pt-BR", "type": "prebuilt"}],
            "custom_voices": [],
            "classic_voices": [],
        },
    )
    app = create_app(db_path=tmp_path / "studio.db")
    client = TestClient(app)

    res = client.get("/api/reels/voices")
    assert res.status_code == 200
    body = res.json()
    assert "elevenlabs_configured" not in body
    assert "default_sample_text" in body
    assert body["gemini"]["ptbr_voices"][0]["has_sample"] is False

    bad = client.put(
        "/api/reels/voice-profile",
        json={"provider": "elevenlabs", "voice_id": "abc", "style": ""},
    )
    assert bad.status_code == 422


def test_api_monitor_classifies_429_and_fail_fast_voice_engine(tmp_path: Path, monkeypatch: Any) -> None:
    from src.web import api_monitor

    api_monitor.clear_api_alerts()
    info = api_monitor.classify_api_error(
        "gemini_tts",
        '{"error":{"message":"Rate limit exceeded for model gemini-3.8-flash-tts (limit: 10 requests per day). Please retry in 10h31m40s.","code":"too_many_requests"}}',
        http_status=429,
    )
    assert info["code"] == "rate_limit"
    assert info["http_status"] == 429
    assert info["retry_in"] == "10h31m40s"
    assert info["retry_human"] == "cerca de 10h31"
    assert info["title"] == "Limite diário da voz atingido por hoje"
    assert "429" not in info["summary"]
    assert "voz gratuita alternativa" in info["summary"]

    class _FakeResp:
        status_code = 429
        text = '{"error":{"message":"Rate limit exceeded. Please retry in 2h00m00s.","code":"too_many_requests"}}'

    monkeypatch.setattr(voice_engine, "_post_gemini_interaction_fast", lambda *a, **kw: _FakeResp())
    try:
        voice_engine.synthesize_gemini_tts("teste", tmp_path / "out.mp3", voice="pt-br-advisor-10", extract_timings=False)
        assert False, "Expected VoiceApiRateLimitError"
    except voice_engine.VoiceApiRateLimitError as exc:
        assert exc.http_status == 429
        assert exc.retry_in == "2h00m00s"

    app = create_app(db_path=tmp_path / "studio.db")
    client = TestClient(app)
    h1 = client.get("/api/system/health")
    assert h1.status_code == 200
    assert h1.json()["status"] == "rate_limited"
    assert len(h1.json()["active_alerts"]) >= 1

    h2 = client.post("/api/system/health/clear")
    assert h2.status_code == 200
    assert h2.json()["status"] == "ok"

    reels_js = (Path(__file__).resolve().parents[1] / "web" / "reels_ui.js").read_text(encoding="utf-8")
    assert "05-logo-principal-light-theme.png" not in reels_js
    assert "06-logo-principal-dark-theme.png" not in reels_js


def test_reels_ui_module_renders_editor_and_step2_with_strict_append_child() -> None:
    import subprocess

    script = r"""
class FakeNode {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attrs = {};
    this.dataset = {};
    this.className = "";
    this.textContent = "";
    this.listeners = {};
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(ev, fn) { this.listeners[ev] = fn; }
  appendChild(child) {
    if (!(child instanceof FakeNode)) {
      throw new TypeError("Argument 1 ('node') to Node.appendChild must be an instance of Node");
    }
    this.children.push(child);
    return child;
  }
  replaceChildren(...nodes) {
    this.children = [];
    for (const n of nodes) this.appendChild(n);
  }
  querySelectorAll() { return []; }
}

const editorHost = new FakeNode("div");
const step2Host = new FakeNode("div");
const guideHost = new FakeNode("div");

globalThis.document = {
  createElement: (tag) => new FakeNode(tag),
  createTextNode: (txt) => {
    const n = new FakeNode("#text");
    n.textContent = String(txt);
    return n;
  },
  getElementById: (id) => (id === "editor-container" ? editorHost : new FakeNode("div")),
};

const mod = await import("./web/reels_ui.js");
if (!Array.isArray(mod.REELS_PRESETS) || mod.REELS_PRESETS.map((p) => p.id).join(",") !== "editorial_news,motion_explainer") {
  throw new Error("Expected official REELS_PRESETS");
}
const step2State = { step2ReelsDirectionMode: "motion_graphics" };
mod.renderReelsStep2Options(step2Host, step2State, { openVoiceLab: () => {} });
if (step2State.step2ReelsDirectionMode !== "motion_explainer" || step2State.reelPreset !== "motion_explainer") {
  throw new Error("Expected normalized motion_explainer preset in step2State");
}
mod.populateReelsGuidePanel(guideHost);
const editorPayload = {
    topic: "CDB 100% CDI vs Poupança",
    direction_mode: "motion_graphics",
    caption_mode: "progressive_clean",
    bgm_track: "editorial_pulse",
    voice_pace: 1.0,
    scenes: [
      {
        index: 1,
        tag: "01 // GANCHO",
        headline: "Quanto rende o CDB",
        highlight_value: "11,26%",
        visual_component: "KineticBeat",
        transition: "contrast_flip",
        surface_theme: "dark",
        sfx: "whoosh",
        spoken_segments: [{ display_text: "O CDB rende mais.", spoken_text: "O CDB rende mais." }],
      },
    ],
    instagram_caption: "Educativo.",
};
mod.renderReelsEditor(
  editorPayload,
  {
    state: { activeDeliverable: { id: 1, cost_summary: { total_usd: 0.01 } } },
    buildAiItemAdjuster: () => ({ toggleBtn: new FakeNode("button"), wrapper: new FakeNode("div") }),
    saveWorkingPayload: async () => {},
    selectDeliverable: () => {},
    showStatus: () => {},
    openVoiceLab: () => {},
  },
);
if (editorPayload.reel_preset !== "motion_explainer" || editorPayload.direction_mode !== "motion_explainer") {
  throw new Error("Expected renderReelsEditor to normalize reel_preset and direction_mode");
}
if (editorHost.children.length < 3) throw new Error("Expected global card + scene card + caption card");
console.log("STRICT_DOM_OK");
"""
    root = Path(__file__).resolve().parents[1]
    res = subprocess.run(["node", "--input-type=module", "-e", script], cwd=root, capture_output=True, text=True, check=False)
    assert res.returncode == 0, f"STDOUT: {res.stdout}\nSTDERR: {res.stderr}"
    assert "STRICT_DOM_OK" in res.stdout
