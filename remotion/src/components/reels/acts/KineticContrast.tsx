import React from "react";
import { FONT_DISPLAY, KineticContrastSpec, PALETTE } from "../../../theme/tokens";
import { HighlighterStrike, getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 4: Full-screen typographic contrast striking false_premise to reveal true_premise at actionFrame. */
export const KineticContrast: React.FC<ReelsActProps<KineticContrastSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const { enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);
  const falsePremise = (payload.false_premise || "").trim();
  const truePremise = (payload.true_premise || scene.headline || "").replace(/==/g, "").trim();
  const strikeStyle = payload.strike_style || (falsePremise ? "danger_strike" : "highlighter");
  const isLimeSurface = surface === "lime";

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        gap: 28,
        padding: "16px 8px",
      }}
    >
      {scene.highlight_value ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            padding: "9px 22px",
            borderRadius: 999,
            backgroundColor: isLimeSurface ? PALETTE.carbon : PALETTE.lime,
            color: isLimeSurface ? PALETTE.lime : PALETTE.carbon,
            opacity: enter,
            transform: `scale(${(0.9 + 0.1 * enter).toFixed(4)})`,
          }}
        >
          {scene.highlight_value}
        </div>
      ) : null}

      {falsePremise ? (
        <>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 44,
              fontWeight: 700,
              lineHeight: 1.2,
              letterSpacing: "-0.02em",
              color: isLimeSurface ? PALETTE.carbon : tk.textSecondary,
              opacity: enter * (1 - 0.28 * actionP),
              transform: `translateY(${((1 - enter) * 20 - 8 * actionP).toFixed(2)}px) scale(${(1 - 0.06 * actionP).toFixed(4)})`,
            }}
          >
            <HighlighterStrike
              triggerFrame={actionFrame}
              mode={strikeStyle}
              darkSurface={tk.isDark}
            >
              {falsePremise}
            </HighlighterStrike>
          </div>

          <div
            style={{
              width: "100%",
              padding: "26px 28px",
              borderRadius: 24,
              backgroundColor: isLimeSurface
                ? PALETTE.carbon
                : surface === "paper"
                  ? PALETTE.carbon
                  : tk.cardBg,
              border: `2.5px solid ${isLimeSurface ? PALETTE.carbon : PALETTE.lime}`,
              boxShadow: "0 20px 48px rgba(0, 0, 0, 0.28)",
              opacity: actionP,
              transform: `translateY(${((1 - actionP) * 28).toFixed(2)}px) scale(${(0.94 + 0.06 * actionP + 0.015 * afterP).toFixed(4)})`,
            }}
          >
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 52,
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: "-0.03em",
                color: PALETTE.lime,
              }}
            >
              {truePremise}
            </div>
          </div>
        </>
      ) : (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 58,
            fontWeight: 800,
            lineHeight: 1.1,
            letterSpacing: "-0.03em",
            color: tk.textPrimary,
            opacity: enter,
            transform: `translateY(${((1 - enter) * 24).toFixed(2)}px) scale(${(0.96 + 0.04 * enter + 0.02 * actionP).toFixed(4)})`,
          }}
        >
          <HighlighterStrike
            triggerFrame={actionFrame}
            mode={strikeStyle === "danger_strike" ? "danger_strike" : "highlighter"}
            darkSurface={tk.isDark}
          >
            {truePremise}
          </HighlighterStrike>
        </div>
      )}

      {scene.sub_label ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 23,
            fontWeight: 700,
            color: isLimeSurface ? "rgba(7, 13, 23, 0.80)" : tk.textMuted,
            opacity: Math.max(0.25, afterP || enter * 0.6),
            transform: `translateY(${((1 - (afterP || enter)) * 10).toFixed(2)}px)`,
          }}
        >
          {scene.sub_label}
        </div>
      ) : null}
    </div>
  );
};
