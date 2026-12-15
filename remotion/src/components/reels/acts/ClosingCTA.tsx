import React from "react";
import { Img, staticFile } from "remotion";
import { ClosingCTASpec, FONT_DISPLAY, PALETTE } from "../../../theme/tokens";
import { getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 9: Mandatory closing scene with engagement question + @rendasimplesbrasil brand lockup. */
export const ClosingCTA: React.FC<ReelsActProps<ClosingCTASpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const { enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);
  const darkCard = surface !== "paper";

  const question = payload.engagement_question || scene.headline || "O que você acha desse movimento?";
  const ctaLine = payload.cta_line || "Segue a Renda Simples para acompanhar o mercado sem ruído.";
  const handle = payload.handle || "@rendasimplesbrasil";

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 24,
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 50,
          fontWeight: 800,
          lineHeight: 1.14,
          letterSpacing: "-0.025em",
          color: tk.textPrimary,
          opacity: enter,
          transform: `translateY(${((1 - enter) * 20).toFixed(2)}px)`,
        }}
      >
        {question}
      </div>

      <div
        style={{
          width: "100%",
          backgroundColor: darkCard ? PALETTE.inkCard : PALETTE.white,
          borderRadius: 26,
          padding: "28px 28px",
          border: `2px solid ${actionP > 0.35 ? PALETTE.lime : tk.border}`,
          boxShadow: tk.shadow,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
          opacity: Math.max(0.15, actionP),
          transform: `translateY(${((1 - actionP) * 24).toFixed(2)}px) scale(${(0.95 + 0.05 * actionP).toFixed(4)})`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: "50%",
              backgroundColor: PALETTE.carbon,
              border: `2px solid ${PALETTE.lime}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <Img
              src={staticFile("brand/02-r-simbolo-dark-theme-transparente.png")}
              style={{ width: "58%", height: "58%", objectFit: "contain" }}
            />
          </div>
          <div style={{ textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 25, fontWeight: 800, color: darkCard ? PALETTE.white : PALETTE.carbon }}>
                Renda Simples
              </span>
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 13,
                  fontWeight: 800,
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.carbon,
                  padding: "3px 10px",
                  borderRadius: 999,
                  transform: `scale(${(1 + 0.04 * afterP).toFixed(4)})`,
                }}
              >
                SEGUIR
              </span>
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 600, color: PALETTE.lime }}>
              {handle}
            </div>
          </div>
        </div>

        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 25,
            fontWeight: 700,
            lineHeight: 1.32,
            color: darkCard ? "#E2E8F0" : PALETTE.carbon,
          }}
        >
          {ctaLine}
        </div>
      </div>
    </div>
  );
};
