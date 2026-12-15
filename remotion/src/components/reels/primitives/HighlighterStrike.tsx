import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PALETTE } from "../../../theme/tokens";

export interface HighlighterStrikeProps {
  children: React.ReactNode;
  triggerFrame: number;
  mode?: "highlighter" | "danger_strike" | "strike" | "none";
  darkSurface?: boolean;
}

/** Spring-driven SVG strokeDashoffset highlighter (#B6F23C) or diagonal strike (danger_rose). */
export const HighlighterStrike: React.FC<HighlighterStrikeProps> = ({
  children,
  triggerFrame,
  mode = "highlighter",
  darkSurface = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (mode === "none") {
    return <>{children}</>;
  }

  const dt = Math.max(0, frame - triggerFrame);
  const progress =
    frame >= triggerFrame
      ? Math.max(
          0,
          Math.min(
            1,
            spring({
              frame: dt,
              fps,
              config: { damping: 18, stiffness: 150, mass: 0.85 },
            }),
          ),
        )
      : 0;

  if (mode === "highlighter") {
    const dashTotal = 100;
    const dashOffset = dashTotal * (1 - progress);
    return (
      <span style={{ position: "relative", display: "inline-block", padding: "2px 10px" }}>
        <svg
          viewBox="0 0 100 24"
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            borderRadius: 6,
          }}
        >
          <line
            x1="0"
            y1="12"
            x2="100"
            y2="12"
            stroke={PALETTE.lime}
            strokeWidth="24"
            strokeDasharray={dashTotal}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span
          style={{
            position: "relative",
            zIndex: 1,
            color: progress > 0.35 ? PALETTE.carbon : darkSurface ? PALETTE.white : PALETTE.carbon,
            fontWeight: 800,
          }}
        >
          {children}
        </span>
      </span>
    );
  }

  const strikeTotal = 110;
  const strikeOffset = strikeTotal * (1 - progress);
  return (
    <span
      style={{
        position: "relative",
        display: "inline-block",
        opacity: 1 - 0.35 * progress,
      }}
    >
      <span>{children}</span>
      <svg
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          inset: "-4px -6px",
          width: "calc(100% + 12px)",
          height: "calc(100% + 8px)",
          pointerEvents: "none",
        }}
      >
        <line
          x1="2"
          y1="30"
          x2="98"
          y2="10"
          stroke={PALETTE.danger}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={strikeTotal}
          strokeDashoffset={strikeOffset}
        />
      </svg>
    </span>
  );
};
