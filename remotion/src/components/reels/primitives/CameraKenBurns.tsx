import React from "react";
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveMediaSrc } from "../../DynamicVisuals";
import { MediaImageItem, PALETTE, SPRING_CAMERA } from "../../../theme/tokens";

export interface CameraKenBurnsProps {
  image: MediaImageItem;
  actionFrame?: number;
  durationFrames?: number;
  focalX?: number;
  focalY?: number;
  direction?: 1 | -1;
  heightPct?: number;
  vignette?: "editorial" | "split" | "none";
  surfaceFade?: "dark" | "paper" | "lime";
}

/** Continuous 1.00 -> 1.12 Ken Burns motion anchored to face/subject focal coordinates. */
export const CameraKenBurns: React.FC<CameraKenBurnsProps> = ({
  image,
  actionFrame = 60,
  durationFrames = 240,
  focalX,
  focalY,
  direction = 1,
  heightPct = 100,
  vignette = "editorial",
  surfaceFade = "dark",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeDur = Math.max(30, durationFrames);

  const progress = interpolate(frame, [0, safeDur], [0, 1], { extrapolateRight: "clamp" });
  const actionPush =
    frame >= actionFrame
      ? spring({ frame: frame - actionFrame, fps, config: SPRING_CAMERA })
      : 0;

  const scale = 1.0 + 0.095 * progress + 0.025 * actionPush;
  const panY = direction * (-22 * progress - 8 * actionPush);
  const panX = direction * (14 * progress);

  const fx = focalX ?? (typeof image.focal_x === "number" ? image.focal_x : 50);
  const fy = focalY ?? (typeof image.focal_y === "number" ? image.focal_y : 20);
  const endHex =
    surfaceFade === "paper" ? PALETTE.paper : surfaceFade === "lime" ? PALETTE.lime : PALETTE.carbon;

  const vignetteGradient =
    vignette === "none"
      ? undefined
      : vignette === "split"
        ? `linear-gradient(180deg, rgba(7,13,23,0.42) 0%, rgba(7,13,23,0.08) 45%, ${endHex} 100%)`
        : "linear-gradient(180deg, rgba(7,13,23,0.68) 0%, rgba(7,13,23,0.20) 32%, rgba(7,13,23,0.72) 66%, rgba(7,13,23,0.96) 92%, #070D17 100%)";

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: `${heightPct}%`,
        overflow: "hidden",
      }}
    >
      <Img
        src={resolveMediaSrc(image.url)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: `${fx}% ${fy}%`,
          transform: `scale(${scale.toFixed(4)}) translate3d(${panX.toFixed(2)}px, ${panY.toFixed(2)}px, 0)`,
          transformOrigin: `${fx}% ${fy}%`,
          willChange: "transform",
        }}
      />
      {vignetteGradient ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: vignetteGradient,
            pointerEvents: "none",
          }}
        />
      ) : null}
    </div>
  );
};
