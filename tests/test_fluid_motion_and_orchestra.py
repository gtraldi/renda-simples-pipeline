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
    comp_src = (PROJECT_ROOT / "remotion" / "src" / "compositions" / "ReelsComposition.tsx").read_text(encoding="utf-8")
    reels_dir = PROJECT_ROOT / "remotion" / "src" / "components" / "reels"

    # Legacy monolithic files removed in Phase 3
    assert not (PROJECT_ROOT / "remotion" / "src" / "components" / "GenerativeMotionStage.tsx").exists()
    assert not (PROJECT_ROOT / "remotion" / "src" / "components" / "ReelsMotionVisuals.tsx").exists()

    # Zero FONT_MONO across all reels primitives and acts
    for tsx in reels_dir.rglob("*.tsx"):
        src = tsx.read_text(encoding="utf-8")
        assert "FONT_MONO" not in src, f"FONT_MONO found in {tsx}"
    # Zero bluish radial glow from legacy DarkEditorialBackdrop
    assert "rgba(30, 58, 95" not in comp_src
    assert "FONT_MONO" not in comp_src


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
            {
                "index": 4,
                "tag": "04 // FECHAMENTO",
                "headline": "O que pesa mais na sua análise?",
                "visual_component": "HeroThesisBoard",
                "media_images": [],
                "spoken_segments": [{"display_text": "Segue a Renda Simples para acompanhar.", "spoken_text": "Segue a Renda Simples para acompanhar."}],
            },
        ],
    }
    fixed, report = audit_and_autofix_reels_payload(payload)
    assert fixed["reel_preset"] == "motion_explainer"
    assert fixed["direction_mode"] == "motion_explainer"
    assert fixed["scenes"][0]["act_type"] == "MultiImageGrid"
    assert len(fixed["scenes"][0]["media_images"]) == 3
    assert fixed["scenes"][1]["act_type"] != fixed["scenes"][0]["act_type"]
    assert fixed["scenes"][2]["act_type"] == "BreakingDataChart"
    assert fixed["scenes"][3]["act_type"] == "ClosingCTA"
    assert report["has_closing_cta"] is True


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


def test_typed_motion_director_preserves_media_in_editorial_news() -> None:
    from src.script.motion_director import ReelsDirectionBatch, SceneActDirection, direct_reels_scenes

    payload = {
        "topic": "Teste Diretor",
        "reel_preset": "editorial_news",
        "scenes": [
            {
                "index": 1,
                "tag": "01 // FOTO",
                "headline": "Foto única preservada",
                "act_type": "FullBleedEditorial",
                "media_images": [{"url": "/media/photo.jpg", "media_type": "photo"}],
                "spoken_segments": [{"display_text": "Essa foto mostra o fato principal.", "spoken_text": "Essa foto mostra o fato principal."}],
            },
            {
                "index": 2,
                "tag": "02 // CONCEITO",
                "headline": "Causa e efeito no mercado",
                "act_type": "KineticContrast",
                "media_images": [],
                "spoken_segments": [{"display_text": "Um fator empurra toda a cadeia produtiva.", "spoken_text": "Um fator empurra toda a cadeia produtiva."}],
            },
            {
                "index": 3,
                "tag": "03 // FECHAMENTO",
                "headline": "O que você acha?",
                "act_type": "ClosingCTA",
                "media_images": [],
                "spoken_segments": [{"display_text": "Segue a Renda Simples.", "spoken_text": "Segue a Renda Simples."}],
            },
        ],
    }
    assert direct_reels_scenes(payload, {"topic": "Teste"}, llm_client=None, allow_ai=False) == payload

    class _DirectorStub:
        def chat_json(self, **_kwargs: Any) -> ReelsDirectionBatch:
            # Deliberately try to overwrite scene 1 (with media) and scene 3 (ClosingCTA), plus valid scene 2
            return ReelsDirectionBatch(
                scenes=[
                    SceneActDirection(index=1, act_type="DominoChain", action_word="foto", sfx_cue="pop", act_payload={"blocks": ["A", "B"]}),
                    SceneActDirection(index=2, act_type="DominoChain", action_word="cadeia", sfx_cue="pop", act_payload={"blocks": ["Gatilho", "Custo", "Preço"], "impact_label": "Pressão"}),
                    SceneActDirection(index=3, act_type="DominoChain", action_word="Renda", sfx_cue="pop", act_payload={"blocks": ["X", "Y"]}),
                ]
            )

    directed = direct_reels_scenes(payload, {"id": 1, "topic": "Teste"}, llm_client=_DirectorStub(), allow_ai=True)
    # Scene 1 (single photo) and Scene 3 (ClosingCTA) must NEVER be overwritten
    assert directed["scenes"][0]["act_type"] == "FullBleedEditorial"
    assert directed["scenes"][1]["act_type"] == "DominoChain"
    # "cadeia" is in last 2 words ("cadeia produtiva"), so sanitize_action_word moves it earlier
    assert directed["scenes"][1]["action_word"] not in ("cadeia", "produtiva")
    assert directed["scenes"][2]["act_type"] == "ClosingCTA"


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
    from src.script.schemas import MediaImageItem

    # 1. Zoom out (< 1.0) allowed for zero-crop resizing & default voice_pace == 1.0
    img = MediaImageItem(url="/media/x.jpg", zoom=0.65)
    assert img.zoom == 0.65

    dummy_scenes = [
        ReelsScene(
            index=i,
            tag=f"0{i}",
            headline=f"Cena {i}",
            act_type="ClosingCTA" if i == 5 else "KineticContrast",
            action_word="inteligência" if i == 1 else None,
            spoken_segments=[SpokenSegment(display_text="A inteligência artificial muda o mercado.", spoken_text="A inteligência artificial muda o mercado.")],
        )
        for i in range(1, 6)
    ]
    script = ReelsScript(topic="Teste Pace", scenes=dummy_scenes, instagram_caption="Educativo.")
    assert script.voice_pace == 1.0

    # 2. Phonetic weighting gives longer duration to "inteligência" than "A" & action_frame fallback at 45%
    al = voice_engine.align_display_to_audio(script, spoken_timings=[], total_audio_duration_s=20.0)
    first_scene_words = [w for w in al["display_words"] if w["scene_index"] == 1]
    w_a = next(w for w in first_scene_words if w["word"] == "A")
    w_int = next(w for w in first_scene_words if w["word"] == "inteligência")
    assert (w_int["end_s"] - w_int["start_s"]) > (w_a["end_s"] - w_a["start_s"]) * 2.0
    sc2_timing = al["scenes"][1]
    dur2 = sc2_timing["end_frame"] - sc2_timing["start_frame"]
    assert sc2_timing["action_frame"] == int(round(dur2 * 0.45))

    # 3. 1-image MultiImageGrid screenshot auto-converts to EvidenceSpotlight + consecutive acts never repeat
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
                "spoken_segments": [{"display_text": "O executivo sustenta a tese de longo prazo.", "spoken_text": "O executivo sustenta a tese de longo prazo."}],
                "motion_canvas": {
                    "scene_layout": "connected_canvas",
                    "nodes": [{"id": "n1", "kind": "card", "x": 30, "y": 50, "w": 36, "title": "Base"}],
                },
            },
            {
                "index": 3,
                "tag": "03 // ESCALA",
                "headline": "Segundo mapa",
                "visual_component": "DominoChain",
                "media_images": [],
                "spoken_segments": [{"display_text": "Agora veja o contraste real sem inventar números.", "spoken_text": "Agora veja o contraste real sem inventar números."}],
            },
            {
                "index": 4,
                "tag": "04 // FECHAMENTO",
                "headline": "Comente abaixo",
                "act_type": "ClosingCTA",
                "media_images": [],
                "spoken_segments": [{"display_text": "Segue a Renda Simples.", "spoken_text": "Segue a Renda Simples."}],
            },
        ],
    }
    fixed, report = audit_and_autofix_reels_payload(payload)
    assert fixed["reel_preset"] == "editorial_news"
    assert fixed["scenes"][0]["act_type"] == "EvidenceSpotlight"
    assert "motion_canvas" not in fixed["scenes"][1]
    assert fixed["scenes"][1]["act_type"] != fixed["scenes"][2]["act_type"]
    assert fixed["scenes"][3]["act_type"] == "ClosingCTA"
    assert report["has_closing_cta"] is True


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
        "remotion/src/components/reels/primitives/FluidCameraWorld.tsx",
        "remotion/src/components/reels/primitives/CameraKenBurns.tsx",
        "remotion/src/components/reels/primitives/AnimatedStamp.tsx",
        "remotion/src/components/reels/primitives/HighlighterStrike.tsx",
        "remotion/src/components/reels/primitives/EditorialTicker.tsx",
        "remotion/src/components/reels/acts/index.tsx",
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
    assert script.reel_preset == "motion_explainer"
    assert script.direction_mode == "motion_explainer"

    # 3. Exponential curve honesty & no invented 0%->100% timeline counter
    qa_payload = {
        "direction_mode": "motion_explainer",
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
            {
                "index": 3,
                "tag": "03",
                "headline": "Painel de risco",
                "act_type": "TerminalRiskPanel",
                "act_payload": {
                    "panel_title": "RISCO",
                    "rows": [{"label": "Volatilidade", "status": "85%", "severity": "danger_rose"}],
                    "intensity_label": "90%",
                },
                "spoken_segments": [{"display_text": "A volatilidade afeta o preço no curto prazo.", "spoken_text": "A volatilidade afeta o preço no curto prazo."}],
            },
        ],
    }
    fixed, _ = audit_and_autofix_reels_payload(qa_payload)
    pts = [p["value"] for p in fixed["scenes"][0]["visual_data"]["points"]]
    assert (pts[2] - pts[1]) > (pts[1] - pts[0]) * 1.15
    assert (pts[3] - pts[2]) > (pts[2] - pts[1]) * 1.15
    # Invented % in TerminalRiskPanel replaced by qualitative scale & last scene forced to ClosingCTA
    assert fixed["scenes"][2]["act_type"] == "ClosingCTA"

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


def test_phase3b_layout_variants_screenshot_routing_and_brief_scoping(tmp_path: Path) -> None:
    from PIL import Image, ImageDraw
    from src.data.media_inspector import inspect_media_file, is_evidence_media_item
    from src.script.mock_writers import _mock_reels
    from src.web.media_scoping import filter_media_assets_for_brief

    # 1. layout_variant deterministic defaults & coercion
    sc_chart_line = ReelsScene(
        index=1,
        tag="01",
        headline="Curva",
        act_type="BreakingDataChart",
        act_payload={"chart_kind": "line", "points": [{"label": "A", "value": 10}, {"label": "B", "value": 20}]},
        spoken_segments=[SpokenSegment(display_text="A curva acelera no prazo.", spoken_text="A curva acelera no prazo.")],
    )
    assert sc_chart_line.act_payload.layout_variant == "divergence_curve"  # type: ignore[union-attr]

    sc_chart_versus = ReelsScene(
        index=2,
        tag="02",
        headline="Duelo",
        act_type="BreakingDataChart",
        act_payload={"chart_kind": "versus", "layout_variant": "invalid_variant"},
        spoken_segments=[SpokenSegment(display_text="Veja a diferença direta.", spoken_text="Veja a diferença direta.")],
    )
    assert sc_chart_versus.act_payload.layout_variant == "split_duel"  # type: ignore[union-attr]

    # 2. Pillow text-screenshot heuristic (without keyword) & hard lock: screenshots NEVER enter FullBleedEditorial
    ss_path = tmp_path / "imagem_generica.png"
    img = Image.new("RGB", (800, 500), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    for y in range(60, 420, 36):
        for x in range(60, 700, 18):
            draw.rectangle([x, y, x + 8, y + 16], fill=(15, 23, 42))
    img.save(ss_path, format="PNG")
    meta = inspect_media_file(ss_path, label="Anexo")
    assert meta["media_type"] == "screenshot"
    assert is_evidence_media_item({"url": "/media/x.png", "media_type": "portrait", "caption": "Print matéria"}) is True

    ss_scene = ReelsScene(
        index=1,
        tag="01",
        headline="Print bloqueado em full bleed",
        act_type="FullBleedEditorial",
        media_images=[{"url": "/media/tweet.png", "media_type": "screenshot"}],
        spoken_segments=[SpokenSegment(display_text="Veja o texto do comunicado.", spoken_text="Veja o texto do comunicado.")],
    )
    assert ss_scene.act_type == "EvidenceSpotlight"

    # Two consecutive screenshot scenes stay EvidenceSpotlight (rotating focus_region) & never become FullBleedEditorial
    qa_payload = {
        "reel_preset": "editorial_news",
        "scenes": [
            {
                "index": 1,
                "tag": "01",
                "headline": "Print 1",
                "act_type": "FullBleedEditorial",
                "media_images": [{"url": "/media/p1.png", "media_type": "screenshot"}],
                "spoken_segments": [{"display_text": "Primeiro print na tela.", "spoken_text": "Primeiro print na tela."}],
            },
            {
                "index": 2,
                "tag": "02",
                "headline": "Print 2",
                "act_type": "FullBleedEditorial",
                "media_images": [{"url": "/media/p2.png", "media_type": "screenshot"}],
                "spoken_segments": [{"display_text": "Segundo print na tela.", "spoken_text": "Segundo print na tela."}],
            },
            {
                "index": 3,
                "tag": "03",
                "headline": "Fratura 1",
                "act_type": "StressFracture",
                "surface_theme": "dark",
                "act_payload": {"layout_variant": "pillar_crack", "load_label": "A", "pillar_label": "B", "fracture_risk": "C"},
                "spoken_segments": [{"display_text": "Pressão estrutural no modelo.", "spoken_text": "Pressão estrutural no modelo."}],
            },
            {
                "index": 4,
                "tag": "04",
                "headline": "Dominó 1",
                "act_type": "DominoChain",
                "surface_theme": "dark",
                "act_payload": {"layout_variant": "tilting_row", "blocks": ["A", "B", "C"]},
                "spoken_segments": [{"display_text": "Efeito em cadeia imediato.", "spoken_text": "Efeito em cadeia imediato."}],
            },
            {
                "index": 5,
                "tag": "05",
                "headline": "Fratura 2",
                "act_type": "StressFracture",
                "surface_theme": "dark",
                "act_payload": {"layout_variant": "pillar_crack", "load_label": "X", "pillar_label": "Y", "fracture_risk": "Z"},
                "spoken_segments": [{"display_text": "Outro ponto de ruptura.", "spoken_text": "Outro ponto de ruptura."}],
            },
            {
                "index": 6,
                "tag": "06",
                "headline": "Comente",
                "act_type": "ClosingCTA",
                "spoken_segments": [{"display_text": "Segue a Renda Simples.", "spoken_text": "Segue a Renda Simples."}],
            },
        ],
    }
    fixed, _ = audit_and_autofix_reels_payload(qa_payload)
    assert fixed["scenes"][0]["act_type"] == "EvidenceSpotlight"
    assert fixed["scenes"][1]["act_type"] == "EvidenceSpotlight"
    assert fixed["scenes"][1]["act_payload"]["focus_region"] != fixed["scenes"][0]["act_payload"]["focus_region"]
    assert fixed["scenes"][2]["act_payload"]["layout_variant"] == "pillar_crack"
    assert fixed["scenes"][4]["act_payload"]["layout_variant"] == "scale_tilt"
    surfs = [sc.get("surface_theme", "dark") for sc in fixed["scenes"][:-1]]
    assert all(surfs[i] != surfs[i + 1] for i in range(len(surfs) - 1))

    # 3. _mock_reels with motion_explainer has zero repeated layout_variant per act_type
    poup_brief = {
        "id": 2,
        "topic": "Manutenção da taxa Selic em 13,75% ao ano: Poupança ou CDB 100% CDI?",
        "proposal": {
            "core_thesis": "CDB 100% CDI supera a Poupança com liquidez diária.",
            "implicit_technical_concepts": ["CDI", "IR regressivo", "FGC"],
            "recommended_formats": ["reels"],
            "angles": [{"index": 1, "title": "Comparativo", "hook": "Gancho", "thesis_focus": "Rendimento", "recommended_primary_format": "reels"}],
        },
        "selected_angle": 1,
        "bcb_snapshot": {"selic_meta": 13.75, "cdi_annual": 13.65, "ipca_12m": 4.63, "poupanca_annual_equiv": 8.34, "real_rate_cdi": 8.62, "reference_dates": {}},
        "math_snapshot": {
            "inputs": {"principal": 10000.0, "monthly": 0.0, "months": 12},
            "ir_rate_pct": 17.5,
            "inflation_baseline_total": 10463.0,
            "cdb": {"gross_profit": 1365.0, "ir_paid": 238.88, "net_profit": 1126.12, "net_total": 11126.12},
            "lci": {"net_total": 11228.5, "net_profit": 1228.5},
            "poupanca": {"net_profit": 834.0, "net_total": 10834.0},
            "cdb_vs_poupanca_diff": 292.12,
        },
    }
    mock_me = _mock_reels(poup_brief, reel_preset="motion_explainer").model_dump()
    seen_vars: dict[str, set[str]] = {}
    for sc in mock_me["scenes"]:
        ap = sc.get("act_payload") or {}
        if "layout_variant" in ap:
            s = seen_vars.setdefault(sc["act_type"], set())
            assert ap["layout_variant"] not in s, f"Duplicate variant {ap['layout_variant']} for {sc['act_type']}"
            s.add(ap["layout_variant"])

    # 4. Brief isolation blocks Nvidia/generic unscoped assets from Poupança brief
    scoped = filter_media_assets_for_brief(
        [
            {"id": 1, "brief_id": 8, "label": "Jensen Huang Nvidia", "url": "/media/jensen.jpg", "media_type": "photo"},
            {"id": 2, "brief_id": None, "label": "Screenshot 2026-11-16 taxa risco", "url": "/media/ss_nvidia.png", "media_type": "screenshot"},
        ],
        poup_brief,
    )
    assert scoped == []


def test_phase3c_caption_hygiene_and_clean_label_boundaries() -> None:
    from src.render.motion_qa import clean_short_label, sanitize_media_caption
    from src.script.mock_writers import _trim_words

    # 1. Filename / slug / placeholder captions are stripped
    for junk in ("jensen_huang_test", "NVIDIA-CHART", "jensen-huang-nvidia", "foto_01.jpg", "Item 1", "Screenshot 2026-11-16"):
        assert sanitize_media_caption(junk) is None, f"Expected None for {junk}"
    assert sanitize_media_caption("Jensen Huang") == "Jensen Huang"
    assert sanitize_media_caption("Comunicado BCB") == "Comunicado BCB"

    # 2. Clean label truncation never leaves unclosed parentheses or dangling connectors
    cleaned = clean_short_label("risco de pessoa-chave (key man risk)", max_words=4)
    assert "(" not in cleaned and ")" not in cleaned
    assert cleaned == "risco de pessoa-chave"
    assert clean_short_label("risco de pessoa-chave (key", max_words=4) == "risco de pessoa-chave"
    assert _trim_words("dependência de roadmap de hardware", 4) == "dependência de roadmap."

    # 3. motion_qa strips junk media captions and unclosed parens in act payloads
    payload = {
        "reel_preset": "editorial_news",
        "scenes": [
            {
                "index": 1,
                "tag": "01",
                "headline": "Evidência",
                "act_type": "EvidenceSpotlight",
                "act_payload": {"source_label": "NVIDIA-CHART", "highlight_phrase": "risco de pessoa-chave (key"},
                "media_images": [{"url": "/media/c.png", "media_type": "chart", "caption": "jensen_huang_test"}],
                "spoken_segments": [{"display_text": "Veja o dado oficial do documento.", "spoken_text": "Veja o dado oficial do documento."}],
            },
            {
                "index": 2,
                "tag": "02",
                "headline": "Ecossistema",
                "act_type": "MultiImageGrid",
                "act_payload": {"entity_labels": ["jensen_huang_test", "jensen-huang-nvidia", "Jensen Huang"]},
                "media_images": [
                    {"url": "/media/1.jpg", "media_type": "photo", "caption": "jensen_huang_test"},
                    {"url": "/media/2.jpg", "media_type": "photo", "caption": "jensen-huang-nvidia"},
                    {"url": "/media/3.jpg", "media_type": "photo", "caption": "Jensen Huang"},
                ],
                "spoken_segments": [{"display_text": "Os executivos comentam o cenário.", "spoken_text": "Os executivos comentam o cenário."}],
            },
            {
                "index": 3,
                "tag": "03",
                "headline": "Cadeia",
                "act_type": "DominoChain",
                "act_payload": {"blocks": ["risco de pessoa-chave (key man)", "dependência de roadmap de hardware", "novo preço"]},
                "spoken_segments": [{"display_text": "A cadeia reage em sequência.", "spoken_text": "A cadeia reage em sequência."}],
            },
            {
                "index": 4,
                "tag": "04",
                "headline": "Comente",
                "act_type": "ClosingCTA",
                "spoken_segments": [{"display_text": "Segue a Renda Simples.", "spoken_text": "Segue a Renda Simples."}],
            },
        ],
    }
    fixed, _ = audit_and_autofix_reels_payload(payload)
    assert fixed["scenes"][0]["media_images"][0]["caption"] is None
    assert fixed["scenes"][0]["act_payload"]["source_label"] is None
    assert "(" not in fixed["scenes"][0]["act_payload"]["highlight_phrase"]
    assert fixed["scenes"][1]["act_payload"]["entity_labels"] == ["", "", "Jensen Huang"]
    assert fixed["scenes"][2]["act_payload"]["blocks"][0] == "risco de pessoa-chave"
    assert fixed["scenes"][2]["act_payload"]["blocks"][1] == "dependência de roadmap"

    # 4. Guidelines include both Phase 3C label hygiene rules
    guidelines = (PROJECT_ROOT / "config" / "reels_director_guidelines.md").read_text(encoding="utf-8")
    assert "parênteses longos" in guidelines
    assert "slug ou nome de arquivo" in guidelines


def test_phase4_safe_zone_constants_ticker_and_audio_sfx_wiring() -> None:
    tokens_ts = (PROJECT_ROOT / "remotion" / "src" / "theme" / "tokens.ts").read_text(encoding="utf-8")
    for expected in ("SAFE_TOP: 180", "SAFE_BOTTOM: 360", "SAFE_RIGHT: 140", "SAFE_LEFT: 72", "CAPTION_TOP: 1360", "CAPTION_BOTTOM: 1520"):
        assert expected in tokens_ts, f"Missing {expected} in tokens.ts"

    ticker_tsx = (PROJECT_ROOT / "remotion" / "src" / "components" / "reels" / "primitives" / "EditorialTicker.tsx").read_text(encoding="utf-8")
    assert "REELS_SAFE_ZONE.SAFE_TOP" in ticker_tsx
    assert "top = 132" not in ticker_tsx

    comp_tsx = (PROJECT_ROOT / "remotion" / "src" / "compositions" / "ReelsComposition.tsx").read_text(encoding="utf-8")
    assert "REELS_SAFE_ZONE.CAPTION_TOP" in comp_tsx
    assert "sfx/whoosh.wav" in comp_tsx
    assert "sfx/tick.wav" in comp_tsx
    assert "isSpeaking ? 0.04 : 0.08" in comp_tsx


def test_phase4_closing_fixes_bgm_discovery_cta_tagline_and_action_frame_clamp(tmp_path: Path) -> None:
    import json
    from fastapi.testclient import TestClient
    from src.script.schemas import (
        ClosingCTASpec,
        ReelsScript,
        discover_bgm_tracks,
        load_brand_cta_tagline,
        resolve_bgm_filename,
    )
    from src.web.api import create_app

    # 1. Dynamic BGM discovery (.mp3 + .wav + none) & API endpoint
    bgm_dir = tmp_path / "bgm"
    bgm_dir.mkdir()
    (bgm_dir / "lo_fi_desk.wav").write_bytes(b"RIFF")
    (bgm_dir / "macro_pulse.mp3").write_bytes(b"ID3")
    (bgm_dir / "notes.txt").write_text("ignore", encoding="utf-8")

    tracks = discover_bgm_tracks(bgm_dir)
    ids = [t["id"] for t in tracks]
    assert ids == ["lo_fi_desk", "macro_pulse", "none"]
    assert resolve_bgm_filename("lo_fi_desk", bgm_dir) == "lo_fi_desk.wav"
    assert resolve_bgm_filename("../etc/passwd", bgm_dir) == "lo_fi_desk.wav"
    assert resolve_bgm_filename("none", bgm_dir) is None

    app = create_app(db_path=tmp_path / "app.db")
    client = TestClient(app)
    resp = client.get("/api/reels/bgm-tracks")
    assert resp.status_code == 200
    api_ids = [t["id"] for t in resp.json()["tracks"]]
    assert "none" in api_ids and "editorial_pulse" in api_ids

    # 2. Configurable cta_tagline from brand.json (empty by default, zero hardcoded test catchphrase)
    custom_brand = tmp_path / "brand.json"
    custom_brand.write_text(json.dumps({"brand": {"cta_tagline": "Nova chamada configurada."}}), encoding="utf-8")
    assert load_brand_cta_tagline(custom_brand) == "Nova chamada configurada."
    assert load_brand_cta_tagline() == ""
    assert ClosingCTASpec().cta_line == ""
    assert "Segue a Renda Simples sem ruído" not in (PROJECT_ROOT / "src" / "script" / "mock_writers.py").read_text(encoding="utf-8")

    # 3. action_frame clamp to 35%..60% window when matched action_word falls late (> 65%)
    script = ReelsScript(
        topic="Teste action_frame",
        reel_preset="motion_explainer",
        scenes=[
            {
                "index": i,
                "tag": f"0{i}",
                "headline": "Frase de teste",
                "act_type": "StressFracture" if i == 1 else "ClosingCTA" if i == 5 else "KineticContrast",
                "action_word": "saldo" if i == 1 else None,
                "spoken_segments": [
                    {
                        "display_text": "A inflação de quatro por cento pressiona seu saldo hoje",
                        "spoken_text": "A inflação de quatro por cento pressiona seu saldo hoje",
                    }
                ],
            }
            for i in range(1, 6)
        ],
        instagram_caption="Educativo.",
    )
    # Scene 1 spans 0.0..6.0s; word "saldo" occurs at 5.2s (86.7% > 65% cutoff) -> fallback 50% (within 35%..60%)
    SWT = voice_engine.SpokenWordTiming
    spoken = [
        SWT("A", 0.1, 0.3),
        SWT("inflação", 0.4, 0.9),
        SWT("de", 1.0, 1.2),
        SWT("quatro", 1.3, 1.8),
        SWT("por", 1.9, 2.2),
        SWT("cento", 2.3, 2.8),
        SWT("pressiona", 2.9, 3.5),
        SWT("seu", 3.6, 4.0),
        SWT("saldo", 5.2, 5.5),
        SWT("hoje", 5.6, 5.9),
        *[
            SWT(w, 6.0 + k * 0.4, 6.3 + k * 0.4)
            for k, w in enumerate(["A", "inflação", "de", "quatro", "por", "cento", "pressiona", "seu", "saldo", "hoje"] * 4)
        ],
    ]
    aligned = voice_engine.align_display_to_audio(script, spoken_timings=spoken, total_audio_duration_s=24.0)
    sc1 = aligned["scenes"][0]
    dur1 = sc1["end_frame"] - sc1["start_frame"]
    ratio = sc1["action_frame"] / dur1
    assert 0.34 <= ratio <= 0.61, f"Expected action_frame within 35%-60%, got {ratio:.2%}"
