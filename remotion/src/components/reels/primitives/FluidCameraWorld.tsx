import React from "react";
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveMediaBehavior, resolveMediaSrc } from "../../DynamicVisuals";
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
} from "../../../theme/tokens";

function normalizeWord(word: string): string {
  return String(word || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function formatPtNumber(value: number, decimals = 0): string {
  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== undefined ? `${grouped},${decPart}` : grouped;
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

/** Resolves the scene action_frame clamped to the useful 35%..60% impact window. */
export function resolveActionFrame(
  sceneTiming: SceneTiming | undefined,
  sceneWords: DisplayWordTiming[],
  durationFrames: number,
  actionWord: string | null | undefined,
  fps: number,
): number {
  const safeDur = Math.max(24, durationFrames);
  const minAction = Math.max(8, Math.round(safeDur * 0.35));
  const maxAction = Math.max(minAction, Math.round(safeDur * 0.6));
  const lateCutoff = Math.round(safeDur * 0.65);
  const clampImpact = (raw: number): number => {
    if (raw > lateCutoff) {
      return Math.max(minAction, Math.min(maxAction, Math.round(safeDur * 0.5)));
    }
    return Math.max(minAction, Math.min(maxAction, Math.round(raw)));
  };

  if (
    typeof sceneTiming?.action_frame === "number" &&
    sceneTiming.action_frame > 0 &&
    sceneTiming.action_frame < safeDur
  ) {
    return clampImpact(sceneTiming.action_frame);
  }
  const needle = normalizeWord(actionWord || "");
  if (needle && sceneWords.length >= 3) {
    const eligible = sceneWords.slice(0, -2);
    const hit = eligible.find((w) => {
      const cand = normalizeWord(w.word);
      return cand === needle || (needle.length >= 4 && cand.includes(needle));
    });
    if (hit) {
      const startS = sceneTiming?.start_s ?? 0;
      const rel = Math.round((hit.start_s - startS) * fps);
      return clampImpact(rel);
    }
  }
  return clampImpact(Math.round(safeDur * 0.45));
}

export interface SurfacePaletteTokens {
  surface: "dark" | "paper" | "lime";
  isDark: boolean;
  bg: string;
  cardBg: string;
  cardSoftBg: string;
  cardActiveBg: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentFg: string;
  danger: string;
  shadow: string;
}

/** Unified tokens across the 3 editorial surfaces (carbono, papel, lima). */
export function getSurfacePalette(surface: "dark" | "paper" | "lime"): SurfacePaletteTokens {
  if (surface === "paper") {
    return {
      surface,
      isDark: false,
      bg: PALETTE.paper,
      cardBg: PALETTE.white,
      cardSoftBg: "#F1EFEA",
      cardActiveBg: "rgba(182, 242, 60, 0.28)",
      border: PALETTE.borderLight,
      textPrimary: PALETTE.carbon,
      textSecondary: "#334155",
      textMuted: PALETTE.textMuted,
      accent: PALETTE.lime,
      accentFg: PALETTE.carbon,
      danger: PALETTE.danger,
      shadow: "0 16px 36px rgba(7, 13, 23, 0.08)",
    };
  }
  if (surface === "lime") {
    return {
      surface,
      isDark: false,
      bg: PALETTE.lime,
      cardBg: PALETTE.carbon,
      cardSoftBg: "rgba(7, 13, 23, 0.08)",
      cardActiveBg: PALETTE.carbon,
      border: "rgba(7, 13, 23, 0.20)",
      textPrimary: PALETTE.carbon,
      textSecondary: "rgba(7, 13, 23, 0.80)",
      textMuted: "rgba(7, 13, 23, 0.65)",
      accent: PALETTE.carbon,
      accentFg: PALETTE.lime,
      danger: PALETTE.danger,
      shadow: "0 18px 42px rgba(7, 13, 23, 0.16)",
    };
  }
  return {
    surface: "dark",
    isDark: true,
    bg: PALETTE.carbon,
    cardBg: PALETTE.inkCard,
    cardSoftBg: "rgba(255, 255, 255, 0.04)",
    cardActiveBg: "rgba(182, 242, 60, 0.12)",
    border: "rgba(255, 255, 255, 0.14)",
    textPrimary: PALETTE.white,
    textSecondary: "#CBD5E1",
    textMuted: PALETTE.slateLight,
    accent: PALETTE.lime,
    accentFg: PALETTE.carbon,
    danger: PALETTE.danger,
    shadow: "0 20px 48px rgba(0, 0, 0, 0.45)",
  };
}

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
  hairlineTop?: number;
}> = ({ surface, durationFrames, cameraMove = "push_in", hairlineTop = 216 }) => {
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
  const dotCol =
    surface === "lime"
      ? "rgba(7, 13, 23, 0.14)"
      : surface === "paper"
        ? "rgba(7, 13, 23, 0.09)"
        : "rgba(182, 242, 60, 0.11)";
  const haloCol =
    surface === "lime"
      ? "rgba(255, 255, 255, 0.18)"
      : surface === "paper"
        ? "rgba(182, 242, 60, 0.10)"
        : "rgba(182, 242, 60, 0.075)";
  const shiftX = cameraMove === "pan_right" ? -drift * 34 : drift * 18;
  const shiftY = cameraMove === "pan_down" ? -drift * 28 : drift * 12;
  const atmoScale = 1.0 + 0.035 * drift;
  const haloShiftY = -24 * drift;

  return (
    <div style={{ position: "absolute", inset: 0, backgroundColor: bg, overflow: "hidden" }}>
      {/* Subtle animated editorial radial halo (zero bluish glow) */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "42%",
          width: 960,
          height: 960,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${haloCol} 0%, transparent 68%)`,
          transform: `translate3d(-50%, calc(-50% + ${haloShiftY.toFixed(1)}px), 0) scale(${atmoScale.toFixed(4)})`,
          pointerEvents: "none",
        }}
      />
      {/* Drifting micro dot-grid + editorial structural hairlines */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          transform: `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0) scale(${atmoScale.toFixed(4)})`,
          backgroundImage: `radial-gradient(circle, ${dotCol} 1.25px, transparent 1.25px), linear-gradient(to right, ${lineCol} 1px, transparent 1px)`,
          backgroundSize: "36px 36px, 180px 180px",
        }}
      />
      {/* Subtle architectural corner accent hairline matching BrandShell */}
      <div
        style={{
          position: "absolute",
          top: hairlineTop,
          left: 72,
          right: 72,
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

/** Crisp 60fps Video Transition Rig with strict overflow isolation and optional 1.00 -> 1.035 micro-drift. */
export const CameraRigLayer: React.FC<{
  children: React.ReactNode;
  sceneIdx: number;
  durationFrames: number;
  transition: ReelsTransitionMode;
  exitTransition: ReelsTransitionMode | null;
  cameraMove?: ReelsCameraMove;
  enableMicroDrift?: boolean;
}> = ({
  children,
  sceneIdx,
  durationFrames,
  transition,
  exitTransition,
  cameraMove = "push_in",
  enableMicroDrift = true,
}) => {
  const localFrame = useCurrentFrame();
  const TRANSITION_FRAMES = 10;
  const safeDur = Math.max(30, durationFrames);
  const driftT = interpolate(localFrame, [0, safeDur], [0, 1], { extrapolateRight: "clamp" });
  const driftScale = enableMicroDrift
    ? cameraMove === "pull_out"
      ? 1.035 - 0.035 * driftT
      : 1.0 + 0.035 * driftT
    : 1;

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

  const totalScale = transScale * driftScale;
  const isAnimating = tx !== 0 || ty !== 0 || totalScale !== 1;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        opacity,
        transform: isAnimating
          ? `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${totalScale.toFixed(4)})`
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
  const useContain = isChartOrLogo || isScreenshot || userZoom < 0.99;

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
          padding: behavior.isLogo ? 20 : isScreenshot ? 12 : 10,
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
