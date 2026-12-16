import React from "react";
import { evolvePath, getLength, getPointAtLength } from "@remotion/paths";
import { interpolate, useCurrentFrame } from "remotion";
import {
  BreakingDataChartSpec,
  ChartPointSpec,
  FONT_DISPLAY,
  PALETTE,
  easeOutExpo,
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

function buildAreaBetweenPath(
  topCoords: Array<{ x: number; y: number }>,
  bottomCoords: Array<{ x: number; y: number }>,
): string {
  if (topCoords.length < 2 || bottomCoords.length < 2) return "";
  const topD = buildPolylinePath(topCoords);
  const revBottom = [...bottomCoords].reverse();
  const bottomPoints = revBottom.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return `${topD} ${bottomPoints} Z`;
}

function formatPointValue(pt: ChartPointSpec, unit: string): string {
  if (pt.display_value) return pt.display_value;
  if (unit === "R$") return `R$ ${formatPtNumber(pt.value, 0)}`;
  return `${formatPtNumber(pt.value, 1)}${unit}`;
}

function formatLivePointValue(pt: ChartPointSpec, unit: string, progress: number): string {
  if (progress >= 0.995) return formatPointValue(pt, unit);
  const current = pt.value * Math.max(0, Math.min(1, progress));
  const hasDecimals = Boolean(pt.display_value?.includes(",")) || !Number.isInteger(pt.value);
  if (unit === "R$") {
    return `R$ ${formatPtNumber(current, hasDecimals ? 2 : 0)}`;
  }
  return `${formatPtNumber(current, hasDecimals ? 1 : 0)}${unit}`;
}

/** Act 7: Full-bleed 9:16 data chart (`vertical_bars` | `divergence_curve` | `split_duel`) animating across 75%-100% of scene. */
export const BreakingDataChart: React.FC<ReelsActProps<BreakingDataChartSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
  sceneIdx,
}) => {
  const frame = useCurrentFrame();
  const safeDur = Math.max(30, durationFrames);
  const { enter, actionP, afterP } = useActPhases(actionFrame, safeDur);
  const tk = getSurfacePalette(surface);
  const darkSurface = surface === "dark";
  const unit = payload.unit || "%";
  const kind = payload.chart_kind || "line";
  const variant =
    payload.layout_variant ||
    (kind === "versus" ? "split_duel" : kind === "bars" ? "vertical_bars" : "divergence_curve");
  const points: ChartPointSpec[] =
    payload.points && payload.points.length > 0
      ? payload.points
      : [
          { label: "Base", value: 10 },
          { label: "Atual", value: 14, accent: true },
        ];
  const secondary = payload.secondary_points || [];
  const inflection = payload.inflection_label || scene.highlight_value || "";

  if (variant === "vertical_bars") {
    const minVal = Math.min(...points.map((p) => p.value), 0);
    const maxVal = Math.max(...points.map((p) => Math.abs(p.value) || 1), 1);
    const baselineFloor = minVal >= 0 && maxVal > minVal * 1.4 ? 0 : minVal * 0.85;
    const valSpan = Math.max(0.001, maxVal - baselineFloor);
    const barEndFrame = Math.max(24, Math.round(safeDur * 0.78));
    const maxBarW = points.length <= 2 ? 210 : points.length === 3 ? 190 : 155;

    return (
      <div
        style={{
          width: "100%",
          flex: 1,
          minHeight: 760,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: enter,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            paddingBottom: 18,
            borderBottom: `1.5px solid ${tk.border}`,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: "0.08em",
              color: tk.textMuted,
              textTransform: "uppercase",
            }}
          >
            {scene.sub_label || "COMPARATIVO DIRETO"}
          </span>
          {inflection ? (
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
                fontSize: 46,
                fontWeight: 800,
                lineHeight: 1,
                letterSpacing: "-0.02em",
                color: surface === "paper" ? PALETTE.carbon : surface === "lime" ? PALETTE.carbon : PALETTE.lime,
                backgroundColor: surface === "paper" ? PALETTE.lime : "transparent",
                padding: surface === "paper" ? "10px 20px" : "0",
                borderRadius: 12,
                boxShadow: surface === "paper" && actionP > 0.35 ? "0 10px 28px rgba(182, 242, 60, 0.36)" : "none",
                opacity: 0.25 + 0.75 * actionP,
                transform: `scale(${(0.9 + 0.1 * actionP + 0.02 * afterP).toFixed(4)})`,
              }}
            >
              {inflection}
            </span>
          ) : null}
        </div>

        <div
          style={{
            width: "100%",
            height: 640,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-around",
            gap: 24,
            paddingTop: 32,
          }}
        >
          {points.map((pt, idx) => {
            const startF = idx * 6;
            const endF = Math.max(startF + 12, barEndFrame - (points.length - 1 - idx) * 4);
            const rawT = interpolate(frame, [startF, endF], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const barProgress = easeOutExpo(rawT);
            const ratio = Math.max(0.24, (Math.abs(pt.value) - baselineFloor) / valSpan);
            const barHeight = Math.round(470 * ratio * barProgress);
            const isFocus = Boolean(pt.accent);
            const isLit = isFocus && actionP > 0.25;
            const barBg = isFocus
              ? surface === "lime"
                ? PALETTE.carbon
                : PALETTE.lime
              : darkSurface
                ? "rgba(148, 163, 184, 0.34)"
                : surface === "lime"
                  ? "rgba(7, 13, 23, 0.24)"
                  : "#CBD5E1";

            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "flex-end",
                  alignItems: "center",
                  gap: 14,
                }}
              >
                <div
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: points.length <= 3 ? 40 : 30,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    textAlign: "center",
                    color: isFocus
                      ? darkSurface
                        ? PALETTE.lime
                        : PALETTE.carbon
                      : tk.textSecondary,
                  }}
                >
                  {formatLivePointValue(pt, unit, barProgress)}
                </div>
                <div
                  style={{
                    width: "100%",
                    maxWidth: maxBarW,
                    height: barHeight,
                    borderRadius: "20px 20px 6px 6px",
                    backgroundColor: barBg,
                    borderTop: isFocus && surface === "paper" ? `5px solid ${PALETTE.carbon}` : "none",
                    boxShadow: isLit
                      ? darkSurface
                        ? "0 0 42px rgba(182, 242, 60, 0.30)"
                        : "0 12px 30px rgba(7, 13, 23, 0.14)"
                      : "none",
                  }}
                />
                <div
                  style={{
                    width: "100%",
                    paddingTop: 12,
                    borderTop: `2.5px solid ${isFocus ? (darkSurface ? PALETTE.lime : PALETTE.carbon) : tk.border}`,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 25,
                    fontWeight: 800,
                    textAlign: "center",
                    color: tk.textPrimary,
                  }}
                >
                  {pt.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (variant === "split_duel") {
    const left = points[0] || { label: "Base", value: 30 };
    const right = points[1] || { label: "Alternativa", value: 70, accent: true };
    const total = Math.max(1, Math.abs(left.value) + Math.abs(right.value));
    const targetRight = Math.max(36, Math.min(72, (Math.abs(right.value) / total) * 100));
    const currentRight = 50 + (targetRight - 50) * actionP;
    const currentLeft = 100 - currentRight;
    const maxRef = Math.max(Math.abs(left.value), Math.abs(right.value), 1);
    const leftFillPct = Math.max(25, Math.min(92, (Math.abs(left.value) / maxRef) * 100));
    const rightFillPct = Math.max(25, Math.min(96, (Math.abs(right.value) / maxRef) * 100));
    const fillProgress = easeOutExpo(
      interpolate(frame, [4, Math.max(20, Math.round(safeDur * 0.75))], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
    );

    return (
      <div
        style={{
          width: "100%",
          flex: 1,
          minHeight: 760,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 22,
          opacity: enter,
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 640,
            display: "flex",
            gap: 12,
            borderRadius: 24,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              flex: currentLeft,
              height: "100%",
              padding: "32px 26px",
              backgroundColor: darkSurface ? "rgba(255, 255, 255, 0.05)" : "rgba(7, 13, 23, 0.06)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 800, color: tk.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                {left.label}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 52, fontWeight: 800, color: tk.textPrimary, marginTop: 12, letterSpacing: "-0.03em" }}>
                {formatLivePointValue(left, unit, fillProgress)}
              </div>
            </div>
            <div style={{ width: "100%", height: 340, display: "flex", alignItems: "flex-end" }}>
              <div
                style={{
                  width: "100%",
                  height: `${(leftFillPct * fillProgress).toFixed(1)}%`,
                  borderRadius: 16,
                  backgroundColor: darkSurface ? "rgba(148, 163, 184, 0.35)" : "rgba(7, 13, 23, 0.22)",
                }}
              />
            </div>
          </div>

          <div
            style={{
              flex: currentRight,
              height: "100%",
              padding: "32px 26px",
              backgroundColor: surface === "lime" ? PALETTE.carbon : PALETTE.lime,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 20,
                  fontWeight: 800,
                  color: surface === "lime" ? PALETTE.lime : PALETTE.carbon,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                }}
              >
                {right.label}
              </div>
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 56,
                  fontWeight: 800,
                  color: surface === "lime" ? PALETTE.white : PALETTE.carbon,
                  marginTop: 12,
                  letterSpacing: "-0.03em",
                }}
              >
                {formatLivePointValue(right, unit, fillProgress)}
              </div>
            </div>
            <div style={{ width: "100%", height: 340, display: "flex", alignItems: "flex-end" }}>
              <div
                style={{
                  width: "100%",
                  height: `${(rightFillPct * fillProgress).toFixed(1)}%`,
                  borderRadius: 16,
                  backgroundColor: surface === "lime" ? PALETTE.lime : PALETTE.carbon,
                }}
              />
            </div>
          </div>

          <div
            style={{
              position: "absolute",
              left: `${currentLeft.toFixed(1)}%`,
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: 68,
              height: 68,
              borderRadius: "50%",
              backgroundColor: PALETTE.carbon,
              border: `3px solid ${PALETTE.lime}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: FONT_DISPLAY,
              fontSize: 22,
              fontWeight: 800,
              color: PALETTE.lime,
              boxShadow: "0 12px 30px rgba(0, 0, 0, 0.35)",
            }}
          >
            VS
          </div>
        </div>

        {inflection ? (
          <div
            style={{
              width: "100%",
              padding: "18px 24px",
              borderRadius: 16,
              backgroundColor: darkSurface ? "rgba(182, 242, 60, 0.14)" : PALETTE.carbon,
              border: `2px solid ${PALETTE.lime}`,
              textAlign: "center",
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 34,
              fontWeight: 800,
              color: PALETTE.lime,
              opacity: Math.max(0.25, afterP || actionP),
            }}
          >
            {inflection}
          </div>
        ) : null}
      </div>
    );
  }

  // divergence_curve: Draws continuously from M0 to M12 over ~78% of scene with luminous leading tip dot
  const allVals = [...points.map((p) => p.value), ...secondary.map((p) => p.value)];
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(0.001, maxVal - minVal);
  const padMin = minVal - span * 0.14;
  const padMax = maxVal + span * 0.16;
  const padSpan = Math.max(0.001, padMax - padMin);

  const W = 936;
  const H = 640;
  const padL = 36;
  const padR = 54;
  const padT = 56;
  const padB = 64;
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
  const gapAreaPath = buildAreaBetweenPath(primaryCoords, secondaryCoords);
  const drawProgress = interpolate(
    frame,
    [4, Math.max(24, Math.round(safeDur * 0.78))],
    [0.03, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const evolvedPrimary = primaryPath ? evolvePath(drawProgress, primaryPath) : {};
  const evolvedSecondary = secondaryPath ? evolvePath(drawProgress, secondaryPath) : {};
  const primaryLen = primaryPath ? getLength(primaryPath) : 0;
  const tipPoint =
    primaryPath && primaryLen > 0
      ? getPointAtLength(primaryPath, Math.min(primaryLen, Math.max(0, primaryLen * drawProgress)))
      : null;
  const lastPt = primaryCoords[primaryCoords.length - 1];
  const lastSec = secondaryCoords[secondaryCoords.length - 1];
  const clipId = `gap-clip-${sceneIdx}`;
  const clipWidth = tipPoint ? tipPoint.x : padL + plotW * drawProgress;
  const calloutText = inflection || formatPointValue(points[points.length - 1], unit);

  return (
    <div
      style={{
        width: "100%",
        flex: 1,
        minHeight: 760,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        opacity: enter,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          paddingBottom: 16,
          borderBottom: `1.5px solid ${tk.border}`,
        }}
      >
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: tk.textMuted,
            textTransform: "uppercase",
          }}
        >
          {scene.sub_label || "CURVA DE DIVERGÊNCIA"}
        </span>
        <div style={{ textAlign: "right", opacity: 0.28 + 0.72 * actionP }}>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 52,
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: "-0.03em",
              color: darkSurface ? PALETTE.lime : PALETTE.carbon,
              backgroundColor: surface === "paper" ? PALETTE.lime : "transparent",
              padding: surface === "paper" ? "8px 18px" : "0",
              borderRadius: 12,
              transform: `scale(${(0.94 + 0.06 * actionP + 0.02 * afterP).toFixed(4)})`,
            }}
          >
            {calloutText}
          </div>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: H, overflow: "visible" }}>
        <defs>
          <clipPath id={clipId}>
            <rect x={0} y={0} width={clipWidth} height={H} />
          </clipPath>
        </defs>

        {[0.2, 0.45, 0.7, 0.95].map((r, i) => (
          <line
            key={i}
            x1={padL}
            y1={padT + r * plotH}
            x2={W - padR}
            y2={padT + r * plotH}
            stroke={darkSurface ? "rgba(255,255,255,0.09)" : "rgba(7,13,23,0.10)"}
            strokeWidth={1.5}
          />
        ))}

        {gapAreaPath ? (
          <path
            d={gapAreaPath}
            fill={darkSurface ? "rgba(182, 242, 60, 0.22)" : "rgba(182, 242, 60, 0.36)"}
            clipPath={`url(#${clipId})`}
          />
        ) : null}

        {secondaryPath ? (
          <path
            d={secondaryPath}
            fill="none"
            stroke={darkSurface ? "#94A3B8" : "#64748B"}
            strokeWidth={5}
            strokeDasharray="10 8"
            strokeLinecap="round"
            {...evolvedSecondary}
          />
        ) : null}

        <path
          d={primaryPath}
          fill="none"
          stroke={darkSurface ? PALETTE.lime : PALETTE.carbon}
          strokeWidth={8}
          strokeLinecap="round"
          {...evolvedPrimary}
        />

        {primaryCoords.map((pt, idx) => (
          <text
            key={idx}
            x={pt.x}
            y={H - 12}
            textAnchor="middle"
            fill={darkSurface ? "rgba(226,232,240,0.82)" : "#334155"}
            fontFamily={FONT_DISPLAY}
            fontSize={22}
            fontWeight={800}
          >
            {pt.label}
          </text>
        ))}

        {lastPt && lastSec && drawProgress >= 0.9 ? (
          <g opacity={Math.min(1, (drawProgress - 0.9) * 10)}>
            <line
              x1={lastPt.x + 18}
              y1={lastPt.y}
              x2={lastPt.x + 18}
              y2={lastSec.y}
              stroke={darkSurface ? PALETTE.lime : PALETTE.carbon}
              strokeWidth={3}
            />
            <circle cx={lastSec.x} cy={lastSec.y} r={9} fill="#64748B" stroke={PALETTE.white} strokeWidth={2} />
          </g>
        ) : null}

        {tipPoint ? (
          <g>
            <circle
              cx={tipPoint.x}
              cy={tipPoint.y}
              r={22 + 8 * afterP}
              fill="rgba(182, 242, 60, 0.30)"
            />
            <circle
              cx={tipPoint.x}
              cy={tipPoint.y}
              r={12}
              fill={PALETTE.lime}
              stroke={PALETTE.carbon}
              strokeWidth={3}
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
};
