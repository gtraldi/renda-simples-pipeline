from __future__ import annotations

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from src.script.phonetic_normalizer import normalize_spoken_text


PropId = Literal[
    "character_curious",
    "character_alert",
    "character_insight",
    "prop_vault",
    "prop_magnifier",
    "prop_coins_stack",
    "prop_shield_fgc",
    "prop_globe_macro",
    "prop_oil_barrel",
    "prop_tech_chip",
    "prop_dollar_bill",
]

CarouselArchetype = Literal[
    "cover_hook",
    "editorial_statement",
    "media_focus",
    "quote_highlight",
    "context_alert",
    "data_comparison",
    "step_by_step",
    "myth_vs_truth",
    "receipt_breakdown",
    "closing_cta",
]

UnifiedVisualStyle = Literal[
    "editorial_fullbleed",
    "editorial_grifado",
    "editorial_split",
    "editorial_split_dark",
    "social_thread",
]

CarouselVisualStyle = UnifiedVisualStyle
RadarVisualStyle = UnifiedVisualStyle

SignaturePosition = Literal[
    "auto",
    "top_right",
    "bottom_right",
    "below_text",
]

_VISUAL_STYLE_ALIASES: dict[str, str] = {
    "radar_breaking": "editorial_fullbleed",
    "editorial_journal": "editorial_fullbleed",
    "dark_cover_bold": "editorial_fullbleed",
    "finclass_highlight": "editorial_grifado",
    "editorial_clean": "editorial_split",
    "split_compare": "editorial_split",
    "radar_data": "editorial_split",
    "radar_split": "editorial_split",
    "radar_carbon": "editorial_split_dark",
    "thread_minimal": "social_thread",
    "radar_thread": "social_thread",
}


def coerce_unified_visual_style(v: Any) -> str:
    s = str(v or "").strip()
    if not s or s == "auto":
        return "editorial_fullbleed"
    return _VISUAL_STYLE_ALIASES.get(s, s)

CaptionStyle = Literal[
    "auto",
    "analitico_mercado",
    "didatico_direto",
    "patrimonial_dados",
]

MediaLayoutMode = Literal[
    "auto",
    "hero_backdrop",
    "split_columns",
    "framed_card",
    "split_wide",
    "media_single",
    "media_pair",
    "split_card_text",
    "quote_card",
    "timeline_row",
    "editorial_below",
    # Backward-compatible aliases for previously saved deliverables
    "hero_backdrop_with_badge",
    "split_portraits_with_badge",
    "rounded_landscape_card",
    "photo_and_chart_split",
    "evidence_single",
    "evidence_pair",
    "split_photo_and_quote",
    "portrait_quote_card",
    "photo_below_text",
]

MediaFitMode = Literal["auto", "contain", "cover", "overlay_pill", "overlay_circle", "badge"]

ReelsVisualComponent = Literal[
    "GenerativeMotion",
    "SplitMediaEditorial",
    "MultiImageGrid",
    "AnimatedNodeNetwork",
    "AnimatedVersusDuel",
    "MechanismFlow",
    "GuidedEvidenceTour",
    "HeroThesisBoard",
    "MediaShowcase",
    "BankNotification",
    "ReceiptRollout",
    "ComparisonScale",
    "RateMagnifier",
    "CoinStack",
    "CharacterInsight",
    "NewsClipping",
    "SocialQuote",
    "ProgressiveLineChart",
    "SpotlightLadder",
    "TimelineCounter",
    "KineticBeat",
]

GenerativeAccentRole = Literal["neutral", "lime_focus", "danger_rose", "paper_contrast"]
GenerativeNodeKind = Literal["card", "metric", "glyph", "photo", "pill", "gauge", "balance"]
GenerativeMotionKind = Literal[
    "spring_pop",
    "slide_up",
    "slide_right",
    "draw_stroke",
    "wipe_highlight",
    "pulse_glow",
    "count_up",
    "tilt_balance",
]
GENERATIVE_GLYPH_IDS: frozenset[str] = frozenset(
    {
        "chip", "bank", "shield", "scale", "vault", "trend_up", "trend_down", "globe",
        "shock", "clock", "capital", "factory", "brain", "crowd", "document", "alert",
        "chain", "rate", "wallet", "flame", "target", "search", "check", "spark",
    }
)

ReelsCameraMove = Literal[
    "push_in",
    "pull_out",
    "pan_right",
    "pan_down",
    "zoom_through",
    "focus_tour",
]

ReelsSurfaceTheme = Literal[
    "auto",
    "dark",
    "paper",
    "lime",
]

ReelsDirectionMode = Literal[
    "adaptive_director",
    "explainer_editorial",
    "motion_graphics",
    "radar_news",
    "kinetic_punch",
]

ReelsCaptionMode = Literal[
    "progressive_clean",
    "highlighted_strip",
]

ReelsTransition = Literal[
    "camera_pan",
    "dissolve",
    "contrast_flip",
    "push",
    "slide",
    "whip",
]


MediaType = Literal["photo", "portrait", "logo", "screenshot", "chart"]


class MediaImageItem(BaseModel):
    url: str
    caption: Optional[str] = None
    media_type: Optional[MediaType] = None
    fit_mode: Optional[MediaFitMode] = None
    focal_x: int = Field(default=50, ge=0, le=100)
    focal_y: int = Field(default=25, ge=0, le=100)
    zoom: float = Field(default=1.0, ge=0.5, le=2.0)
    width: Optional[int] = None
    height: Optional[int] = None
    aspect_ratio: Optional[float] = None
    orientation: Optional[Literal["portrait", "square", "wide"]] = None
    has_alpha: Optional[bool] = None

    @field_validator("focal_x", mode="before")
    @classmethod
    def _coerce_focal_x(cls, value: Any) -> int:
        return 50 if value is None else value

    @field_validator("focal_y", mode="before")
    @classmethod
    def _coerce_focal_y(cls, value: Any) -> int:
        return 25 if value is None else value

    @field_validator("zoom", mode="before")
    @classmethod
    def _coerce_zoom(cls, value: Any) -> float:
        if value is None or value == "":
            return 1.0
        try:
            f = float(value)
        except (TypeError, ValueError):
            return 1.0
        return round(max(0.5, min(2.0, f)), 2)

    @model_validator(mode="after")
    def upgrade_wide_logo_overlay(self) -> "MediaImageItem":
        if (
            self.fit_mode in ("overlay_circle", "badge")
            and self.aspect_ratio is not None
            and self.aspect_ratio >= 1.35
        ):
            self.fit_mode = "overlay_pill"
        return self


class NewsClipping(BaseModel):
    outlet: str
    headline: str
    date_label: Optional[str] = None
    highlight_phrase: Optional[str] = None


class SocialQuote(BaseModel):
    author_name: str
    handle: Optional[str] = None
    avatar_url: Optional[str] = None
    original_text: str
    translated_text: Optional[str] = None
    platform: Literal["X", "Declaração", "Relatório"] = "X"


def count_words(text: str) -> int:
    return len(re.findall(r"\S+", text.strip()))


def _ensure_cvm_disclaimer(caption: str) -> str:
    lower = caption.lower()
    if "cvm" in lower and ("educativ" in lower or "recomendação" in lower or "recomendacao" in lower):
        return caption.strip()
    footer = (
        "\n\n⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em "
        "fatos e dados públicos verificados. Não constitui recomendação de investimento."
    )
    return caption.strip() + footer


class BriefAngle(BaseModel):
    index: int = Field(ge=1, le=3)
    title: str
    hook: str
    thesis_focus: str
    recommended_primary_format: Literal["carrossel", "radar", "reels"]


class BriefProposal(BaseModel):
    core_thesis: str
    implicit_technical_concepts: list[str] = Field(min_length=2, max_length=6)
    recommended_formats: list[Literal["carrossel", "radar", "reels"]] = Field(min_length=1)
    angles: list[BriefAngle] = Field(min_length=3, max_length=3)


class ChartBarItem(BaseModel):
    label: str
    value: float
    display_value: str
    accent: bool = False


class StepItem(BaseModel):
    number: str
    title: str
    detail: str

    @field_validator("number", mode="before")
    @classmethod
    def coerce_step_number(cls, v: Any) -> str:
        if isinstance(v, int):
            return f"{v:02d}"
        s = str(v).strip()
        return f"{int(s):02d}" if s.isdigit() else s


class ReceiptRow(BaseModel):
    label: str
    value: str
    is_deduction: bool = False
    is_total: bool = False


ANALYTICAL_BODY_ARCHETYPES: frozenset[str] = frozenset(
    {"editorial_statement", "quote_highlight", "myth_vs_truth"}
)


class CarouselSlide(BaseModel):
    index: int = Field(ge=1, le=8)
    archetype: CarouselArchetype
    kicker: str
    headline: str
    body_text: str = Field(
        default="",
        description="Texto principal curto da lâmina (máx. 25 palavras; até 45 palavras em editorial_statement, quote_highlight e myth_vs_truth; pode ficar vazio em cover_hook)",
    )
    highlight_metric: Optional[str] = None
    highlight_label: Optional[str] = None
    prop_id: Optional[PropId] = None
    chart_items: list[ChartBarItem] = Field(default_factory=list)
    steps: list[StepItem] = Field(default_factory=list)
    receipt_rows: list[ReceiptRow] = Field(default_factory=list)
    myth_text: Optional[str] = None
    truth_text: Optional[str] = None
    swipe_hook: Optional[str] = None
    info_note: Optional[str] = Field(
        default=None,
        description="Bloco explicativo complementar com contexto prático do dia a dia e impacto no bolso",
    )
    source_note: Optional[str] = Field(
        default=None,
        description="Fonte exibida nas letras miúdas do rodapé da lâmina",
    )
    media_layout: Optional[MediaLayoutMode] = None
    media_images: list[MediaImageItem] = Field(default_factory=list)
    news_clipping: Optional[NewsClipping] = None
    social_quote: Optional[SocialQuote] = None

    @model_validator(mode="after")
    def validate_body_and_media(self) -> "CarouselSlide":
        self.body_text = self.body_text.strip()
        wc = count_words(self.body_text)
        limit = 45 if self.archetype in ANALYTICAL_BODY_ARCHETYPES else 25
        if wc > limit:
            raise ValueError(
                f"Lâmina excedeu o limite editorial de {limit} palavras no corpo ({wc} palavras)."
            )
        if self.media_images:
            self.prop_id = None
        return self


class CarouselDeck(BaseModel):
    topic: str
    visual_style: UnifiedVisualStyle = "editorial_fullbleed"
    signature_position: SignaturePosition = "auto"
    caption_style: CaptionStyle = "auto"
    footer_tag: Optional[str] = None
    slides: list[CarouselSlide] = Field(min_length=6, max_length=8)
    instagram_caption: str

    @field_validator("visual_style", mode="before")
    @classmethod
    def coerce_visual_style(cls, v: Any) -> str:
        return coerce_unified_visual_style(v)

    @field_validator("signature_position", mode="before")
    @classmethod
    def coerce_signature_position(cls, v: Any) -> str:
        s = str(v or "").strip()
        return s or "auto"

    @field_validator("instagram_caption")
    @classmethod
    def append_cvm_if_missing(cls, v: str) -> str:
        return _ensure_cvm_disclaimer(v)

    @model_validator(mode="after")
    def validate_bookends(self) -> "CarouselDeck":
        for idx, slide in enumerate(self.slides, start=1):
            slide.index = idx
        if self.slides[0].archetype != "cover_hook":
            self.slides[0].archetype = "cover_hook"
        if self.slides[-1].archetype != "closing_cta":
            self.slides[-1].archetype = "closing_cta"
        return self


class RadarPost(BaseModel):
    visual_style: UnifiedVisualStyle = "editorial_fullbleed"
    signature_position: SignaturePosition = "auto"
    caption_style: CaptionStyle = "auto"
    media_layout: MediaLayoutMode = "auto"
    footer_tag: Optional[str] = None
    kicker: str = "RADAR ECONÔMICO • DADO OFICIAL"
    headline: str
    hero_number: Optional[str] = None
    hero_label: Optional[str] = None
    summary_lines: list[str] = Field(default_factory=list, max_length=3)
    comparison_items: list[ChartBarItem] = Field(default_factory=list)
    source_label: str = "Fonte: Banco Central do Brasil (SGS)"
    prop_id: Optional[PropId] = None
    media_images: list[MediaImageItem] = Field(default_factory=list)
    news_clipping: Optional[NewsClipping] = None
    social_quote: Optional[SocialQuote] = None
    instagram_caption: str

    @field_validator("visual_style", mode="before")
    @classmethod
    def coerce_visual_style(cls, v: Any) -> str:
        return coerce_unified_visual_style(v)

    @field_validator("signature_position", mode="before")
    @classmethod
    def coerce_signature_position(cls, v: Any) -> str:
        s = str(v or "").strip()
        return s or "auto"

    @field_validator("hero_number", "hero_label", mode="before")
    @classmethod
    def coerce_empty_hero_fields(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        s = str(v).strip()
        return s or None

    @field_validator("summary_lines", mode="before")
    @classmethod
    def coerce_summary_lines_none(cls, v: Any) -> list[str]:
        if v is None:
            return []
        return v

    @field_validator("summary_lines")
    @classmethod
    def validate_concise_summary(cls, lines: list[str]) -> list[str]:
        cleaned = [line.strip() for line in lines if line and line.strip()]
        if not cleaned:
            return []
        total_words = sum(
            count_words(re.sub(r"(\*\*|==|\*)", "", line)) for line in cleaned
        )
        if total_words > 45:
            raise ValueError(f"Resumo do Post Radar muito longo ({total_words} palavras; máx. 45).")
        return cleaned

    @field_validator("instagram_caption")
    @classmethod
    def append_cvm_if_missing(cls, v: str) -> str:
        return _ensure_cvm_disclaimer(v)

    @model_validator(mode="after")
    def enforce_media_or_prop_exclusivity(self) -> "RadarPost":
        self.prop_id = None
        return self


class SpokenSegment(BaseModel):
    display_text: str = Field(description="Texto limpo exibido na legenda cinética (ex: 'R$ 10.000 no CDB')")
    spoken_text: str = Field(description="Texto fonético falado pelo TTS (ex: 'dez mil reais no cê dê bê')")

    @model_validator(mode="after")
    def ensure_phonetic_spoken_text(self) -> "SpokenSegment":
        self.display_text = self.display_text.strip()
        # Run deterministic safety pass so ellipsis / raw acronyms never leak to TTS
        self.spoken_text = normalize_spoken_text(self.spoken_text or self.display_text)
        return self


class VisualBeat(BaseModel):
    text: str = Field(description="Ponto editorial curto que entra no palco sincronizado à fala")
    trigger_word: Optional[str] = Field(
        default=None,
        description="Palavra exata presente em spoken_segments.display_text que dispara este sub-beat",
    )
    accent_value: Optional[str] = Field(
        default=None,
        description="Valor curto ou selo de destaque (ex: '170 mil', '+34%', 'D+0')",
    )


class GenerativeNode(BaseModel):
    id: str = Field(default="n1")
    kind: GenerativeNodeKind = "card"
    x: float = Field(default=50.0)
    y: float = Field(default=50.0)
    w: float = Field(default=38.0)
    title: Optional[str] = None
    subtitle: Optional[str] = None
    value: Optional[str] = None
    badge: Optional[str] = None
    glyph: Optional[str] = None
    svg_path: Optional[str] = None
    media_index: Optional[int] = None
    gauge_pct: Optional[float] = None
    count_from: Optional[float] = None
    count_to: Optional[float] = None
    prefix: str = ""
    suffix: str = ""
    accent_role: GenerativeAccentRole = "neutral"
    motion: GenerativeMotionKind = "spring_pop"
    trigger_word: Optional[str] = None

    @field_validator("kind", mode="before")
    @classmethod
    def _coerce_kind(cls, v: Any) -> str:
        s = str(v or "card").strip().lower()
        return s if s in ("card", "metric", "glyph", "photo", "pill", "gauge", "balance") else "card"

    @field_validator("accent_role", mode="before")
    @classmethod
    def _coerce_accent(cls, v: Any) -> str:
        s = str(v or "neutral").strip().lower()
        return s if s in ("neutral", "lime_focus", "danger_rose", "paper_contrast") else "neutral"

    @field_validator("motion", mode="before")
    @classmethod
    def _coerce_motion(cls, v: Any) -> str:
        s = str(v or "spring_pop").strip().lower()
        valid = ("spring_pop", "slide_up", "slide_right", "draw_stroke", "wipe_highlight", "pulse_glow", "count_up", "tilt_balance")
        return s if s in valid else "spring_pop"

    @field_validator("glyph", mode="before")
    @classmethod
    def _coerce_glyph(cls, v: Any) -> Optional[str]:
        if v is None or str(v).strip() == "":
            return None
        s = str(v).strip().lower()
        return s if s in GENERATIVE_GLYPH_IDS else "spark"


class GenerativeConnector(BaseModel):
    from_id: str
    to_id: str
    curve: Literal["bezier", "straight", "step"] = "bezier"
    style: Literal["solid", "dashed", "pulse"] = "pulse"
    label: Optional[str] = None
    accent_role: GenerativeAccentRole = "lime_focus"
    trigger_word: Optional[str] = None

    @field_validator("curve", mode="before")
    @classmethod
    def _coerce_curve(cls, v: Any) -> str:
        s = str(v or "bezier").strip().lower()
        return s if s in ("bezier", "straight", "step") else "bezier"

    @field_validator("style", mode="before")
    @classmethod
    def _coerce_style(cls, v: Any) -> str:
        s = str(v or "pulse").strip().lower()
        return s if s in ("solid", "dashed", "pulse") else "pulse"

    @field_validator("accent_role", mode="before")
    @classmethod
    def _coerce_accent(cls, v: Any) -> str:
        s = str(v or "lime_focus").strip().lower()
        return s if s in ("neutral", "lime_focus", "danger_rose", "paper_contrast") else "lime_focus"


class GenerativeBackdropShape(BaseModel):
    kind: Literal["radar_rings", "funnel", "split_zone", "grid_cross", "custom_svg_path"] = "radar_rings"
    path_d: Optional[str] = None
    accent_role: GenerativeAccentRole = "neutral"
    trigger_word: Optional[str] = None

    @field_validator("kind", mode="before")
    @classmethod
    def _coerce_kind(cls, v: Any) -> str:
        s = str(v or "radar_rings").strip().lower()
        return s if s in ("radar_rings", "funnel", "split_zone", "grid_cross", "custom_svg_path") else "radar_rings"

    @field_validator("accent_role", mode="before")
    @classmethod
    def _coerce_accent(cls, v: Any) -> str:
        s = str(v or "neutral").strip().lower()
        return s if s in ("neutral", "lime_focus", "danger_rose", "paper_contrast") else "neutral"


GenerativeSceneLayout = Literal[
    "radial_gauge",
    "balance_scale",
    "concentric_ripple",
    "vertical_pillars",
    "funnel_flow",
    "connected_canvas",
]


class MotionCanvasSpec(BaseModel):
    scene_layout: GenerativeSceneLayout = "connected_canvas"
    metaphor: Optional[str] = None
    backdrop_shapes: list[GenerativeBackdropShape] = Field(default_factory=list)
    nodes: list[GenerativeNode] = Field(default_factory=list, max_length=6)
    connectors: list[GenerativeConnector] = Field(default_factory=list, max_length=6)

    @field_validator("scene_layout", mode="before")
    @classmethod
    def _coerce_scene_layout(cls, v: Any) -> str:
        s = str(v or "connected_canvas").strip().lower()
        valid = ("radial_gauge", "balance_scale", "concentric_ripple", "vertical_pillars", "funnel_flow", "connected_canvas")
        return s if s in valid else "connected_canvas"


class ReelsScene(BaseModel):
    index: int = Field(ge=1, le=24)
    tag: str
    headline: str
    highlight_value: Optional[str] = None
    sub_label: Optional[str] = None
    visual_component: ReelsVisualComponent
    prop_id: Optional[PropId] = None
    transition: ReelsTransition = "camera_pan"
    camera_move: ReelsCameraMove = "push_in"
    surface_theme: ReelsSurfaceTheme = "auto"
    media_query: Optional[str] = None
    sfx: Literal["whoosh", "pop", "tick", "none"] = "whoosh"
    visual_data: dict[str, Any] = Field(default_factory=dict)
    visual_beats: list[VisualBeat] = Field(default_factory=list)
    motion_canvas: Optional[MotionCanvasSpec] = None
    media_images: list[MediaImageItem] = Field(default_factory=list)
    news_clipping: Optional[NewsClipping] = None
    social_quote: Optional[SocialQuote] = None
    spoken_segments: list[SpokenSegment] = Field(min_length=1, max_length=6)

    @field_validator("transition", mode="before")
    @classmethod
    def coerce_transition(cls, v: Any) -> str:
        s = str(v or "").strip()
        if s in ("camera_pan", "dissolve", "contrast_flip", "push", "slide", "whip"):
            return s
        return "camera_pan"

    @field_validator("camera_move", mode="before")
    @classmethod
    def coerce_camera_move(cls, v: Any) -> str:
        s = str(v or "").strip()
        if s in ("push_in", "pull_out", "pan_right", "pan_down", "zoom_through", "focus_tour"):
            return s
        return "push_in"

    @field_validator("surface_theme", mode="before")
    @classmethod
    def coerce_surface_theme(cls, v: Any) -> str:
        s = str(v or "").strip()
        if s in ("auto", "dark", "paper", "lime"):
            return s
        return "auto"

    @model_validator(mode="after")
    def enforce_media_or_prop_exclusivity(self) -> "ReelsScene":
        # 3D props are disabled globally in favor of real media & dark editorial cards
        self.prop_id = None
        return self

    @property
    def full_display_text(self) -> str:
        return " ".join(seg.display_text for seg in self.spoken_segments).strip()

    @property
    def full_spoken_text(self) -> str:
        return " ".join(seg.spoken_text for seg in self.spoken_segments).strip()


class ReelsScript(BaseModel):
    topic: str
    direction_mode: ReelsDirectionMode = "adaptive_director"
    visual_style: UnifiedVisualStyle = "editorial_grifado"
    caption_mode: ReelsCaptionMode = "progressive_clean"
    bgm_track: Literal["editorial_pulse", "calm_ambient", "none"] = "editorial_pulse"
    voice_pace: float = Field(default=1.00, ge=0.85, le=1.25)
    scenes: list[ReelsScene] = Field(min_length=5, max_length=24)
    instagram_caption: str

    @field_validator("direction_mode", mode="before")
    @classmethod
    def coerce_direction_mode(cls, v: Any) -> str:
        s = str(v or "").strip()
        if s in ("adaptive_director", "explainer_editorial", "motion_graphics", "radar_news", "kinetic_punch"):
            return s
        return "adaptive_director"

    @field_validator("voice_pace", mode="before")
    @classmethod
    def coerce_voice_pace(cls, v: Any) -> float:
        if v is None or v == "":
            return 1.00
        try:
            f = float(v)
        except (TypeError, ValueError):
            return 1.00
        return round(max(0.85, min(1.25, f)), 2)

    @field_validator("caption_mode", mode="before")
    @classmethod
    def coerce_caption_mode(cls, v: Any) -> str:
        s = str(v or "").strip()
        if s in ("progressive_clean", "highlighted_strip"):
            return s
        return "progressive_clean"

    @field_validator("visual_style", mode="before")
    @classmethod
    def coerce_visual_style(cls, v: Any) -> str:
        s = str(v or "").strip()
        if not s or s == "auto":
            return "editorial_grifado"
        return coerce_unified_visual_style(s)

    @field_validator("bgm_track", mode="before")
    @classmethod
    def coerce_bgm_track(cls, v: Any) -> str:
        s = str(v or "").strip()
        if s in ("editorial_pulse", "calm_ambient", "none"):
            return s
        return "editorial_pulse"

    @field_validator("instagram_caption")
    @classmethod
    def append_cvm_if_missing(cls, v: str) -> str:
        return _ensure_cvm_disclaimer(v)

    @model_validator(mode="after")
    def normalize_indices(self) -> "ReelsScript":
        for idx, scene in enumerate(self.scenes, start=1):
            scene.index = idx
        return self
