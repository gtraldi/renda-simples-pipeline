import React from "react";
import { evolvePath } from "@remotion/paths";
import { FONT_DISPLAY, PALETTE, StressFractureSpec } from "../../../theme/tokens";
import { getSurfacePalette } from "../primitives";
import { ReelsActProps, sanitizeShortText, useActPhases } from "./types";

/** Act 6: Full-stage vulnerability (`pillar_crack` >= 520x220px pillar | `scale_tilt` >= 780px scale). */
export const StressFracture: React.FC<ReelsActProps<StressFractureSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const { frame, enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);
  const variant = payload.layout_variant || "pillar_crack";

  const loadLabel = payload.load_label || scene.highlight_value || "Pressão";
  const pillarLabel = payload.pillar_label || scene.sub_label || "Estrutura";
  const fractureRisk = payload.fracture_risk || "Ponto de ruptura";
  const toneColor = payload.accent_tone === "lime" ? PALETTE.lime : PALETTE.danger;
  const darkSurface = surface === "dark";

  const dt = frame - actionFrame;
  const shakeX = dt >= 0 && dt < 8 ? (dt % 2 === 0 ? 7 : -7) : 0;
  const shakeY = dt >= 0 && dt < 8 ? (dt % 2 === 0 ? -3.5 : 3.5) : 0;

  if (variant === "scale_tilt") {
    const tiltDeg = -14 * actionP;
    const rad = (tiltDeg * Math.PI) / 180;
    const halfBeam = 340; // 680px span inside 800px beam (>= 780px wide)
    const pivotX = 440;
    const pivotY = 230;
    const leftX = pivotX - Math.cos(rad) * halfBeam;
    const leftY = pivotY - Math.sin(rad) * halfBeam;
    const rightX = pivotX + Math.cos(rad) * halfBeam;
    const rightY = pivotY + Math.sin(rad) * halfBeam;

    return (
      <div
        style={{
          width: "100%",
          flex: 1,
          minHeight: 820,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: enter,
          transform: `translate3d(${shakeX}px, ${((1 - enter) * 20 + shakeY).toFixed(2)}px, 0)`,
        }}
      >
        <svg viewBox="0 0 880 620" style={{ width: 880, height: 620, overflow: "visible" }}>
          {/* Base pedestal & upright mast */}
          <rect
            x={260}
            y={548}
            width={360}
            height={28}
            rx={14}
            fill={darkSurface ? "#1E293B" : PALETTE.carbon}
          />
          <rect
            x={426}
            y={230}
            width={28}
            height={324}
            rx={12}
            fill={darkSurface ? "#334155" : PALETTE.carbon}
          />

          {/* Tilting 800px vector beam (>= 780px) */}
          <g transform={`rotate(${tiltDeg.toFixed(2)} ${pivotX} ${pivotY})`}>
            <rect
              x={pivotX - 400}
              y={pivotY - 11}
              width={800}
              height={22}
              rx={11}
              fill={actionP > 0.35 ? toneColor : darkSurface ? PALETTE.white : PALETTE.carbon}
            />
            <circle cx={pivotX - 385} cy={pivotY} r={10} fill={PALETTE.lime} />
            <circle cx={pivotX + 385} cy={pivotY} r={10} fill={PALETTE.lime} />
          </g>

          {/* Center fulcrum */}
          <circle cx={pivotX} cy={pivotY} r={22} fill={PALETTE.carbon} stroke={PALETTE.lime} strokeWidth={5} />

          {/* Left suspension cables & Heavy Load Pan (drops down) */}
          <line x1={leftX} y1={leftY} x2={leftX - 80} y2={leftY + 130} stroke={tk.textMuted} strokeWidth={3} />
          <line x1={leftX} y1={leftY} x2={leftX + 80} y2={leftY + 130} stroke={tk.textMuted} strokeWidth={3} />
          <g transform={`translate(${leftX - 150}, ${leftY + 130})`}>
            <rect
              width={300}
              height={128}
              rx={22}
              fill={surface === "lime" ? PALETTE.carbon : tk.cardBg}
              stroke={actionP > 0.35 ? toneColor : tk.border}
              strokeWidth={3.5}
            />
            <text
              x={150}
              y={42}
              textAnchor="middle"
              fill={toneColor}
              fontFamily={FONT_DISPLAY}
              fontSize={16}
              fontWeight={800}
              letterSpacing={1.5}
            >
              PESO / CARGA
            </text>
            <text
              x={150}
              y={88}
              textAnchor="middle"
              fill={surface === "lime" ? PALETTE.white : tk.textPrimary}
              fontFamily={FONT_DISPLAY}
              fontSize={28}
              fontWeight={800}
            >
              {sanitizeShortText(loadLabel, 24)}
            </text>
          </g>

          {/* Right suspension cables & Structural Pan (rises up) */}
          <line x1={rightX} y1={rightY} x2={rightX - 80} y2={rightY + 130} stroke={tk.textMuted} strokeWidth={3} />
          <line x1={rightX} y1={rightY} x2={rightX + 80} y2={rightY + 130} stroke={tk.textMuted} strokeWidth={3} />
          <g transform={`translate(${rightX - 150}, ${rightY + 130})`}>
            <rect
              width={300}
              height={128}
              rx={22}
              fill={surface === "paper" ? "#E6E2D8" : "#111C2E"}
              stroke={tk.border}
              strokeWidth={2.5}
            />
            <text
              x={150}
              y={42}
              textAnchor="middle"
              fill={PALETTE.slateLight}
              fontFamily={FONT_DISPLAY}
              fontSize={16}
              fontWeight={800}
              letterSpacing={1.5}
            >
              BASE ATUAL
            </text>
            <text
              x={150}
              y={88}
              textAnchor="middle"
              fill={surface === "paper" ? PALETTE.carbon : PALETTE.white}
              fontFamily={FONT_DISPLAY}
              fontSize={26}
              fontWeight={800}
            >
              {sanitizeShortText(pillarLabel, 24)}
            </text>
          </g>
        </svg>

        {/* Consequence Banner */}
        <div
          style={{
            width: "100%",
            padding: "22px 28px",
            borderRadius: 18,
            backgroundColor:
              payload.accent_tone === "lime"
                ? darkSurface
                  ? "rgba(182, 242, 60, 0.16)"
                  : PALETTE.carbon
                : "rgba(225, 29, 72, 0.16)",
            border: `2px solid ${toneColor}`,
            textAlign: "center",
            fontFamily: FONT_DISPLAY,
            fontSize: 30,
            fontWeight: 800,
            color:
              payload.accent_tone === "lime"
                ? PALETTE.lime
                : surface === "paper"
                  ? PALETTE.danger
                  : "#FB7185",
            opacity: Math.max(0.25, afterP || actionP),
          }}
        >
          {fractureRisk}
        </div>
      </div>
    );
  }

  // pillar_crack: Monumental 300x540px structural pillar (>= 520px tall, >= 220px wide) split by high-contrast 100%-width fracture
  const crackPath = "M 30 222 L 98 276 L 154 234 L 216 300 L 268 256 L 330 314";
  const branchTop = "M 154 234 L 188 184";
  const branchBot = "M 216 300 L 182 356";
  const evolvedCrack = evolvePath(Math.max(0.01, actionP), crackPath);
  const evolvedBranchTop = evolvePath(Math.max(0.01, actionP), branchTop);
  const evolvedBranchBot = evolvePath(Math.max(0.01, actionP), branchBot);
  const topShiftX = -24 * actionP;
  const topShiftY = -14 * actionP;
  const topRot = -5.5 * actionP;
  const botShiftX = 24 * actionP;
  const botShiftY = 16 * actionP;
  const botRot = 4.2 * actionP;

  return (
    <div
      style={{
        width: "100%",
        flex: 1,
        minHeight: 820,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 18,
        opacity: enter,
        transform: `translate3d(${shakeX}px, ${((1 - enter) * 20 + shakeY).toFixed(2)}px, 0)`,
      }}
    >
      {/* Top Load Beam */}
      <div
        style={{
          width: "100%",
          padding: "20px 28px",
          borderRadius: 20,
          backgroundColor: surface === "lime" ? PALETTE.carbon : tk.cardBg,
          border: `2.5px solid ${actionP > 0.35 ? toneColor : tk.border}`,
          textAlign: "center",
          transform: `translateY(${(18 * actionP).toFixed(2)}px)`,
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: toneColor,
            marginBottom: 4,
          }}
        >
          CARGA / PRESSÃO
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 36,
            fontWeight: 800,
            color: surface === "lime" ? PALETTE.white : tk.textPrimary,
          }}
        >
          {loadLabel}
        </div>
      </div>

      {/* Central Structural Pillar (>= 520px tall, >= 220px wide) */}
      <div
        style={{
          position: "relative",
          width: 380,
          height: 540,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg viewBox="0 0 360 540" style={{ width: 360, height: 540, overflow: "visible" }}>
          {/* Upper fractured pillar half (300px wide) */}
          <g transform={`translate(${topShiftX.toFixed(2)}, ${topShiftY.toFixed(2)}) rotate(${topRot.toFixed(2)} 180 140)`}>
            <polygon
              points="30,12 330,12 330,314 268,256 216,300 154,234 98,276 30,222"
              fill={surface === "paper" ? "#E2DED3" : "#1E293B"}
              stroke={actionP > 0.35 ? toneColor : "rgba(255,255,255,0.28)"}
              strokeWidth={3.5}
            />
            <line x1={88} y1={24} x2={88} y2={244} stroke={surface === "paper" ? "rgba(7,13,23,0.12)" : "rgba(255,255,255,0.10)"} strokeWidth={2} />
            <line x1={272} y1={24} x2={272} y2={246} stroke={surface === "paper" ? "rgba(7,13,23,0.12)" : "rgba(255,255,255,0.10)"} strokeWidth={2} />
          </g>

          {/* Lower fractured pillar half (300px wide) */}
          <g transform={`translate(${botShiftX.toFixed(2)}, ${botShiftY.toFixed(2)}) rotate(${botRot.toFixed(2)} 180 400)`}>
            <polygon
              points="30,222 98,276 154,234 216,300 268,256 330,314 330,528 30,528"
              fill={surface === "paper" ? "#D6D1C4" : "#162235"}
              stroke={actionP > 0.35 ? toneColor : "rgba(255,255,255,0.28)"}
              strokeWidth={3.5}
            />
            <line x1={88} y1={288} x2={88} y2={516} stroke={surface === "paper" ? "rgba(7,13,23,0.12)" : "rgba(255,255,255,0.10)"} strokeWidth={2} />
            <line x1={272} y1={272} x2={272} y2={516} stroke={surface === "paper" ? "rgba(7,13,23,0.12)" : "rgba(255,255,255,0.10)"} strokeWidth={2} />
          </g>

          {/* High-contrast 100%-width jagged SVG fracture + bright core + splinter branches */}
          {actionP > 0.02 ? (
            <g>
              <path
                d={crackPath}
                fill="none"
                stroke={toneColor}
                strokeWidth={24}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.42 * actionP}
              />
              <path
                d={crackPath}
                fill="none"
                stroke={toneColor}
                strokeWidth={11}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={evolvedCrack.strokeDasharray}
                strokeDashoffset={evolvedCrack.strokeDashoffset}
              />
              <path
                d={crackPath}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.9 * actionP}
                strokeDasharray={evolvedCrack.strokeDasharray}
                strokeDashoffset={evolvedCrack.strokeDashoffset}
              />
              <path
                d={branchTop}
                fill="none"
                stroke={toneColor}
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={evolvedBranchTop.strokeDasharray}
                strokeDashoffset={evolvedBranchTop.strokeDashoffset}
              />
              <path
                d={branchBot}
                fill="none"
                stroke={toneColor}
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={evolvedBranchBot.strokeDasharray}
                strokeDashoffset={evolvedBranchBot.strokeDashoffset}
              />
            </g>
          ) : null}
        </svg>

        <span
          style={{
            position: "absolute",
            top: 52,
            zIndex: 2,
            backgroundColor: "rgba(7, 13, 23, 0.94)",
            color: PALETTE.white,
            padding: "12px 24px",
            borderRadius: 12,
            fontFamily: FONT_DISPLAY,
            fontSize: 26,
            fontWeight: 800,
            textAlign: "center",
            border: `2px solid ${actionP > 0.35 ? toneColor : "rgba(255,255,255,0.28)"}`,
            boxShadow: "0 12px 30px rgba(0,0,0,0.4)",
            transform: `translate3d(${topShiftX.toFixed(2)}px, ${topShiftY.toFixed(2)}px, 0)`,
          }}
        >
          {pillarLabel}
        </span>
      </div>

      {/* Consequence Callout */}
      <div
        style={{
          width: "100%",
          padding: "20px 26px",
          borderRadius: 16,
          backgroundColor:
            payload.accent_tone === "lime"
              ? darkSurface
                ? "rgba(182, 242, 60, 0.16)"
                : PALETTE.carbon
              : "rgba(225, 29, 72, 0.16)",
          border: `2px solid ${toneColor}`,
          textAlign: "center",
          fontFamily: FONT_DISPLAY,
          fontSize: 28,
          fontWeight: 800,
          color:
            payload.accent_tone === "lime"
              ? PALETTE.lime
              : surface === "paper"
                ? PALETTE.danger
                : "#FB7185",
          opacity: Math.max(0.25, afterP || actionP),
        }}
      >
        {fractureRisk}
      </div>
    </div>
  );
};
