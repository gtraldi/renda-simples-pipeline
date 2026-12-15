from __future__ import annotations

from pathlib import Path
from typing import Any

from pydantic import BaseModel

from src.data.media_finder import _is_concrete_visual_query, _is_relevant_web_candidate
from src.editor import voice_engine
from src.render.motion_qa import audit_and_autofix_reels_payload
from src.script.ai_orchestrator import OrchestratedAIClient
from src.script.schemas import ReelsScene, ReelsScript, SpokenSegment


PROJECT_ROOT = Path(__file__).resolve().parents[1]


class _DummyOut(BaseModel):
    ok: bool


class _StubClient:
    def __init__(self, configured: bool, should_fail: bool = False) -> None:
        self._configured = configured
        self._should_fail = should_fail
        self.calls: list[str] = []

    def is_configured(self) -> bool:
        return self._configured

    def chat_json(self, **kwargs: Any) -> _DummyOut:
        self.calls.append(str(kwargs.get("operation")))
        if self._should_fail:
            raise RuntimeError("HTTP 429 rate limit")
        return _DummyOut(ok=True)


def test_orchestra_prioritizes_deepseek_writer_and_gemini_brief_with_fallback(monkeypatch: Any) -> None:
    monkeypatch.setenv("PREFER_GEMINI_PRIMARY", "1")
    monkeypatch.setenv("PREFER_DEEPSEEK_WRITER", "1")
    gem = _StubClient(configured=True, should_fail=False)
    ds = _StubClient(configured=True, should_fail=False)
    orch = OrchestratedAIClient(gemini=gem, deepseek=ds)

    # Brief & QA stay on Gemini 3.8 Flash
    res_brief = orch.chat_json(system_prompt="sys", user_prompt="usr", schema_model=_DummyOut, operation="enrich_brief")
    assert res_brief.ok is True
    assert orch.last_provider_used == "gemini"
    assert gem.calls == ["enrich_brief"]

    # Creative script writing routes to DeepSeek first
    res_write = orch.chat_json(system_prompt="sys", user_prompt="usr", schema_model=_DummyOut, operation="write_reels")
    assert res_write.ok is True
    assert orch.last_provider_used == "deepseek"
    assert ds.calls == ["write_reels"]

    # When DeepSeek fails, Orchestra seamlessly falls back to Gemini
    ds_fail = _StubClient(configured=True, should_fail=True)
    gem_ok = _StubClient(configured=True, should_fail=False)
    orch2 = OrchestratedAIClient(gemini=gem_ok, deepseek=ds_fail)
    res2 = orch2.chat_json(system_prompt="sys", user_prompt="usr", schema_model=_DummyOut, operation="write_reels")
    assert res2.ok is True
    assert orch2.last_provider_used == "gemini"
    assert gem_ok.calls == ["write_reels"]


def test_motion_qa_autofixes_blank_scenes_and_checks_flexible_duration() -> None:
    raw_scenes = []
    for idx in range(1, 9):
        raw_scenes.append(
            {
                "index": idx,
                "tag": f"0{idx} // ETAPA",
                "headline": f"Ponto {idx} da análise",
                "visual_component": "CharacterInsight",
                "camera_move": "push_in",
                "spoken_segments": [
                    {
                        "display_text": "Quando a taxa básica sobe, o custo do capital muda para todas as empresas da bolsa.",
                        "spoken_text": "Quando a taxa básica sobe, o custo do capital muda para todas as empresas da bolsa.",
                    },
                    {
                        "display_text": "Isso altera imediatamente o valor presente dos lucros futuros.",
                        "spoken_text": "Isso altera imediatamente o valor presente dos lucros futuros.",
                    },
                ],
                "media_images": [],
            }
        )
    fixed, report = audit_and_autofix_reels_payload({"scenes": raw_scenes})
    assert report["duration_status"] == "ok"
    assert 40.0 <= report["estimated_duration_s"] <= 150.0
    assert all(len(sc.get("visual_beats") or []) >= 2 for sc in fixed["scenes"])
    # Camera moves must not stay identical 3 times in a row
    cams = [sc["camera_move"] for sc in fixed["scenes"]]
    assert not any(cams[i] == cams[i + 1] == cams[i + 2] for i in range(len(cams) - 2))


def test_sync_safe_audio_cache_reuses_on_visual_edit_and_invalidates_on_spoken_edit(
    tmp_path: Path,
    monkeypatch: Any,
) -> None:
    monkeypatch.setattr(voice_engine, "AUDIO_CACHE_DIR", tmp_path / "audio_cache")
    synth_calls = 0

    def _fake_edge(text: str, out_mp3: Path, voice: str | None = None, rate: str | None = None):
        nonlocal synth_calls
        synth_calls += 1
        out_mp3.parent.mkdir(parents=True, exist_ok=True)
        out_mp3.write_bytes(b"ID3" + b"\x00" * 2048)
        words = text.split()
        t = 0.0
        timings = []
        for w in words:
            timings.append(voice_engine.SpokenWordTiming(word=w, start_s=round(t, 3), end_s=round(t + 0.3, 3)))
            t += 0.32
        return timings

    monkeypatch.setattr(voice_engine, "synthesize_edge_tts", _fake_edge)
    monkeypatch.setattr(voice_engine, "get_audio_duration_seconds", lambda _p: 4.8)

    def _make_script(headline: str, display_first: str, spoken_first: str) -> ReelsScript:
        scenes = [
            ReelsScene(
                index=1,
                tag="01",
                headline=headline,
                visual_component="HeroThesisBoard",
                spoken_segments=[SpokenSegment(display_text=display_first, spoken_text=spoken_first)],
            )
        ] + [
            ReelsScene(
                index=i,
                tag=f"0{i}",
                headline=f"Cena {i}",
                visual_component="HeroThesisBoard",
                spoken_segments=[SpokenSegment(display_text="Texto fixo da cena.", spoken_text="Texto fixo da cena.")],
            )
            for i in range(2, 6)
        ]
        return ReelsScript(topic="Teste Cache", scenes=scenes, instagram_caption="Educativo.")

    s1 = _make_script("Título Original", "R$ 10 mil no CDB", "dez mil reais no CDB")
    _, al1 = voice_engine.generate_reels_audio_and_alignment(s1, tmp_path / "r1", provider="edge", voice_id="pt-BR-ThalitaMultilingualNeural")
    assert synth_calls == 1
    assert al1["audio_cache_hit"] is False
    assert len(al1["scenes"][0]["segments"]) == 1

    # Visual-only + display_text edit (spoken_text identical): MUST HIT cache AND recompute fresh display_words!
    s2 = _make_script("Título Novo Grifado", "R$ 10.000 no CDB", "dez mil reais no CDB")
    _, al2 = voice_engine.generate_reels_audio_and_alignment(s2, tmp_path / "r2", provider="edge", voice_id="pt-BR-ThalitaMultilingualNeural")
    assert synth_calls == 1
    assert al2["audio_cache_hit"] is True
    assert any(w["word"] == "10.000" for w in al2["display_words"])

    # Spoken text changed by 1 word: MUST MISS cache and re-synthesize so audio stays 100% synced!
    s3 = _make_script("Título Novo Grifado", "R$ 20.000 no CDB", "vinte mil reais no CDB")
    _, al3 = voice_engine.generate_reels_audio_and_alignment(s3, tmp_path / "r3", provider="edge", voice_id="pt-BR-ThalitaMultilingualNeural")
    assert synth_calls == 2
    assert al3["audio_cache_hit"] is False


def test_reels_visual_components_have_zero_monospace_and_no_blue_glow() -> None:
    motion_src = (PROJECT_ROOT / "remotion" / "src" / "components" / "ReelsMotionVisuals.tsx").read_text(encoding="utf-8")
    comp_src = (PROJECT_ROOT / "remotion" / "src" / "compositions" / "ReelsComposition.tsx").read_text(encoding="utf-8")

    # Zero FONT_MONO inside ReelsMotionVisuals.tsx
    assert "FONT_MONO" not in motion_src
    # Zero bluish radial glow from legacy DarkEditorialBackdrop
    assert "rgba(30, 58, 95" not in comp_src
    # Inside SceneVisualStage of ReelsComposition.tsx, zero FONT_MONO
    stage_start = comp_src.index("const SceneVisualStage:")
    stage_end = comp_src.index("const TRANSITION_FRAMES")
    assert "FONT_MONO" not in comp_src[stage_start:stage_end]


def test_motion_qa_routes_multi_image_and_upgrades_motion_graphics() -> None:
    payload = {
        "direction_mode": "motion_graphics",
        "scenes": [
            {
                "index": 1,
                "tag": "01 // APOIO",
                "headline": "Três executivos assinam o manifesto",
                "visual_component": "MediaShowcase",
                "media_images": [
                    {"url": "/media/a.jpg", "caption": "Pessoa Um"},
                    {"url": "/media/b.jpg", "caption": "Pessoa Dois"},
                    {"url": "/media/c.jpg", "caption": "Pessoa Tres"},
                ],
                "spoken_segments": [{"display_text": "Três grandes líderes entraram juntos.", "spoken_text": "Três grandes líderes entraram juntos."}],
            },
            {
                "index": 2,
                "tag": "02 // ECOSSISTEMA",
                "headline": "Como a rede de parceiros reage",
                "visual_component": "HeroThesisBoard",
                "media_images": [],
                "spoken_segments": [{"display_text": "Todo o ecossistema reage em cadeia.", "spoken_text": "Todo o ecossistema reage em cadeia."}],
            },
            {
                "index": 3,
                "tag": "03 // CONTRASTE",
                "headline": "Fábrica física versus capital intelectual",
                "visual_component": "RateMagnifier",
                "media_images": [],
                "visual_data": {"nominal_label": "Fábricas", "nominal_value": "Ativo físico", "real_label": "Liderança", "real_value": "Visão técnica"},
                "spoken_segments": [{"display_text": "O valor está no capital intelectual.", "spoken_text": "O valor está no capital intelectual."}],
            },
        ],
    }
    fixed, _ = audit_and_autofix_reels_payload(payload)
    assert fixed["scenes"][0]["visual_component"] == "MultiImageGrid"
    assert len(fixed["scenes"][0]["media_images"]) == 3
    assert fixed["scenes"][1]["visual_component"] != "HeroThesisBoard"
    assert fixed["scenes"][2]["visual_component"] == "AnimatedVersusDuel"


def test_media_finder_blocks_abstract_queries_and_junk_candidates() -> None:
    assert _is_concrete_visual_query("Gerenciamento de risco") is False
    assert _is_concrete_visual_query("How Does a Change in CEO Impact Stock Price") is False
    assert _is_concrete_visual_query("Banco Central do Brasil Brasilia") is True
    assert _is_concrete_visual_query("Jensen Huang keynote") is True

    assert _is_relevant_web_candidate(
        {"url": "https://upload.wikimedia.org/ISS_impact_risk.jpg", "title": "ISS impact risk", "caption": "ISS"},
        query="risco mercado",
        topic="Nvidia governança",
    ) is False
    assert _is_relevant_web_candidate(
        {"url": "https://upload.wikimedia.org/Jensen_Huang_2024.jpg", "title": "Jensen Huang keynote", "caption": "Jensen Huang"},
        query="Jensen Huang keynote",
        topic="Nvidia Jensen Huang",
    ) is True


def test_audio_cache_key_changes_when_voice_pace_changes() -> None:
    k1 = voice_engine._build_reels_audio_cache_key("gemini", "v1", "m1", "st", "", [[1, 0, "oi"]], pace=1.0)
    k2 = voice_engine._build_reels_audio_cache_key("gemini", "v1", "m1", "st", "", [[1, 0, "oi"]], pace=1.10)
    assert k1 != k2


def test_generative_motion_canvas_sanitizer_enforces_tokens_svg_safety_and_anti_collision() -> None:
    from src.render.motion_qa import sanitize_and_layout_motion_canvas, sanitize_svg_path_d
    from src.script.motion_director import direct_generative_reels_scenes

    assert sanitize_svg_path_d("M 10 10 L 90 90 Z") == "M 10 10 L 90 90 Z"
    assert sanitize_svg_path_d("<script>alert(1)</script>") is None

    # Overlapping nodes at (50, 50) + 3 lime_focus nodes violating 80/15/5 rule
    raw_canvas = {
        "metaphor": "Teste anti-colisão",
        "nodes": [
            {"id": "a", "kind": "card", "x": 50, "y": 50, "w": 40, "title": "A", "accent_role": "lime_focus"},
            {"id": "b", "kind": "card", "x": 50, "y": 50, "w": 40, "title": "B", "accent_role": "lime_focus"},
            {"id": "c", "kind": "metric", "x": 52, "y": 50, "w": 36, "title": "C", "accent_role": "lime_focus"},
        ],
        "connectors": [{"from_id": "a", "to_id": "b"}, {"from_id": "a", "to_id": "missing"}],
    }
    clean = sanitize_and_layout_motion_canvas(raw_canvas, {"media_images": []})
    # Max 2 lime_focus nodes enforced (80/15/5 brand rule)
    assert sum(1 for n in clean["nodes"] if n["accent_role"] == "lime_focus") <= 2
    # Invalid connector dropped
    assert len(clean["connectors"]) == 1
    # Repulsion pushed overlapping nodes apart
    n0, n1 = clean["nodes"][0], clean["nodes"][1]
    assert abs(n0["x"] - n1["x"]) > 4.0 or abs(n0["y"] - n1["y"]) > 4.0

    # Zero FONT_MONO inside GenerativeMotionStage.tsx
    gen_src = (PROJECT_ROOT / "remotion" / "src" / "components" / "GenerativeMotionStage.tsx").read_text(encoding="utf-8")
    assert "FONT_MONO" not in gen_src

    # Graceful no-op in mock mode
    payload = {"direction_mode": "motion_graphics", "scenes": [{"index": 1, "headline": "Teste"}]}
    assert direct_generative_reels_scenes(payload, {"topic": "Teste"}, llm_client=None, allow_ai=False) == payload


def test_orchestra_routes_refinements_and_slide_edits_to_deepseek(monkeypatch: Any) -> None:
    monkeypatch.setenv("PREFER_GEMINI_PRIMARY", "1")
    monkeypatch.setenv("PREFER_DEEPSEEK_WRITER", "1")
    gem = _StubClient(configured=True, should_fail=False)
    ds = _StubClient(configured=True, should_fail=False)
    orch = OrchestratedAIClient(gemini=gem, deepseek=ds)

    for op in ("refine_reels", "refine_carousel", "refine_radar", "edit_carousel_slide"):
        res = orch.chat_json(system_prompt="sys", user_prompt="usr", schema_model=_DummyOut, operation=op)
        assert res.ok is True
        assert orch.last_provider_used == "deepseek"
    assert ds.calls == ["refine_reels", "refine_carousel", "refine_radar", "edit_carousel_slide"]

    for op in ("brief_enricher", "brief_refine"):
        res = orch.chat_json(system_prompt="sys", user_prompt="usr", schema_model=_DummyOut, operation=op)
        assert res.ok is True
        assert orch.last_provider_used == "gemini"
    assert gem.calls == ["brief_enricher", "brief_refine"]


def test_d25_refinements_zero_crop_pace_phonetic_sync_and_layout_rotation() -> None:
    from src.render.motion_qa import sanitize_and_layout_motion_canvas
    from src.script.schemas import MediaImageItem

    # 1. Zoom out (< 1.0) allowed for zero-crop resizing & default voice_pace == 1.0
    img = MediaImageItem(url="/media/x.jpg", zoom=0.65)
    assert img.zoom == 0.65

    dummy_scenes = [
        ReelsScene(
            index=i,
            tag=f"0{i}",
            headline=f"Cena {i}",
            visual_component="HeroThesisBoard",
            spoken_segments=[SpokenSegment(display_text="A inteligência artificial muda o mercado.", spoken_text="A inteligência artificial muda o mercado.")],
        )
        for i in range(1, 6)
    ]
    script = ReelsScript(topic="Teste Pace", scenes=dummy_scenes, instagram_caption="Educativo.")
    assert script.voice_pace == 1.0

    # 2. Phonetic weighting gives longer duration to "inteligência" than "A"
    al = voice_engine.align_display_to_audio(script, spoken_timings=[], total_audio_duration_s=20.0)
    first_scene_words = [w for w in al["display_words"] if w["scene_index"] == 1]
    w_a = next(w for w in first_scene_words if w["word"] == "A")
    w_int = next(w for w in first_scene_words if w["word"] == "inteligência")
    assert (w_int["end_s"] - w_int["start_s"]) > (w_a["end_s"] - w_a["start_s"]) * 2.0

    # 3. 1-image MultiImageGrid screenshot auto-converts to GuidedEvidenceTour + consecutive GenerativeMotion layouts rotate
    payload = {
        "direction_mode": "explainer_editorial",
        "scenes": [
            {
                "index": 1,
                "tag": "01 // PRINT",
                "headline": "Documento oficial",
                "visual_component": "MultiImageGrid",
                "media_images": [{"url": "/media/print.jpg", "media_type": "screenshot", "aspect_ratio": 0.85}],
                "spoken_segments": [{"display_text": "Veja o print completo da carta.", "spoken_text": "Veja o print completo da carta."}],
            },
            {
                "index": 2,
                "tag": "02 // IMPACTO",
                "headline": "Primeiro mapa",
                "visual_component": "GenerativeMotion",
                "media_images": [],
                "spoken_segments": [{"display_text": "O executivo sustenta a tese.", "spoken_text": "O executivo sustenta a tese."}],
                "motion_canvas": {
                    "scene_layout": "connected_canvas",
                    "nodes": [
                        {"id": "n1", "kind": "card", "x": 30, "y": 50, "w": 36, "title": "Base", "trigger_word": "executivo"},
                        {"id": "n2", "kind": "metric", "x": 62, "y": 50, "w": 36, "title": "Peso", "value": "85%", "trigger_word": "tese"},
                    ],
                    "connectors": [{"from_id": "n1", "to_id": "n2", "label": "Gargalo"}],
                },
            },
            {
                "index": 3,
                "tag": "03 // ESCALA",
                "headline": "Segundo mapa",
                "visual_component": "GenerativeMotion",
                "media_images": [],
                "spoken_segments": [{"display_text": "Agora veja o contraste real.", "spoken_text": "Agora veja o contraste real."}],
                "motion_canvas": {
                    "scene_layout": "connected_canvas",
                    "nodes": [
                        {"id": "n1", "kind": "gauge", "x": 30, "y": 50, "w": 36, "title": "Apoio", "gauge_pct": 88, "trigger_word": "agora"},
                        {"id": "n2", "kind": "card", "x": 70, "y": 50, "w": 36, "title": "Mercado"},
                    ],
                    "connectors": [],
                },
            },
        ],
    }
    fixed, _ = audit_and_autofix_reels_payload(payload)
    assert fixed["scenes"][0]["visual_component"] == "GuidedEvidenceTour"
    # Node 0 trigger_word forced to None (instant frame-0 anchor), and short-gap connector label dropped
    mc2 = fixed["scenes"][1]["motion_canvas"]
    assert mc2["nodes"][0]["trigger_word"] is None
    assert mc2["connectors"][0]["label"] is None
    # Consecutive GenerativeMotion scenes must NOT repeat scene_layout
    mc3 = fixed["scenes"][2]["motion_canvas"]
    assert mc3["scene_layout"] != mc2["scene_layout"]
    assert mc3["scene_layout"] == "radial_gauge"
    # Direct sanitizer check on last-word trigger stripping
    sc_direct = {"spoken_segments": [{"spoken_text": "A decisão final gera paralisia."}], "media_images": []}
    san = sanitize_and_layout_motion_canvas(
        {
            "scene_layout": "connected_canvas",
            "nodes": [
                {"id": "a", "x": 25, "y": 50, "w": 32, "trigger_word": "decisão"},
                {"id": "b", "x": 75, "y": 50, "w": 32, "trigger_word": "paralisia"},
            ],
            "connectors": [],
        },
        sc_direct,
    )
    assert san["nodes"][0]["trigger_word"] is None
    assert san["nodes"][1]["trigger_word"] is None


def test_zero_mono_globally_pure_video_reels_and_transcribe_word_sync(tmp_path: Path) -> None:
    import json
    from src.web.media_scoping import list_export_files

    # 1. Global Zero FONT_MONO / JetBrains Mono across brand config & Remotion components
    brand_cfg = json.loads((PROJECT_ROOT / "config" / "brand.json").read_text(encoding="utf-8"))
    assert "JetBrains Mono" not in json.dumps(brand_cfg)
    for rel in (
        "remotion/src/theme/tokens.ts",
        "remotion/src/compositions/ReelsComposition.tsx",
        "remotion/src/components/BrandShell.tsx",
        "remotion/src/components/ReelsMotionVisuals.tsx",
        "remotion/src/components/GenerativeMotionStage.tsx",
        "remotion/src/components/reels/primitives/FluidCameraWorld.tsx",
        "remotion/src/compositions/CarouselSlideComposition.tsx",
        "remotion/src/components/DynamicVisuals.tsx",
    ):
        src = (PROJECT_ROOT / rel).read_text(encoding="utf-8")
        assert "FONT_MONO" not in src, f"FONT_MONO still found in {rel}"
        assert "JetBrainsMono" not in src, f"JetBrainsMono still found in {rel}"

    # 2. gemini-transcribe-1 word_info annotation parsing + SequenceMatcher exact word alignment
    fake_rest = {
        "steps": [
            {
                "content": [
                    {
                        "text": "O CDB rende mais",
                        "annotations": [
                            {"type": "word_info", "text": "O", "start_offset": "0.100s", "end_offset": "0.220s"},
                            {"type": "word_info", "text": "CDB", "start_offset": "0.220s", "end_offset": "0.680s"},
                            {"type": "word_info", "text": "rende", "start_offset": "0.700s", "end_offset": "1.050s"},
                            {"type": "word_info", "text": "mais", "start_offset": "1.050s", "end_offset": "1.400s"},
                        ],
                    }
                ]
            }
        ]
    }
    parsed = voice_engine._extract_word_info_annotations_from_rest(fake_rest)
    assert len(parsed) == 4
    assert parsed[1].word == "CDB" and parsed[1].start_s == 0.22 and parsed[1].end_s == 0.68

    scenes = [
        ReelsScene(
            index=i,
            tag=f"0{i}",
            headline=f"Cena {i}",
            visual_component="KineticBeat",
            spoken_segments=[SpokenSegment(display_text="O CDB rende mais", spoken_text="O CDB rende mais")],
        )
        for i in range(1, 6)
    ]
    script = ReelsScript(topic="CDB vs Poupança", scenes=scenes, instagram_caption="Educativo.")
    assert script.direction_mode == "adaptive_director"

    # 3. Exponential curve honesty & no invented 0%->100% timeline counter
    qa_payload = {
        "direction_mode": "adaptive_director",
        "scenes": [
            {
                "index": 1,
                "tag": "01",
                "headline": "Crescimento exponencial de juros compostos",
                "visual_component": "ProgressiveLineChart",
                "visual_data": {
                    "points": [
                        {"label": "Ano 1", "value": 100},
                        {"label": "Ano 2", "value": 200},
                        {"label": "Ano 3", "value": 300},
                        {"label": "Ano 4", "value": 400},
                    ]
                },
                "spoken_segments": [{"display_text": "Os juros compostos crescem de forma exponencial.", "spoken_text": "Os juros compostos crescem de forma exponencial."}],
            },
            {
                "index": 2,
                "tag": "02",
                "headline": "Cronograma de resgates",
                "visual_component": "TimelineCounter",
                "visual_data": {"start_value": 0, "end_value": 100, "suffix": "%"},
                "spoken_segments": [{"display_text": "Veja como funciona a liquidez diária.", "spoken_text": "Veja como funciona a liquidez diária."}],
            },
        ],
    }
    fixed, _ = audit_and_autofix_reels_payload(qa_payload)
    pts = [p["value"] for p in fixed["scenes"][0]["visual_data"]["points"]]
    assert (pts[2] - pts[1]) > (pts[1] - pts[0]) * 1.15
    assert (pts[3] - pts[2]) > (pts[2] - pts[1]) * 1.15
    assert fixed["scenes"][1]["visual_component"] == "MechanismFlow"

    # 4. Pure-video Reels export returns images: [] even if legacy scene_previews exist
    reels_dir = tmp_path / "exports" / "demo" / "reels"
    (reels_dir / "scene_previews").mkdir(parents=True)
    (reels_dir / "reel_final.mp4").write_bytes(b"mp4")
    (reels_dir / "scene_previews" / "scene_01_frame.png").write_bytes(b"png")
    listed = list_export_files(str(reels_dir), tmp_path / "exports")
    assert len(listed["videos"]) == 1
    assert listed["images"] == []


def test_legacy_claude_provider_normalizes_to_auto_without_422(tmp_path: Path, monkeypatch: Any) -> None:
    from fastapi.testclient import TestClient
    import src.web.api as web_api
    from src.data.bcb_client import BcbRates

    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    monkeypatch.setattr(
        web_api,
        "fetch_live_rates",
        lambda: BcbRates(
            selic_meta=13.75,
            cdi_annual=13.65,
            ipca_12m=4.60,
            ipca_month=0.38,
            poupanca_month=0.62,
            poupanca_annual_equiv=7.70,
            real_rate_cdi=8.65,
            reference_dates={"selic": "13/11/2026", "cdi": "13/11/2026", "ipca12m": "10/2026", "poupancaMes": "11/2026"},
            fetched_at="2026-11-13T12:00:00+00:00",
        ),
    )
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(web_api, "fetch_recent_economic_headlines", lambda limit_per_feed=2: [])

    client = TestClient(web_api.create_app(db_path=tmp_path / "phase1_test.db"))

    r_meta = client.get("/api/meta")
    assert r_meta.status_code == 200
    meta = r_meta.json()
    assert meta["claude_configured"] is False
    assert all(svc.get("id") != "claude" for svc in meta["system_health"]["services"])

    r1 = client.post(
        "/api/briefs",
        json={"topic": "Impacto da Selic no crédito imobiliário", "ai_provider": "claude", "force": True},
    )
    assert r1.status_code == 200

    r2 = client.post(
        "/api/briefs",
        json={"topic": "Reserva de emergência no CDB diário", "provider": "claude", "force": True},
    )
    assert r2.status_code == 200
