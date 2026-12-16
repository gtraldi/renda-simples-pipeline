import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { FONT_DISPLAY, KineticContrastSpec, PALETTE } from "../../../theme/tokens";
import { HighlighterStrike, getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 4: Full-stage 9:16 contrast (`strike_reveal` | `split_contrast` | `monumental_stat`). */
export const KineticContrast: React.FC<ReelsActProps<KineticContrastSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const safeDur = Math.max(30, durationFrames);
  const { enter, actionP, afterP } = useActPhases(actionFrame, safeDur);
  const continuousT = interpolate(frame, [0, safeDur], [0, 1], { extrapolateRight: "clamp" });
  const tk = getSurfacePalette(surface);
  const variant = payload.layout_variant || "strike_reveal";
  const falsePremise = (payload.false_premise || "").trim();
  const truePremise = (payload.true_premise || scene.headline || "").replace(/==/g, "").trim();
  const strikeStyle = payload.strike_style || (falsePremise ? "danger_strike" : "highlighter");
  const isLimeSurface = surface === "lime";

  if (variant === "monumental_stat") {
    const heroStat = (scene.highlight_value || truePremise || "").trim();
    const statLen = heroStat.length;
    const statFontSize = statLen <= 6 ? 156 : statLen <= 11 ? 116 : 86;
    const thesisLine = truePremise !== heroStat ? truePremise : scene.headline.replace(/==/g, "");

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 0 40px 0",
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: isLimeSurface ? PALETTE.carbon : tk.textMuted,
            opacity: enter,
          }}
        >
          {scene.tag || "FATO CENTRAL"}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: statFontSize,
              fontWeight: 800,
              lineHeight: 0.96,
              letterSpacing: "-0.04em",
              color: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
              opacity: enter,
              transform: `scale(${(0.92 + 0.08 * enter + 0.03 * actionP).toFixed(4)})`,
              transformOrigin: "left center",
            }}
          >
            {heroStat}
          </div>

          <div
            style={{
              width: `${Math.round(100 * (0.2 + 0.8 * actionP))}%`,
              height: 6,
              borderRadius: 99,
              backgroundColor: isLimeSurface ? PALETTE.carbon : PALETTE.lime,
            }}
          />

          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 48,
              fontWeight: 800,
              lineHeight: 1.14,
              letterSpacing: "-0.025em",
              color: tk.textPrimary,
              opacity: Math.max(0.25, actionP),
              transform: `translateY(${((1 - actionP) * 18).toFixed(2)}px)`,
            }}
          >
            {thesisLine}
          </div>
        </div>

        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 28,
            fontWeight: 700,
            color: isLimeSurface ? "rgba(7, 13, 23, 0.82)" : tk.textSecondary,
            opacity: Math.max(0.2, afterP || enter * 0.7),
          }}
        >
          {scene.sub_label || falsePremise}
        </div>
      </div>
    );
  }

  if (variant === "split_contrast") {
    const topHalfBg = isLimeSurface ? PALETTE.paper : surface === "paper" ? PALETTE.white : "#111C2E";
    const topHalfFg = surface === "dark" ? PALETTE.white : PALETTE.carbon;
    const topDarkSurface = surface === "dark";
    const bottomHalfBg = surface === "dark" ? PALETTE.lime : PALETTE.carbon;
    const bottomHalfFg = surface === "dark" ? PALETTE.carbon : PALETTE.lime;
    const topLabel = falsePremise || scene.sub_label || "SENSO COMUM";

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          padding: "20px 0",
          boxSizing: "border-box",
          display: "flex",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            borderRadius: 28,
            overflow: "hidden",
            border: `2px solid ${isLimeSurface ? PALETTE.carbon : tk.border}`,
          }}
        >
        <div
          style={{
            flex: 1,
            backgroundColor: topHalfBg,
            padding: "44px 40px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            opacity: enter,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: PALETTE.danger,
            }}
          >
            PREMISSA FALSA
          </span>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 50,
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: "-0.025em",
              color: topHalfFg,
            }}
          >
            <HighlighterStrike
              triggerFrame={actionFrame}
              mode={strikeStyle === "none" ? "danger_strike" : strikeStyle}
              darkSurface={topDarkSurface}
            >
              {topLabel}
            </HighlighterStrike>
          </div>
        </div>

        <div
          style={{
            height: 8,
            width: "100%",
            backgroundColor: surface === "dark" ? PALETTE.white : PALETTE.lime,
            transform: `scaleX(${(0.25 + 0.75 * actionP).toFixed(4)})`,
          }}
        />

        <div
          style={{
            flex: 1.18,
            backgroundColor: bottomHalfBg,
            padding: "44px 40px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            opacity: Math.max(0.18, actionP),
            transform: `translateY(${((1 - actionP) * 28).toFixed(2)}px)`,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                color: surface === "dark" ? PALETTE.carbon : PALETTE.white,
              }}
            >
              REALIDADE NO BOLSO
            </span>
            {scene.highlight_value ? (
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 22,
                  fontWeight: 800,
                  padding: "6px 16px",
                  borderRadius: 999,
                  backgroundColor: surface === "dark" ? PALETTE.carbon : PALETTE.lime,
                  color: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
                }}
              >
                {scene.highlight_value}
              </span>
            ) : null}
          </div>

          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: bottomHalfFg,
            }}
          >
            {truePremise}
          </div>
        </div>
        </div>
      </div>
    );
  }

  // strike_reveal: Compact commanding center lockup (no dead vertical voids)
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
        gap: 36,
        padding: "24px 0",
      }}
    >
      {scene.highlight_value ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            padding: "10px 24px",
            borderRadius: 999,
            backgroundColor: isLimeSurface ? PALETTE.carbon : PALETTE.lime,
            color: isLimeSurface ? PALETTE.lime : PALETTE.carbon,
            opacity: enter,
            transform: `translateY(${((1 - enter) * 14).toFixed(2)}px)`,
          }}
        >
          {scene.highlight_value}
        </div>
      ) : null}

      {falsePremise ? (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 32 }}>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 48,
              fontWeight: 700,
              lineHeight: 1.18,
              letterSpacing: "-0.02em",
              color: isLimeSurface ? PALETTE.carbon : tk.textSecondary,
              opacity: enter * (1 - 0.3 * actionP),
              transform: `translateY(${((1 - enter) * 20 - 8 * actionP).toFixed(2)}px)`,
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
              borderLeft: `10px solid ${isLimeSurface ? PALETTE.carbon : PALETTE.lime}`,
              paddingLeft: 32,
              opacity: actionP,
              transform: `translateY(${((1 - actionP) * 24).toFixed(2)}px) scale(${(0.96 + 0.04 * actionP + 0.02 * continuousT).toFixed(4)})`,
              transformOrigin: "left center",
            }}
          >
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 70,
                fontWeight: 800,
                lineHeight: 1.06,
                letterSpacing: "-0.03em",
                color: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
              }}
            >
              {truePremise}
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 72,
            fontWeight: 800,
            lineHeight: 1.06,
            letterSpacing: "-0.03em",
            color: tk.textPrimary,
            opacity: enter,
            transform: `translateY(${((1 - enter) * 24).toFixed(2)}px) scale(${(0.96 + 0.04 * enter + 0.025 * continuousT).toFixed(4)})`,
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
            width: "100%",
            paddingTop: 18,
            borderTop: `1.5px solid ${isLimeSurface ? "rgba(7, 13, 23, 0.2)" : tk.border}`,
            fontFamily: FONT_DISPLAY,
            fontSize: 28,
            fontWeight: 700,
            color: isLimeSurface ? "rgba(7, 13, 23, 0.85)" : tk.textMuted,
            opacity: Math.max(0.25, afterP || enter * 0.7),
          }}
        >
          {scene.sub_label}
        </div>
      ) : null}
    </div>
  );
};
