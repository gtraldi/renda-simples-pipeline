import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  DominoChainSpec,
  FONT_DISPLAY,
  PALETTE,
  SPRING_EDITORIAL,
  SPRING_SNAPPY,
} from "../../../theme/tokens";
import { AnimatedStamp, getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 5: 3-to-4 vertical domino blocks tipping sequentially at actionFrame via spring physics. */
export const DominoChain: React.FC<ReelsActProps<DominoChainSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);

  const blocks = (payload.blocks && payload.blocks.length >= 2
    ? payload.blocks
    : [scene.headline, "Transmissão", scene.highlight_value || "Impacto real"]
  ).slice(0, 4);
  const impactLabel = payload.impact_label || scene.highlight_value || "";

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 22 }}>
      <div
        style={{
          width: "100%",
          backgroundColor: surface === "lime" ? "rgba(7, 13, 23, 0.08)" : tk.cardBg,
          borderRadius: 26,
          padding: "30px 24px",
          border: `1.5px solid ${tk.border}`,
          boxShadow: tk.shadow,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 14,
          minHeight: 370,
        }}
      >
        {blocks.map((label, idx) => {
          const enter = spring({
            frame: Math.max(0, frame - idx * 5),
            fps,
            config: SPRING_EDITORIAL,
          });
          const tipStart = actionFrame + idx * 7;
          const tipP =
            frame >= tipStart
              ? spring({ frame: frame - tipStart, fps, config: SPRING_SNAPPY })
              : 0;
          const isLast = idx === blocks.length - 1;
          const angle = isLast ? 10 * tipP : 18 * tipP;
          const shiftX = tipP * 10;
          const isLit = tipP > 0.35;

          return (
            <div
              key={idx}
              style={{
                flex: 1,
                height: 300,
                borderRadius: 18,
                padding: "18px 14px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                backgroundColor: isLast && isLit
                  ? PALETTE.lime
                  : isLit
                    ? surface === "paper"
                      ? PALETTE.carbon
                      : "#16243B"
                    : surface === "lime"
                      ? PALETTE.carbon
                      : tk.cardSoftBg,
                border: isLit
                  ? `2.5px solid ${PALETTE.lime}`
                  : `1.5px solid ${tk.border}`,
                boxShadow: isLit ? "0 14px 32px rgba(182, 242, 60, 0.18)" : "none",
                opacity: enter,
                transform: `translateY(${((1 - enter) * 28).toFixed(2)}px) translateX(${shiftX.toFixed(2)}px) rotate(${angle.toFixed(2)}deg)`,
                transformOrigin: "bottom right",
              }}
            >
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 16,
                  fontWeight: 800,
                  color:
                    isLast && isLit
                      ? PALETTE.carbon
                      : isLit || surface === "lime" || tk.isDark
                        ? PALETTE.lime
                        : tk.textMuted,
                }}
              >
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: blocks.length >= 4 ? 20 : 23,
                  fontWeight: 800,
                  lineHeight: 1.2,
                  color:
                    isLast && isLit
                      ? PALETTE.carbon
                      : isLit || surface === "lime"
                        ? PALETTE.white
                        : tk.textPrimary,
                }}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {impactLabel ? (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            opacity: afterP,
            transform: `translateY(${((1 - afterP) * 14).toFixed(2)}px)`,
          }}
        >
          <AnimatedStamp
            text={impactLabel}
            triggerFrame={actionFrame + blocks.length * 5}
            tone={surface === "lime" ? "carbon" : "lime"}
            angle={-2}
          />
        </div>
      ) : null}
    </div>
  );
};
