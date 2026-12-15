import React from "react";
import { evolvePath } from "@remotion/paths";
import { FONT_DISPLAY, PALETTE, StressFractureSpec } from "../../../theme/tokens";
import { getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 6: Structural pillar under load; jagged SVG fracture + 4-frame micro-shake at actionFrame. */
export const StressFracture: React.FC<ReelsActProps<StressFractureSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const { frame, enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);

  const loadLabel = payload.load_label || scene.highlight_value || "Pressão";
  const pillarLabel = payload.pillar_label || scene.sub_label || "Base";
  const fractureRisk = payload.fracture_risk || "Ponto de ruptura";
  const toneColor = payload.accent_tone === "lime" ? PALETTE.lime : PALETTE.danger;

  const dt = frame - actionFrame;
  const shakeX = dt >= 0 && dt < 4 ? (dt % 2 === 0 ? 2.5 : -2.5) : 0;

  const crackPath = "M 64 12 L 42 54 L 74 96 L 46 144 L 68 188 L 52 228";
  const evolvedCrack = evolvePath(Math.max(0.01, actionP), crackPath);

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: surface === "lime" ? "rgba(7, 13, 23, 0.08)" : tk.cardBg,
        borderRadius: 26,
        padding: "28px 28px",
        border: `1.5px solid ${actionP > 0.4 ? toneColor : tk.border}`,
        boxShadow: tk.shadow,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 18,
        opacity: enter,
        transform: `translate3d(${shakeX}px, ${((1 - enter) * 20).toFixed(2)}px, 0)`,
      }}
    >
      {/* Top Load Block */}
      <div
        style={{
          width: "100%",
          padding: "18px 22px",
          borderRadius: 18,
          backgroundColor: surface === "lime" ? PALETTE.carbon : tk.cardSoftBg,
          border: `2px solid ${actionP > 0.35 ? toneColor : tk.border}`,
          textAlign: "center",
          transform: `translateY(${(6 * actionP).toFixed(2)}px)`,
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 15,
            fontWeight: 800,
            letterSpacing: "0.08em",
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
            fontSize: 30,
            fontWeight: 800,
            color: surface === "lime" ? PALETTE.white : tk.textPrimary,
          }}
        >
          {loadLabel}
        </div>
      </div>

      {/* Central Pillar with SVG Fracture */}
      <div
        style={{
          position: "relative",
          width: 240,
          height: 240,
          borderRadius: 18,
          backgroundColor: surface === "paper" ? "#E8E4DC" : "#111C2E",
          border: `2px solid ${actionP > 0.35 ? toneColor : tk.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <svg
          width={120}
          height={240}
          viewBox="0 0 120 240"
          style={{ position: "absolute", inset: "0 auto", left: "50%", transform: "translateX(-50%)" }}
        >
          {actionP > 0.02 ? (
            <path
              d={crackPath}
              fill="none"
              stroke={toneColor}
              strokeWidth={5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={evolvedCrack.strokeDasharray}
              strokeDashoffset={evolvedCrack.strokeDashoffset}
            />
          ) : null}
        </svg>
        <span
          style={{
            position: "relative",
            zIndex: 2,
            backgroundColor: "rgba(7, 13, 23, 0.86)",
            color: PALETTE.white,
            padding: "8px 16px",
            borderRadius: 10,
            fontFamily: FONT_DISPLAY,
            fontSize: 21,
            fontWeight: 800,
            textAlign: "center",
            border: `1px solid ${actionP > 0.35 ? toneColor : "rgba(255,255,255,0.18)"}`,
          }}
        >
          {pillarLabel}
        </span>
      </div>

      {/* Consequence Callout */}
      <div
        style={{
          width: "100%",
          padding: "14px 20px",
          borderRadius: 14,
          backgroundColor:
            payload.accent_tone === "lime"
              ? "rgba(182, 242, 60, 0.16)"
              : "rgba(225, 29, 72, 0.14)",
          border: `1.5px solid ${toneColor}`,
          textAlign: "center",
          fontFamily: FONT_DISPLAY,
          fontSize: 23,
          fontWeight: 800,
          color: payload.accent_tone === "lime" ? (surface === "paper" ? PALETTE.carbon : PALETTE.lime) : "#FB7185",
          opacity: afterP,
          transform: `translateY(${((1 - afterP) * 12).toFixed(2)}px)`,
        }}
      >
        {fractureRisk}
      </div>
    </div>
  );
};
