import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_DISPLAY, PALETTE, REELS_SAFE_ZONE, SPRING_EDITORIAL } from "../../../theme/tokens";

export interface EditorialTickerProps {
  items: string[];
  surface?: "dark" | "paper" | "lime";
  top?: number;
}

/** Discreet safe-top editorial ticker with tabular-nums for motion_explainer scenes. */
export const EditorialTicker: React.FC<EditorialTickerProps> = ({
  items,
  surface = "dark",
  top = REELS_SAFE_ZONE.SAFE_TOP,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cleanItems = items.map((s) => s.trim()).filter(Boolean);
  if (cleanItems.length === 0) return null;

  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });
  const drift = spring({
    frame,
    fps,
    config: { damping: 200, stiffness: 8, mass: 3 },
  });
  const translateX = -220 * drift;

  const isLight = surface === "paper" || surface === "lime";
  const bg =
    surface === "lime"
      ? "rgba(7, 13, 23, 0.10)"
      : surface === "paper"
        ? "rgba(7, 13, 23, 0.06)"
        : "rgba(255, 255, 255, 0.06)";
  const fg = isLight ? PALETTE.carbon : "#CBD5E1";
  const dotColor = surface === "lime" ? PALETTE.carbon : PALETTE.lime;
  const borderCol = isLight ? "rgba(7, 13, 23, 0.14)" : "rgba(255, 255, 255, 0.12)";

  const repeated = [...cleanItems, ...cleanItems, ...cleanItems];

  return (
    <div
      style={{
        position: "absolute",
        top,
        left: REELS_SAFE_ZONE.SAFE_LEFT,
        right: REELS_SAFE_ZONE.SAFE_LEFT,
        height: 28,
        borderRadius: 999,
        backgroundColor: bg,
        border: `1px solid ${borderCol}`,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        zIndex: 35,
        opacity: enter,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 24,
          whiteSpace: "nowrap",
          paddingLeft: 18,
          transform: `translate3d(${translateX.toFixed(1)}px, 0, 0)`,
        }}
      >
        {repeated.map((label, idx) => (
          <span
            key={idx}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: fg,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: dotColor }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
};
