import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  BreakingDataChartSpec,
  ChartPointSpec,
  ClosingCTASpec,
  DisplayWordTiming,
  DominoChainSpec,
  EvidenceSpotlightSpec,
  FullBleedEditorialSpec,
  KineticContrastSpec,
  MultiImageGridSpec,
  ReelsActPayload,
  ReelsActType,
  ReelsSceneData,
  SPRING_CAMERA,
  SPRING_EDITORIAL,
  SPRING_SNAPPY,
  SceneTiming,
  StressFractureSpec,
  TerminalRiskPanelSpec,
  TerminalRiskRowSpec,
  UnifiedVisualStyle,
} from "../../../theme/tokens";
import { cleanMediaCaption, prefersContainFit } from "../../DynamicVisuals";

/** Rejects filenames, slugs, hashes, and placeholder strings so raw metadata never renders on screen. */
export function sanitizeEditorialCaption(raw?: string | null): string {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (s.includes("_") || /\.(?:jpe?g|png|webp|gif|svg|bmp|avif)\b/i.test(s)) return "";
  if (!s.includes(" ") && s.includes("-")) return "";
  if (/[a-f0-9]{8,}/i.test(s)) return "";
  if (/^(?:screenshot|captura|screen\s*shot|img|image|photo|foto|print|upload|pasted|whatsapp|media|auto|gettyimages|item\s+\d+)\b/i.test(s)) {
    return "";
  }
  if (/\btest\b/i.test(s)) return "";
  return s;
}

/** Strips unclosed parentheses and truncates strictly on word boundaries (never mid-word). */
export function sanitizeShortText(raw?: string | null, maxChars = 26): string {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const withoutParens = s.replace(/\s*\([^)]*\)/g, "").trim();
  if (withoutParens.split(/\s+/).filter(Boolean).length >= 2) {
    s = withoutParens;
  }
  s = s.replace(/\s*\([^)]*$/g, "").trim();
  if (s.length <= maxChars) return s.replace(/[,;:\-(]+$/g, "").trim();
  const words = s.split(/\s+/);
  let out = "";
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > maxChars && out) break;
    out = next;
  }
  return out.replace(/[,;:\-(]+$/g, "").trim();
}

export interface ReelsActProps<TPayload = ReelsActPayload> {
  scene: ReelsSceneData;
  payload: TPayload;
  surface: "dark" | "paper" | "lime";
  durationFrames: number;
  actionFrame: number;
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  visualStyle: UnifiedVisualStyle;
  sceneIdx: number;
}

/** Shared continuous 3-phase spring progression: staggered entrance -> actionFrame climax -> consequence drift. */
export function useActPhases(actionFrame: number, durationFrames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeDur = Math.max(30, durationFrames);
  const clampedAction = Math.max(6, Math.min(safeDur - 8, actionFrame));

  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });
  const actionP =
    frame >= clampedAction
      ? spring({ frame: frame - clampedAction, fps, config: SPRING_SNAPPY })
      : 0;
  const afterDelay = clampedAction + 12;
  const afterP =
    frame >= afterDelay
      ? spring({ frame: frame - afterDelay, fps, config: SPRING_CAMERA })
      : 0;
  const drift = spring({
    frame,
    fps,
    config: { damping: 200, stiffness: 10, mass: 2.5 },
  });

  return { frame, fps, enter, actionP, afterP, drift };
}

const VALID_ACT_TYPES: ReadonlySet<ReelsActType> = new Set([
  "FullBleedEditorial",
  "EvidenceSpotlight",
  "MultiImageGrid",
  "KineticContrast",
  "DominoChain",
  "StressFracture",
  "BreakingDataChart",
  "TerminalRiskPanel",
  "ClosingCTA",
]);

const LEGACY_TO_ACT: Record<string, ReelsActType> = {
  FullBleedEditorial: "FullBleedEditorial",
  SplitMediaEditorial: "FullBleedEditorial",
  MediaShowcase: "FullBleedEditorial",
  EvidenceSpotlight: "EvidenceSpotlight",
  GuidedEvidenceTour: "EvidenceSpotlight",
  NewsClipping: "EvidenceSpotlight",
  SocialQuote: "EvidenceSpotlight",
  BankNotification: "EvidenceSpotlight",
  MultiImageGrid: "MultiImageGrid",
  KineticContrast: "KineticContrast",
  KineticBeat: "KineticContrast",
  HeroThesisBoard: "KineticContrast",
  CoinStack: "KineticContrast",
  DominoChain: "DominoChain",
  MechanismFlow: "DominoChain",
  AnimatedNodeNetwork: "DominoChain",
  GenerativeMotion: "DominoChain",
  StressFracture: "StressFracture",
  BreakingDataChart: "BreakingDataChart",
  ProgressiveLineChart: "BreakingDataChart",
  AnimatedVersusDuel: "BreakingDataChart",
  ComparisonScale: "BreakingDataChart",
  RateMagnifier: "BreakingDataChart",
  TerminalRiskPanel: "TerminalRiskPanel",
  SpotlightLadder: "TerminalRiskPanel",
  TimelineCounter: "TerminalRiskPanel",
  ReceiptRollout: "TerminalRiskPanel",
  ClosingCTA: "ClosingCTA",
  CharacterInsight: "ClosingCTA",
};

/** Resolves official ReelsActType from scene.act_type or legacy visual_component + attached media. */
export function resolveSceneActType(scene: ReelsSceneData): ReelsActType {
  const imgs = (scene.media_images || []).filter((m) => Boolean(m?.url));
  if (scene.act_type && VALID_ACT_TYPES.has(scene.act_type)) {
    if (imgs.length >= 2 && scene.act_type !== "ClosingCTA") {
      return "MultiImageGrid";
    }
    if (scene.act_type === "FullBleedEditorial" && imgs.length === 1 && prefersContainFit(imgs[0])) {
      return "EvidenceSpotlight";
    }
    return scene.act_type;
  }

  let comp = String(scene.visual_component || "").trim();
  if (comp === "GenerativeMotion" && imgs.length === 1) {
    comp = "FullBleedEditorial";
  }
  const mapped = LEGACY_TO_ACT[comp] || "KineticContrast";
  if (imgs.length >= 2 && mapped !== "ClosingCTA") {
    return "MultiImageGrid";
  }
  if (mapped === "FullBleedEditorial" && imgs.length === 1 && prefersContainFit(imgs[0])) {
    return "EvidenceSpotlight";
  }
  return mapped;
}

/** Resolves typed payload with backward-compatible hydration from visual_data & scene fields. */
export function resolveActPayload(actType: ReelsActType, scene: ReelsSceneData): ReelsActPayload {
  const raw = (scene.act_payload && typeof scene.act_payload === "object" ? scene.act_payload : {}) as Record<string, any>;
  const vd = scene.visual_data || {};
  const imgs = (scene.media_images || []).filter((m) => Boolean(m?.url));

  switch (actType) {
    case "FullBleedEditorial": {
      const p: FullBleedEditorialSpec = {
        stamp_text: raw.stamp_text ?? scene.highlight_value ?? null,
        highlight_mode: raw.highlight_mode ?? (scene.highlight_value ? "stamp" : "highlighter"),
        focal_y: typeof raw.focal_y === "number" ? raw.focal_y : imgs[0]?.focal_y ?? 20,
      };
      return p;
    }

    case "EvidenceSpotlight": {
      const p: EvidenceSpotlightSpec = {
        focus_region: raw.focus_region || "center",
        highlight_phrase:
          raw.highlight_phrase ||
          scene.news_clipping?.highlight_phrase ||
          vd.highlight_phrase ||
          scene.sub_label ||
          null,
        source_label:
          sanitizeEditorialCaption(
            raw.source_label ||
              scene.news_clipping?.outlet ||
              scene.social_quote?.author_name ||
              (imgs[0]?.caption ? cleanMediaCaption(imgs[0].caption) : null),
          ) || null,
      };
      return p;
    }

    case "MultiImageGrid": {
      const p: MultiImageGridSpec = {
        entity_labels:
          Array.isArray(raw.entity_labels) && raw.entity_labels.length > 0
            ? raw.entity_labels.map((lbl: any) => sanitizeEditorialCaption(String(lbl || "")))
            : imgs.slice(0, 4).map((m) => sanitizeEditorialCaption(cleanMediaCaption(m.caption))),
      };
      return p;
    }

    case "KineticContrast": {
      const lines = Array.isArray(vd.lines) ? vd.lines.map((l: any) => String(l || "").trim()).filter(Boolean) : [];
      const p: KineticContrastSpec = {
        false_premise: raw.false_premise ?? (scene.sub_label && lines.length === 0 ? scene.sub_label : null),
        true_premise: raw.true_premise || lines.join(" ") || String(vd.quote || scene.headline || ""),
        strike_style: raw.strike_style || (raw.false_premise ? "danger_strike" : "highlighter"),
        layout_variant: raw.layout_variant || "strike_reveal",
      };
      return p;
    }

    case "DominoChain": {
      const nodes = Array.isArray(vd.nodes) ? vd.nodes : [];
      const blocks =
        Array.isArray(raw.blocks) && raw.blocks.length > 0
          ? raw.blocks
          : nodes.length > 0
            ? nodes.slice(0, 4).map((n: any) => String(n?.title || "").trim()).filter(Boolean)
            : [scene.headline, scene.sub_label || "Transmissão", scene.highlight_value || "Impacto real"];
      const p: DominoChainSpec = {
        blocks: blocks.slice(0, 4),
        impact_label: raw.impact_label ?? scene.highlight_value ?? scene.sub_label ?? null,
        layout_variant: raw.layout_variant || "tilting_row",
      };
      return p;
    }

    case "StressFracture": {
      const p: StressFractureSpec = {
        load_label: raw.load_label || scene.highlight_value || scene.headline || "Pressão",
        pillar_label: raw.pillar_label || scene.sub_label || "Estrutura",
        fracture_risk: raw.fracture_risk || "Ponto crítico",
        accent_tone: raw.accent_tone === "lime" ? "lime" : "danger_rose",
        layout_variant: raw.layout_variant || "pillar_crack",
      };
      return p;
    }

    case "BreakingDataChart": {
      const pts: ChartPointSpec[] =
        Array.isArray(raw.points) && raw.points.length > 0
          ? raw.points
          : Array.isArray(vd.points) && vd.points.length > 0
            ? vd.points
            : Array.isArray(vd.items) && vd.items.length > 0
              ? vd.items.map((it: any) => ({
                  label: String(it.label || ""),
                  value: Number(it.value) || 0,
                  display_value: it.display_value,
                  accent: Boolean(it.accent),
                }))
              : vd.left_label || vd.nominal_label
                ? [
                    {
                      label: String(vd.left_label || vd.nominal_label || "Base"),
                      value: Number(vd.left_share ?? 30),
                      display_value: String(vd.left_value || vd.nominal_value || "—"),
                      accent: false,
                    },
                    {
                      label: String(vd.right_label || vd.real_label || "Alternativa"),
                      value: Number(vd.right_share ?? 70),
                      display_value: String(vd.right_value || vd.real_value || scene.highlight_value || "—"),
                      accent: true,
                    },
                  ]
                : [];
      const secPts: ChartPointSpec[] = Array.isArray(raw.secondary_points)
        ? raw.secondary_points
        : Array.isArray(vd.secondary_points)
          ? vd.secondary_points
          : [];
      const inferredKind =
        raw.chart_kind ||
        (vd.left_label || vd.nominal_label ? "versus" : Array.isArray(vd.items) ? "bars" : "line");
      const defaultVariant =
        inferredKind === "versus" ? "split_duel" : inferredKind === "bars" ? "vertical_bars" : "divergence_curve";
      const p: BreakingDataChartSpec = {
        chart_kind: inferredKind,
        layout_variant: raw.layout_variant || defaultVariant,
        unit: raw.unit ?? vd.unit ?? "%",
        points: pts.slice(0, 8),
        secondary_points: secPts.slice(0, 8),
        inflection_label: raw.inflection_label ?? vd.end_label ?? vd.verdict ?? scene.highlight_value ?? null,
      };
      return p;
    }

    case "TerminalRiskPanel": {
      const legacyItems = Array.isArray(vd.items) ? vd.items : Array.isArray(vd.rows) ? vd.rows : [];
      const rows: TerminalRiskRowSpec[] =
        Array.isArray(raw.rows) && raw.rows.length > 0
          ? raw.rows
          : legacyItems.length > 0
            ? legacyItems.slice(0, 5).map((it: any, idx: number) => ({
                label: String(it.label || it.title || `Item ${idx + 1}`),
                status: String(it.status || it.value || it.badge || "ATIVO"),
                severity: it.is_total ? "lime" : it.is_deduction ? "danger_rose" : idx === 0 ? "lime" : "neutral",
              }))
            : [
                { label: scene.headline, status: "EM FOCO", severity: "lime" },
                { label: scene.sub_label || "Monitoramento", status: "ATIVO", severity: "neutral" },
              ];
      const p: TerminalRiskPanelSpec = {
        panel_title: raw.panel_title || vd.title || scene.tag || "PAINEL DE RISCO",
        rows: rows.slice(0, 5),
        intensity_label: raw.intensity_label ?? scene.highlight_value ?? null,
      };
      return p;
    }

    case "ClosingCTA": {
      const p: ClosingCTASpec = {
        engagement_question: raw.engagement_question || scene.headline || "O que você acha desse movimento?",
        cta_line: raw.cta_line || String(vd.quote || "Segue a Renda Simples para acompanhar o mercado sem ruído."),
        handle: raw.handle || "@rendasimplesbrasil",
      };
      return p;
    }
  }
}
