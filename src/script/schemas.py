from __future__ import annotations

import json
from pathlib import Path
import re
from typing import Any, Literal, Optional, Union

from pydantic import BaseModel, Field, field_validator, model_validator

from src.data.media_inspector import is_evidence_media_item
from src.script.phonetic_normalizer import normalize_spoken_text

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
BGM_DIR = _PROJECT_ROOT / "assets" / "bgm"
BRAND_CONFIG_PATH = _PROJECT_ROOT / "config" / "brand.json"
_BGM_EXTENSIONS = (".mp3", ".wav")


def load_brand_cta_tagline(brand_path: Optional[Path] = None) -> str:
    """Reads optional CTA tagline from config/brand.json (empty omits secondary card line)."""
    path = brand_path or BRAND_CONFIG_PATH
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return str((data.get("brand") or {}).get("cta_tagline") or "").strip()
    except Exception:
        return ""


def discover_bgm_tracks(bgm_dir: Optional[Path] = None) -> list[dict[str, str]]:
    """Dynamically discovers all .mp3/.wav background tracks in assets/bgm/ plus 'none'."""
    directory = bgm_dir or BGM_DIR
    files: list[Path] = []
    if directory.is_dir():
        files = sorted(
            (
                p
                for p in directory.iterdir()
                if p.is_file() and not p.name.startswith(".") and p.suffix.lower() in _BGM_EXTENSIONS
            ),
            key=lambda p: (p.stem.lower(), p.suffix.lower()),
        )
    stem_counts: dict[str, int] = {}
    for p in files:
        stem_counts[p.stem] = stem_counts.get(p.stem, 0) + 1

    tracks: list[dict[str, str]] = []
    for p in files:
        track_id = p.name if stem_counts[p.stem] > 1 else p.stem
        pretty = p.stem.replace("_", " ").replace("-", " ").strip().title()
        tracks.append({"id": track_id, "filename": p.name, "label": pretty or p.name})
    tracks.append({"id": "none", "filename": "", "label": "Sem trilha (somente voz)"})
    return tracks


def resolve_bgm_filename(track: Optional[str], bgm_dir: Optional[Path] = None) -> Optional[str]:
    """Resolves a track id/filename to an actual filename under assets/bgm/, or None."""
    raw = str(track or "").strip()
    if raw == "none":
        return None
    tracks = [t for t in discover_bgm_tracks(bgm_dir) if t["id"] != "none"]
    if not tracks:
        return None
    clean = Path(raw).name if raw else ""
    for t in tracks:
        if raw == t["id"] or clean == t["filename"] or clean == Path(t["filename"]).stem:
            return t["filename"]
    return tracks[0]["filename"]


def default_bgm_track_for_preset(preset: str, bgm_dir: Optional[Path] = None) -> str:
    """Picks a deterministic default track for a preset from discovered assets/bgm/ files."""
    tracks = [t for t in discover_bgm_tracks(bgm_dir) if t["id"] != "none"]
    if not tracks:
        return "none"
    idx = 1 if (preset == "motion_explainer" and len(tracks) > 1) else 0
    return tracks[idx]["id"]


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

ReelPreset = Literal[
    "editorial_news",
    "motion_explainer",
]

ReelsDirectionMode = ReelPreset

_REEL_PRESET_ALIASES: dict[str, ReelPreset] = {
    "editorial_news": "editorial_news",
    "explainer_editorial": "editorial_news",
    "radar_news": "editorial_news",
    "motion_explainer": "motion_explainer",
    "motion_graphics": "motion_explainer",
    "kinetic_punch": "motion_explainer",
}


def normalize_reel_preset(value: Any, fallback: ReelPreset = "editorial_news") -> ReelPreset:
    key = str(value or "").strip().lower()
    return _REEL_PRESET_ALIASES.get(key, fallback)


def infer_reel_preset_from_scenes(scenes: Any) -> ReelPreset:
    if not isinstance(scenes, list):
        return "editorial_news"
    has_media = False
    media_query_count = 0
    for sc in scenes:
        if not isinstance(sc, dict):
            continue
        imgs = [m for m in (sc.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
        if imgs or sc.get("news_clipping") or sc.get("social_quote"):
            has_media = True
            break
        if str(sc.get("media_query") or "").strip():
            media_query_count += 1
    return "editorial_news" if (has_media or media_query_count >= 2) else "motion_explainer"


ReelsActType = Literal[
    "FullBleedEditorial",
    "EvidenceSpotlight",
    "MultiImageGrid",
    "KineticContrast",
    "DominoChain",
    "StressFracture",
    "BreakingDataChart",
    "TerminalRiskPanel",
    "ClosingCTA",
]

SfxCue = Literal["whoosh", "pop", "tick", "none"]

ReelsVisualComponent = Literal[
    # Official 9-act catalog (Phase 2+)
    "FullBleedEditorial",
    "EvidenceSpotlight",
    "MultiImageGrid",
    "KineticContrast",
    "DominoChain",
    "StressFracture",
    "BreakingDataChart",
    "TerminalRiskPanel",
    "ClosingCTA",
    # Legacy visual components kept for backward compatibility with SQLite / Remotion Phase 2
    "SplitMediaEditorial",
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


_ACTION_STOPWORDS: frozenset[str] = frozenset(
    {
        "a", "o", "as", "os", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
        "para", "por", "com", "sem", "que", "uma", "um", "mas", "mais", "como", "isso", "esse",
        "essa", "seu", "sua", "seus", "suas", "sao", "são", "nao", "não", "voce", "você", "sobre",
    }
)


def pick_mid_action_word(display_text: str) -> Optional[str]:
    """Selects a content word near 45% of display_text, never in the last 2 words."""
    tokens = re.findall(r"[A-Za-zÀ-ÿ0-9%$.,+-]+", display_text or "")
    if len(tokens) < 3:
        return None
    eligible = [tok.strip(".,;:!?()[]\"'") for tok in tokens[:-2]]
    eligible = [t for t in eligible if t]
    if not eligible:
        return None
    target_idx = max(0, min(len(eligible) - 1, int(round(len(tokens) * 0.45))))
    best_tok: Optional[str] = None
    best_dist = 10_000
    for idx, tok in enumerate(eligible):
        if len(tok) >= 4 and tok.lower() not in _ACTION_STOPWORDS:
            dist = abs(idx - target_idx)
            if dist < best_dist:
                best_dist = dist
                best_tok = tok
    return best_tok or eligible[min(target_idx, len(eligible) - 1)]


def sanitize_action_word(
    action_word: Optional[str],
    display_text: str,
    fallback_pick: bool = False,
) -> Optional[str]:
    """Ensures action_word is present in display_text and never falls in the last 2 words."""
    tokens = re.findall(r"[A-Za-zÀ-ÿ0-9%$.,+-]+", display_text or "")
    if len(tokens) < 3:
        return None
    cleaned = str(action_word or "").strip().strip(".,;:!?()[]\"'")
    if not cleaned:
        return pick_mid_action_word(display_text) if fallback_pick else None
    eligible_lower = [t.strip(".,;:!?()[]\"'").lower() for t in tokens[:-2]]
    if cleaned.lower() in eligible_lower:
        return cleaned
    return pick_mid_action_word(display_text) if fallback_pick else None


class FullBleedEditorialSpec(BaseModel):
    stamp_text: Optional[str] = None
    highlight_mode: Literal["none", "stamp", "highlighter", "strike"] = "highlighter"
    focal_y: int = Field(default=20, ge=0, le=100)


class EvidenceSpotlightSpec(BaseModel):
    focus_region: Literal["top", "center", "bottom"] = "center"
    highlight_phrase: Optional[str] = None
    source_label: Optional[str] = None


class MultiImageGridSpec(BaseModel):
    entity_labels: list[str] = Field(default_factory=list, max_length=4)


BreakingDataChartVariant = Literal["vertical_bars", "divergence_curve", "split_duel"]
KineticContrastVariant = Literal["strike_reveal", "split_contrast", "monumental_stat"]
DominoChainVariant = Literal["tilting_row", "vertical_cascade"]
StressFractureVariant = Literal["pillar_crack", "scale_tilt"]

ACT_LAYOUT_VARIANTS: dict[str, tuple[str, ...]] = {
    "BreakingDataChart": ("vertical_bars", "divergence_curve", "split_duel"),
    "KineticContrast": ("strike_reveal", "split_contrast", "monumental_stat"),
    "DominoChain": ("tilting_row", "vertical_cascade"),
    "StressFracture": ("pillar_crack", "scale_tilt"),
}


class KineticContrastSpec(BaseModel):
    false_premise: Optional[str] = None
    true_premise: str = ""
    strike_style: Literal["highlighter", "danger_strike", "none"] = "danger_strike"
    layout_variant: KineticContrastVariant = "strike_reveal"

    @field_validator("layout_variant", mode="before")
    @classmethod
    def _coerce_layout_variant(cls, v: Any) -> str:
        s = str(v or "").strip()
        return s if s in ACT_LAYOUT_VARIANTS["KineticContrast"] else "strike_reveal"


class DominoChainSpec(BaseModel):
    blocks: list[str] = Field(default_factory=list, max_length=4)
    impact_label: Optional[str] = None
    layout_variant: DominoChainVariant = "tilting_row"

    @field_validator("layout_variant", mode="before")
    @classmethod
    def _coerce_layout_variant(cls, v: Any) -> str:
        s = str(v or "").strip()
        return s if s in ACT_LAYOUT_VARIANTS["DominoChain"] else "tilting_row"


class StressFractureSpec(BaseModel):
    load_label: str = ""
    pillar_label: str = ""
    fracture_risk: str = ""
    accent_tone: Literal["danger_rose", "lime"] = "danger_rose"
    layout_variant: StressFractureVariant = "pillar_crack"

    @field_validator("layout_variant", mode="before")
    @classmethod
    def _coerce_layout_variant(cls, v: Any) -> str:
        s = str(v or "").strip()
        return s if s in ACT_LAYOUT_VARIANTS["StressFracture"] else "pillar_crack"


class ChartPointSpec(BaseModel):
    label: str
    value: float
    display_value: Optional[str] = None
    accent: bool = False


class BreakingDataChartSpec(BaseModel):
    chart_kind: Literal["line", "bars", "versus"] = "line"
    layout_variant: Optional[BreakingDataChartVariant] = None
    unit: str = "%"
    points: list[ChartPointSpec] = Field(default_factory=list, max_length=8)
    secondary_points: list[ChartPointSpec] = Field(default_factory=list, max_length=8)
    inflection_label: Optional[str] = None

    @field_validator("layout_variant", mode="before")
    @classmethod
    def _coerce_layout_variant(cls, v: Any) -> Optional[str]:
        s = str(v or "").strip()
        return s if s in ACT_LAYOUT_VARIANTS["BreakingDataChart"] else None

    @model_validator(mode="after")
    def _resolve_default_layout_variant(self) -> "BreakingDataChartSpec":
        if self.layout_variant is None:
            if self.chart_kind == "versus":
                self.layout_variant = "split_duel"
            elif self.chart_kind == "bars":
                self.layout_variant = "vertical_bars"
            else:
                self.layout_variant = "divergence_curve"
        return self


class TerminalRiskRowSpec(BaseModel):
    label: str
    status: str
    severity: Literal["neutral", "lime", "danger_rose"] = "neutral"


class TerminalRiskPanelSpec(BaseModel):
    panel_title: str = "PAINEL DE RISCO"
    rows: list[TerminalRiskRowSpec] = Field(default_factory=list, max_length=5)
    intensity_label: Optional[str] = None


class ClosingCTASpec(BaseModel):
    engagement_question: str = ""
    cta_line: str = Field(default_factory=load_brand_cta_tagline)
    handle: str = "@rendasimplesbrasil"


ActPayloadUnion = Union[
    FullBleedEditorialSpec,
    EvidenceSpotlightSpec,
    MultiImageGridSpec,
    KineticContrastSpec,
    DominoChainSpec,
    StressFractureSpec,
    BreakingDataChartSpec,
    TerminalRiskPanelSpec,
    ClosingCTASpec,
]

ACT_SPEC_BY_TYPE: dict[str, type[BaseModel]] = {
    "FullBleedEditorial": FullBleedEditorialSpec,
    "EvidenceSpotlight": EvidenceSpotlightSpec,
    "MultiImageGrid": MultiImageGridSpec,
    "KineticContrast": KineticContrastSpec,
    "DominoChain": DominoChainSpec,
    "StressFracture": StressFractureSpec,
    "BreakingDataChart": BreakingDataChartSpec,
    "TerminalRiskPanel": TerminalRiskPanelSpec,
    "ClosingCTA": ClosingCTASpec,
}

_LEGACY_COMPONENT_TO_ACT: dict[str, ReelsActType] = {
    "FullBleedEditorial": "FullBleedEditorial",
    "SplitMediaEditorial": "FullBleedEditorial",
    "MediaShowcase": "FullBleedEditorial",
    "EvidenceSpotlight": "EvidenceSpotlight",
    "GuidedEvidenceTour": "EvidenceSpotlight",
    "NewsClipping": "EvidenceSpotlight",
    "SocialQuote": "EvidenceSpotlight",
    "BankNotification": "EvidenceSpotlight",
    "MultiImageGrid": "MultiImageGrid",
    "KineticContrast": "KineticContrast",
    "KineticBeat": "KineticContrast",
    "HeroThesisBoard": "KineticContrast",
    "CoinStack": "KineticContrast",
    "DominoChain": "DominoChain",
    "MechanismFlow": "DominoChain",
    "AnimatedNodeNetwork": "DominoChain",
    "GenerativeMotion": "DominoChain",
    "StressFracture": "StressFracture",
    "BreakingDataChart": "BreakingDataChart",
    "ProgressiveLineChart": "BreakingDataChart",
    "AnimatedVersusDuel": "BreakingDataChart",
    "ComparisonScale": "BreakingDataChart",
    "RateMagnifier": "BreakingDataChart",
    "TerminalRiskPanel": "TerminalRiskPanel",
    "SpotlightLadder": "TerminalRiskPanel",
    "TimelineCounter": "TerminalRiskPanel",
    "ReceiptRollout": "TerminalRiskPanel",
    "ClosingCTA": "ClosingCTA",
    "CharacterInsight": "ClosingCTA",
}


def resolve_act_type_for_scene(data: dict[str, Any]) -> ReelsActType:
    raw_act = str(data.get("act_type") or "").strip()
    imgs = [m for m in (data.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
    if raw_act in ACT_SPEC_BY_TYPE:
        if raw_act == "FullBleedEditorial" and len(imgs) == 1 and is_evidence_media_item(imgs[0]):
            return "EvidenceSpotlight"
        return raw_act  # type: ignore[return-value]
    comp = str(data.get("visual_component") or "").strip()
    if comp == "GenerativeMotion" and len(imgs) == 1:
        comp = "FullBleedEditorial"
    mapped = _LEGACY_COMPONENT_TO_ACT.get(comp, "KineticContrast")
    if mapped == "FullBleedEditorial" and len(imgs) == 1 and is_evidence_media_item(imgs[0]):
        return "EvidenceSpotlight"
    return mapped


class ReelsScene(BaseModel):
    index: int = Field(ge=1, le=24)
    tag: str
    headline: str
    highlight_value: Optional[str] = None
    sub_label: Optional[str] = None
    act_type: ReelsActType = "KineticContrast"
    act_payload: Optional[ActPayloadUnion] = None
    action_word: Optional[str] = Field(
        default=None,
        description="Palavra de spoken_segments.display_text que dispara a mudança de estado da cena (nunca nas 2 últimas palavras)",
    )
    sfx_cue: SfxCue = "whoosh"
    visual_component: ReelsVisualComponent = "KineticContrast"
    prop_id: Optional[PropId] = None
    transition: ReelsTransition = "camera_pan"
    camera_move: ReelsCameraMove = "push_in"
    surface_theme: ReelsSurfaceTheme = "auto"
    media_query: Optional[str] = None
    sfx: SfxCue = "whoosh"
    visual_data: dict[str, Any] = Field(default_factory=dict)
    visual_beats: list[VisualBeat] = Field(default_factory=list)
    media_images: list[MediaImageItem] = Field(default_factory=list)
    news_clipping: Optional[NewsClipping] = None
    social_quote: Optional[SocialQuote] = None
    spoken_segments: list[SpokenSegment] = Field(min_length=1, max_length=6)

    @model_validator(mode="before")
    @classmethod
    def normalize_act_contract(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        out = dict(data)
        act_type = resolve_act_type_for_scene(out)
        out["act_type"] = act_type
        raw_comp = str(out.get("visual_component") or "").strip()
        if not raw_comp or raw_comp == "GenerativeMotion":
            out["visual_component"] = act_type

        raw_cue = out.get("sfx_cue") or out.get("sfx") or "whoosh"
        if raw_cue not in ("whoosh", "pop", "tick", "none"):
            raw_cue = "whoosh"
        out["sfx_cue"] = raw_cue
        out["sfx"] = raw_cue

        raw_payload = out.get("act_payload")
        spec_cls = ACT_SPEC_BY_TYPE[act_type]
        if isinstance(raw_payload, BaseModel):
            raw_payload = raw_payload.model_dump()
        if isinstance(raw_payload, dict):
            out["act_payload"] = spec_cls.model_validate(raw_payload)
        else:
            out["act_payload"] = spec_cls()
        return out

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
        self.action_word = sanitize_action_word(
            self.action_word,
            self.full_display_text,
            fallback_pick=False,
        )
        self.sfx = self.sfx_cue
        return self

    @property
    def full_display_text(self) -> str:
        return " ".join(seg.display_text for seg in self.spoken_segments).strip()

    @property
    def full_spoken_text(self) -> str:
        return " ".join(seg.spoken_text for seg in self.spoken_segments).strip()


class ReelsScript(BaseModel):
    topic: str
    reel_preset: ReelPreset = "editorial_news"
    direction_mode: ReelPreset = "editorial_news"
    visual_style: UnifiedVisualStyle = "editorial_grifado"
    caption_mode: ReelsCaptionMode = "progressive_clean"
    bgm_track: str = Field(default_factory=lambda: default_bgm_track_for_preset("editorial_news"))
    voice_pace: float = Field(default=1.00, ge=0.85, le=1.25)
    scenes: list[ReelsScene] = Field(min_length=5, max_length=24)
    instagram_caption: str

    @model_validator(mode="before")
    @classmethod
    def coerce_reel_preset_and_direction_mode(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        out = dict(data)
        raw_preset = str(out.get("reel_preset") or "").strip().lower()
        raw_dir = str(out.get("direction_mode") or "").strip().lower()
        if raw_preset in _REEL_PRESET_ALIASES:
            resolved = _REEL_PRESET_ALIASES[raw_preset]
        elif raw_dir in _REEL_PRESET_ALIASES:
            resolved = _REEL_PRESET_ALIASES[raw_dir]
        else:
            resolved = infer_reel_preset_from_scenes(out.get("scenes"))
        out["reel_preset"] = resolved
        out["direction_mode"] = resolved
        if not str(out.get("bgm_track") or "").strip():
            out["bgm_track"] = default_bgm_track_for_preset(resolved)
        return out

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
        if s == "none":
            return "none"
        tracks = [t for t in discover_bgm_tracks() if t["id"] != "none"]
        if not tracks:
            return "none"
        for t in tracks:
            if s == t["id"] or s == t["filename"]:
                return t["id"]
        return tracks[0]["id"]

    @field_validator("instagram_caption")
    @classmethod
    def append_cvm_if_missing(cls, v: str) -> str:
        return _ensure_cvm_disclaimer(v)

    @model_validator(mode="after")
    def normalize_indices(self) -> "ReelsScript":
        for idx, scene in enumerate(self.scenes, start=1):
            scene.index = idx
        return self
