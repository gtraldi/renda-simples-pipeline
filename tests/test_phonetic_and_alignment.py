from __future__ import annotations

from src.editor.voice_engine import SpokenWordTiming, align_display_to_audio
from src.script.phonetic_normalizer import int_to_pt_words, normalize_spoken_text
from src.script.schemas import ReelsScene, ReelsScript, SpokenSegment


def test_phonetic_normalizer_expands_currency_percent_and_acronyms() -> None:
    raw = "R$ 10.000 no CDB a 100% do CDI... rende acima do IPCA+ com D+0!"
    spoken = normalize_spoken_text(raw, multilingual_native=False)
    assert "..." not in spoken
    assert "R$" not in spoken
    assert "%" not in spoken
    assert "dez mil reais" in spoken
    assert "cê dê bê" in spoken
    assert "cem por cento" in spoken
    assert "cê dê í" in spoken
    assert "í pê cê á mais" in spoken
    assert "dê mais zero" in spoken


def test_dual_track_alignment_preserves_display_tokens() -> None:
    scene1 = ReelsScene(
        index=1,
        tag="01 // GANCHO",
        headline="Teste",
        visual_component="BankNotification",
        spoken_segments=[
            SpokenSegment(
                display_text="R$ 10.000 no CDB",
                spoken_text="dez mil reais no cê dê bê",
            )
        ],
    )
    scene2 = ReelsScene(
        index=2,
        tag="02 // TAXA",
        headline="Teste 2",
        visual_component="RateMagnifier",
        spoken_segments=[
            SpokenSegment(
                display_text="rende 100% do CDI.",
                spoken_text="rende cem por cento do cê dê í.",
            )
        ],
    )
    # Pad to min_length=5 for ReelsScript schema
    extra = [
        ReelsScene(
            index=i,
            tag=f"0{i}",
            headline=f"Cena {i}",
            visual_component="CoinStack",
            spoken_segments=[SpokenSegment(display_text="Fim.", spoken_text="Fim.")],
        )
        for i in range(3, 6)
    ]
    script = ReelsScript(topic="Dual Track", scenes=[scene1, scene2, *extra], instagram_caption="Teste.")

    spoken_words = [
        SpokenWordTiming(word=w, start_s=idx * 0.35, end_s=(idx + 1) * 0.35)
        for idx, w in enumerate(
            [
                "dez", "mil", "reais", "no", "cê", "dê", "bê",
                "rende", "cem", "por", "cento", "do", "cê", "dê", "í",
                "Fim.", "Fim.", "Fim.",
            ]
        )
    ]

    alignment = align_display_to_audio(script, spoken_words, total_audio_duration_s=6.5, fps=60)
    disp_tokens = [d["word"] for d in alignment["display_words"]]
    assert "R$" in disp_tokens
    assert "10.000" in disp_tokens
    assert "CDB" in disp_tokens
    assert "100%" in disp_tokens
    assert "CDI." in disp_tokens
    assert alignment["scenes"][0]["start_frame"] == 0
    assert alignment["scenes"][-1]["end_frame"] == alignment["total_frames"]


def test_phonetic_normalizer_handles_millions_billions_and_trillions() -> None:
    assert int_to_pt_words(1_000_000_000) == "um bilhão"
    assert int_to_pt_words(5_000_000_000) == "cinco bilhões"
    assert int_to_pt_words(1_000_000_000_000) == "um trilhão"
    assert normalize_spoken_text("R$ 5 bilhões") == "cinco bilhões de reais"
    assert normalize_spoken_text("R$ 1,5 bilhão") == "um vírgula cinco bilhão de reais"
    assert normalize_spoken_text("R$ 500 milhões") == "quinhentos milhões de reais"
    assert normalize_spoken_text("R$ 5.000.000.000") == "cinco bilhões de reais"

