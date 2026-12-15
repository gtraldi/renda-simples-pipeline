from __future__ import annotations

import pytest
from pydantic import ValidationError

from src.script.schemas import CarouselDeck, CarouselSlide, RadarPost


def _valid_slide(idx: int, archetype: str = "context_alert", body: str = "Texto curto e claro.") -> CarouselSlide:
    return CarouselSlide(
        index=idx,
        archetype=archetype,  # type: ignore[arg-type]
        kicker="KICKER",
        headline="Título direto",
        body_text=body,
    )


def test_carousel_rejects_over_25_words_in_body() -> None:
    too_long = " ".join(["palavra"] * 26)
    with pytest.raises(ValidationError, match="25 palavras"):
        _valid_slide(2, body=too_long)


def test_carousel_appends_cvm_and_enforces_bookends() -> None:
    slides = [
        _valid_slide(1, archetype="context_alert"),
        _valid_slide(2, archetype="data_comparison"),
        _valid_slide(3, archetype="receipt_breakdown"),
        _valid_slide(4, archetype="myth_vs_truth"),
        _valid_slide(5, archetype="step_by_step"),
        _valid_slide(6, archetype="context_alert"),
    ]
    deck = CarouselDeck(topic="Teste", slides=slides, instagram_caption="Resumo direto do comparativo.")
    assert deck.slides[0].archetype == "cover_hook"
    assert deck.slides[-1].archetype == "closing_cta"
    assert "CVM" in deck.instagram_caption


def test_radar_enforces_concise_summary_and_cvm() -> None:
    radar = RadarPost(
        headline="Selic mantida em patamar oficial",
        hero_number="14,75%",
        hero_label="Selic Meta",
        summary_lines=["Impacto direto na reserva de liquidez diária."],
        instagram_caption="Nota factual.",
    )
    assert "CVM" in radar.instagram_caption
