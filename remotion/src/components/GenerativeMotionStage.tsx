import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { evolvePath, getPointAtLength, getLength } from "@remotion/paths";
import { HighlightSweep, SmartZeroCropImage, cleanMediaCaption, resolveWordTriggerFrame } from "./FluidCameraWorld";
import {
  DisplayWordTiming,
  FONT_DISPLAY,
  GenerativeAccentRole,
  GenerativeBackdropShapeData,
  GenerativeConnectorData,
  GenerativeNodeData,
  MediaImageItem,
  MotionCanvasData,
  PALETTE,
  SPRING_EDITORIAL,
  SPRING_SNAPPY,
  SceneTiming,
  easeOutExpo,
} from "../theme/tokens";

const GLYPH_PATHS: Record<string, string[]> = {
  chip: ["M7 7h10v10H7z", "M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"],
  bank: ["M3 10h18L12 3 3 10z", "M5 10v8M10 10v8M14 10v8M19 10v8", "M3 20h18"],
  shield: ["M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z", "M9 12l2 2 4-4"],
  scale: ["M12 4v16M7 20h10", "M4 8h16", "M4 8l-2 5h4l-2-5z", "M20 8l-2 5h4l-2-5z"],
  vault: ["M4 5h16v14H4z", "M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0", "M12 9v-2M12 17v-2M9 12H7M17 12h-2"],
  trend_up: ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
  trend_down: ["M3 7l6 6 4-4 8 8", "M15 17h6v-6"],
  globe: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z", "M2 12h20", "M12 2c3 3.5 3 16.5 0 20", "M12 2c-3 3.5-3 16.5 0 20"],
  shock: ["M13 2L4 14h7l-1 8 9-12h-7l1-8z"],
  clock: ["M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z", "M12 7v5l3 2"],
  capital: ["M12 3v18", "M16 7.5c0-1.6-1.8-2.8-4-2.8s-4 1.2-4 2.8c0 3.6 8 1.8 8 5.6 0 1.8-1.8 3-4 3s-4-1.2-4-3"],
  factory: ["M3 20h18V9l-5 3V9l-5 3V4H3v16z", "M7 15h2M12 15h2M17 15h2"],
  brain: ["M9 4a3 3 0 0 0-3 3v1a3 3 0 0 0 0 6v1a3 3 0 0 0 3 3h2V4H9z", "M15 4a3 3 0 0 1 3 3v1a3 3 0 0 1 0 6v1a3 3 0 0 1-3 3h-2V4h2z"],
  crowd: ["M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M16 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M3 19c0-3 2.5-5 6-5s6 2 6 5", "M15 19c0-2 1.8-3.8 4.5-4"],
  document: ["M6 3h8l4 4v14H6V3z", "M14 3v4h4", "M9 12h6M9 16h6"],
  alert: ["M12 3L2 20h20L12 3z", "M12 9v5", "M12 17h.01"],
  chain: ["M10 13a4 4 0 0 1 0-6l2-2a4 4 0 0 1 6 6l-1 1", "M14 11a4 4 0 0 1 0 6l-2 2a4 4 0 0 1-6-6l1-1"],
  rate: ["M6 18L18 6", "M7.5 7.5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0", "M16.5 16.5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0"],
  wallet: ["M3 7h18v12H3z", "M3 7l3-3h12v3", "M15 13h6v3h-6z"],
  flame: ["M12 3c2 3.5 5 5.5 5 10a5 5 0 1 1-10 0c0-2.5 1.5-4.5 2.8-6.2C10.5 8.5 12 6 12 3z"],
  target: ["M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z", "M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z", "M12 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2z"],
  search: ["M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13z", "M15.5 15.5L21 21"],
  check: ["M4 12.5l5 5 11-11"],
  spark: ["M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z"],
};

function resolveAccentTokens(role: GenerativeAccentRole | undefined, darkSurface: boolean) {
  const r = role || "neutral";
  if (r === "lime_focus") {
    return {
      bg: darkSurface ? "#132339" : PALETTE.carbon,
      border: PALETTE.lime,
      stroke: PALETTE.lime,
      titleColor: PALETTE.white,
      valueColor: PALETTE.lime,
      subColor: "#CBD5E1",
      pillBg: PALETTE.lime,
      pillInk: PALETTE.carbon,
      glow: "0 16px 38px rgba(182, 242, 60, 0.22)",
    };
  }
  if (r === "danger_rose") {
    return {
      bg: darkSurface ? "#23121C" : "#FFF1F2",
      border: PALETTE.danger,
      stroke: PALETTE.danger,
      titleColor: darkSurface ? PALETTE.white : PALETTE.carbon,
      valueColor: PALETTE.danger,
      subColor: darkSurface ? "#FDA4AF" : "#9F1239",
      pillBg: PALETTE.danger,
      pillInk: PALETTE.white,
      glow: "0 14px 32px rgba(225, 29, 72, 0.18)",
    };
  }
  if (r === "paper_contrast") {
    return {
      bg: darkSurface ? PALETTE.paper : PALETTE.carbon,
      border: darkSurface ? PALETTE.borderLight : PALETTE.lime,
      stroke: darkSurface ? PALETTE.carbon : PALETTE.lime,
      titleColor: darkSurface ? PALETTE.carbon : PALETTE.white,
      valueColor: darkSurface ? PALETTE.carbon : PALETTE.lime,
      subColor: darkSurface ? "#334155" : "#CBD5E1",
      pillBg: PALETTE.lime,
      pillInk: PALETTE.carbon,
      glow: "0 16px 36px rgba(7, 13, 23, 0.22)",
    };
  }
  return {
    bg: darkSurface ? "#0F192A" : PALETTE.white,
    border: darkSurface ? "rgba(255, 255, 255, 0.16)" : PALETTE.borderLight,
    stroke: darkSurface ? "rgba(255, 255, 255, 0.72)" : PALETTE.carbon,
    titleColor: darkSurface ? PALETTE.white : PALETTE.carbon,
    valueColor: darkSurface ? PALETTE.lime : PALETTE.carbon,
    subColor: darkSurface ? "#CBD5E1" : "#475569",
    pillBg: darkSurface ? "rgba(255, 255, 255, 0.10)" : "#E2E8F0",
    pillInk: darkSurface ? PALETTE.white : PALETTE.carbon,
    glow: darkSurface ? "0 18px 42px rgba(0, 0, 0, 0.42)" : "0 14px 32px rgba(7, 13, 23, 0.09)",
  };
}

function formatPtMetric(val: number, decimals = 0): string {
  const fixed = val.toFixed(decimals);
  const [iPart, dPart] = fixed.split(".");
  const grouped = iPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dPart !== undefined ? `${grouped},${dPart}` : grouped;
}

const BrandVectorGlyph: React.FC<{
  glyph?: string | null;
  svgPath?: string | null;
  color: string;
  size?: number;
  progress?: number;
}> = ({ glyph, svgPath, color, size = 34, progress = 1 }) => {
  const drawP = Math.max(0.05, Math.min(1, easeOutExpo(progress)));
  if (svgPath) {
    let evolved: { strokeDasharray?: string; strokeDashoffset?: number } = {};
    try {
      evolved = evolvePath(drawP, svgPath);
    } catch {
      evolved = {};
    }
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
        <path
          d={svgPath}
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={evolved.strokeDasharray}
          strokeDashoffset={evolved.strokeDashoffset}
        />
      </svg>
    );
  }
  const paths = GLYPH_PATHS[String(glyph || "spark").toLowerCase()] || GLYPH_PATHS.spark;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {paths.map((d, i) => {
        let evolved: { strokeDasharray?: string; strokeDashoffset?: number } = {};
        try {
          evolved = evolvePath(drawP, d);
        } catch {
          evolved = {};
        }
        return (
          <path
            key={i}
            d={d}
            stroke={color}
            strokeWidth={2.3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={evolved.strokeDasharray}
            strokeDashoffset={evolved.strokeDashoffset}
          />
        );
      })}
    </svg>
  );
};

const BackdropShapesLayer: React.FC<{
  shapes: GenerativeBackdropShapeData[];
  darkSurface: boolean;
  frame: number;
  fps: number;
  durationFrames: number;
}> = ({ shapes, darkSurface, frame, fps, durationFrames }) => {
  const pulse = 1 + 0.03 * Math.sin((frame / fps) * Math.PI * 1.8);
  const baseStroke = darkSurface ? "rgba(255,255,255,0.08)" : "rgba(7,13,23,0.09)";
  const limeStroke = darkSurface ? "rgba(182, 242, 60, 0.24)" : "rgba(7, 13, 23, 0.20)";
  const drawP = easeOutExpo(interpolate(frame, [4, Math.min(48, Math.round(durationFrames * 0.45))], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));

  return (
    <svg width={920} height={560} viewBox="0 0 1000 560" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
      {shapes.map((sh, idx) => {
        const strokeCol = sh.accent_role === "lime_focus" ? limeStroke : sh.accent_role === "danger_rose" ? "rgba(225, 29, 72, 0.24)" : baseStroke;
        if (sh.kind === "radar_rings") {
          return (
            <g key={idx}>
              {[135, 225, 320].map((r, ri) => (
                <circle
                  key={ri}
                  cx={500}
                  cy={280}
                  r={r * (ri === 0 ? pulse : 1)}
                  fill="none"
                  stroke={ri === 0 ? limeStroke : baseStroke}
                  strokeWidth={ri === 0 ? 2 : 1.5}
                  strokeDasharray="7 10"
                />
              ))}
            </g>
          );
        }
        if (sh.kind === "funnel") {
          const d = "M 140 50 L 860 50 L 630 330 L 630 510 L 370 510 L 370 330 Z";
          const ev = evolvePath(Math.max(0.02, drawP), d);
          return (
            <g key={idx}>
              <path d={d} fill={darkSurface ? "rgba(182,242,60,0.035)" : "rgba(7,13,23,0.03)"} stroke={strokeCol} strokeWidth={2.4} strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} />
              <line x1={255} y1={190} x2={745} y2={190} stroke={baseStroke} strokeWidth={1.5} strokeDasharray="6 8" />
            </g>
          );
        }
        if (sh.kind === "split_zone") {
          return (
            <g key={idx}>
              <line x1={500} y1={30} x2={500} y2={530} stroke={strokeCol} strokeWidth={2} strokeDasharray="8 10" />
            </g>
          );
        }
        if (sh.kind === "grid_cross") {
          return (
            <g key={idx}>
              <line x1={80} y1={280} x2={920} y2={280} stroke={strokeCol} strokeWidth={1.8} />
              <line x1={500} y1={40} x2={500} y2={520} stroke={strokeCol} strokeWidth={1.8} />
            </g>
          );
        }
        if (sh.kind === "custom_svg_path" && sh.path_d) {
          let ev: { strokeDasharray?: string; strokeDashoffset?: number } = {};
          try {
            ev = evolvePath(Math.max(0.02, drawP), sh.path_d);
          } catch {
            ev = {};
          }
          return (
            <path
              key={idx}
              d={sh.path_d}
              fill="none"
              stroke={strokeCol}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={ev.strokeDasharray}
              strokeDashoffset={ev.strokeDashoffset}
            />
          );
        }
        return null;
      })}
    </svg>
  );
};

function parseNodeNumeric(node: GenerativeNodeData | undefined, fallback: number): number {
  if (!node) return fallback;
  if (typeof node.gauge_pct === "number" && Number.isFinite(node.gauge_pct)) return node.gauge_pct;
  if (typeof node.count_to === "number" && Number.isFinite(node.count_to)) return node.count_to;
  const raw = String(node.value || "");
  const m = raw.replace(/\./g, "").replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  if (m) {
    const parsed = Number(m[0]);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function renderNodeMetricText(node: GenerativeNodeData, enter: number): string {
  if (typeof node.count_to === "number") {
    const fromV = Number(node.count_from ?? 0);
    const toV = Number(node.count_to);
    const dec = Number.isInteger(fromV) && Number.isInteger(toV) ? 0 : 1;
    const cur = fromV + (toV - fromV) * easeOutExpo(enter);
    return `${node.prefix || ""}${formatPtMetric(cur, dec)}${node.suffix || ""}`;
  }
  return node.value || "";
}

const RadialGaugeLayout: React.FC<{
  nodes: GenerativeNodeData[];
  nodeTriggers: number[];
  darkSurface: boolean;
  frame: number;
  fps: number;
}> = ({ nodes, nodeTriggers, darkSurface, frame, fps }) => {
  const main = nodes.find((n) => n.kind === "gauge" || n.kind === "metric") || nodes[0];
  const sideNodes = nodes.filter((n) => n.id !== main?.id).slice(0, 2);
  const mainEnter = spring({ frame: Math.max(0, frame - (nodeTriggers[0] ?? 0)), fps, config: SPRING_EDITORIAL });
  const rawPct = main ? parseNodeNumeric(main, 74) : 74;
  const pct = Math.max(8, Math.min(100, rawPct > 100 ? 82 : rawPct));
  const r = 126;
  const ringD = `M 160 ${160 - r} A ${r} ${r} 0 1 1 159.99 ${160 - r}`;
  const ev = evolvePath(Math.max(0.02, (pct / 100) * easeOutExpo(mainEnter)), ringD);
  const mainVal = main ? renderNodeMetricText(main, mainEnter) || `${Math.round(pct * mainEnter)}%` : `${Math.round(pct * mainEnter)}%`;
  const mainTk = resolveAccentTokens(main?.accent_role === "danger_rose" ? "danger_rose" : "lime_focus", darkSurface);

  return (
    <div style={{ position: "relative", zIndex: 2, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: sideNodes.length ? "space-between" : "center", padding: "32px 38px", gap: 28 }}>
      <div style={{ flex: sideNodes.length ? "0 0 360px" : "0 0 420px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
        <div style={{ position: "relative", width: 320, height: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width={320} height={320} viewBox="0 0 320 320">
            <circle cx={160} cy={160} r={r} fill="none" stroke={darkSurface ? "rgba(255,255,255,0.12)" : "#E2E8F0"} strokeWidth={22} />
            <circle cx={160} cy={160} r={r - 24} fill="none" stroke={darkSurface ? "rgba(255,255,255,0.06)" : "rgba(7,13,23,0.06)"} strokeWidth={1.5} strokeDasharray="6 8" />
            <path d={ringD} fill="none" stroke={mainTk.stroke} strokeWidth={22} strokeLinecap="round" strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} />
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 36, textAlign: "center" }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: mainVal.length > 8 ? 38 : 54, fontWeight: 800, color: mainTk.valueColor, letterSpacing: "-0.03em", lineHeight: 1.05 }}>
              {mainVal}
            </div>
            {main?.title ? (
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 17, fontWeight: 800, color: darkSurface ? PALETTE.white : PALETTE.carbon, marginTop: 8, lineHeight: 1.2 }}>
                {main.title}
              </div>
            ) : null}
          </div>
        </div>
        {main?.subtitle ? (
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 600, color: darkSurface ? "#CBD5E1" : "#475569", textAlign: "center", maxWidth: 340, lineHeight: 1.3 }}>
            {main.subtitle}
          </div>
        ) : null}
      </div>

      {sideNodes.length > 0 ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18, justifyContent: "center" }}>
          {sideNodes.map((node, sIdx) => {
            const origIdx = Math.max(1, nodes.findIndex((n) => n.id === node.id));
            const tf = nodeTriggers[origIdx] ?? Math.round((sIdx + 1) * 18);
            const ent = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_SNAPPY }) : 0;
            const tk = resolveAccentTokens(node.accent_role, darkSurface);
            const val = renderNodeMetricText(node, ent);
            return (
              <div
                key={node.id}
                style={{
                  opacity: ent,
                  transform: `translate3d(${((1 - ent) * 28).toFixed(1)}px, 0, 0)`,
                  backgroundColor: tk.bg,
                  border: `2px solid ${tk.border}`,
                  borderRadius: 22,
                  padding: "20px 22px",
                  boxShadow: tk.glow,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {(node.glyph || node.svg_path) ? <BrandVectorGlyph glyph={node.glyph} svgPath={node.svg_path} color={tk.stroke} size={24} progress={ent} /> : null}
                    <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: tk.titleColor, lineHeight: 1.2 }}>{node.title || "Fator"}</span>
                  </div>
                  {node.badge ? (
                    <span style={{ fontFamily: FONT_DISPLAY, fontSize: 13, fontWeight: 800, backgroundColor: tk.pillBg, color: tk.pillInk, padding: "4px 10px", borderRadius: 999 }}>
                      {node.badge}
                    </span>
                  ) : null}
                </div>
                {val ? <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 30, fontWeight: 800, color: tk.valueColor }}>{val}</div> : null}
                {node.subtitle ? <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 600, color: tk.subColor, lineHeight: 1.3 }}>{node.subtitle}</div> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

const FullBalanceScaleLayout: React.FC<{
  nodes: GenerativeNodeData[];
  nodeTriggers: number[];
  darkSurface: boolean;
  frame: number;
  fps: number;
}> = ({ nodes, nodeTriggers, darkSurface, frame, fps }) => {
  const leftNode = nodes[0];
  const rightNode = nodes[1] || nodes[0];
  const verdictNode = nodes[2];
  const leftEnter = spring({ frame: Math.max(0, frame - (nodeTriggers[0] ?? 0)), fps, config: SPRING_EDITORIAL });
  const rightEnter = frame >= (nodeTriggers[1] ?? 12) ? spring({ frame: frame - (nodeTriggers[1] ?? 12), fps, config: SPRING_SNAPPY }) : 0;
  const verdictEnter = verdictNode && frame >= (nodeTriggers[2] ?? 26) ? spring({ frame: frame - (nodeTriggers[2] ?? 26), fps, config: SPRING_SNAPPY }) : 0;

  const targetTilt = Math.max(-14, Math.min(14, Number(rightNode?.gauge_pct ?? leftNode?.gauge_pct ?? 10)));
  const tiltDeg = targetTilt * rightEnter;
  const rad = (tiltDeg * Math.PI) / 180;
  const beamHalf = 270;
  const cx = 420;
  const cy = 128;
  const lx = cx - Math.cos(rad) * beamHalf;
  const ly = cy - Math.sin(rad) * beamHalf;
  const rx = cx + Math.cos(rad) * beamHalf;
  const ry = cy + Math.sin(rad) * beamHalf;
  const cableLen = 96;

  const leftTk = resolveAccentTokens(leftNode?.accent_role || "neutral", darkSurface);
  const rightTk = resolveAccentTokens(rightNode?.accent_role === "neutral" ? "lime_focus" : rightNode?.accent_role, darkSurface);
  const verdictTk = resolveAccentTokens(verdictNode?.accent_role || "paper_contrast", darkSurface);

  const renderTrayCard = (node: GenerativeNodeData | undefined, tk: ReturnType<typeof resolveAccentTokens>, ent: number, xPct: number, topPx: number) => {
    if (!node) return null;
    const val = renderNodeMetricText(node, ent);
    return (
      <div
        style={{
          position: "absolute",
          left: `${xPct}%`,
          top: topPx,
          width: 340,
          transform: `translate(-50%, 0) scale(${(0.92 + 0.08 * ent).toFixed(4)})`,
          opacity: ent,
          backgroundColor: tk.bg,
          border: `2px solid ${tk.border}`,
          borderRadius: 22,
          padding: "16px 18px",
          boxShadow: tk.glow,
          display: "flex",
          flexDirection: "column",
          gap: 6,
          zIndex: 3,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {(node.glyph || node.svg_path) ? <BrandVectorGlyph glyph={node.glyph} svgPath={node.svg_path} color={tk.stroke} size={22} progress={ent} /> : null}
          <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: tk.titleColor, lineHeight: 1.2 }}>{node.title || "Lado"}</span>
        </div>
        {val ? <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 30, fontWeight: 800, color: tk.valueColor, lineHeight: 1.1 }}>{val}</div> : null}
        {node.subtitle ? <div style={{ fontFamily: FONT_DISPLAY, fontSize: 15, fontWeight: 600, color: tk.subColor, lineHeight: 1.3 }}>{node.subtitle}</div> : null}
      </div>
    );
  };

  return (
    <div style={{ position: "relative", zIndex: 2, width: "100%", height: "100%" }}>
      <svg width={840} height={540} viewBox="0 0 840 540" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        {/* Pedestal & Pillar */}
        <rect x={316} y={456} width={208} height={16} rx={8} fill={darkSurface ? "rgba(255,255,255,0.16)" : "#CBD5E1"} />
        <rect x={412} y={128} width={16} height={334} rx={8} fill={darkSurface ? "rgba(255,255,255,0.18)" : "#94A3B8"} />
        {/* Suspension Cables */}
        <line x1={lx} y1={ly} x2={lx} y2={ly + cableLen} stroke={leftTk.stroke} strokeWidth={3} strokeDasharray="6 6" opacity={leftEnter} />
        <line x1={rx} y1={ry} x2={rx} y2={ry + cableLen} stroke={rightTk.stroke} strokeWidth={3} strokeDasharray="6 6" opacity={rightEnter} />
        {/* Tilting Beam */}
        <line x1={lx} y1={ly} x2={rx} y2={ry} stroke={PALETTE.lime} strokeWidth={7} strokeLinecap="round" />
        <circle cx={lx} cy={ly} r={9} fill={leftTk.stroke} />
        <circle cx={rx} cy={ry} r={10} fill={PALETTE.lime} />
        {/* Glowing Fulcrum */}
        <circle cx={cx} cy={cy} r={22} fill={PALETTE.lime} opacity={0.18} />
        <circle cx={cx} cy={cy} r={11} fill={PALETTE.lime} stroke={darkSurface ? PALETTE.carbon : PALETTE.white} strokeWidth={3} />
      </svg>

      {renderTrayCard(leftNode, leftTk, leftEnter, 24, Math.round(ly + cableLen + 6))}
      {renderTrayCard(rightNode, rightTk, rightEnter, 76, Math.round(ry + cableLen + 6))}

      {verdictNode ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: 24,
            transform: `translate(-50%, ${((1 - verdictEnter) * 16).toFixed(1)}px)`,
            opacity: verdictEnter,
            backgroundColor: verdictTk.pillBg,
            color: verdictTk.pillInk,
            borderRadius: 999,
            padding: "10px 24px",
            fontFamily: FONT_DISPLAY,
            fontSize: 18,
            fontWeight: 800,
            boxShadow: verdictTk.glow,
            maxWidth: "84%",
            textAlign: "center",
            zIndex: 4,
          }}
        >
          {verdictNode.value || verdictNode.title}
        </div>
      ) : null}
    </div>
  );
};

const ConcentricRippleLayout: React.FC<{
  nodes: GenerativeNodeData[];
  nodeTriggers: number[];
  darkSurface: boolean;
  frame: number;
  fps: number;
}> = ({ nodes, nodeTriggers, darkSurface, frame, fps }) => {
  const core = nodes[0];
  const sats = nodes.slice(1, 4);
  const coreEnter = spring({ frame: Math.max(0, frame - (nodeTriggers[0] ?? 0)), fps, config: SPRING_SNAPPY });
  const pulse = 1 + 0.04 * Math.sin((frame / fps) * Math.PI * 2.2);
  const coreTk = resolveAccentTokens(core?.accent_role === "danger_rose" ? "danger_rose" : "lime_focus", darkSurface);

  const slots: Array<{ left: string; top: string; tx: number; ty: number }> = [
    { left: "73%", top: "24%", tx: 730, ty: 140 },
    { left: "73%", top: "76%", tx: 730, ty: 440 },
    { left: "24%", top: "78%", tx: 240, ty: 452 },
  ];

  return (
    <div style={{ position: "relative", zIndex: 2, width: "100%", height: "100%" }}>
      <svg width={920} height={580} viewBox="0 0 1000 580" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        {[115, 195, 285].map((r, ri) => {
          const ringScale = 0.94 + 0.06 * coreEnter + Math.sin((frame / fps) * Math.PI * 1.4 - ri * 0.9) * 0.04;
          return (
            <circle
              key={ri}
              cx={300}
              cy={255}
              r={r * ringScale}
              fill="none"
              stroke={ri === 0 ? PALETTE.lime : darkSurface ? "rgba(255,255,255,0.14)" : "rgba(7,13,23,0.14)"}
              strokeWidth={ri === 0 ? 2.5 : 1.6}
              strokeDasharray={ri === 1 ? "8 10" : undefined}
              opacity={0.75 - ri * 0.2}
            />
          );
        })}
        {sats.map((sat, sIdx) => {
          const slot = slots[sIdx];
          if (!slot) return null;
          const tf = nodeTriggers[sIdx + 1] ?? (sIdx + 1) * 16;
          const prog = easeOutExpo(interpolate(frame, [tf, tf + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
          if (prog <= 0.02) return null;
          const d = `M 300 255 L ${slot.tx} ${slot.ty}`;
          const ev = evolvePath(prog, d);
          return (
            <path
              key={sat.id}
              d={d}
              fill="none"
              stroke={sat.accent_role === "danger_rose" ? PALETTE.danger : PALETTE.lime}
              strokeWidth={2.5}
              strokeDasharray={ev.strokeDasharray}
              strokeDashoffset={ev.strokeDashoffset}
              opacity={0.68}
            />
          );
        })}
      </svg>

      {core ? (
        <div
          style={{
            position: "absolute",
            left: "30%",
            top: "44%",
            width: 240,
            transform: `translate(-50%, -50%) scale(${(coreEnter * pulse).toFixed(4)})`,
            opacity: coreEnter,
            backgroundColor: coreTk.bg,
            border: `2.5px solid ${coreTk.border}`,
            borderRadius: 28,
            padding: "20px 18px",
            boxShadow: coreTk.glow,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 8,
            zIndex: 3,
          }}
        >
          <BrandVectorGlyph glyph={core.glyph || "shock"} svgPath={core.svg_path} color={coreTk.stroke} size={38} progress={coreEnter} />
          {renderNodeMetricText(core, coreEnter) ? (
            <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 32, fontWeight: 800, color: coreTk.valueColor, lineHeight: 1.05 }}>
              {renderNodeMetricText(core, coreEnter)}
            </div>
          ) : null}
          {core.title ? <div style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: coreTk.titleColor, lineHeight: 1.2 }}>{core.title}</div> : null}
        </div>
      ) : null}

      {sats.map((sat, sIdx) => {
        const slot = slots[sIdx];
        if (!slot) return null;
        const tf = nodeTriggers[sIdx + 1] ?? (sIdx + 1) * 16;
        const ent = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_SNAPPY }) : 0;
        if (ent <= 0.01) return null;
        const tk = resolveAccentTokens(sat.accent_role, darkSurface);
        const val = renderNodeMetricText(sat, ent);
        return (
          <div
            key={sat.id}
            style={{
              position: "absolute",
              left: slot.left,
              top: slot.top,
              width: "44%",
              transform: `translate(-50%, -50%) scale(${(0.9 + 0.1 * ent).toFixed(4)})`,
              opacity: ent,
              backgroundColor: tk.bg,
              border: `2px solid ${tk.border}`,
              borderRadius: 20,
              padding: "16px 18px",
              boxShadow: tk.glow,
              display: "flex",
              flexDirection: "column",
              gap: 5,
              zIndex: 3,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {(sat.glyph || sat.svg_path) ? <BrandVectorGlyph glyph={sat.glyph} svgPath={sat.svg_path} color={tk.stroke} size={22} progress={ent} /> : null}
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: tk.titleColor, lineHeight: 1.2 }}>{sat.title || "Impacto"}</span>
            </div>
            {val ? <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 26, fontWeight: 800, color: tk.valueColor }}>{val}</div> : null}
            {sat.subtitle ? <div style={{ fontFamily: FONT_DISPLAY, fontSize: 15, fontWeight: 600, color: tk.subColor, lineHeight: 1.25 }}>{sat.subtitle}</div> : null}
          </div>
        );
      })}
    </div>
  );
};

const VerticalPillarsLayout: React.FC<{
  nodes: GenerativeNodeData[];
  nodeTriggers: number[];
  darkSurface: boolean;
  frame: number;
  fps: number;
}> = ({ nodes, nodeTriggers, darkSurface, frame, fps }) => {
  const cols = nodes.slice(0, 4);
  const nums = cols.map((n, idx) => Math.max(10, Math.abs(parseNodeNumeric(n, (idx + 1) * 28))));
  const maxVal = Math.max(...nums, 1);
  const dominantIdx = nums.indexOf(maxVal);

  return (
    <div style={{ position: "relative", zIndex: 2, width: "100%", height: "100%", padding: "36px 42px 32px", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
      <div style={{ flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "space-around", gap: 22, paddingBottom: 14, borderBottom: `2px solid ${darkSurface ? "rgba(255,255,255,0.18)" : PALETTE.borderLight}` }}>
        {cols.map((node, idx) => {
          const tf = nodeTriggers[idx] ?? idx * 14;
          const ent = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_EDITORIAL }) : 0;
          const isDom = idx === dominantIdx || node.accent_role === "lime_focus";
          const ratio = Math.max(0.24, nums[idx] / maxVal);
          const barH = Math.round(310 * ratio * easeOutExpo(ent));
          const tk = resolveAccentTokens(isDom ? "lime_focus" : node.accent_role, darkSurface);
          const valTxt = renderNodeMetricText(node, ent) || node.badge || `${Math.round(ratio * 100)}%`;

          return (
            <div key={node.id} style={{ flex: 1, maxWidth: 200, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <div style={{ opacity: ent, fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 28, fontWeight: 800, color: isDom ? PALETTE.lime : darkSurface ? PALETTE.white : PALETTE.carbon, textAlign: "center" }}>
                {valTxt}
              </div>
              <div
                style={{
                  width: "100%",
                  height: Math.max(18, barH),
                  borderRadius: "18px 18px 6px 6px",
                  backgroundColor: isDom ? PALETTE.lime : node.accent_role === "danger_rose" ? PALETTE.danger : darkSurface ? "#1E293B" : "#CBD5E1",
                  border: `2px solid ${isDom ? PALETTE.lime : tk.border}`,
                  boxShadow: isDom ? "0 16px 36px rgba(182,242,60,0.24)" : "none",
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "center",
                  paddingTop: 14,
                }}
              >
                {(node.glyph || node.svg_path) ? (
                  <BrandVectorGlyph glyph={node.glyph} svgPath={node.svg_path} color={isDom ? PALETTE.carbon : tk.stroke} size={28} progress={ent} />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-around", gap: 22, paddingTop: 14 }}>
        {cols.map((node, idx) => {
          const tf = nodeTriggers[idx] ?? idx * 14;
          const ent = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_EDITORIAL }) : 0;
          return (
            <div key={node.id} style={{ flex: 1, maxWidth: 200, textAlign: "center", opacity: ent }}>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: darkSurface ? PALETTE.white : PALETTE.carbon, lineHeight: 1.2 }}>
                {node.title || `Pilar ${idx + 1}`}
              </div>
              {node.subtitle ? (
                <div style={{ fontFamily: FONT_DISPLAY, fontSize: 14, fontWeight: 600, color: darkSurface ? "#94A3B8" : "#475569", marginTop: 4, lineHeight: 1.25 }}>
                  {node.subtitle}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const FunnelFlowLayout: React.FC<{
  nodes: GenerativeNodeData[];
  nodeTriggers: number[];
  darkSurface: boolean;
  frame: number;
  fps: number;
}> = ({ nodes, nodeTriggers, darkSurface, frame, fps }) => {
  const stages = nodes.slice(0, 3);
  const widths = ["86%", "72%", "58%"];
  const tops = ["17%", "50%", "83%"];

  return (
    <div style={{ position: "relative", zIndex: 2, width: "100%", height: "100%" }}>
      <svg width={920} height={580} viewBox="0 0 1000 580" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        <path
          d="M 110 38 L 890 38 L 710 542 L 290 542 Z"
          fill={darkSurface ? "rgba(182,242,60,0.035)" : "rgba(7,13,23,0.03)"}
          stroke={darkSurface ? "rgba(255,255,255,0.10)" : "rgba(7,13,23,0.12)"}
          strokeWidth={2}
        />
        {stages.length >= 2 ? (
          <path d="M 500 166 L 500 206 M 488 194 L 500 208 L 512 194" fill="none" stroke={PALETTE.lime} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
        {stages.length >= 3 ? (
          <path d="M 500 358 L 500 398 M 488 386 L 500 400 L 512 386" fill="none" stroke={PALETTE.lime} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
      </svg>

      {stages.map((node, idx) => {
        const tf = nodeTriggers[idx] ?? idx * 18;
        const ent = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_SNAPPY }) : 0;
        if (ent <= 0.01) return null;
        const tk = resolveAccentTokens(idx === stages.length - 1 && node.accent_role === "neutral" ? "lime_focus" : node.accent_role, darkSurface);
        const val = renderNodeMetricText(node, ent);

        return (
          <div
            key={node.id}
            style={{
              position: "absolute",
              left: "50%",
              top: tops[idx],
              width: widths[idx],
              transform: `translate(-50%, -50%) translate3d(0, ${((1 - ent) * 18).toFixed(1)}px, 0)`,
              opacity: ent,
              backgroundColor: tk.bg,
              border: `2px solid ${tk.border}`,
              borderRadius: 20,
              padding: "16px 22px",
              boxShadow: tk.glow,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              zIndex: 3,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 14, fontWeight: 800, backgroundColor: tk.pillBg, color: tk.pillInk, padding: "5px 11px", borderRadius: 999, flexShrink: 0 }}>
                {node.badge || `0${idx + 1}`}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 800, color: tk.titleColor, lineHeight: 1.2 }}>{node.title || `Etapa ${idx + 1}`}</div>
                {node.subtitle ? <div style={{ fontFamily: FONT_DISPLAY, fontSize: 15, fontWeight: 600, color: tk.subColor, marginTop: 3, lineHeight: 1.25 }}>{node.subtitle}</div> : null}
              </div>
            </div>
            {val ? (
              <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 28, fontWeight: 800, color: tk.valueColor, flexShrink: 0 }}>
                {val}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

/** Brand-Constrained Generative Motion Stage (60fps, 80/15/5 semantic tokens, 100% Plus Jakarta Sans). */
export const GenerativeMotionStage: React.FC<{
  canvas: MotionCanvasData;
  mediaImages?: MediaImageItem[];
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  darkSurface: boolean;
}> = ({ canvas, mediaImages = [], sceneWords, sceneTiming, durationFrames, darkSurface }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeDur = Math.max(30, durationFrames);
  const sceneStartS = sceneTiming?.start_s || 0;
  const nodes = (canvas.nodes || []).slice(0, 6);
  const connectors = (canvas.connectors || []).slice(0, 6);
  const shapes = (canvas.backdrop_shapes || []).slice(0, 3);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const layout = canvas.scene_layout || "connected_canvas";

  const nodeTriggers = nodes.map((n, idx) =>
    idx === 0
      ? 0
      : resolveWordTriggerFrame(
          sceneWords,
          sceneStartS,
          fps,
          safeDur,
          n.trigger_word,
          Math.min(0.62, (idx / Math.max(1, nodes.length)) * 0.68),
        ),
  );

  const stageStyle: React.CSSProperties = {
    width: "100%",
    height: 580,
    position: "relative",
    borderRadius: 28,
    backgroundColor: darkSurface ? PALETTE.inkCard : PALETTE.white,
    border: `1.5px solid ${darkSurface ? "rgba(255,255,255,0.13)" : PALETTE.borderLight}`,
    boxShadow: darkSurface ? "0 22px 54px rgba(0,0,0,0.45)" : "0 18px 40px rgba(7,13,23,0.08)",
    overflow: "hidden",
  };

  if (layout === "radial_gauge") {
    return (
      <div style={stageStyle}>
        <RadialGaugeLayout nodes={nodes} nodeTriggers={nodeTriggers} darkSurface={darkSurface} frame={frame} fps={fps} />
      </div>
    );
  }
  if (layout === "balance_scale") {
    return (
      <div style={stageStyle}>
        <FullBalanceScaleLayout nodes={nodes} nodeTriggers={nodeTriggers} darkSurface={darkSurface} frame={frame} fps={fps} />
      </div>
    );
  }
  if (layout === "concentric_ripple") {
    return (
      <div style={stageStyle}>
        <ConcentricRippleLayout nodes={nodes} nodeTriggers={nodeTriggers} darkSurface={darkSurface} frame={frame} fps={fps} />
      </div>
    );
  }
  if (layout === "vertical_pillars") {
    return (
      <div style={stageStyle}>
        <VerticalPillarsLayout nodes={nodes} nodeTriggers={nodeTriggers} darkSurface={darkSurface} frame={frame} fps={fps} />
      </div>
    );
  }
  if (layout === "funnel_flow") {
    return (
      <div style={stageStyle}>
        <FunnelFlowLayout nodes={nodes} nodeTriggers={nodeTriggers} darkSurface={darkSurface} frame={frame} fps={fps} />
      </div>
    );
  }

  return (
    <div style={stageStyle}>
      {/* Layer 1: Architectural Backdrop Vector Shapes */}
      <BackdropShapesLayer shapes={shapes} darkSurface={darkSurface} frame={frame} fps={fps} durationFrames={safeDur} />

      {/* Layer 2: Animated SVG Causal Connectors with Traveling Pulse Dot */}
      <svg width={920} height={580} viewBox="0 0 1000 580" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 1, pointerEvents: "none" }}>
        {connectors.map((conn: GenerativeConnectorData, idx: number) => {
          const fromN = nodeMap.get(conn.from_id);
          const toN = nodeMap.get(conn.to_id);
          if (!fromN || !toN) return null;
          const x1 = fromN.x * 10;
          const y1 = fromN.y * 5.8;
          const x2 = toN.x * 10;
          const y2 = toN.y * 5.8;
          const gapPxX = Math.max(0, Math.abs(x2 - x1) - ((fromN.w + toN.w) * 10) * 0.5);
          const gapPxY = Math.max(0, Math.abs(y2 - y1) - 126);
          const clearPxGap = Math.hypot(gapPxX, gapPxY);
          const fromIdx = Math.max(0, nodes.findIndex((n) => n.id === conn.from_id));
          const toIdx = Math.max(0, nodes.findIndex((n) => n.id === conn.to_id));
          const tf = Math.max(nodeTriggers[fromIdx] ?? 0, (nodeTriggers[toIdx] ?? 0) - 6);
          const prog = easeOutExpo(
            interpolate(frame, [tf, tf + 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          );
          if (prog <= 0.01) return null;

          let pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          if (conn.curve === "bezier") {
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2 - (Math.abs(x2 - x1) > 120 ? 44 : 0);
            pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          } else if (conn.curve === "step") {
            const mx = (x1 + x2) / 2;
            pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${mx.toFixed(1)} ${y1.toFixed(1)} L ${mx.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          }

          const evolved = evolvePath(prog, pathD);
          const strokeCol =
            conn.accent_role === "danger_rose"
              ? PALETTE.danger
              : conn.accent_role === "lime_focus"
                ? PALETTE.lime
                : darkSurface
                  ? "rgba(255,255,255,0.42)"
                  : "rgba(7,13,23,0.42)";

          let pulsePt: { x: number; y: number } | null = null;
          if (conn.style === "pulse" && prog > 0.2) {
            try {
              const totalLen = getLength(pathD);
              const loopT = ((frame - tf) % 54) / 54;
              pulsePt = getPointAtLength(pathD, totalLen * Math.min(prog, loopT));
            } catch {
              pulsePt = null;
            }
          }

          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2 - (conn.curve === "bezier" ? 24 : 10);

          return (
            <g key={idx}>
              <path
                d={pathD}
                fill="none"
                stroke={strokeCol}
                strokeWidth={conn.accent_role === "lime_focus" ? 3.5 : 2.5}
                strokeLinecap="round"
                strokeDasharray={conn.style === "dashed" ? "9 8" : evolved.strokeDasharray}
                strokeDashoffset={conn.style === "dashed" ? 0 : evolved.strokeDashoffset}
                opacity={conn.style === "dashed" ? prog : 1}
              />
              {pulsePt ? (
                <circle cx={pulsePt.x} cy={pulsePt.y} r={6} fill={strokeCol} opacity={0.95} />
              ) : null}
              {conn.label && prog > 0.6 && clearPxGap >= 260 ? (
                <g transform={`translate(${midX.toFixed(1)}, ${midY.toFixed(1)})`}>
                  <rect x={-78} y={-16} width={156} height={32} rx={16} fill={darkSurface ? PALETTE.carbon : PALETTE.white} stroke={strokeCol} strokeWidth={1.6} />
                  <text
                    x={0}
                    y={6}
                    textAnchor="middle"
                    fill={darkSurface ? PALETTE.white : PALETTE.carbon}
                    fontFamily={FONT_DISPLAY}
                    fontSize={14}
                    fontWeight={800}
                  >
                    {String(conn.label).slice(0, 18)}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* Layer 3: Composable Editorial Nodes (Opaque Fill + zIndex: 2 so lines terminate cleanly at edges) */}
      {nodes.map((node: GenerativeNodeData, idx: number) => {
        const tf = nodeTriggers[idx] ?? 0;
        const enter = frame >= tf ? spring({ frame: frame - tf, fps, config: node.motion === "spring_pop" ? SPRING_SNAPPY : SPRING_EDITORIAL }) : 0;
        if (enter <= 0.01) return null;

        const tk = resolveAccentTokens(node.accent_role, darkSurface);
        const shiftY = node.motion === "slide_up" ? (1 - enter) * 26 : 0;
        const shiftX = node.motion === "slide_right" ? (1 - enter) * -28 : 0;
        const pulseScale = node.motion === "pulse_glow" ? 1 + 0.025 * Math.sin((frame / fps) * Math.PI * 2.5) : 1;
        const baseTransform = `translate(-50%, -50%) translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) scale(${((0.88 + 0.12 * enter) * pulseScale).toFixed(4)})`;

        const commonPos: React.CSSProperties = {
          position: "absolute",
          left: `${node.x}%`,
          top: `${node.y}%`,
          width: `${node.w}%`,
          zIndex: node.accent_role === "lime_focus" ? 3 : 2,
          opacity: enter,
          transform: baseTransform,
        };

        // 1. Connected Photo Node (integrates real user/brief photo directly into the SVG motion graph)
        if (node.kind === "photo") {
          const img = mediaImages[node.media_index || 0] || mediaImages[0];
          if (img?.url) {
            const cap = cleanMediaCaption(node.title || img.caption);
            return (
              <div
                key={node.id}
                style={{
                  ...commonPos,
                  height: 220,
                  borderRadius: 22,
                  overflow: "hidden",
                  backgroundColor: tk.bg,
                  border: `2.5px solid ${tk.border}`,
                  boxShadow: tk.glow,
                }}
              >
                <SmartZeroCropImage
                  image={img}
                  slotWidth={Math.round(node.w * 9.2)}
                  slotHeight={220}
                  darkSurface={darkSurface}
                  motionScale={1.0 + 0.04 * (frame / safeDur)}
                />
                <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 55%, rgba(7,13,23,0.88) 100%)" }} />
                {cap ? (
                  <span
                    style={{
                      position: "absolute",
                      left: 12,
                      bottom: 10,
                      fontFamily: FONT_DISPLAY,
                      fontSize: 16,
                      fontWeight: 800,
                      backgroundColor: tk.pillBg,
                      color: tk.pillInk,
                      padding: "4px 10px",
                      borderRadius: 8,
                    }}
                  >
                    {cap}
                  </span>
                ) : null}
              </div>
            );
          }
        }

        // 2. Animated Arc Gauge Node
        if (node.kind === "gauge") {
          const pct = Math.max(5, Math.min(100, Number(node.gauge_pct ?? 72)));
          const sweep = (pct / 100) * enter;
          const arcD = "M 20 96 A 76 76 0 0 1 172 96";
          const ev = evolvePath(Math.max(0.02, sweep), arcD);
          return (
            <div
              key={node.id}
              style={{
                ...commonPos,
                backgroundColor: tk.bg,
                border: `2px solid ${tk.border}`,
                borderRadius: 22,
                padding: "16px 18px",
                boxShadow: tk.glow,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                gap: 4,
              }}
            >
              <svg width={192} height={112} viewBox="0 0 192 112">
                <path d={arcD} fill="none" stroke={darkSurface ? "rgba(255,255,255,0.14)" : "#E2E8F0"} strokeWidth={14} strokeLinecap="round" />
                <path d={arcD} fill="none" stroke={tk.stroke} strokeWidth={14} strokeLinecap="round" strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} />
                <text x={96} y={92} textAnchor="middle" fill={tk.valueColor} fontFamily={FONT_DISPLAY} fontSize={32} fontWeight={800}>
                  {node.value || `${Math.round(pct * enter)}%`}
                </text>
              </svg>
              {node.title ? (
                <div style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: tk.titleColor, lineHeight: 1.2 }}>
                  {node.title}
                </div>
              ) : null}
            </div>
          );
        }

        // 3. Animated Tilt Balance Beam Node
        if (node.kind === "balance") {
          const targetDeg = Math.max(-22, Math.min(22, Number(node.gauge_pct ?? 14)));
          const deg = targetDeg * enter;
          return (
            <div
              key={node.id}
              style={{
                ...commonPos,
                backgroundColor: tk.bg,
                border: `2px solid ${tk.border}`,
                borderRadius: 22,
                padding: "18px 20px",
                boxShadow: tk.glow,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
              }}
            >
              <svg width={220} height={96} viewBox="0 0 220 96">
                <polygon points="110,50 96,86 124,86" fill={darkSurface ? "rgba(255,255,255,0.18)" : "#CBD5E1"} />
                <g transform={`rotate(${deg.toFixed(2)} 110 50)`}>
                  <line x1={26} y1={50} x2={194} y2={50} stroke={tk.stroke} strokeWidth={5} strokeLinecap="round" />
                  <circle cx={26} cy={50} r={10} fill={darkSurface ? "#475569" : "#94A3B8"} />
                  <circle cx={194} cy={50} r={12} fill={PALETTE.lime} />
                </g>
                <circle cx={110} cy={50} r={6} fill={tk.titleColor} />
              </svg>
              {node.title ? (
                <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 800, color: tk.titleColor, textAlign: "center", lineHeight: 1.2 }}>
                  {node.title}
                </div>
              ) : null}
              {node.subtitle ? (
                <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 600, color: tk.subColor, textAlign: "center" }}>
                  {node.subtitle}
                </div>
              ) : null}
            </div>
          );
        }

        // 4. Vector Glyph Medallion Node
        if (node.kind === "glyph") {
          return (
            <div
              key={node.id}
              style={{
                ...commonPos,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 24,
                  backgroundColor: tk.bg,
                  border: `2.5px solid ${tk.border}`,
                  boxShadow: tk.glow,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <BrandVectorGlyph glyph={node.glyph} svgPath={node.svg_path} color={tk.stroke} size={42} progress={enter} />
              </div>
              {node.title ? (
                <div
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 19,
                    fontWeight: 800,
                    color: darkSurface ? PALETTE.white : PALETTE.carbon,
                    backgroundColor: darkSurface ? "rgba(7,13,23,0.88)" : "rgba(246,245,241,0.92)",
                    padding: "4px 12px",
                    borderRadius: 10,
                  }}
                >
                  {node.title}
                </div>
              ) : null}
            </div>
          );
        }

        // 5. Kinetic Pill Node
        if (node.kind === "pill") {
          return (
            <div
              key={node.id}
              style={{
                ...commonPos,
                width: "auto",
                maxWidth: `${node.w}%`,
                backgroundColor: tk.pillBg,
                color: tk.pillInk,
                borderRadius: 999,
                padding: "11px 22px",
                fontFamily: FONT_DISPLAY,
                fontSize: 20,
                fontWeight: 800,
                boxShadow: tk.glow,
                textAlign: "center",
                whiteSpace: "nowrap",
              }}
            >
              {node.value || node.title || "Destaque"}
            </div>
          );
        }

        // 6 & 7. Metric (Count-up) & Editorial Card Nodes
        let renderedValue = node.value || "";
        if (node.kind === "metric" && typeof node.count_to === "number") {
          const fromV = Number(node.count_from ?? 0);
          const toV = Number(node.count_to);
          const dec = Number.isInteger(fromV) && Number.isInteger(toV) ? 0 : 1;
          const cur = fromV + (toV - fromV) * easeOutExpo(enter);
          renderedValue = `${node.prefix || ""}${formatPtMetric(cur, dec)}${node.suffix || ""}`;
        }

        return (
          <div
            key={node.id}
            style={{
              ...commonPos,
              backgroundColor: tk.bg,
              border: `2px solid ${tk.border}`,
              borderRadius: 22,
              padding: "18px 20px",
              boxShadow: tk.glow,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {(node.glyph || node.svg_path) ? (
                  <BrandVectorGlyph glyph={node.glyph} svgPath={node.svg_path} color={tk.stroke} size={26} progress={enter} />
                ) : null}
                {node.title ? (
                  <span style={{ fontFamily: FONT_DISPLAY, fontSize: node.kind === "metric" ? 17 : 21, fontWeight: 800, color: node.kind === "metric" ? tk.subColor : tk.titleColor, lineHeight: 1.2 }}>
                    {node.title}
                  </span>
                ) : null}
              </div>
              {node.badge ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 13,
                    fontWeight: 800,
                    backgroundColor: tk.pillBg,
                    color: tk.pillInk,
                    padding: "4px 10px",
                    borderRadius: 999,
                    flexShrink: 0,
                  }}
                >
                  {node.badge}
                </span>
              ) : null}
            </div>

            {renderedValue ? (
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: node.kind === "metric" ? 42 : 30,
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  lineHeight: 1.1,
                  color: tk.valueColor,
                }}
              >
                {node.motion === "wipe_highlight" && node.accent_role === "lime_focus" ? (
                  <HighlightSweep text={renderedValue} progress={enter} />
                ) : (
                  renderedValue
                )}
              </div>
            ) : null}

            {node.subtitle ? (
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 17, fontWeight: 600, color: tk.subColor, lineHeight: 1.3 }}>
                {node.subtitle}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
