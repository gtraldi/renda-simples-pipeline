import React from "react";
import { Img } from "remotion";
import { EvidenceSpotlightSpec, FONT_DISPLAY, PALETTE } from "../../../theme/tokens";
import {
  NewsClippingCard,
  SocialQuoteCard,
  cleanMediaCaption,
  resolveMediaBehavior,
  resolveMediaSrc,
} from "../../DynamicVisuals";
import { HighlighterStrike, getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

const FOCUS_ORIGIN: Record<"top" | "center" | "bottom", { origin: string; ty: number }> = {
  top: { origin: "50% 16%", ty: 18 },
  center: { origin: "50% 50%", ty: 0 },
  bottom: { origin: "50% 84%", ty: -18 },
};

/** Act 2: Attached evidence/screenshot with overview -> spring pan & zoom to focus_region at actionFrame. */
export const EvidenceSpotlight: React.FC<ReelsActProps<EvidenceSpotlightSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const { enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);
  const primaryImg = scene.media_images?.find((m) => Boolean(m?.url));
  const region = payload.focus_region || "center";
  const focus = FOCUS_ORIGIN[region] || FOCUS_ORIGIN.center;

  const zoom = 1.0 + 0.24 * actionP + 0.02 * afterP;
  const panY = focus.ty * actionP;
  const dimAlpha = 0.42 * actionP;
  const highlightPhrase = payload.highlight_phrase || scene.sub_label || "";
  const sourceLabel =
    payload.source_label || (primaryImg?.caption ? cleanMediaCaption(primaryImg.caption) : "");

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 18,
        opacity: enter,
        transform: `translateY(${((1 - enter) * 20).toFixed(2)}px)`,
      }}
    >
      {primaryImg ? (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 540,
            borderRadius: 24,
            overflow: "hidden",
            backgroundColor: resolveMediaBehavior(primaryImg, tk.isDark).isChart ? "#FFFFFF" : tk.cardBg,
            border: `2px solid ${actionP > 0.4 ? PALETTE.lime : tk.border}`,
            boxShadow: tk.shadow,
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

          {/* Subtle peripheral dimming leaving the spoken focus_region crisp */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background:
                region === "top"
                  ? `linear-gradient(180deg, transparent 42%, rgba(7,13,23,${dimAlpha.toFixed(2)}) 100%)`
                  : region === "bottom"
                    ? `linear-gradient(0deg, transparent 42%, rgba(7,13,23,${dimAlpha.toFixed(2)}) 100%)`
                    : `radial-gradient(ellipse at center, transparent 44%, rgba(7,13,23,${dimAlpha.toFixed(2)}) 100%)`,
            }}
          />

          {sourceLabel ? (
            <div
              style={{
                position: "absolute",
                top: 14,
                left: 14,
                backgroundColor: "rgba(7, 13, 23, 0.88)",
                border: `1px solid ${PALETTE.lime}`,
                color: PALETTE.lime,
                fontFamily: FONT_DISPLAY,
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                padding: "6px 14px",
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
            backgroundColor: tk.cardBg,
            borderRadius: 18,
            padding: "16px 22px",
            border: `1.5px solid ${actionP > 0.35 ? PALETTE.lime : tk.border}`,
            boxShadow: tk.shadow,
            fontFamily: FONT_DISPLAY,
            fontSize: 25,
            fontWeight: 700,
            color: surface === "lime" ? PALETTE.white : tk.textPrimary,
            lineHeight: 1.32,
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
