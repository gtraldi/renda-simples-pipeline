import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_DISPLAY, PALETTE } from "../../../theme/tokens";

export interface AnimatedStampProps {
  text: string;
  triggerFrame: number;
  tone?: "lime" | "danger" | "carbon";
  angle?: number;
}

const STAMP_TONES = {
  lime: {
    bg: "rgba(7, 13, 23, 0.90)",
    border: PALETTE.lime,
    fg: PALETTE.lime,
  },
  danger: {
    bg: "rgba(7, 13, 23, 0.92)",
    border: PALETTE.danger,
    fg: "#FB7185",
  },
  carbon: {
    bg: PALETTE.paper,
    border: PALETTE.carbon,
    fg: PALETTE.carbon,
  },
} as const;

/** Diagonal editorial stamp slamming into place at triggerFrame with 2px/4-frame micro-shake. */
export const AnimatedStamp: React.FC<AnimatedStampProps> = ({
  text,
  triggerFrame,
  tone = "lime",
  angle = -6,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!text || frame < triggerFrame) return null;

  const dt = frame - triggerFrame;
  const slam = spring({
    frame: dt,
    fps,
    config: { damping: 12, stiffness: 240, mass: 0.7 },
  });

  const scale = 1.5 - 0.5 * slam;
  const opacity = Math.min(1, slam * 2.2);
  const shakeX = dt < 4 ? (dt % 2 === 0 ? 2 : -2) : 0;
  const shakeY = dt < 4 ? (dt % 2 === 0 ? -1.5 : 1.5) : 0;
  const colors = STAMP_TONES[tone];

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 22px",
        borderRadius: 12,
        backgroundColor: colors.bg,
        border: `3px solid ${colors.border}`,
        boxShadow: "0 14px 32px rgba(0, 0, 0, 0.42)",
        opacity,
        transform: `translate3d(${shakeX}px, ${shakeY}px, 0) rotate(${angle}deg) scale(${scale.toFixed(4)})`,
        transformOrigin: "center center",
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: 2,
          backgroundColor: colors.fg,
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontFamily: FONT_DISPLAY,
          fontVariantNumeric: "tabular-nums",
          fontSize: 22,
          fontWeight: 800,
          letterSpacing: "0.09em",
          textTransform: "uppercase",
          color: colors.fg,
          lineHeight: 1.1,
        }}
      >
        {text}
      </span>
    </div>
  );
};
