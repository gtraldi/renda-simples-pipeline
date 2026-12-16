import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";

export const { fontFamily: FONT_DISPLAY } = loadJakarta("normal", {
  weights: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
});

loadJakarta("italic", {
  weights: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
});

export const { fontFamily: FONT_SERIF } = loadNewsreader("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

loadNewsreader("italic", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const PALETTE = {
  paper: "#F6F5F1",
  white: "#FFFFFF",
  navy: "#0B1F3A",
  desk: "#070D17",
  slate: "#1E3A5F",
  slateLight: "#94A3B8",
  lime: "#B6F23C",
  carbon: "#070D17",
  inkDark: "#070D17",
  inkCard: "#0E1726",
  borderLight: "#D6D3CB",
  borderSoft: "#E4E2DB",
  textMuted: "#64748B",
  success: "#10B981",
  danger: "#E11D48",
  dangerSoft: "#FFF1F2",
  limeSoft: "rgba(182, 242, 60, 0.22)",
};

export const REELS_SAFE_ZONE = {
  SAFE_TOP: 180,
  SAFE_BOTTOM: 360,
  SAFE_RIGHT: 140,
  SAFE_LEFT: 72,
  CAPTION_TOP: 1360,
  CAPTION_BOTTOM: 1520,
  CAPTION_HEIGHT: 160,
} as const;

export const REELS_STAGE = {
  width: 936,
  left: REELS_SAFE_ZONE.SAFE_LEFT,
  right: REELS_SAFE_ZONE.SAFE_LEFT,
  top: 220,
  bottom: 1320,
  height: 1100,
  tickerTop: REELS_SAFE_ZONE.SAFE_TOP,
  tickerStageTop: 248,
  tickerStageHeight: 1072,
} as const;

export interface ChartBarItem {
  label: string;
  value: number;
  display_value: string;
  accent?: boolean;
}

export interface StepItem {
  number: string;
  title: string;
  detail: string;
}

export interface ReceiptRow {
  label: string;
  value: string;
  is_deduction?: boolean;
  is_total?: boolean;
}

export type MediaAssetType = "photo" | "portrait" | "logo" | "screenshot" | "chart";
export type MediaFitMode = "auto" | "contain" | "cover" | "overlay_pill" | "overlay_circle" | "badge";
export type UnifiedVisualStyle =
  | "editorial_fullbleed"
  | "editorial_grifado"
  | "editorial_split"
  | "editorial_split_dark"
  | "social_thread";

export type CarouselVisualStyle = UnifiedVisualStyle;
export type RadarVisualStyle = UnifiedVisualStyle;

export type SignaturePosition = "auto" | "top_right" | "bottom_right" | "below_text";

const VISUAL_STYLE_ALIASES: Record<string, UnifiedVisualStyle> = {
  editorial_fullbleed: "editorial_fullbleed",
  editorial_grifado: "editorial_grifado",
  editorial_split: "editorial_split",
  editorial_split_dark: "editorial_split_dark",
  social_thread: "social_thread",
  radar_breaking: "editorial_fullbleed",
  editorial_journal: "editorial_fullbleed",
  dark_cover_bold: "editorial_fullbleed",
  finclass_highlight: "editorial_grifado",
  editorial_clean: "editorial_split",
  split_compare: "editorial_split",
  radar_data: "editorial_split",
  radar_split: "editorial_split",
  radar_carbon: "editorial_split_dark",
  thread_minimal: "social_thread",
  radar_thread: "social_thread",
};

export function normalizeVisualStyle(raw?: string | null): UnifiedVisualStyle {
  const key = String(raw || "").trim();
  if (!key || key === "auto") return "editorial_fullbleed";
  return VISUAL_STYLE_ALIASES[key] || "editorial_fullbleed";
}

export function isDarkVisualStyle(raw?: string | null): boolean {
  const style = normalizeVisualStyle(raw);
  return style !== "editorial_split";
}

export type MediaLayoutMode =
  | "auto"
  | "hero_backdrop"
  | "split_columns"
  | "framed_card"
  | "split_wide"
  | "media_single"
  | "media_pair"
  | "split_card_text"
  | "quote_card"
  | "timeline_row"
  | "editorial_below"
  | "hero_backdrop_with_badge"
  | "split_portraits_with_badge"
  | "rounded_landscape_card"
  | "photo_and_chart_split"
  | "evidence_single"
  | "evidence_pair"
  | "split_photo_and_quote"
  | "portrait_quote_card"
  | "photo_below_text";

export interface MediaImageItem {
  url: string;
  caption?: string | null;
  media_type?: MediaAssetType | null;
  fit_mode?: MediaFitMode | null;
  focal_x?: number | null;
  focal_y?: number | null;
  zoom?: number | null;
  width?: number | null;
  height?: number | null;
  aspect_ratio?: number | null;
  orientation?: "portrait" | "square" | "wide" | null;
  has_alpha?: boolean;
}

export interface NewsClipping {
  outlet: string;
  headline: string;
  date_label?: string | null;
  highlight_phrase?: string | null;
}

export interface SocialQuote {
  author_name: string;
  handle?: string | null;
  avatar_url?: string | null;
  original_text: string;
  translated_text?: string | null;
  platform?: "X" | "Declaração" | "Relatório";
}

export type CarouselArchetype =
  | "cover_hook"
  | "editorial_statement"
  | "media_focus"
  | "quote_highlight"
  | "context_alert"
  | "data_comparison"
  | "step_by_step"
  | "myth_vs_truth"
  | "receipt_breakdown"
  | "closing_cta";

export interface CarouselSlideData {
  index: number;
  archetype: CarouselArchetype;
  kicker: string;
  headline: string;
  body_text: string;
  highlight_metric?: string | null;
  highlight_label?: string | null;
  prop_id?: string | null;
  chart_items?: ChartBarItem[];
  steps?: StepItem[];
  receipt_rows?: ReceiptRow[];
  myth_text?: string | null;
  truth_text?: string | null;
  swipe_hook?: string | null;
  info_note?: string | null;
  source_note?: string | null;
  media_layout?: MediaLayoutMode | null;
  media_images?: MediaImageItem[];
  news_clipping?: NewsClipping | null;
  social_quote?: SocialQuote | null;
}

export interface CarouselSlideCompProps {
  slide: CarouselSlideData;
  totalSlides: number;
  topic: string;
  visualStyle?: UnifiedVisualStyle | string;
  signaturePosition?: SignaturePosition | string;
  footerTag?: string | null;
}

export interface RadarPostCompProps {
  visual_style?: UnifiedVisualStyle | string;
  signature_position?: SignaturePosition | string;
  caption_style?: string;
  media_layout?: MediaLayoutMode | null;
  footer_tag?: string | null;
  kicker: string;
  headline: string;
  hero_number?: string | null;
  hero_label?: string | null;
  summary_lines: string[];
  comparison_items?: ChartBarItem[];
  source_label: string;
  prop_id?: string | null;
  media_images?: MediaImageItem[];
  news_clipping?: NewsClipping | null;
  social_quote?: SocialQuote | null;
}

export interface DisplayWordTiming {
  word: string;
  start_s: number;
  end_s: number;
  scene_index: number;
}

export interface SceneSegmentTiming {
  segment_index: number;
  start_s: number;
  end_s: number;
  start_frame: number;
  end_frame: number;
}

export interface SceneTiming {
  scene_index: number;
  start_s: number;
  end_s: number;
  start_frame: number;
  end_frame: number;
  action_frame?: number;
  segments?: SceneSegmentTiming[];
}

export type ReelPreset = "editorial_news" | "motion_explainer";
export type ReelsDirectionMode =
  | ReelPreset
  | "adaptive_director"
  | "explainer_editorial"
  | "motion_graphics"
  | "radar_news"
  | "kinetic_punch";
export type ReelsCaptionMode = "progressive_clean" | "highlighted_strip";
export type ReelsTransitionMode = "camera_pan" | "dissolve" | "contrast_flip" | "push" | "slide" | "whip";
export type ReelsCameraMove = "push_in" | "pull_out" | "pan_right" | "pan_down" | "zoom_through" | "focus_tour";
export type ReelsSurfaceTheme = "auto" | "dark" | "paper" | "lime";
export type SfxCue = "whoosh" | "pop" | "tick" | "none";

export type ReelsActType =
  | "FullBleedEditorial"
  | "EvidenceSpotlight"
  | "MultiImageGrid"
  | "KineticContrast"
  | "DominoChain"
  | "StressFracture"
  | "BreakingDataChart"
  | "TerminalRiskPanel"
  | "ClosingCTA";

export type ReelsLegacyVisualComponent =
  | "GenerativeMotion"
  | "SplitMediaEditorial"
  | "AnimatedNodeNetwork"
  | "AnimatedVersusDuel"
  | "MechanismFlow"
  | "GuidedEvidenceTour"
  | "HeroThesisBoard"
  | "MediaShowcase"
  | "BankNotification"
  | "ReceiptRollout"
  | "ComparisonScale"
  | "RateMagnifier"
  | "CoinStack"
  | "CharacterInsight"
  | "NewsClipping"
  | "SocialQuote"
  | "ProgressiveLineChart"
  | "SpotlightLadder"
  | "TimelineCounter"
  | "KineticBeat";

export interface FullBleedEditorialSpec {
  stamp_text?: string | null;
  highlight_mode?: "none" | "stamp" | "highlighter" | "strike";
  focal_y?: number;
}

export interface EvidenceSpotlightSpec {
  focus_region?: "top" | "center" | "bottom";
  highlight_phrase?: string | null;
  source_label?: string | null;
}

export interface MultiImageGridSpec {
  entity_labels?: string[];
}

export type BreakingDataChartVariant = "vertical_bars" | "divergence_curve" | "split_duel";
export type KineticContrastVariant = "strike_reveal" | "split_contrast" | "monumental_stat";
export type DominoChainVariant = "tilting_row" | "vertical_cascade";
export type StressFractureVariant = "pillar_crack" | "scale_tilt";

export interface KineticContrastSpec {
  false_premise?: string | null;
  true_premise?: string;
  strike_style?: "highlighter" | "danger_strike" | "none";
  layout_variant?: KineticContrastVariant;
}

export interface DominoChainSpec {
  blocks?: string[];
  impact_label?: string | null;
  layout_variant?: DominoChainVariant;
}

export interface StressFractureSpec {
  load_label?: string;
  pillar_label?: string;
  fracture_risk?: string;
  accent_tone?: "danger_rose" | "lime";
  layout_variant?: StressFractureVariant;
}

export interface ChartPointSpec {
  label: string;
  value: number;
  display_value?: string | null;
  accent?: boolean;
}

export interface BreakingDataChartSpec {
  chart_kind?: "line" | "bars" | "versus";
  layout_variant?: BreakingDataChartVariant;
  unit?: string;
  points?: ChartPointSpec[];
  secondary_points?: ChartPointSpec[];
  inflection_label?: string | null;
}

export interface TerminalRiskRowSpec {
  label: string;
  status: string;
  severity?: "neutral" | "lime" | "danger_rose";
}

export interface TerminalRiskPanelSpec {
  panel_title?: string;
  rows?: TerminalRiskRowSpec[];
  intensity_label?: string | null;
}

export interface ClosingCTASpec {
  engagement_question?: string;
  cta_line?: string;
  handle?: string;
}

export type ReelsActPayload =
  | FullBleedEditorialSpec
  | EvidenceSpotlightSpec
  | MultiImageGridSpec
  | KineticContrastSpec
  | DominoChainSpec
  | StressFractureSpec
  | BreakingDataChartSpec
  | TerminalRiskPanelSpec
  | ClosingCTASpec
  | Record<string, any>;

export interface VisualBeatData {
  text: string;
  trigger_word?: string | null;
  accent_value?: string | null;
}

export const SPRING_SNAPPY = { damping: 16, stiffness: 170, mass: 0.9 };
export const SPRING_EDITORIAL = { damping: 18, stiffness: 120, mass: 1.0 };
export const SPRING_CAMERA = { damping: 22, stiffness: 90, mass: 1.1 };

export function easeOutExpo(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export interface ReelsSceneData {
  index: number;
  tag: string;
  headline: string;
  highlight_value?: string | null;
  sub_label?: string | null;
  act_type?: ReelsActType;
  act_payload?: ReelsActPayload | null;
  action_word?: string | null;
  sfx_cue?: SfxCue;
  visual_component?: ReelsActType | ReelsLegacyVisualComponent;
  prop_id?: string | null;
  transition: ReelsTransitionMode;
  camera_move?: ReelsCameraMove;
  surface_theme?: ReelsSurfaceTheme;
  media_query?: string | null;
  sfx?: SfxCue;
  visual_data?: Record<string, any>;
  visual_beats?: VisualBeatData[];
  media_images?: MediaImageItem[];
  news_clipping?: NewsClipping | null;
  social_quote?: SocialQuote | null;
}

export interface ReelsVideoCompProps {
  topic: string;
  reelPreset?: ReelPreset | string | null;
  directionMode?: ReelsDirectionMode | string | null;
  visualStyle?: UnifiedVisualStyle | string | null;
  captionMode?: ReelsCaptionMode | string | null;
  bgmTrack?: "editorial_pulse" | "calm_ambient" | "none" | string | null;
  scenes: ReelsSceneData[];
  alignment: {
    fps: number;
    total_duration_s: number;
    total_frames: number;
    scenes: SceneTiming[];
    display_words: DisplayWordTiming[];
  };
  audioFile: string;
  showSafeZone?: boolean;
}
