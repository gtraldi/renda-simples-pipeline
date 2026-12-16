import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  FONT_DISPLAY,
  FullBleedEditorialSpec,
  PALETTE,
  REELS_SAFE_ZONE,
  SPRING_EDITORIAL,
} from "../../../theme/tokens";
import { RichText } from "../../DynamicVisuals";
import {
  AnimatedStamp,
  CameraKenBurns,
  HighlighterStrike,
  getSurfacePalette,
} from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

/** Act 1: Full-bleed editorial photo with 1.00 -> 1.12 Ken Burns, staggered headline & foreground parallax. */
export const FullBleedEditorial: React.FC<ReelsActProps<FullBleedEditorialSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
  sceneIdx,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeDur = Math.max(30, durationFrames);
  const { enter, drift } = useActPhases(actionFrame, safeDur);
  const tk = getSurfacePalette(surface);
  const primaryImg = scene.media_images?.find((m) => Boolean(m?.url));

  const stampText = payload.stamp_text || scene.highlight_value || "";
  const mode = payload.highlight_mode || (stampText ? "stamp" : "highlighter");
  const showStamp = mode === "stamp" && Boolean(stampText);

  const headEnter = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: SPRING_EDITORIAL,
  });
  const parallaxY = interpolate(frame, [0, safeDur], [8, -14], {
    extrapolateRight: "clamp",
  });

  // Split ==highlighted== segment for animated HighlighterStrike on actionFrame
  const headlineParts = String(scene.headline || "").split(/(==[^=]+==)/g).filter(Boolean);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {primaryImg ? (
        <CameraKenBurns
          image={primaryImg}
          actionFrame={actionFrame}
          durationFrames={safeDur}
          focalY={payload.focal_y ?? primaryImg.focal_y ?? 20}
          direction={sceneIdx % 2 === 0 ? 1 : -1}
          vignette="editorial"
          surfaceFade={surface}
        />
      ) : (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: tk.bg,
            transform: `scale(${(1 + 0.03 * drift).toFixed(4)})`,
          }}
        />
      )}

      {/* Clean Safe-Zone bottom-anchored editorial overlay with staggered headline & parallax */}
      <div
        style={{
          position: "absolute",
          left: REELS_SAFE_ZONE.SAFE_LEFT,
          right: REELS_SAFE_ZONE.SAFE_RIGHT,
          bottom: 600,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 20,
          transform: `translate3d(0, ${parallaxY.toFixed(2)}px, 0)`,
        }}
      >
        <div
          style={{
            opacity: enter,
            transform: `translateY(${((1 - enter) * 18).toFixed(2)}px)`,
          }}
        >
          {showStamp ? (
            <AnimatedStamp
              text={stampText}
              triggerFrame={actionFrame}
              tone={surface === "lime" ? "carbon" : "lime"}
            />
          ) : scene.highlight_value ? (
            <div
              style={{
                backgroundColor: "rgba(7, 13, 23, 0.86)",
                border: `1.5px solid ${PALETTE.lime}`,
                borderRadius: 999,
                padding: "8px 18px",
                fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
                fontSize: 20,
                fontWeight: 800,
                color: PALETTE.lime,
              }}
            >
              {scene.highlight_value}
            </div>
          ) : null}
        </div>

        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: sceneIdx === 0 ? 54 : 46,
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: "-0.025em",
            color: primaryImg || surface === "dark" ? PALETTE.white : PALETTE.carbon,
            textShadow: primaryImg ? "0 6px 28px rgba(0, 0, 0, 0.90)" : "none",
            opacity: headEnter,
            transform: `translateY(${((1 - headEnter) * 26).toFixed(2)}px)`,
          }}
        >
          {headlineParts.map((part, idx) => {
            if (part.startsWith("==") && part.endsWith("==")) {
              const inner = part.slice(2, -2);
              if (mode === "highlighter" || mode === "strike") {
                return (
                  <HighlighterStrike
                    key={idx}
                    triggerFrame={actionFrame}
                    mode={mode === "strike" ? "danger_strike" : "highlighter"}
                    darkSurface={Boolean(primaryImg) || surface === "dark"}
                  >
                    {inner}
                  </HighlighterStrike>
                );
              }
              return (
                <span
                  key={idx}
                  style={{
                    backgroundColor: PALETTE.lime,
                    color: PALETTE.carbon,
                    padding: "2px 10px",
                    borderRadius: 6,
                  }}
                >
                  {inner}
                </span>
              );
            }
            return <RichText key={idx} text={part} strongColor={PALETTE.lime} />;
          })}
        </div>
      </div>
    </div>
  );
};
