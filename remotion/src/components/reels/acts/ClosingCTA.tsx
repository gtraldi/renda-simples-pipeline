import React from "react";
import { Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ClosingCTASpec, FONT_DISPLAY, PALETTE, SPRING_EDITORIAL } from "../../../theme/tokens";
import { getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 9: Staggered 3-beat closing CTA (question -> @rendasimplesbrasil lockup -> subtle CTA pulse at actionFrame). */
export const ClosingCTA: React.FC<ReelsActProps<ClosingCTASpec>> = ({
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

  const question = payload.engagement_question || scene.headline || "O que você acha desse movimento?";
  const ctaLine = (payload.cta_line || "").trim();
  const handle = payload.handle || "@rendasimplesbrasil";
  const questionSize = question.length > 48 ? 58 : 64;

  const lockupEnter = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: SPRING_EDITORIAL,
  });
  const ctaPulse =
    frame >= actionFrame
      ? 0.5 + 0.5 * Math.sin(((frame - actionFrame) / Math.max(1, fps)) * Math.PI * 1.6)
      : 0;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 64,
        padding: "24px 0",
        textAlign: "left",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
            opacity: enter,
          }}
        >
          COMENTE ABAIXO
        </div>

        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: questionSize,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: "-0.03em",
            color: tk.textPrimary,
            opacity: enter,
            transform: `translateY(${((1 - enter) * 24).toFixed(2)}px)`,
          }}
        >
          {question}
        </div>

        <div
          style={{
            width: `${Math.round(36 + 76 * Math.max(lockupEnter * 0.4, actionP))}px`,
            height: 7,
            borderRadius: 99,
            backgroundColor: surface === "lime" ? PALETTE.carbon : PALETTE.lime,
            opacity: enter,
          }}
        />
      </div>

      <div
        style={{
          width: "100%",
          backgroundColor: darkCard ? PALETTE.inkCard : PALETTE.white,
          borderRadius: 28,
          padding: "36px 68px 36px 34px",
          border: `2.5px solid ${actionP > 0.35 ? PALETTE.lime : tk.border}`,
          boxShadow:
            actionP > 0.35
              ? `0 20px 48px rgba(182, 242, 60, ${(0.12 + 0.10 * ctaPulse).toFixed(2)})`
              : tk.shadow,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 24,
          opacity: lockupEnter,
          transform: `translateY(${((1 - lockupEnter) * 28).toFixed(2)}px) scale(${(0.96 + 0.04 * lockupEnter + 0.015 * actionP).toFixed(4)})`,
        }}
      >
        <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div
              style={{
                width: 88,
                height: 88,
                borderRadius: "50%",
                backgroundColor: PALETTE.carbon,
                border: `3px solid ${PALETTE.lime}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              <Img
                src={staticFile("brand/02-r-simbolo-dark-theme-transparente.png")}
                style={{ width: "60%", height: "60%", objectFit: "contain" }}
              />
            </div>
            <div>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 36, fontWeight: 800, color: darkCard ? PALETTE.white : PALETTE.carbon, lineHeight: 1.1 }}>
                Renda Simples
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 24, fontWeight: 700, color: PALETTE.lime, marginTop: 4 }}>
                {handle}
              </div>
            </div>
          </div>

          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: "0.06em",
              backgroundColor: PALETTE.lime,
              color: PALETTE.carbon,
              padding: "12px 24px",
              borderRadius: 999,
              boxShadow: actionP > 0.35 ? `0 0 22px rgba(182, 242, 60, ${(0.25 + 0.25 * ctaPulse).toFixed(2)})` : "none",
              transform: `scale(${(1 + 0.05 * afterP + 0.045 * ctaPulse).toFixed(4)})`,
              flexShrink: 0,
            }}
          >
            SEGUIR
          </span>
        </div>

        {ctaLine ? (
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 30,
              fontWeight: 700,
              lineHeight: 1.28,
              color: darkCard ? "#E2E8F0" : PALETTE.carbon,
            }}
          >
            {ctaLine}
          </div>
        ) : null}
      </div>
    </div>
  );
};
