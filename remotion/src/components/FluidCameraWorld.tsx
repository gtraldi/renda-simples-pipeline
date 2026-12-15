import React from "react";
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveMediaBehavior, resolveMediaSrc } from "./DynamicVisuals";
import {
  DisplayWordTiming,
  FONT_DISPLAY,
  MediaImageItem,
  PALETTE,
  ReelsCameraMove,
  ReelsTransitionMode,
  SPRING_EDITORIAL,
  SceneTiming,
  easeInOutCubic,
  easeOutExpo,
} from "../theme/tokens";

function normalizeWord(word: string): string {
  return String(word || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Cleans raw upload filename slugs (e.g. "garry-tan-now-compressed-285e8d...") into crisp editorial labels. */
export function cleanMediaCaption(raw?: string | null): string {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.replace(/\.(jpe?g|png|webp|gif|svg)$/i, "");
  s = s.replace(/^auto_[0-9a-f]{6,}_?/i, "");
  // Strip trailing hashes & common image compression suffixes
  s = s.replace(/[-_][0-9a-f]{8,}$/i, "");
  s = s.replace(/[-_](?:compressed|scaled|edited|final|copy|now|min|opt|v\d+)(?=$|[-_])/gi, "");
  s = s.replace(/[-_][0-9a-f]{6,}$/i, "");
  if (!s.includes(" ") && /[-_]/.test(s)) {
    s = s
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(" ");
  }
  return s.trim();
}

/** Resolves the exact local frame where a trigger word is spoken inside a scene (or deterministic fallback). */
export function resolveWordTriggerFrame(
  sceneWords: DisplayWordTiming[],
  sceneStartS: number,
  fps: number,
  durationFrames: number,
  triggerWord?: string | null,
  fallbackRatio = 0.15,
): number {
  const safeDur = Math.max(24, durationFrames);
  // Guarantee at least 1.45s of on-screen reading time so no element ever enters at the last split-second before cut
  const maxTrigger = Math.max(0, safeDur - Math.min(Math.round(safeDur * 0.35), Math.round(fps * 1.45)));
  const needle = normalizeWord(triggerWord || "");
  if (needle && sceneWords.length > 0) {
    const hit = sceneWords.find((w) => {
      const cand = normalizeWord(w.word);
      return cand === needle || (needle.length >= 4 && cand.includes(needle));
    });
    if (hit) {
      const relFrames = Math.round((hit.start_s - sceneStartS) * fps);
      return Math.max(0, Math.min(maxTrigger, relFrames));
    }
  }
  return Math.max(0, Math.min(maxTrigger, Math.round(safeDur * fallbackRatio)));
}

/** Returns 0..1 spring progress anchored to a spoken trigger word at 60fps. */
export function useWordTrigger(
  sceneWords: DisplayWordTiming[],
  sceneStartS: number,
  durationFrames: number,
  triggerWord?: string | null,
  fallbackRatio = 0.15,
): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const triggerFrame = resolveWordTriggerFrame(
    sceneWords,
    sceneStartS,
    fps,
    durationFrames,
    triggerWord,
    fallbackRatio,
  );
  if (frame < triggerFrame) return 0;
  return spring({
    frame: frame - triggerFrame,
    fps,
    config: SPRING_EDITORIAL,
  });
}

/** Computes active sub-beat index (0..count-1) guaranteeing EVERY step activates across the scene. */
export function useSubBeatIndex(
  sceneTiming: SceneTiming | undefined,
  durationFrames: number,
  count: number,
): number {
  const frame = useCurrentFrame();
  const safeCount = Math.max(1, count);
  const segs = sceneTiming?.segments;
  if (segs && segs.length === safeCount && segs.length > 1) {
    const globalFrame = (sceneTiming?.start_frame || 0) + frame;
    let activeSeg = 0;
    for (let i = 0; i < segs.length; i++) {
      if (globalFrame >= segs[i].start_frame) {
        activeSeg = i;
      }
    }
    return Math.min(safeCount - 1, activeSeg);
  }
  const safeDur = Math.max(24, durationFrames);
  const ratio = Math.max(0, Math.min(0.999, frame / safeDur));
  return Math.min(safeCount - 1, Math.floor(ratio * safeCount));
}

/** Smooth 60fps spring activation & focus curves per step (eliminates 1-frame boolean jumps). */
export function useStepActivationSprings(
  count: number,
  durationFrames: number,
  sceneTiming?: SceneTiming,
): { activeIdx: number; enterSprings: number[]; focusSprings: number[] } {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeCount = Math.max(1, count);
  const safeDur = Math.max(30, durationFrames);
  const activeIdx = useSubBeatIndex(sceneTiming, safeDur, safeCount);
  const segs = sceneTiming?.segments;

  const stepStarts: number[] = Array.from({ length: safeCount }, (_, i) => {
    if (segs && segs.length === safeCount && sceneTiming) {
      return Math.max(0, segs[i].start_frame - sceneTiming.start_frame);
    }
    return Math.round((i / safeCount) * safeDur * 0.88);
  });

  const enterSprings = stepStarts.map((sf) =>
    frame >= sf ? spring({ frame: frame - sf, fps, config: SPRING_EDITORIAL }) : 0,
  );

  const focusSprings = stepStarts.map((sf, idx) => {
    const nextStart = idx < safeCount - 1 ? stepStarts[idx + 1] : safeDur + 30;
    const rampIn = frame >= sf ? spring({ frame: frame - sf, fps, config: { damping: 20, stiffness: 150, mass: 0.9 } }) : 0;
    const rampOut =
      frame >= nextStart
        ? spring({ frame: frame - nextStart, fps, config: { damping: 20, stiffness: 150, mass: 0.9 } })
        : 0;
    return Math.max(0, Math.min(1, rampIn * (1 - rampOut)));
  });

  return { activeIdx, enterSprings, focusSprings };
}

/** Animated lime marker highlight sweep (left-to-right clip-path wipe). */
export const HighlightSweep: React.FC<{
  text: string;
  progress: number;
  bg?: string;
  color?: string;
}> = ({ text, progress, bg = PALETTE.lime, color = PALETTE.carbon }) => {
  const pct = Math.max(0, Math.min(1, easeOutExpo(progress)));
  return (
    <span style={{ position: "relative", display: "inline-block", padding: "1px 10px", borderRadius: 6 }}>
      <span
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: bg,
          borderRadius: 6,
          clipPath: `inset(0 ${((1 - pct) * 100).toFixed(1)}% 0 0)`,
        }}
      />
      <span style={{ position: "relative", zIndex: 1, color: pct > 0.35 ? color : undefined, fontWeight: 800 }}>
        {text}
      </span>
    </span>
  );
};

/**
 * 1:1 Unified Editorial Backdrop matching Carrossel & Post Radar (BrandShell.tsx):
 * - Carbon (#070D17) on dark chapters — zero bluish radial glow.
 * - Editorial Paper (#F6F5F1) on light chapters.
 * - Lime (#B6F23C) on kinetic punch inversions.
 */
export const FluidEditorialSurface: React.FC<{
  surface: "dark" | "paper" | "lime";
  durationFrames: number;
  cameraMove?: ReelsCameraMove;
}> = ({ surface, durationFrames, cameraMove = "push_in" }) => {
  const frame = useCurrentFrame();
  const safeDur = Math.max(30, durationFrames);
  const drift = interpolate(frame, [0, safeDur], [0, 1], { extrapolateRight: "clamp" });
  const bg =
    surface === "lime" ? PALETTE.lime : surface === "paper" ? PALETTE.paper : PALETTE.carbon;
  const lineCol =
    surface === "lime"
      ? "rgba(7, 13, 23, 0.08)"
      : surface === "paper"
        ? "rgba(7, 13, 23, 0.055)"
        : "rgba(255, 255, 255, 0.045)";
  const shiftX = cameraMove === "pan_right" ? -drift * 28 : drift * 12;
  const shiftY = cameraMove === "pan_down" ? -drift * 24 : drift * 8;

  return (
    <div style={{ position: "absolute", inset: 0, backgroundColor: bg, overflow: "hidden" }}>
      {/* Ultra-subtle editorial structural hairlines moving at 0.35x parallax depth */}
      <div
        style={{
          position: "absolute",
          inset: -40,
          transform: `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`,
          backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px)`,
          backgroundSize: "180px 180px",
        }}
      />
      {/* Subtle architectural corner accent hairline matching BrandShell */}
      <div
        style={{
          position: "absolute",
          top: 252,
          left: 80,
          right: 80,
          height: 1,
          backgroundColor:
            surface === "paper"
              ? PALETTE.borderLight
              : surface === "lime"
                ? "rgba(7, 13, 23, 0.16)"
                : "rgba(255, 255, 255, 0.12)",
        }}
      />
    </div>
  );
};

/** Crisp 60fps Video Transition Rig: zero sub-pixel text jitter and zero 80px semi-transparent ghosting. */
export const CameraRigLayer: React.FC<{
  children: React.ReactNode;
  sceneIdx: number;
  durationFrames: number;
  transition: ReelsTransitionMode;
  exitTransition: ReelsTransitionMode | null;
  cameraMove?: ReelsCameraMove;
}> = ({ children, sceneIdx, durationFrames, transition, exitTransition }) => {
  const localFrame = useCurrentFrame();
  const TRANSITION_FRAMES = 10;

  let tx = 0;
  let ty = 0;
  let opacity = 1;
  let transScale = 1;

  if (sceneIdx > 0 && localFrame < TRANSITION_FRAMES) {
    const enterT = easeInOutCubic(localFrame / TRANSITION_FRAMES);
    if (transition === "contrast_flip") {
      opacity = 1;
    } else if (transition === "camera_pan" || transition === "whip" || transition === "slide") {
      tx = (1 - enterT) * 1080;
    } else if (transition === "push") {
      ty = (1 - enterT) * 1920;
    } else if (transition === "dissolve") {
      const seqT = Math.max(0, Math.min(1, (localFrame - 3) / (TRANSITION_FRAMES - 3)));
      opacity = easeOutExpo(seqT);
      transScale = 0.985 + 0.015 * opacity;
    }
  }

  if (exitTransition && exitTransition !== "contrast_flip" && localFrame >= durationFrames) {
    const exitT = easeInOutCubic(Math.min(1, (localFrame - durationFrames) / TRANSITION_FRAMES));
    if (exitTransition === "camera_pan" || exitTransition === "whip" || exitTransition === "slide") {
      tx = -exitT * 1080;
    } else if (exitTransition === "push") {
      ty = -exitT * 1920;
    } else if (exitTransition === "dissolve") {
      opacity = Math.max(0, 1 - exitT * 2.2);
    }
  }

  const isAnimating = tx !== 0 || ty !== 0 || transScale !== 1;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        opacity,
        transform: isAnimating
          ? `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${transScale.toFixed(4)})`
          : "none",
        transformOrigin: "50% 50%",
        willChange: isAnimating ? "transform, opacity" : "auto",
        backfaceVisibility: "hidden",
      }}
    >
      {children}
    </div>
  );
};

/**
 * Clean Editorial Image Renderer for Reels (Zero Ugly Blur-Box Sidebars):
 * - Portraits and photos always use crisp `cover` framing anchored on faces (`focal_y: 18-22%`).
 * - Charts and logos render cleanly on a high-contrast solid surface without blurred sidebars.
 * - Tall screenshots use clean focused pan-and-zoom framing for mobile readability.
 */
export const SmartZeroCropImage: React.FC<{
  image: MediaImageItem;
  slotWidth: number;
  slotHeight: number;
  darkSurface?: boolean;
  motionScale?: number;
  motionTranslateY?: number;
  borderRadius?: number;
}> = ({
  image,
  slotWidth,
  slotHeight,
  darkSurface = true,
  motionScale = 1.0,
  motionTranslateY = 0,
  borderRadius = 0,
}) => {
  const behavior = resolveMediaBehavior(image, darkSurface);
  const slotAr = Math.max(0.25, slotWidth / Math.max(1, slotHeight));
  const imgAr =
    typeof image.aspect_ratio === "number" && image.aspect_ratio > 0
      ? image.aspect_ratio
      : image.width && image.height
        ? image.width / image.height
        : slotAr;
  const userZoom = typeof image.zoom === "number" && image.zoom > 0 ? Math.max(0.5, Math.min(2.0, image.zoom)) : 1.0;
  const isChartOrLogo = behavior.isChart || behavior.isLogo;
  const isScreenshot = String(image.media_type || "").toLowerCase() === "screenshot";
  const useContain = isChartOrLogo || userZoom < 0.99;

  const fx = typeof image.focal_x === "number" ? image.focal_x : 50;
  const fy = typeof image.focal_y === "number" ? image.focal_y : imgAr < 1.0 ? 18 : 28;
  const effScale = useContain ? userZoom : userZoom * Math.min(1.06, motionScale);

  if (useContain) {
    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          borderRadius,
          backgroundColor: behavior.isChart || behavior.isLogo ? "#FFFFFF" : darkSurface ? PALETTE.inkCard : PALETTE.paper,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: behavior.isLogo ? 20 : 10,
        }}
      >
        <Img
          src={resolveMediaSrc(image.url)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            transform: `scale(${effScale.toFixed(4)}) translate3d(0, ${motionTranslateY.toFixed(1)}px, 0)`,
            transformOrigin: "50% 50%",
            willChange: "transform",
            backfaceVisibility: "hidden",
          }}
        />
      </div>
    );
  }

  if (isScreenshot && imgAr < slotAr * 0.85) {
    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          borderRadius,
          backgroundColor: darkSurface ? PALETTE.carbon : PALETTE.paper,
        }}
      >
        <Img
          src={resolveMediaSrc(image.url)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: `${fx}% ${Math.max(10, Math.min(88, 22 + motionTranslateY * 0.9)).toFixed(1)}%`,
            transform: `scale(${Math.max(1.04, effScale).toFixed(4)})`,
            transformOrigin: "50% 25%",
            willChange: "transform",
            backfaceVisibility: "hidden",
          }}
        />
      </div>
    );
  }

  return (
    <Img
      src={resolveMediaSrc(image.url)}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "cover",
        objectPosition: `${fx}% ${fy}%`,
        borderRadius,
        transform: `scale(${effScale.toFixed(4)}) translate3d(0, ${motionTranslateY.toFixed(1)}px, 0)`,
        transformOrigin: `${fx}% ${fy}%`,
        willChange: "transform",
        backfaceVisibility: "hidden",
      }}
    />
  );
};

/**
 * Aspect-Ratio-Aware Media Frame for Reels (Zero Bad Cropping):
 * - Horizontal photos (aspect_ratio >= 1.12): proportional 16:9 / 4:3 window (no 9:16 side-chopping).
 * - Screenshots & Charts: full contain frame up to 620px with guided gentle optical zoom.
 * - Logos: crisp floating overlay pill.
 */
export const SmartReelsMediaFrame: React.FC<{
  image: MediaImageItem;
  durationFrames: number;
  darkSurface: boolean;
  subBeatIndex?: number;
  maxHeight?: number;
  guidedTour?: boolean;
}> = ({ image, durationFrames, darkSurface, maxHeight = 580, guidedTour = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });
  const behavior = resolveMediaBehavior(image, darkSurface);
  const ar = typeof image.aspect_ratio === "number" && image.aspect_ratio > 0 ? image.aspect_ratio : 1.4;

  const safeDur = Math.max(30, durationFrames);
  const progress = easeInOutCubic(Math.min(1, frame / safeDur));

  if (behavior.isLogo) {
    return (
      <div
        style={{
          alignSelf: "flex-start",
          backgroundColor: PALETTE.white,
          borderRadius: 999,
          padding: "12px 26px",
          border: `1.5px solid ${darkSurface ? "rgba(255,255,255,0.22)" : PALETTE.borderLight}`,
          boxShadow: "0 12px 28px rgba(0, 0, 0, 0.25)",
          opacity: enter,
        }}
      >
        <Img
          src={resolveMediaSrc(image.url)}
          style={{ height: 42, width: "auto", maxWidth: 220, objectFit: "contain", display: "block" }}
        />
      </div>
    );
  }

  const naturalHeight = Math.round(920 / Math.max(0.62, Math.min(2.2, ar)));
  const frameHeight = Math.max(380, Math.min(maxHeight, naturalHeight));
  const zoom = guidedTour ? 1.0 + 0.045 * progress : 1.0 + 0.04 * progress;

  return (
    <div
      style={{
        width: "100%",
        height: frameHeight,
        borderRadius: 22,
        overflow: "hidden",
        position: "relative",
        backgroundColor: behavior.isChart ? "#F8FAFC" : darkSurface ? PALETTE.inkCard : PALETTE.white,
        border: guidedTour
          ? `2px solid ${darkSurface ? "rgba(182, 242, 60, 0.45)" : PALETTE.carbon}`
          : darkSurface
            ? "1.5px solid rgba(255, 255, 255, 0.14)"
            : `1.5px solid ${PALETTE.borderLight}`,
        boxShadow: darkSurface ? "0 20px 48px rgba(0, 0, 0, 0.45)" : "0 16px 36px rgba(7, 13, 23, 0.10)",
        opacity: enter,
        transform: `translateY(${((1 - enter) * 18).toFixed(2)}px)`,
      }}
    >
      <SmartZeroCropImage
        image={guidedTour ? { ...image, fit_mode: "contain" } : image}
        slotWidth={920}
        slotHeight={frameHeight}
        darkSurface={darkSurface}
        motionScale={zoom}
      />
      {cleanMediaCaption(image.caption) ? (
        <div
          style={{
            position: "absolute",
            bottom: 12,
            right: 12,
            zIndex: 3,
            backgroundColor: "rgba(7, 13, 23, 0.86)",
            color: PALETTE.white,
            fontFamily: FONT_DISPLAY,
            fontSize: 16,
            fontWeight: 700,
            padding: "6px 14px",
            borderRadius: 999,
            border: `1px solid ${PALETTE.lime}`,
          }}
        >
          {cleanMediaCaption(image.caption)}
        </div>
      ) : null}
    </div>
  );
};
