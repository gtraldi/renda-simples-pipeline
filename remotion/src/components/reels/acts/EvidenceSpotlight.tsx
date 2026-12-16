import React from "react";
import { Img, interpolate, useCurrentFrame } from "remotion";
import { EvidenceSpotlightSpec, FONT_DISPLAY, PALETTE, REELS_STAGE } from "../../../theme/tokens";
import {
  NewsClippingCard,
  SocialQuoteCard,
  cleanMediaCaption,
  resolveMediaBehavior,
  resolveMediaSrc,
} from "../../DynamicVisuals";
import { HighlighterStrike, getSurfacePalette } from "../primitives";
import {
  ReelsActProps,
  sanitizeEditorialCaption,
  sanitizeShortText,
  useActPhases,
} from "./types";

const FOCUS_ORIGIN: Record<"top" | "center" | "bottom", { origin: string; ty: number }> = {
  top: { origin: "50% 14%", ty: 8 },
  center: { origin: "50% 50%", ty: 0 },
  bottom: { origin: "50% 86%", ty: -8 },
};

/** Act 2: Evidence/screenshot with 1.00 -> 1.20 bounded pan & zoom (zero edge clipping) + vignette + HighlighterStrike. */
export const EvidenceSpotlight: React.FC<ReelsActProps<EvidenceSpotlightSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const safeDur = Math.max(30, durationFrames);
  const { enter, actionP } = useActPhases(actionFrame, safeDur);
  const tk = getSurfacePalette(surface);
  const primaryImg = scene.media_images?.find((m) => Boolean(m?.url));
  const region = payload.focus_region || "center";
  const focus = FOCUS_ORIGIN[region] || FOCUS_ORIGIN.center;

  const viewportW = REELS_STAGE.width; // 936
  const viewportH = 680;
  const pad = 20;
  const innerW = viewportW - pad * 2; // 896
  const innerH = viewportH - pad * 2; // 640
  const imgAr =
    primaryImg && typeof primaryImg.aspect_ratio === "number" && primaryImg.aspect_ratio > 0
      ? primaryImg.aspect_ratio
      : primaryImg?.width && primaryImg?.height
        ? primaryImg.width / primaryImg.height
        : 1.5;
  const renderedW = imgAr >= innerW / innerH ? innerW : innerH * imgAr;

  // Perceptible 1.00 -> 1.20 relative zoom clamped strictly below 926px so horizontal text never clips
  const startScale = imgAr >= innerW / innerH ? 0.84 : 0.96;
  const maxSafeEnd = Math.max(startScale, 924 / Math.max(1, renderedW));
  const targetEnd = Math.min(startScale * 1.20, maxSafeEnd);
  const continuousT = interpolate(frame, [0, safeDur], [0, 1], { extrapolateRight: "clamp" });
  const zoom = startScale + (targetEnd - startScale) * (0.65 * continuousT + 0.35 * actionP);
  const panY = focus.ty * (0.5 * continuousT + 0.5 * actionP);
  const dimAlpha = 0.14 + 0.28 * Math.max(continuousT * 0.4, actionP);

  const highlightPhrase = sanitizeShortText(payload.highlight_phrase || scene.sub_label || "", 54);
  const rawSource =
    payload.source_label || (primaryImg?.caption ? cleanMediaCaption(primaryImg.caption) : "");
  const sourceLabel = sanitizeEditorialCaption(rawSource);

  return (
    <div
      style={{
        width: "100%",
        flex: 1,
        minHeight: 780,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 20,
        opacity: enter,
        transform: `translateY(${((1 - enter) * 20).toFixed(2)}px)`,
      }}
    >
      {primaryImg ? (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: viewportH,
            padding: pad,
            borderRadius: 24,
            overflow: "hidden",
            backgroundColor: resolveMediaBehavior(primaryImg, tk.isDark).isChart ? "#FFFFFF" : tk.cardBg,
            border: `2.5px solid ${actionP > 0.35 ? PALETTE.lime : tk.border}`,
            boxShadow: tk.shadow,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Img
            src={resolveMediaSrc(primaryImg.url)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              transform: `scale(${zoom.toFixed(4)}) translate3d(0, ${panY.toFixed(2)}px, 0)`,
              transformOrigin: focus.origin,
              willChange: "transform",
            }}
          />

          {/* Focused vignette darkening edges while keeping spoken focus_region crisp */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background:
                region === "top"
                  ? `linear-gradient(180deg, transparent 44%, rgba(7,13,23,${dimAlpha.toFixed(2)}) 100%)`
                  : region === "bottom"
                    ? `linear-gradient(0deg, transparent 44%, rgba(7,13,23,${dimAlpha.toFixed(2)}) 100%)`
                    : `radial-gradient(ellipse at center, transparent 48%, rgba(7,13,23,${dimAlpha.toFixed(2)}) 100%)`,
            }}
          />

          {sourceLabel ? (
            <div
              style={{
                position: "absolute",
                top: 16,
                left: 16,
                backgroundColor: "rgba(7, 13, 23, 0.90)",
                border: `1.5px solid ${PALETTE.lime}`,
                color: PALETTE.lime,
                fontFamily: FONT_DISPLAY,
                fontSize: 16,
                fontWeight: 800,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                padding: "7px 16px",
                borderRadius: 999,
              }}
            >
              {sourceLabel}
            </div>
          ) : null}
        </div>
      ) : scene.news_clipping ? (
        <div style={{ transform: `scale(${(1 + 0.03 * actionP).toFixed(4)})` }}>
          <NewsClippingCard clipping={scene.news_clipping} compact={false} />
        </div>
      ) : scene.social_quote ? (
        <div style={{ transform: `scale(${(1 + 0.03 * actionP).toFixed(4)})` }}>
          <SocialQuoteCard quote={scene.social_quote} compact={false} />
        </div>
      ) : null}

      {highlightPhrase ? (
        <div
          style={{
            width: "100%",
            minHeight: 108,
            backgroundColor: tk.cardBg,
            borderRadius: 20,
            padding: "22px 28px",
            border: `1.5px solid ${actionP > 0.35 ? PALETTE.lime : tk.border}`,
            borderLeft: `7px solid ${PALETTE.lime}`,
            boxShadow: tk.shadow,
            display: "flex",
            alignItems: "center",
            fontFamily: FONT_DISPLAY,
            fontSize: 29,
            fontWeight: 800,
            color: surface === "lime" ? PALETTE.white : tk.textPrimary,
            lineHeight: 1.28,
          }}
        >
          <HighlighterStrike
            triggerFrame={actionFrame}
            mode="highlighter"
            darkSurface={surface !== "paper"}
          >
            {highlightPhrase}
          </HighlighterStrike>
        </div>
      ) : null}
    </div>
  );
};
