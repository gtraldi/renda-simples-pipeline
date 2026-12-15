import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  FONT_DISPLAY,
  MediaImageItem,
  MultiImageGridSpec,
  PALETTE,
  SPRING_EDITORIAL,
  SPRING_SNAPPY,
} from "../../../theme/tokens";
import { cleanMediaCaption } from "../../DynamicVisuals";
import { SmartZeroCropImage, getSurfacePalette, resolveWordTriggerFrame } from "../primitives";
import { ReelsActProps } from "./types";

/** Act 3: 2-to-4 image bento grid lighting up each entity at its spoken timestamp. */
export const MultiImageGrid: React.FC<ReelsActProps<MultiImageGridSpec>> = ({
  scene,
  payload,
  surface,
  durationFrames,
  sceneWords,
  sceneTiming,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tk = getSurfacePalette(surface);
  const items = (scene.media_images || []).filter((img) => Boolean(img?.url)).slice(0, 4);
  if (items.length === 0) return null;

  const safeDur = Math.max(30, durationFrames);
  const sceneStartS = sceneTiming?.start_s || 0;
  const labels = payload.entity_labels || [];

  const triggerFrames = items.map((img, idx) => {
    const label = labels[idx] || cleanMediaCaption(img.caption) || "";
    const tokens = label
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Za-zÀ-ÿ0-9]/g, ""))
      .filter((w) => w.length >= 4);
    return resolveWordTriggerFrame(
      sceneWords,
      sceneStartS,
      fps,
      safeDur,
      tokens[0] || tokens[1] || null,
      (idx / Math.max(1, items.length)) * 0.72,
    );
  });

  const isThree = items.length === 3;
  const isFour = items.length >= 4;

  const renderCard = (img: MediaImageItem, idx: number, height: number) => {
    const tf = triggerFrames[idx] ?? 0;
    const nextTf = idx < triggerFrames.length - 1 ? triggerFrames[idx + 1] : safeDur + 30;
    const enter = spring({ frame: Math.max(0, frame - idx * 6), fps, config: SPRING_EDITORIAL });
    const rampIn = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_SNAPPY }) : 0;
    const rampOut = frame >= nextTf ? spring({ frame: frame - nextTf, fps, config: SPRING_EDITORIAL }) : 0;
    const focusP = Math.max(0, Math.min(1, rampIn * (1 - rampOut)));
    const isLit = focusP > 0.35;
    const label = labels[idx] || cleanMediaCaption(img.caption);
    const slotWidth = isFour ? 450 : isThree ? 296 : 450;
    const innerScale = 1.01 + 0.055 * focusP + 0.02 * enter;

    return (
      <div
        key={`${img.url}-${idx}`}
        style={{
          position: "relative",
          flex: 1,
          height,
          borderRadius: 22,
          overflow: "hidden",
          backgroundColor: tk.cardBg,
          border: isLit ? `3px solid ${PALETTE.lime}` : `1.5px solid ${tk.border}`,
          boxShadow: isLit ? "0 18px 42px rgba(182, 242, 60, 0.22)" : tk.shadow,
          opacity: Math.max(0, enter * (0.76 + 0.24 * focusP)),
          transform: `translateY(${((1 - enter) * 24).toFixed(2)}px) scale(${(0.97 + 0.03 * enter + 0.025 * focusP).toFixed(4)})`,
        }}
      >
        <SmartZeroCropImage
          image={img}
          slotWidth={slotWidth}
          slotHeight={height}
          darkSurface={tk.isDark}
          motionScale={innerScale}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 2,
            background: "linear-gradient(180deg, transparent 58%, rgba(7,13,23,0.88) 100%)",
            pointerEvents: "none",
          }}
        />
        {label ? (
          <div
            style={{
              position: "absolute",
              left: 12,
              right: 12,
              bottom: 12,
              zIndex: 3,
              display: "flex",
              alignItems: "center",
            }}
          >
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: isThree ? 18 : 20,
                fontWeight: 800,
                color: isLit ? PALETTE.carbon : PALETTE.white,
                backgroundColor: isLit ? PALETTE.lime : "rgba(7, 13, 23, 0.86)",
                padding: "6px 12px",
                borderRadius: 10,
                lineHeight: 1.2,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </span>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 14 }}>
      {isFour ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 14 }}>
            {renderCard(items[0], 0, 270)}
            {renderCard(items[1], 1, 270)}
          </div>
          <div style={{ display: "flex", gap: 14 }}>
            {renderCard(items[2], 2, 270)}
            {renderCard(items[3], 3, 270)}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 14, width: "100%" }}>
          {items.map((img, idx) => renderCard(img, idx, isThree ? 470 : 500))}
        </div>
      )}
    </div>
  );
};
