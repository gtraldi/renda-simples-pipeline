import React from "react";
import { evolvePath } from "@remotion/paths";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  BreakingDataChartSpec,
  ChartPointSpec,
  FONT_DISPLAY,
  PALETTE,
  SPRING_EDITORIAL,
} from "../../../theme/tokens";
import { formatPtNumber, getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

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
  const tangents = new Array<number>(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangents[i] = slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) * 0.5;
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

function formatPointValue(pt: ChartPointSpec, unit: string): string {
  if (pt.display_value) return pt.display_value;
  if (unit === "R$") return `R$ ${formatPtNumber(pt.value, 0)}`;
  return `${formatPtNumber(pt.value, 1)}${unit}`;
}

/** Act 7: Honest data chart supporting distinct line, bars, and versus variants with actionFrame inflection. */
export const BreakingDataChart: React.FC<ReelsActProps<BreakingDataChartSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);
  const darkCard = surface !== "paper";
  const unit = payload.unit || "%";
  const kind = payload.chart_kind || "line";
  const points: ChartPointSpec[] =
    payload.points && payload.points.length > 0
      ? payload.points
      : [
          { label: "Base", value: 10 },
          { label: "Atual", value: 14, accent: true },
        ];
  const secondary = payload.secondary_points || [];
  const inflection = payload.inflection_label || scene.highlight_value || "";

  if (kind === "bars") {
    const maxVal = Math.max(...points.map((p) => Math.abs(p.value) || 1), 1);
    return (
      <div
        style={{
          width: "100%",
          backgroundColor: tk.cardBg,
          borderRadius: 26,
          padding: "28px 30px",
          border: `1.5px solid ${tk.border}`,
          boxShadow: tk.shadow,
          display: "flex",
          flexDirection: "column",
          gap: 22,
          opacity: enter,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: darkCard ? PALETTE.slateLight : tk.textMuted, textTransform: "uppercase" }}>
            {scene.sub_label || "COMPARATIVO"}
          </span>
          {inflection ? (
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
                fontSize: 20,
                fontWeight: 800,
                backgroundColor: PALETTE.lime,
                color: PALETTE.carbon,
                padding: "6px 14px",
                borderRadius: 999,
                opacity: 0.35 + 0.65 * actionP,
              }}
            >
              {inflection}
            </span>
          ) : null}
        </div>
        {points.map((pt, idx) => {
          const barSpring = spring({ frame: Math.max(0, frame - idx * 6), fps, config: SPRING_EDITORIAL });
          const pct = Math.max(14, (Math.abs(pt.value) / maxVal) * 100 * barSpring);
          const isFocus = Boolean(pt.accent) && actionP > 0.3;
          return (
            <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 24, fontWeight: 700, color: darkCard ? PALETTE.white : tk.textPrimary }}>
                  {pt.label}
                </span>
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: 28,
                    fontWeight: 800,
                    color: isFocus ? (darkCard ? PALETTE.lime : PALETTE.carbon) : darkCard ? "#CBD5E1" : tk.textSecondary,
                  }}
                >
                  {formatPointValue(pt, unit)}
                </span>
              </div>
              <div style={{ width: "100%", height: 26, borderRadius: 12, backgroundColor: darkCard ? "rgba(255,255,255,0.08)" : "#E2E8F0", overflow: "hidden" }}>
                <div
                  style={{
                    width: `${pct.toFixed(2)}%`,
                    height: "100%",
                    borderRadius: 12,
                    backgroundColor: pt.accent ? PALETTE.lime : "#64748B",
                    boxShadow: isFocus ? "0 0 18px rgba(182, 242, 60, 0.35)" : "none",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (kind === "versus") {
    const left = points[0] || { label: "Base", value: 30 };
    const right = points[1] || { label: "Alternativa", value: 70, accent: true };
    const total = Math.max(1, Math.abs(left.value) + Math.abs(right.value));
    const targetRight = Math.max(30, Math.min(82, (Math.abs(right.value) / total) * 100));
    const currentRight = 50 + (targetRight - 50) * actionP;
    const currentLeft = 100 - currentRight;
    return (
      <div
        style={{
          width: "100%",
          backgroundColor: tk.cardBg,
          borderRadius: 26,
          padding: "28px 26px",
          border: `1.5px solid ${tk.border}`,
          boxShadow: tk.shadow,
          display: "flex",
          flexDirection: "column",
          gap: 20,
          opacity: enter,
        }}
      >
        <div style={{ width: "100%", height: 26, borderRadius: 999, overflow: "hidden", display: "flex", backgroundColor: "rgba(255,255,255,0.08)" }}>
          <div style={{ width: `${currentLeft.toFixed(1)}%`, height: "100%", backgroundColor: "#64748B" }} />
          <div style={{ width: `${currentRight.toFixed(1)}%`, height: "100%", backgroundColor: PALETTE.lime }} />
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          <div style={{ flex: 0.9, padding: "22px 20px", borderRadius: 20, backgroundColor: darkCard ? "rgba(255,255,255,0.04)" : tk.cardSoftBg, border: `1px solid ${tk.border}` }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 800, color: darkCard ? PALETTE.slateLight : tk.textMuted, textTransform: "uppercase" }}>
              {left.label}
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 34, fontWeight: 800, color: darkCard ? PALETTE.white : tk.textPrimary, marginTop: 8 }}>
              {formatPointValue(left, unit)}
            </div>
          </div>
          <div style={{ flex: 1.1 + 0.15 * actionP, padding: "22px 20px", borderRadius: 20, backgroundColor: "#111F33", border: `2.5px solid ${PALETTE.lime}` }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 800, color: PALETTE.lime, textTransform: "uppercase" }}>
              {right.label}
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 38, fontWeight: 800, color: PALETTE.white, marginTop: 8 }}>
              {formatPointValue(right, unit)}
            </div>
          </div>
        </div>
        {inflection ? (
          <div style={{ textAlign: "center", fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 800, color: PALETTE.lime, opacity: afterP }}>
            {inflection}
          </div>
        ) : null}
      </div>
    );
  }

  // Line chart with inflection point at actionFrame
  const allVals = [...points.map((p) => p.value), ...secondary.map((p) => p.value)];
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(0.001, maxVal - minVal);
  const padMin = minVal - span * 0.14;
  const padMax = maxVal + span * 0.16;
  const padSpan = Math.max(0.001, padMax - padMin);

  const W = 820;
  const H = 370;
  const padL = 32;
  const padR = 40;
  const padT = 36;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const toCoords = (pts: ChartPointSpec[]) =>
    pts.map((p, idx) => ({
      x: padL + (idx / Math.max(1, pts.length - 1)) * plotW,
      y: padT + (1 - (p.value - padMin) / padSpan) * plotH,
      label: p.label,
    }));

  const primaryCoords = toCoords(points);
  const secondaryCoords = toCoords(secondary);
  const primaryPath = buildPolylinePath(primaryCoords);
  const secondaryPath = buildPolylinePath(secondaryCoords);
  const drawProgress = Math.min(1, 0.45 * enter + 0.55 * actionP);
  const evolvedPrimary = primaryPath ? evolvePath(Math.max(0.02, drawProgress), primaryPath) : {};
  const evolvedSecondary = secondaryPath ? evolvePath(Math.max(0.02, drawProgress), secondaryPath) : {};
  const lastPt = primaryCoords[primaryCoords.length - 1];

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: tk.cardBg,
        borderRadius: 26,
        padding: "26px 28px 22px 28px",
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        opacity: enter,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: darkCard ? PALETTE.slateLight : tk.textMuted, textTransform: "uppercase" }}>
          {scene.sub_label || "CURVA COMPARATIVA"}
        </span>
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 21,
            fontWeight: 800,
            color: PALETTE.carbon,
            backgroundColor: PALETTE.lime,
            padding: "6px 14px",
            borderRadius: 999,
            opacity: 0.35 + 0.65 * actionP,
          }}
        >
          {inflection || formatPointValue(points[points.length - 1], unit)}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", overflow: "visible" }}>
        {[0.25, 0.5, 0.75].map((r, i) => (
          <line key={i} x1={padL} y1={padT + r * plotH} x2={W - padR} y2={padT + r * plotH} stroke={darkCard ? "rgba(255,255,255,0.08)" : "rgba(7,13,23,0.08)"} strokeWidth={1.5} />
        ))}
        {secondaryPath ? (
          <path d={secondaryPath} fill="none" stroke="#64748B" strokeWidth={4} strokeLinecap="round" {...evolvedSecondary} />
        ) : null}
        <path
          d={primaryPath}
          fill="none"
          stroke={darkCard ? PALETTE.lime : PALETTE.carbon}
          strokeWidth={6}
          strokeLinecap="round"
          {...evolvedPrimary}
        />
        {primaryCoords.map((pt, idx) => (
          <text key={idx} x={pt.x} y={H - 8} textAnchor="middle" fill={darkCard ? "rgba(226,232,240,0.75)" : "#475569"} fontFamily={FONT_DISPLAY} fontSize={18} fontWeight={700}>
            {pt.label}
          </text>
        ))}
        {lastPt ? (
          <g opacity={actionP}>
            <circle cx={lastPt.x} cy={lastPt.y} r={11} fill={PALETTE.lime} stroke={PALETTE.carbon} strokeWidth={2.5} />
            <circle cx={lastPt.x} cy={lastPt.y} r={18 + 6 * afterP} fill="rgba(182, 242, 60, 0.25)" />
          </g>
        ) : null}
      </svg>
    </div>
  );
};
