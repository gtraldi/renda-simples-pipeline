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

/** Act 5: Full-stage causal domino chain (`tilting_row` with >= 96px top clearance | `vertical_cascade` >= 720px). */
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
  const variant = payload.layout_variant || "tilting_row";

  const blocks = (payload.blocks && payload.blocks.length >= 2
    ? payload.blocks
    : [scene.headline, "Transmissão", scene.highlight_value || "Impacto real"]
  ).slice(0, 4);
  const impactLabel = payload.impact_label || scene.highlight_value || "";

  if (variant === "vertical_cascade") {
    const stepShift = blocks.length >= 4 ? 28 : 38;
    return (
      <div
        style={{
          width: "100%",
          flex: 1,
          minHeight: 780,
          paddingTop: 28,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 740,
            paddingRight: 22,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 18,
          }}
        >
          {/* Vertical causal spine on the left */}
          <div
            style={{
              position: "absolute",
              top: 32,
              bottom: 32,
              left: 20,
              width: 5,
              borderRadius: 99,
              backgroundColor: surface === "paper" ? PALETTE.carbon : PALETTE.lime,
              opacity: 0.35 + 0.65 * afterP,
            }}
          />

          {blocks.map((label, idx) => {
            const enter = spring({
              frame: Math.max(0, frame - idx * 5),
              fps,
              config: SPRING_EDITORIAL,
            });
            const tipStart = actionFrame + idx * 8;
            const tipP =
              frame >= tipStart
                ? spring({ frame: frame - tipStart, fps, config: SPRING_SNAPPY })
                : 0;
            const isLast = idx === blocks.length - 1;
            const isLit = tipP > 0.35;
            const indent = idx * stepShift;

            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  marginLeft: indent,
                  padding: "22px 28px",
                  borderRadius: 20,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 20,
                  backgroundColor:
                    isLast && isLit
                      ? PALETTE.lime
                      : isLit
                        ? surface === "paper"
                          ? PALETTE.carbon
                          : "#152338"
                        : surface === "lime"
                          ? PALETTE.carbon
                          : tk.cardBg,
                  border: isLit ? `2.5px solid ${PALETTE.lime}` : `1.5px solid ${tk.border}`,
                  boxShadow: isLit ? "0 16px 36px rgba(182, 242, 60, 0.16)" : "none",
                  opacity: enter,
                  transform: `translateX(${((1 - enter) * -36 + 18 * tipP).toFixed(2)}px)`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                  <span
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontVariantNumeric: "tabular-nums",
                      fontSize: 32,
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
                      fontSize: blocks.length >= 4 ? 30 : 34,
                      fontWeight: 800,
                      lineHeight: 1.15,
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
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 28,
                    fontWeight: 800,
                    color: isLast && isLit ? PALETTE.carbon : PALETTE.lime,
                    opacity: 0.35 + 0.65 * tipP,
                  }}
                >
                  {isLast ? "→" : "↘"}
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
              triggerFrame={actionFrame + blocks.length * 6}
              tone={surface === "lime" ? "carbon" : "lime"}
              angle={-2}
            />
          </div>
        ) : null}
      </div>
    );
  }

  // tilting_row: Hard 104px top clearance (>= 96px) so rotating block 01 NEVER touches the headline
  return (
    <div
      style={{
        width: "100%",
        flex: 1,
        minHeight: 740,
        paddingTop: 104,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 36,
      }}
    >
      <div
        style={{
          width: "100%",
          height: 500,
          paddingRight: 16,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 20,
          borderBottom: `4px solid ${surface === "paper" ? PALETTE.carbon : PALETTE.lime}`,
          paddingBottom: 8,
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
          const angle = isLast ? 9 * tipP : 15 * tipP;
          const shiftX = isLast ? 0 : tipP * 10;
          const isLit = tipP > 0.35;

          return (
            <div
              key={idx}
              style={{
                flex: 1,
                height: 460,
                borderRadius: 22,
                padding: "26px 20px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                backgroundColor:
                  isLast && isLit
                    ? PALETTE.lime
                    : isLit
                      ? surface === "paper"
                        ? PALETTE.carbon
                        : "#16243B"
                      : surface === "lime"
                        ? PALETTE.carbon
                        : tk.cardBg,
                border: isLit
                  ? `3px solid ${PALETTE.lime}`
                  : `2px solid ${tk.border}`,
                boxShadow: isLit ? "0 18px 40px rgba(182, 242, 60, 0.2)" : "none",
                opacity: enter,
                transform: `translateY(${((1 - enter) * 28).toFixed(2)}px) translateX(${shiftX.toFixed(2)}px) rotate(${angle.toFixed(2)}deg)`,
                transformOrigin: "bottom right",
              }}
            >
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 22,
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
                  fontSize: blocks.length >= 4 ? 26 : 30,
                  fontWeight: 800,
                  lineHeight: 1.18,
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
            paddingBottom: 12,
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
