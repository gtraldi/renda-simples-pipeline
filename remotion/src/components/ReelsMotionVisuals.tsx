import React from "react";
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { evolvePath } from "@remotion/paths";
import { RichText, resolveMediaSrc } from "./DynamicVisuals";
import {
  HighlightSweep,
  SmartReelsMediaFrame,
  SmartZeroCropImage,
  cleanMediaCaption,
  resolveWordTriggerFrame,
  useStepActivationSprings,
  useSubBeatIndex,
} from "./FluidCameraWorld";
import {
  DisplayWordTiming,
  FONT_DISPLAY,
  MediaImageItem,
  PALETTE,
  SPRING_EDITORIAL,
  SPRING_SNAPPY,
  SceneTiming,
  VisualBeatData,
  easeOutExpo,
} from "../theme/tokens";

interface LinePoint {
  label: string;
  value: number;
}

function formatPtNumber(value: number, decimals = 0): string {
  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== undefined ? `${grouped},${decPart}` : grouped;
}

/** Fritsch-Carlson Monotone Cubic Hermite spline: honest upward acceleration without flat S-curve shelves. */
function buildPolylinePath(coords: Array<{ x: number; y: number }>): string {
  const n = coords.length;
  if (n === 0) return "";
  if (n === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L ${coords[1].x.toFixed(1)} ${coords[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = Math.max(0.001, coords[i + 1].x - coords[i].x);
    dx.push(h);
    slopes.push((coords[i + 1].y - coords[i].y) / h);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) * 0.5;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const norm = Math.hypot(a, b);
      if (norm > 3) {
        const tau = 3 / norm;
        tangents[i] = tau * a * slopes[i];
        tangents[i + 1] = tau * b * slopes[i];
      }
    }
  }

  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i];
    const cp1x = coords[i].x + h / 3;
    const cp1y = coords[i].y + (tangents[i] * h) / 3;
    const cp2x = coords[i + 1].x - h / 3;
    const cp2y = coords[i + 1].y - (tangents[i + 1] * h) / 3;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${coords[i + 1].x.toFixed(1)} ${coords[i + 1].y.toFixed(1)}`;
  }
  return d;
}

function surfaceTokens(darkSurface: boolean) {
  return {
    cardBg: darkSurface ? PALETTE.inkCard : PALETTE.white,
    cardSoftBg: darkSurface ? "rgba(255, 255, 255, 0.04)" : "#F8FAFC",
    cardActiveBg: darkSurface ? "rgba(182, 242, 60, 0.12)" : "rgba(182, 242, 60, 0.24)",
    border: darkSurface ? "rgba(255, 255, 255, 0.13)" : PALETTE.borderLight,
    textPrimary: darkSurface ? PALETTE.white : PALETTE.carbon,
    textSecondary: darkSurface ? "#CBD5E1" : "#334155",
    textMuted: darkSurface ? PALETTE.slateLight : PALETTE.textMuted,
    accentText: darkSurface ? PALETTE.lime : PALETTE.carbon,
    shadow: darkSurface ? "0 20px 48px rgba(0, 0, 0, 0.45)" : "0 16px 36px rgba(7, 13, 23, 0.08)",
  };
}

/** Shared Word-Locked Progressive Beats Stack with Demote/Handoff Lifecycle (Zero Blank Spaces). */
export const ProgressiveBeatsStack: React.FC<{
  beats: VisualBeatData[];
  sceneWords: DisplayWordTiming[];
  sceneStartS: number;
  durationFrames: number;
  darkSurface: boolean;
  compact?: boolean;
}> = ({ beats, sceneWords, sceneStartS, durationFrames, darkSurface, compact = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);
  const items = (beats || []).slice(0, 3);
  if (items.length === 0) return null;

  const triggerFrames = items.map((b, idx) =>
    resolveWordTriggerFrame(
      sceneWords,
      sceneStartS,
      fps,
      durationFrames,
      b.trigger_word,
      idx === 0 ? 0.04 : Math.min(0.75, (idx / items.length) * 0.85),
    ),
  );

  let activeIdx = 0;
  for (let i = 0; i < triggerFrames.length; i++) {
    if (frame >= triggerFrames[i]) activeIdx = i;
  }

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: compact ? 12 : 16 }}>
      {items.map((beat, idx) => {
        const tf = triggerFrames[idx];
        const nextTf = idx < triggerFrames.length - 1 ? triggerFrames[idx + 1] : durationFrames + 30;
        const enter = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_EDITORIAL }) : 0;
        const demote = frame >= nextTf ? spring({ frame: frame - nextTf, fps, config: { damping: 20, stiffness: 145 } }) : 0;
        const activeP = Math.max(0, Math.min(1, enter * (1 - demote)));
        const isActive = activeP > 0.45;
        const scale = 0.96 + 0.04 * enter + 0.014 * activeP - 0.025 * demote;
        const opacity = frame < tf ? 0 : Math.max(0, Math.min(1, enter * (1 - 0.22 * demote)));

        return (
          <div
            key={idx}
            style={{
              width: "100%",
              backgroundColor: isActive ? tk.cardActiveBg : tk.cardBg,
              border: isActive ? `2px solid ${PALETTE.lime}` : `1.5px solid ${tk.border}`,
              borderRadius: 18,
              padding: compact ? "15px 20px" : "18px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              opacity,
              transform: `translateY(${((1 - enter) * 22).toFixed(2)}px) scale(${scale.toFixed(4)})`,
              boxShadow: isActive && darkSurface ? "0 12px 30px rgba(182, 242, 60, 0.14)" : tk.shadow,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 14, flex: 1 }}>
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  backgroundColor: isActive ? PALETTE.lime : darkSurface ? "rgba(255,255,255,0.10)" : "#E2E8F0",
                  color: isActive ? PALETTE.carbon : tk.textPrimary,
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 15,
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  marginTop: 2,
                }}
              >
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: compact ? 22 : 25,
                  fontWeight: isActive ? 700 : 600,
                  color: tk.textPrimary,
                  lineHeight: 1.32,
                }}
              >
                <RichText text={beat.text} strongColor={darkSurface ? PALETTE.lime : PALETTE.carbon} />
              </span>
            </div>
            {beat.accent_value ? (
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 18,
                  fontWeight: 800,
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.carbon,
                  padding: "6px 14px",
                  borderRadius: 999,
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {beat.accent_value}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

/** 1. SplitMediaEditorial: Proportional Non-Cropped Web Photo + Word-Locked Progressive Beats. */
export const SplitMediaEditorialVisual: React.FC<{
  images: MediaImageItem[];
  beats: VisualBeatData[];
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
  subLabel?: string | null;
  highlightValue?: string | null;
}> = ({ images, beats, sceneWords, sceneTiming, durationFrames, darkSurface, subLabel, highlightValue }) => {
  const primary = images?.[0];
  const subBeatIdx = useSubBeatIndex(sceneTiming, durationFrames, Math.max(1, beats.length));
  const effectiveBeats: VisualBeatData[] =
    beats.length > 0
      ? beats
      : subLabel
        ? [{ text: subLabel, accent_value: highlightValue }]
        : [];

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 20 }}>
      {primary?.url ? (
        <SmartReelsMediaFrame
          image={primary}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subBeatIndex={subBeatIdx}
          maxHeight={effectiveBeats.length >= 2 ? 430 : 520}
        />
      ) : null}
      <ProgressiveBeatsStack
        beats={effectiveBeats}
        sceneWords={sceneWords}
        sceneStartS={sceneTiming?.start_s || 0}
        durationFrames={durationFrames}
        darkSurface={darkSurface}
        compact={Boolean(primary?.url)}
      />
    </div>
  );
};

/** 2. GuidedEvidenceTour: Full-Readability Screenshot/Chart + Guided Optical Pan + Takeaway Bar. */
export const GuidedEvidenceTourVisual: React.FC<{
  images: MediaImageItem[];
  beats: VisualBeatData[];
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
  subLabel?: string | null;
  highlightValue?: string | null;
}> = ({ images, beats, sceneWords, sceneTiming, durationFrames, darkSurface, subLabel, highlightValue }) => {
  const primary = images?.[0];
  const subBeatIdx = useSubBeatIndex(sceneTiming, durationFrames, Math.max(2, beats.length));
  const effectiveBeats: VisualBeatData[] =
    beats.length > 0
      ? beats.slice(0, 2)
      : subLabel
        ? [{ text: subLabel, accent_value: highlightValue }]
        : [];

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 18 }}>
      {primary?.url ? (
        <SmartReelsMediaFrame
          image={primary}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subBeatIndex={subBeatIdx}
          maxHeight={560}
          guidedTour
        />
      ) : null}
      <ProgressiveBeatsStack
        beats={effectiveBeats}
        sceneWords={sceneWords}
        sceneStartS={sceneTiming?.start_s || 0}
        durationFrames={durationFrames}
        darkSurface={darkSurface}
        compact
      />
    </div>
  );
};

/** 3. MechanismFlow: Connected Causal Flow Diagram A -> B -> C with @remotion/paths SVG Connectors. */
export const MechanismFlowVisual: React.FC<{
  data: Record<string, any>;
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
  subLabel?: string | null;
}> = ({ data, sceneTiming, durationFrames, darkSurface, subLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);

  const nodes: Array<{ title: string; detail: string; badge?: string }> =
    Array.isArray(data.nodes) && data.nodes.length >= 2
      ? data.nodes.slice(0, 4)
      : [
          { title: "01. Gatilho", detail: "Evento macro ou operacional muda as expectativas", badge: "Causa" },
          { title: "02. Transmissão", detail: "O mercado reprecifica risco e taxa de desconto", badge: "Mecanismo" },
          { title: "03. Impacto Real", detail: "Reflexo direto no preço do ativo e na carteira", badge: "Efeito" },
        ];

  const { enterSprings, focusSprings } = useStepActivationSprings(nodes.length, durationFrames, sceneTiming);
  const safeDur = Math.max(30, durationFrames);

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: darkSurface ? PALETTE.lime : PALETTE.carbon,
          marginBottom: 6,
        }}
      >
        {data.title || subLabel || "COMO A ENGRENAGEM FUNCIONA"}
      </div>

      {nodes.map((node, idx) => {
        const enter = enterSprings[idx] ?? 1;
        const focusP = focusSprings[idx] ?? 0;
        const isActive = focusP > 0.4;
        const triggerF = Math.round((idx / Math.max(1, nodes.length)) * safeDur * 0.82);
        const arrowProg = easeOutExpo(
          interpolate(frame, [triggerF + 6, triggerF + 24], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        );
        const connectorPath = "M 24 0 L 24 30";
        const evolved = evolvePath(arrowProg, connectorPath);
        const cardScale = 0.97 + 0.02 * enter + 0.022 * focusP;
        const cardOpacity = Math.max(0, Math.min(1, enter * (0.76 + 0.24 * focusP)));

        return (
          <React.Fragment key={idx}>
            <div
              style={{
                width: "100%",
                backgroundColor: isActive ? tk.cardActiveBg : tk.cardBg,
                border: isActive ? `2px solid ${PALETTE.lime}` : `1.5px solid ${tk.border}`,
                borderRadius: 22,
                padding: "20px 26px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                opacity: cardOpacity,
                transform: `translateY(${((1 - enter) * 20).toFixed(2)}px) scale(${cardScale.toFixed(4)})`,
                boxShadow: isActive && darkSurface ? "0 14px 36px rgba(182, 242, 60, 0.16)" : tk.shadow,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 27, fontWeight: 800, color: tk.textPrimary, lineHeight: 1.2 }}>
                  {node.title}
                </span>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 21, fontWeight: 500, color: tk.textSecondary, lineHeight: 1.35 }}>
                  {node.detail}
                </span>
              </div>
              {node.badge ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: 17,
                    fontWeight: 800,
                    backgroundColor: isActive ? PALETTE.lime : darkSurface ? "rgba(182, 242, 60, 0.14)" : "#E2E8F0",
                    color: isActive ? PALETTE.carbon : darkSurface ? PALETTE.lime : PALETTE.carbon,
                    padding: "8px 16px",
                    borderRadius: 999,
                    whiteSpace: "nowrap",
                  }}
                >
                  {node.badge}
                </span>
              ) : null}
            </div>

            {idx < nodes.length - 1 ? (
              <div style={{ display: "flex", justifyContent: "center", height: 34 }}>
                <svg width={48} height={34} viewBox="0 0 48 34">
                  <path
                    d={connectorPath}
                    fill="none"
                    stroke={darkSurface ? PALETTE.lime : PALETTE.carbon}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeDasharray={evolved.strokeDasharray}
                    strokeDashoffset={evolved.strokeDashoffset}
                  />
                  <path
                    d="M 16 22 L 24 31 L 32 22"
                    fill="none"
                    stroke={darkSurface ? PALETTE.lime : PALETTE.carbon}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={arrowProg > 0.7 ? 1 : 0}
                  />
                </svg>
              </div>
            ) : null}
          </React.Fragment>
        );
      })}
    </div>
  );
};

/** 4. HeroThesisBoard: Full-Stage Replacement for Sparse CoinStack / CharacterInsight Boxes (Zero Blank Spaces). */
export const HeroThesisBoardVisual: React.FC<{
  data: Record<string, any>;
  beats: VisualBeatData[];
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
  highlightValue?: string | null;
  subLabel?: string | null;
}> = ({ data, beats, sceneWords, sceneTiming, durationFrames, darkSurface, highlightValue, subLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });
  const heroMetric = data.metric || highlightValue;
  const captionText = data.quote || data.caption || subLabel || "";
  const badge = data.badge || "RENDA SIMPLES • ANÁLISE";
  const sweepProgress = interpolate(frame, [10, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 22 }}>
      <div
        style={{
          width: "100%",
          backgroundColor: tk.cardBg,
          borderRadius: 26,
          padding: "32px 32px",
          borderLeft: `7px solid ${PALETTE.lime}`,
          borderTop: `1.5px solid ${tk.border}`,
          borderRight: `1.5px solid ${tk.border}`,
          borderBottom: `1.5px solid ${tk.border}`,
          boxShadow: tk.shadow,
          opacity: enter,
          transform: `translateY(${((1 - enter) * 20).toFixed(2)}px)`,
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 17,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: darkSurface ? PALETTE.lime : PALETTE.textMuted,
            marginBottom: 14,
          }}
        >
          {badge}
        </div>
        {heroMetric ? (
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 64,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: 1.06,
              color: darkSurface ? PALETTE.lime : PALETTE.carbon,
              marginBottom: captionText ? 14 : 0,
            }}
          >
            {darkSurface ? (
              heroMetric
            ) : (
              <HighlightSweep text={String(heroMetric)} progress={sweepProgress} />
            )}
          </div>
        ) : null}
        {captionText ? (
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 28,
              fontWeight: 700,
              color: tk.textPrimary,
              lineHeight: 1.36,
            }}
          >
            <RichText text={captionText} strongColor={darkSurface ? PALETTE.lime : PALETTE.carbon} />
          </div>
        ) : null}
      </div>

      <ProgressiveBeatsStack
        beats={beats}
        sceneWords={sceneWords}
        sceneStartS={sceneTiming?.start_s || 0}
        durationFrames={durationFrames}
        darkSurface={darkSurface}
      />
    </div>
  );
};

/** 5. Progressive SVG Line/Curve Chart (@deadliftdividends / @lukedavis.ig) — 100% Plus Jakarta Sans. */
export const ProgressiveLineChartVisual: React.FC<{
  data: Record<string, any>;
  durationFrames: number;
  darkSurface?: boolean;
  highlightValue?: string | null;
  subLabel?: string | null;
}> = ({ data, durationFrames, darkSurface = true, highlightValue, subLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });

  const rawPoints: LinePoint[] =
    Array.isArray(data.points) && data.points.length >= 2
      ? data.points.map((p: any, i: number) => ({
          label: String(p.label ?? `T${i + 1}`),
          value: Number(p.value) || 0,
        }))
      : [
          { label: "M0", value: 10 },
          { label: "M4", value: 24 },
          { label: "M8", value: 41 },
          { label: "M12", value: 64 },
        ];

  const secondaryPoints: LinePoint[] =
    Array.isArray(data.secondary_points) && data.secondary_points.length >= 2
      ? data.secondary_points.map((p: any, i: number) => ({
          label: String(p.label ?? `T${i + 1}`),
          value: Number(p.value) || 0,
        }))
      : [];

  const threshold =
    data.threshold && typeof data.threshold === "object" && data.threshold.value !== undefined
      ? { value: Number(data.threshold.value) || 0, label: String(data.threshold.label || "Referência") }
      : null;

  const allVals = [
    ...rawPoints.map((p) => p.value),
    ...secondaryPoints.map((p) => p.value),
    ...(threshold ? [threshold.value] : []),
  ];
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(0.001, maxVal - minVal);
  const padMin = minVal - span * 0.14;
  const padMax = maxVal + span * 0.16;
  const padSpan = Math.max(0.001, padMax - padMin);

  const W = 820;
  const H = 380;
  const padL = 28;
  const padR = 40;
  const padT = 36;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toCoords = (pts: LinePoint[]) =>
    pts.map((p, idx) => ({
      x: padL + (idx / Math.max(1, pts.length - 1)) * plotW,
      y: padT + (1 - (p.value - padMin) / padSpan) * plotH,
      label: p.label,
      value: p.value,
    }));

  const primaryCoords = toCoords(rawPoints);
  const secondaryCoords = toCoords(secondaryPoints);
  const primaryPath = buildPolylinePath(primaryCoords);
  const secondaryPath = buildPolylinePath(secondaryCoords);

  const safeDur = Math.max(30, durationFrames);
  const drawProgress = easeOutExpo(
    interpolate(frame, [Math.round(safeDur * 0.06), Math.round(safeDur * 0.78)], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );

  const evolvedPrimary = primaryPath ? evolvePath(drawProgress, primaryPath) : { strokeDasharray: undefined, strokeDashoffset: undefined };
  const evolvedSecondary = secondaryPath ? evolvePath(drawProgress, secondaryPath) : { strokeDasharray: undefined, strokeDashoffset: undefined };

  const lastPt = primaryCoords[primaryCoords.length - 1];
  const endTagOpacity = interpolate(drawProgress, [0.75, 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const thresholdY = threshold ? padT + (1 - (threshold.value - padMin) / padSpan) * plotH : null;

  const unit = String(data.unit || "");
  const endLabel =
    data.end_label ||
    highlightValue ||
    (unit === "R$"
      ? `R$ ${formatPtNumber(rawPoints[rawPoints.length - 1].value, 0)}`
      : `${formatPtNumber(rawPoints[rawPoints.length - 1].value, 1)}${unit}`);

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: tk.cardBg,
        borderRadius: 26,
        padding: "28px 30px 24px 30px",
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        opacity: enter,
        transform: `translateY(${((1 - enter) * 20).toFixed(2)}px)`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: tk.textMuted, letterSpacing: "0.04em", textTransform: "uppercase" }}>
          {data.title || subLabel || "CURVA PROGRESSIVA"}
        </span>
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 22,
            fontWeight: 800,
            color: PALETTE.carbon,
            backgroundColor: PALETTE.lime,
            padding: "6px 16px",
            borderRadius: 999,
            opacity: Math.max(0.4, endTagOpacity),
          }}
        >
          {endLabel}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", overflow: "visible" }}>
        {[0.2, 0.5, 0.8].map((ratio, idx) => {
          const y = padT + ratio * plotH;
          return <line key={idx} x1={padL} y1={y} x2={W - padR} y2={y} stroke={darkSurface ? "rgba(255,255,255,0.08)" : "rgba(7,13,23,0.08)"} strokeWidth={1.5} />;
        })}

        {threshold && thresholdY !== null ? (
          <g opacity={interpolate(frame, [10, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
            <line x1={padL} y1={thresholdY} x2={W - padR} y2={thresholdY} stroke="#E11D48" strokeWidth={2} strokeDasharray="10 8" />
            <text
              x={W - padR}
              y={thresholdY - 10}
              textAnchor="end"
              fill="#E11D48"
              fontFamily={FONT_DISPLAY}
              fontSize={17}
              fontWeight={700}
            >
              {threshold.label}
            </text>
          </g>
        ) : null}

        {secondaryPath ? (
          <path
            d={secondaryPath}
            fill="none"
            stroke="#64748B"
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={evolvedSecondary.strokeDasharray}
            strokeDashoffset={evolvedSecondary.strokeDashoffset}
          />
        ) : null}

        <path
          d={primaryPath}
          fill="none"
          stroke={darkSurface ? PALETTE.lime : PALETTE.carbon}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={evolvedPrimary.strokeDasharray}
          strokeDashoffset={evolvedPrimary.strokeDashoffset}
          style={{ filter: darkSurface ? "drop-shadow(0 0 12px rgba(182, 242, 60, 0.40))" : undefined }}
        />

        {primaryCoords.map((pt, idx) => (
          <text
            key={idx}
            x={pt.x}
            y={H - 10}
            textAnchor="middle"
            fill={darkSurface ? "rgba(226, 232, 240, 0.72)" : "#475569"}
            fontFamily={FONT_DISPLAY}
            fontSize={18}
            fontWeight={700}
          >
            {pt.label}
          </text>
        ))}

        {lastPt ? (
          <g opacity={endTagOpacity}>
            <circle cx={lastPt.x} cy={lastPt.y} r={11} fill={PALETTE.lime} stroke={PALETTE.carbon} strokeWidth={2.5} />
            <circle cx={lastPt.x} cy={lastPt.y} r={20} fill="rgba(182, 242, 60, 0.28)" />
          </g>
        ) : null}
      </svg>
    </div>
  );
};

/** 6. Progressive Spotlight Ladder (@100basispoints) — Segment-Locked & Plus Jakarta Sans. */
export const SpotlightLadderVisual: React.FC<{
  data: Record<string, any>;
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface?: boolean;
  subLabel?: string | null;
}> = ({ data, sceneTiming, durationFrames, darkSurface = true, subLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });

  const items: Array<{ title: string; detail: string; badge?: string }> =
    Array.isArray(data.items) && data.items.length > 0
      ? data.items.slice(0, 5)
      : [
          { title: "01. Base Segura", detail: "Liquidez diária e proteção institucional", badge: "Baixo risco" },
          { title: "02. Crédito Privado", detail: "Retorno superior com análise do emissor", badge: "Moderado" },
          { title: "03. Renda Variável", detail: "Potencial de longo prazo com volatilidade", badge: "Alto risco" },
        ];

  const { enterSprings, focusSprings } = useStepActivationSprings(items.length, durationFrames, sceneTiming);

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: tk.cardBg,
        borderRadius: 26,
        padding: "26px 28px",
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        opacity: enter,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: darkSurface ? PALETTE.lime : PALETTE.carbon, letterSpacing: "0.04em", textTransform: "uppercase" }}>
          {data.title || subLabel || "ESCADA PROGRESSIVA"}
        </span>
        {(data.axis_left || data.axis_right) ? (
          <div style={{ display: "flex", gap: 14, fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 700, color: tk.textMuted }}>
            {data.axis_left ? <span>{data.axis_left}</span> : null}
            {data.axis_right ? <span style={{ color: darkSurface ? PALETTE.lime : PALETTE.carbon }}>{data.axis_right}</span> : null}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {items.map((item, idx) => {
          const itemEnter = enterSprings[idx] ?? 1;
          const focusP = focusSprings[idx] ?? 0;
          const isActive = focusP > 0.4;
          const opacity = Math.max(0, Math.min(1, itemEnter * (0.72 + 0.28 * focusP)));
          const scale = 0.97 + 0.02 * itemEnter + 0.02 * focusP;
          return (
            <div
              key={idx}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
                padding: "16px 22px",
                borderRadius: 18,
                backgroundColor: isActive ? tk.cardActiveBg : tk.cardSoftBg,
                border: isActive ? `2px solid ${PALETTE.lime}` : `1px solid ${tk.border}`,
                boxShadow: isActive && darkSurface ? "0 0 24px rgba(182, 242, 60, 0.16)" : "none",
                opacity,
                transform: `translateY(${((1 - itemEnter) * 16).toFixed(2)}px) scale(${scale.toFixed(4)})`,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 25, fontWeight: 800, color: tk.textPrimary }}>
                  {item.title}
                </span>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 500, color: tk.textSecondary, lineHeight: 1.3 }}>
                  {item.detail}
                </span>
              </div>
              {item.badge ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: 17,
                    fontWeight: 800,
                    color: isActive ? PALETTE.carbon : darkSurface ? PALETTE.lime : PALETTE.carbon,
                    backgroundColor: isActive ? PALETTE.lime : darkSurface ? "rgba(182, 242, 60, 0.14)" : "#E2E8F0",
                    padding: "7px 14px",
                    borderRadius: 999,
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.badge}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** 7. Animated Hero Counter + Sequential Timeline Milestones — 100% Plus Jakarta Sans. */
export const TimelineCounterVisual: React.FC<{
  data: Record<string, any>;
  durationFrames: number;
  darkSurface?: boolean;
  highlightValue?: string | null;
  subLabel?: string | null;
}> = ({ data, durationFrames, darkSurface = true, highlightValue, subLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });

  const startVal = Number(data.start_value ?? 0);
  const endVal = Number(data.end_value ?? 1000);
  const prefix = String(data.prefix ?? "");
  const suffix = String(data.suffix ?? "");
  const decimals = Number.isInteger(startVal) && Number.isInteger(endVal) ? 0 : 2;

  const safeDur = Math.max(30, durationFrames);
  const p = interpolate(frame, [Math.round(safeDur * 0.08), Math.round(safeDur * 0.80)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const eased = easeOutExpo(p);
  const currentVal = startVal + (endVal - startVal) * eased;

  const milestones: Array<{ label: string; value: string }> =
    Array.isArray(data.milestones) && data.milestones.length > 0
      ? data.milestones.slice(0, 5)
      : [
          { label: "Início", value: `${prefix}${formatPtNumber(startVal, decimals)}${suffix}` },
          { label: "Meio", value: "Evolução" },
          { label: "Final", value: highlightValue || `${prefix}${formatPtNumber(endVal, decimals)}${suffix}` },
        ];

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: tk.cardBg,
        borderRadius: 26,
        padding: "32px 30px",
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        display: "flex",
        flexDirection: "column",
        gap: 28,
        opacity: enter,
      }}
    >
      <div style={{ textAlign: "center" }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: tk.textMuted, letterSpacing: "0.06em", textTransform: "uppercase" }}>
          {data.title || subLabel || "ACUMULADO NO PERÍODO"}
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 70,
            fontWeight: 800,
            color: darkSurface ? PALETTE.lime : PALETTE.carbon,
            letterSpacing: "-0.03em",
            lineHeight: 1.08,
            marginTop: 10,
          }}
        >
          {`${prefix}${formatPtNumber(currentVal, decimals)}${suffix}`}
        </div>
      </div>

      <div style={{ position: "relative", paddingTop: 16 }}>
        <div style={{ position: "absolute", top: 26, left: 24, right: 24, height: 4, backgroundColor: darkSurface ? "rgba(255,255,255,0.14)" : "#E2E8F0", borderRadius: 99 }}>
          <div style={{ width: `${(eased * 100).toFixed(1)}%`, height: "100%", backgroundColor: PALETTE.lime, borderRadius: 99 }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", position: "relative", zIndex: 2 }}>
          {milestones.map((m, idx) => {
            const threshold = milestones.length === 1 ? 0 : idx / (milestones.length - 1);
            const lit = eased >= threshold - 0.05;
            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  flex: 1,
                  opacity: lit ? 1 : 0.36,
                }}
              >
                <div
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    backgroundColor: lit ? PALETTE.lime : darkSurface ? "#1E293B" : "#CBD5E1",
                    border: `3px solid ${lit ? PALETTE.carbon : tk.border}`,
                  }}
                />
                <span style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 17, fontWeight: 800, color: lit ? tk.textPrimary : tk.textMuted, textAlign: "center" }}>
                  {m.value}
                </span>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 15, fontWeight: 600, color: tk.textMuted, textAlign: "center" }}>
                  {m.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** 8. Kinetic Typography Beat + Carbon/Lime/Paper Inversion — 100% Plus Jakarta Sans (Full-Stage). */
export const KineticBeatVisual: React.FC<{
  data: Record<string, any>;
  headline: string;
  subLabel?: string | null;
  highlightValue?: string | null;
  mediaImages?: MediaImageItem[];
  darkSurface?: boolean;
}> = ({ data, headline, subLabel, highlightValue, mediaImages, darkSurface = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isLime = data.theme === "lime";
  const isPaper = data.theme === "paper" || (!darkSurface && !isLime);
  const lines: string[] =
    Array.isArray(data.lines) && data.lines.length > 0
      ? data.lines.map((l: any) => String(l || "").trim()).filter(Boolean)
      : [headline.replace(/==/g, "")];
  const media = mediaImages && mediaImages[0]?.url ? mediaImages[0] : null;
  const heroBadge = data.metric || highlightValue;
  const sweepP = interpolate(frame, [10, 32], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 26,
        textAlign: "center",
        padding: "12px 0",
      }}
    >
      {heroBadge ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: isLime ? PALETTE.carbon : PALETTE.lime,
            color: isLime ? PALETTE.lime : PALETTE.carbon,
            transform: `scale(${spring({ frame, fps, config: SPRING_SNAPPY }).toFixed(4)})`,
          }}
        >
          {String(heroBadge)}
        </div>
      ) : null}

      {media ? (
        <div
          style={{
            width: 560,
            height: 310,
            borderRadius: 24,
            overflow: "hidden",
            border: isLime ? `3px solid ${PALETTE.carbon}` : "2px solid rgba(182, 242, 60, 0.45)",
            boxShadow: "0 24px 60px rgba(0,0,0,0.42)",
          }}
        >
          <Img
            src={resolveMediaSrc(media.url)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: `${media.focal_x ?? 50}% ${media.focal_y ?? 20}%`,
            }}
          />
        </div>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
        {lines.map((line, idx) => {
          const pop = spring({ frame: Math.max(0, frame - idx * 8), fps, config: SPRING_SNAPPY });
          const isAccentLine = idx === lines.length - 1 && lines.length > 1;
          return (
            <div
              key={idx}
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: lines.length <= 2 ? 66 : 54,
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-0.03em",
                color: isLime
                  ? PALETTE.carbon
                  : isPaper
                    ? PALETTE.carbon
                    : isAccentLine
                      ? PALETTE.lime
                      : PALETTE.white,
                opacity: pop,
                transform: `translateY(${((1 - pop) * 26).toFixed(2)}px) scale(${(0.93 + 0.07 * pop).toFixed(4)})`,
              }}
            >
              {isAccentLine && isPaper ? (
                <HighlightSweep text={line} progress={sweepP} bg={PALETTE.lime} color={PALETTE.carbon} />
              ) : (
                line
              )}
            </div>
          );
        })}
      </div>

      {(data.footnote || subLabel) ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 22,
            fontWeight: 700,
            color: isLime || isPaper ? "rgba(7, 13, 23, 0.78)" : PALETTE.slateLight,
          }}
        >
          {data.footnote || subLabel}
        </div>
      ) : null}
    </div>
  );
};

/** 9. MultiImageGrid: Animated 2-to-4 Image Triptych/Bento with Voice-Locked Active Spotlight. */
export const MultiImageGridVisual: React.FC<{
  images: MediaImageItem[];
  beats: VisualBeatData[];
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
}> = ({ images, beats, sceneWords, sceneTiming, durationFrames, darkSurface }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = (images || []).filter((img) => img && img.url).slice(0, 4);
  const safeDur = Math.max(30, durationFrames);
  const sceneStartS = sceneTiming?.start_s || 0;

  // Match each image caption to its exact spoken timestamp (fallback to evenly spaced windows)
  const triggerFrames = items.map((img, idx) => {
    const captionTokens = String(img.caption || "")
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Za-zÀ-ÿ0-9]/g, ""))
      .filter((w) => w.length >= 4);
    const triggerWord = captionTokens[0] || captionTokens[1] || null;
    return resolveWordTriggerFrame(
      sceneWords,
      sceneStartS,
      fps,
      safeDur,
      triggerWord,
      (idx / Math.max(1, items.length)) * 0.72,
    );
  });

  const isThree = items.length === 3;
  const isFour = items.length >= 4;

  const renderCard = (img: MediaImageItem, idx: number, height: number) => {
    const tf = triggerFrames[idx] ?? 0;
    const nextTf = idx < triggerFrames.length - 1 ? triggerFrames[idx + 1] : safeDur + 30;
    const enter = spring({ frame: Math.max(0, frame - idx * 6), fps, config: SPRING_EDITORIAL });
    const rampIn = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_SNAPPY }) : 0;
    const rampOut = frame >= nextTf ? spring({ frame: frame - nextTf, fps, config: SPRING_EDITORIAL }) : 0;
    const focusP = Math.max(0, Math.min(1, rampIn * (1 - rampOut)));
    const isLit = focusP > 0.35;
    const fx = typeof img.focal_x === "number" ? img.focal_x : 50;
    const fy = typeof img.focal_y === "number" ? img.focal_y : 20;
    const innerScale = 1.01 + 0.06 * focusP + 0.02 * (frame / safeDur);

    const slotWidth = isFour ? 450 : isThree ? 296 : 450;
    return (
      <div
        key={`${img.url}-${idx}`}
        style={{
          position: "relative",
          flex: 1,
          height,
          borderRadius: 22,
          overflow: "hidden",
          backgroundColor: darkSurface ? PALETTE.inkCard : PALETTE.white,
          border: isLit
            ? `3px solid ${PALETTE.lime}`
            : darkSurface
              ? "1.5px solid rgba(255,255,255,0.16)"
              : `1.5px solid ${PALETTE.borderLight}`,
          boxShadow: isLit
            ? "0 18px 42px rgba(182, 242, 60, 0.22)"
            : "0 16px 36px rgba(0, 0, 0, 0.32)",
          opacity: Math.max(0, enter * (0.76 + 0.24 * focusP)),
          transform: `translateY(${((1 - enter) * 24).toFixed(2)}px) scale(${(0.97 + 0.03 * enter + 0.025 * focusP).toFixed(4)})`,
        }}
      >
        <SmartZeroCropImage
          image={img}
          slotWidth={slotWidth}
          slotHeight={height}
          darkSurface={darkSurface}
          motionScale={innerScale}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 2,
            background: "linear-gradient(180deg, transparent 60%, rgba(7,13,23,0.88) 100%)",
            pointerEvents: "none",
          }}
        />
        {cleanMediaCaption(img.caption) ? (
          <div
            style={{
              position: "absolute",
              left: 12,
              right: 12,
              bottom: 12,
              zIndex: 3,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: isThree ? 18 : 20,
                fontWeight: 800,
                color: isLit ? PALETTE.carbon : PALETTE.white,
                backgroundColor: isLit ? PALETTE.lime : "rgba(7, 13, 23, 0.84)",
                padding: "6px 12px",
                borderRadius: 10,
                lineHeight: 1.2,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {cleanMediaCaption(img.caption)}
            </span>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 18 }}>
      {isFour ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 14 }}>
            {renderCard(items[0], 0, 260)}
            {renderCard(items[1], 1, 260)}
          </div>
          <div style={{ display: "flex", gap: 14 }}>
            {renderCard(items[2], 2, 260)}
            {renderCard(items[3], 3, 260)}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 14, width: "100%" }}>
          {items.map((img, idx) => renderCard(img, idx, isThree ? 460 : 480))}
        </div>
      )}

      {beats.length > 0 ? (
        <ProgressiveBeatsStack
          beats={beats.slice(0, 4)}
          sceneWords={sceneWords}
          sceneStartS={sceneStartS}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          compact
        />
      ) : null}
    </div>
  );
};

/** 10. AnimatedNodeNetwork: 100% Pure SVG Ecosystem / Hub-and-Spoke Motion (Zero Photo Required). */
export const AnimatedNodeNetworkVisual: React.FC<{
  data: Record<string, any>;
  beats: VisualBeatData[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
  subLabel?: string | null;
  highlightValue?: string | null;
}> = ({ data, beats, sceneTiming, durationFrames, darkSurface, subLabel, highlightValue }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);

  const rawNodes: Array<{ title: string; detail?: string; badge?: string }> =
    Array.isArray(data.nodes) && data.nodes.length >= 2
      ? data.nodes.slice(0, 4)
      : beats.length >= 2
        ? beats.slice(0, 4).map((b, i) => ({
            title: b.text.slice(0, 28),
            detail: b.text,
            badge: b.accent_value || `0${i + 1}`,
          }))
        : [
            { title: "Liderança", badge: "01" },
            { title: "Parceiros", badge: "02" },
            { title: "Investidores", badge: "03" },
            { title: "Mercado", badge: "04" },
          ];

  const centerLabel = String(data.center_label || highlightValue || subLabel || "NÚCLEO").slice(0, 24);
  const centerSub = String(data.center_sub || "ECOSSISTEMA CONECTADO").slice(0, 32);
  const { enterSprings, focusSprings } = useStepActivationSprings(rawNodes.length, durationFrames, sceneTiming);
  const hubSpring = spring({ frame, fps, config: SPRING_EDITORIAL });
  const pulse = 1 + 0.045 * Math.sin((frame / fps) * Math.PI * 2.2);

  // Clean 880x500 coordinate layout: central hub at (440, 250), 2..4 satellites positioned cleanly
  const cx = 440;
  const cy = 248;
  const satPositions: Array<{ x: number; y: number }> =
    rawNodes.length === 2
      ? [
          { x: 185, y: 120 },
          { x: 695, y: 376 },
        ]
      : rawNodes.length === 3
        ? [
            { x: 185, y: 105 },
            { x: 695, y: 105 },
            { x: 440, y: 422 },
          ]
        : [
            { x: 185, y: 92 },
            { x: 695, y: 92 },
            { x: 185, y: 406 },
            { x: 695, y: 406 },
          ];

  return (
    <div
      style={{
        width: "100%",
        height: 520,
        position: "relative",
        borderRadius: 28,
        backgroundColor: tk.cardBg,
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        overflow: "hidden",
      }}
    >
      <svg width={920} height={520} viewBox="0 0 880 500" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        {/* Subtle orbital reference rings */}
        <circle
          cx={cx}
          cy={cy}
          r={155}
          fill="none"
          stroke={darkSurface ? "rgba(255,255,255,0.07)" : "rgba(7,13,23,0.08)"}
          strokeDasharray="6 10"
          strokeWidth={2}
        />
        <circle
          cx={cx}
          cy={cy}
          r={92 * pulse}
          fill={darkSurface ? "rgba(182, 242, 60, 0.09)" : "rgba(182, 242, 60, 0.22)"}
        />

        {/* Animated SVG connection curves from hub to each satellite */}
        {rawNodes.map((_, idx) => {
          const pos = satPositions[idx] || satPositions[0];
          const enter = enterSprings[idx] ?? 1;
          const focusP = focusSprings[idx] ?? 0;
          const mx = (cx + pos.x) / 2;
          const my = (cy + pos.y) / 2 - (idx % 2 === 0 ? 18 : -18);
          const pathD = `M ${cx} ${cy} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${pos.x} ${pos.y}`;
          const evolved = evolvePath(Math.max(0.01, easeOutExpo(enter)), pathD);
          return (
            <path
              key={idx}
              d={pathD}
              fill="none"
              stroke={focusP > 0.35 ? PALETTE.lime : darkSurface ? "rgba(182, 242, 60, 0.38)" : "rgba(7, 13, 23, 0.28)"}
              strokeWidth={focusP > 0.35 ? 4 : 2.5}
              strokeLinecap="round"
              strokeDasharray={evolved.strokeDasharray}
              strokeDashoffset={evolved.strokeDashoffset}
            />
          );
        })}
      </svg>

      {/* Center Hub Node */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          zIndex: 3,
          transform: `translate(-50%, -50%) scale(${(0.88 + 0.12 * hubSpring).toFixed(4)})`,
          backgroundColor: PALETTE.lime,
          color: PALETTE.carbon,
          borderRadius: 24,
          padding: "20px 28px",
          minWidth: 230,
          textAlign: "center",
          boxShadow: "0 16px 42px rgba(182, 242, 60, 0.32)",
          border: `2.5px solid ${PALETTE.carbon}`,
        }}
      >
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 13, fontWeight: 800, letterSpacing: "0.08em", opacity: 0.78 }}>
          {centerSub}
        </div>
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 30, fontWeight: 800, lineHeight: 1.12, marginTop: 4 }}>
          {centerLabel}
        </div>
      </div>

      {/* Orbiting Satellite Cards (solid opaque fill + zIndex: 2 so SVG lines terminate cleanly at card border) */}
      {rawNodes.map((node, idx) => {
        const pos = satPositions[idx] || satPositions[0];
        const enter = enterSprings[idx] ?? 1;
        const focusP = focusSprings[idx] ?? 0;
        const isLit = focusP > 0.35;
        const leftPct = (pos.x / 880) * 100;
        const topPct = (pos.y / 500) * 100;
        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: `${leftPct.toFixed(1)}%`,
              top: `${topPct.toFixed(1)}%`,
              zIndex: 2,
              width: 310,
              transform: `translate(-50%, -50%) scale(${(0.92 + 0.08 * enter + 0.04 * focusP).toFixed(4)})`,
              backgroundColor: isLit
                ? darkSurface
                  ? "#14243B"
                  : PALETTE.carbon
                : darkSurface
                  ? "#0F192A"
                  : PALETTE.white,
              border: isLit ? `2.5px solid ${PALETTE.lime}` : `1.5px solid ${tk.border}`,
              borderRadius: 18,
              padding: "14px 18px",
              opacity: Math.max(0, enter * (0.86 + 0.14 * focusP)),
              boxShadow: isLit ? "0 14px 32px rgba(182, 242, 60, 0.22)" : tk.shadow,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 21,
                  fontWeight: 800,
                  color: isLit ? PALETTE.white : tk.textPrimary,
                  lineHeight: 1.2,
                }}
              >
                {node.title}
              </span>
              {node.badge ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 14,
                    fontWeight: 800,
                    backgroundColor: isLit ? PALETTE.lime : darkSurface ? "rgba(255,255,255,0.10)" : "#E2E8F0",
                    color: isLit ? PALETTE.carbon : tk.textPrimary,
                    padding: "4px 10px",
                    borderRadius: 999,
                    flexShrink: 0,
                  }}
                >
                  {node.badge}
                </span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** 11. AnimatedVersusDuel: Dynamic Proportional Tug-of-War Arena (Replaces Static Side-by-Side Boxes). */
export const AnimatedVersusDuelVisual: React.FC<{
  data: Record<string, any>;
  durationFrames: number;
  darkSurface: boolean;
  highlightValue?: string | null;
  subLabel?: string | null;
}> = ({ data, durationFrames, darkSurface, highlightValue, subLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = surfaceTokens(darkSurface);
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });
  const barP = easeOutExpo(
    interpolate(frame, [10, Math.min(64, Math.round(durationFrames * 0.55))], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );

  const leftLabel = String(data.left_label || data.nominal_label || "Fator Base");
  const leftValue = String(data.left_value || data.nominal_value || "Menor peso");
  const rightLabel = String(data.right_label || data.real_label || "Fator Decisivo");
  const rightValue = String(data.right_value || data.real_value || highlightValue || "Alto impacto");
  const rawLeft = Number(data.left_share ?? 28);
  const rawRight = Number(data.right_share ?? 72);
  const total = Math.max(1, rawLeft + rawRight);
  const targetRightPct = Math.max(55, Math.min(84, (rawRight / total) * 100));
  const currentRightPct = 50 + (targetRightPct - 50) * barP;
  const currentLeftPct = 100 - currentRightPct;
  const verdict = String(data.verdict || subLabel || "");

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: tk.cardBg,
        borderRadius: 28,
        padding: "30px 28px",
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        display: "flex",
        flexDirection: "column",
        gap: 24,
        opacity: enter,
      }}
    >
      {/* Dynamic Tug-of-War Bar */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800 }}>
          <span style={{ color: tk.textMuted }}>{`${Math.round(currentLeftPct)}% • ${leftLabel.toUpperCase()}`}</span>
          <span style={{ color: darkSurface ? PALETTE.lime : PALETTE.carbon }}>{`${Math.round(currentRightPct)}% • ${rightLabel.toUpperCase()}`}</span>
        </div>
        <div
          style={{
            width: "100%",
            height: 30,
            borderRadius: 999,
            overflow: "hidden",
            display: "flex",
            backgroundColor: darkSurface ? "rgba(255,255,255,0.08)" : "#E2E8F0",
          }}
        >
          <div style={{ width: `${currentLeftPct.toFixed(1)}%`, height: "100%", backgroundColor: "#475569" }} />
          <div style={{ width: `${currentRightPct.toFixed(1)}%`, height: "100%", backgroundColor: PALETTE.lime }} />
        </div>
      </div>

      {/* Expanding Duel Cards */}
      <div style={{ display: "flex", gap: 16, width: "100%", alignItems: "stretch" }}>
        <div
          style={{
            flex: 0.9 - 0.12 * barP,
            backgroundColor: tk.cardSoftBg,
            borderRadius: 22,
            padding: "24px 22px",
            border: `1.5px solid ${tk.border}`,
            opacity: 0.82 - 0.16 * barP,
          }}
        >
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 800, color: tk.textMuted, textTransform: "uppercase" }}>
            {leftLabel}
          </div>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 34, fontWeight: 800, color: tk.textPrimary, marginTop: 10, lineHeight: 1.15 }}>
            {leftValue}
          </div>
        </div>

        <div
          style={{
            flex: 1.1 + 0.18 * barP,
            backgroundColor: darkSurface ? "#111F33" : PALETTE.carbon,
            borderRadius: 22,
            padding: "26px 24px",
            border: `2.5px solid ${PALETTE.lime}`,
            boxShadow: "0 18px 42px rgba(182, 242, 60, 0.18)",
            transform: `scale(${(0.98 + 0.03 * barP).toFixed(4)})`,
          }}
        >
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 17, fontWeight: 800, color: PALETTE.lime, textTransform: "uppercase" }}>
            {rightLabel}
          </div>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 38, fontWeight: 800, color: PALETTE.white, marginTop: 10, lineHeight: 1.14 }}>
            {rightValue}
          </div>
        </div>
      </div>

      {verdict ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 21,
            fontWeight: 700,
            color: darkSurface ? PALETTE.lime : PALETTE.carbon,
            backgroundColor: darkSurface ? "rgba(182, 242, 60, 0.10)" : "rgba(182, 242, 60, 0.28)",
            padding: "12px 18px",
            borderRadius: 14,
            textAlign: "center",
          }}
        >
          {verdict}
        </div>
      ) : null}
    </div>
  );
};
