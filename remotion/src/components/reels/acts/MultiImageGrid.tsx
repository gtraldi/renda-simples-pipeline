import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  FONT_DISPLAY,
  MediaImageItem,
  MultiImageGridSpec,
  PALETTE,
  REELS_STAGE,
  SPRING_EDITORIAL,
  SPRING_SNAPPY,
} from "../../../theme/tokens";
import { cleanMediaCaption } from "../../DynamicVisuals";
import { SmartZeroCropImage, getSurfacePalette, resolveWordTriggerFrame } from "../primitives";
import { ReelsActProps, sanitizeEditorialCaption } from "./types";

function getImageAspect(img: MediaImageItem): number {
  if (typeof img.aspect_ratio === "number" && img.aspect_ratio > 0) return img.aspect_ratio;
  if (img.width && img.height && img.height > 0) return img.width / img.height;
  return 1.2;
}

/** Act 3: Responsive 9:16 multi-image layout (1+2 asymmetric hero grid for 3 items, zero narrow slices). */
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

  const renderCard = (img: MediaImageItem, idx: number, slotWidth: number, height: number) => {
    const tf = triggerFrames[idx] ?? 0;
    const nextTf = idx < triggerFrames.length - 1 ? triggerFrames[idx + 1] : safeDur + 30;
    const enter = spring({ frame: Math.max(0, frame - idx * 6), fps, config: SPRING_EDITORIAL });
    const rampIn = frame >= tf ? spring({ frame: frame - tf, fps, config: SPRING_SNAPPY }) : 0;
    const rampOut = frame >= nextTf ? spring({ frame: frame - nextTf, fps, config: SPRING_EDITORIAL }) : 0;
    const focusP = Math.max(0, Math.min(1, rampIn * (1 - rampOut)));
    const isLit = focusP > 0.35;
    const rawLabel = labels[idx] !== undefined ? labels[idx] : cleanMediaCaption(img.caption);
    const label = sanitizeEditorialCaption(rawLabel);
    const innerScale = 1.01 + 0.05 * focusP + 0.015 * enter;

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
          border: isLit ? `3.5px solid ${PALETTE.lime}` : `1.5px solid ${tk.border}`,
          boxShadow: isLit ? "0 18px 42px rgba(182, 242, 60, 0.22)" : tk.shadow,
          opacity: Math.max(0, enter * (0.78 + 0.22 * focusP)),
          transform: `translateY(${((1 - enter) * 22).toFixed(2)}px) scale(${(0.97 + 0.03 * enter + 0.02 * focusP).toFixed(4)})`,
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
              left: 16,
              right: 16,
              bottom: 16,
              zIndex: 3,
              display: "flex",
              alignItems: "center",
            }}
          >
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 22,
                fontWeight: 800,
                color: isLit ? PALETTE.carbon : PALETTE.white,
                backgroundColor: isLit ? PALETTE.lime : "rgba(7, 13, 23, 0.88)",
                padding: "8px 14px",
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

  const fullW = REELS_STAGE.width; // 936px
  const gap = 24;
  const halfW = (fullW - gap) / 2; // 456px

  if (items.length >= 4) {
    return (
      <div style={{ width: "100%", flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap }}>
        <div style={{ display: "flex", gap }}>
          {renderCard(items[0], 0, halfW, 400)}
          {renderCard(items[1], 1, halfW, 400)}
        </div>
        <div style={{ display: "flex", gap }}>
          {renderCard(items[2], 2, halfW, 400)}
          {renderCard(items[3], 3, halfW, 400)}
        </div>
      </div>
    );
  }

  if (items.length === 3) {
    return (
      <div style={{ width: "100%", flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap }}>
        <div style={{ display: "flex", width: "100%" }}>
          {renderCard(items[0], 0, fullW, 480)}
        </div>
        <div style={{ display: "flex", gap, width: "100%" }}>
          {renderCard(items[1], 1, halfW, 360)}
          {renderCard(items[2], 2, halfW, 360)}
        </div>
      </div>
    );
  }

  if (items.length === 2) {
    const avgAr = (getImageAspect(items[0]) + getImageAspect(items[1])) / 2;
    if (avgAr >= 1.1) {
      return (
        <div style={{ width: "100%", flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap }}>
          {renderCard(items[0], 0, fullW, 410)}
          {renderCard(items[1], 1, fullW, 410)}
        </div>
      );
    }
    return (
      <div style={{ width: "100%", flex: 1, display: "flex", alignItems: "center", gap }}>
        {renderCard(items[0], 0, halfW, 760)}
        {renderCard(items[1], 1, halfW, 760)}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", flex: 1, display: "flex", alignItems: "center" }}>
      {renderCard(items[0], 0, fullW, 760)}
    </div>
  );
};
