import React from "react";
import { Img, staticFile } from "remotion";
import { EditorialFooter, EditorialHeader } from "./BrandShell";
import {
  CarouselSlideData,
  FONT_DISPLAY,
  MediaImageItem,
  NewsClipping,
  normalizeVisualStyle,
  PALETTE,
  SocialQuote,
  UnifiedVisualStyle,
} from "../theme/tokens";

export function resolveMediaSrc(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  return staticFile(url.replace(/^\/+/, ""));
}

/** Renders inline `**bold**`, `==highlight==`, and `*italic*` cleanly. */
export const RichText: React.FC<{
  text: string;
  strongColor?: string;
  highlightBg?: string;
  highlightColor?: string;
  italicColor?: string;
}> = ({
  text,
  strongColor = PALETTE.navy,
  highlightBg = PALETTE.lime,
  highlightColor = PALETTE.inkDark,
  italicColor,
}) => {
  const tokens = String(text || "").split(/(==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return (
    <>
      {tokens.map((part, idx) => {
        if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
          const nextPart = tokens[idx + 1] || "";
          const tightRight = /^[.,:;!?)]/.test(nextPart);
          return (
            <span
              key={idx}
              style={{
                backgroundColor: highlightBg,
                color: highlightColor,
                padding: tightRight ? "1px 4px 1px 8px" : "1px 8px",
                borderRadius: 5,
                fontWeight: 800,
                boxDecorationBreak: "clone",
                WebkitBoxDecorationBreak: "clone",
              }}
            >
              {part.slice(2, -2)}
            </span>
          );
        }
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return (
            <strong key={idx} style={{ fontWeight: 800, color: strongColor }}>
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
          return (
            <em
              key={idx}
              style={{
                fontFamily: FONT_DISPLAY,
                fontStyle: "italic",
                fontWeight: 600,
                color: italicColor,
                paddingRight: "0.06em",
              }}
            >
              {part.slice(1, -1)}
            </em>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

export function cleanMediaCaption(caption?: string | null): string | null {
  if (!caption) return null;
  const trimmed = caption.trim();
  if (!trimmed) return null;
  if (/^(screenshot|captura|screen\s*shot|img[_-]?\d|pasted|whatsapp|print\s+\d|image[_-]?\d)/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function isLogoAsset(item: MediaImageItem): boolean {
  if (
    item.fit_mode === "badge" ||
    item.fit_mode === "overlay_pill" ||
    item.fit_mode === "overlay_circle"
  ) {
    return true;
  }
  if (item.fit_mode === "cover" || item.fit_mode === "contain") return false;
  if (item.media_type === "logo") return true;
  if (item.media_type === "screenshot" || item.media_type === "chart" || item.media_type === "portrait") {
    return false;
  }
  if (item.has_alpha) return true;
  const cap = (item.caption || "").toLowerCase();
  const url = (item.url || "").toLowerCase();
  return /\blogo\b|logotipo|marca|\.svg\b/.test(`${cap} ${url}`);
}

export function isPortraitAsset(item: MediaImageItem): boolean {
  if (isLogoAsset(item)) return false;
  if (item.media_type === "portrait") return true;
  if (item.media_type === "photo") {
    return typeof item.aspect_ratio === "number" && item.aspect_ratio > 0 && item.aspect_ratio < 0.78;
  }
  if (item.orientation === "portrait") {
    return item.media_type !== "screenshot" && item.media_type !== "chart";
  }
  return false;
}

export function prefersContainFit(item: MediaImageItem): boolean {
  if (item.fit_mode === "contain" || item.fit_mode === "overlay_pill" || item.fit_mode === "overlay_circle" || item.fit_mode === "badge") {
    return true;
  }
  if (item.fit_mode === "cover") return false;
  if (item.media_type === "logo" || item.media_type === "screenshot" || item.media_type === "chart") {
    return true;
  }
  if (item.media_type === "portrait" || item.media_type === "photo") {
    return false;
  }
  if (isLogoAsset(item)) return true;
  const cap = cleanMediaCaption(item.caption);
  if (!cap && /media_[a-f0-9]+/i.test(item.url || "")) {
    return true;
  }
  const lower = (cap || "").toLowerCase();
  return /(tweet|print|post|captura|documento|gr[áa]fico|grafico|chart|manchete|tela)/.test(lower);
}

function clampNum(val: number | null | undefined, min: number, max: number, fallback: number): number {
  if (typeof val !== "number" || Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function resolveMediaBehavior(item: MediaImageItem, darkSurface = false) {
  const fit = item.fit_mode || "auto";
  const contain = prefersContainFit(item);
  const portrait = isPortraitAsset(item);
  const isChart = item.media_type === "chart";
  const isLogo = item.media_type === "logo" || isLogoAsset(item);
  const isOverlay =
    fit === "overlay_pill" ||
    fit === "overlay_circle" ||
    fit === "badge" ||
    (fit === "auto" && item.media_type === "logo");
  const isWideLogo = isLogo && typeof item.aspect_ratio === "number" && item.aspect_ratio >= 1.35;
  const overlayShape: "pill" | "circle" =
    isWideLogo || fit === "overlay_pill"
      ? "pill"
      : fit === "overlay_circle" || fit === "badge"
        ? "circle"
        : "circle";

  const isPlate = isChart || isLogo;
  const surfaceBg = isChart
    ? "#F8FAFC"
    : isLogo
      ? PALETTE.white
      : contain
        ? "transparent"
        : darkSurface
          ? PALETTE.carbon
          : PALETTE.navy;

  const borderColor = isChart
    ? PALETTE.borderLight
    : darkSurface
      ? "rgba(255,255,255,0.16)"
      : PALETTE.borderLight;

  const fx = clampNum(item.focal_x, 0, 100, 50);
  const fy = clampNum(item.focal_y, 0, 100, portrait ? 22 : 50);
  const zoom = clampNum(item.zoom, 1.0, 2.0, 1.0);
  const objectPosition = contain ? "center center" : `${fx}% ${fy}%`;

  return {
    contain,
    portrait,
    isChart,
    isLogo,
    isOverlay,
    overlayShape,
    surfaceBg,
    borderColor,
    objectPosition,
    fx,
    fy,
    zoom,
    padding: isLogo ? 16 : isChart ? 12 : isPlate ? 10 : 0,
  };
}

export function computeContainFrameSize(
  item: MediaImageItem,
  maxW: number,
  maxH: number,
  pad = 20,
): { width: number; height: number } {
  const ar = typeof item.aspect_ratio === "number" && item.aspect_ratio > 0 ? item.aspect_ratio : 1.33;
  const innerMaxW = Math.max(200, maxW - pad);
  const innerMaxH = Math.max(200, maxH - pad);
  let imgW: number;
  let imgH: number;
  if (innerMaxW / innerMaxH > ar) {
    imgH = innerMaxH;
    imgW = Math.round(imgH * ar);
  } else {
    imgW = innerMaxW;
    imgH = Math.round(imgW / ar);
  }
  return {
    width: Math.min(maxW, Math.max(320, imgW + pad)),
    height: Math.min(maxH, Math.max(260, imgH + pad)),
  };
}

export function normalizeMediaLayout(declared?: string | null): string {
  const aliases: Record<string, string> = {
    hero_backdrop_with_badge: "hero_backdrop",
    split_portraits_with_badge: "split_columns",
    rounded_landscape_card: "framed_card",
    photo_and_chart_split: "split_wide",
    evidence_single: "media_single",
    evidence_pair: "media_pair",
    split_photo_and_quote: "split_card_text",
    portrait_quote_card: "quote_card",
    photo_below_text: "editorial_below",
  };
  const key = (declared || "auto").trim();
  return aliases[key] || key;
}

export const OverlayBadge: React.FC<{
  item?: MediaImageItem | null;
  size?: number;
  borderColor?: string;
  shape?: "pill" | "circle";
  style?: React.CSSProperties;
}> = ({ item, size = 86, borderColor, shape, style }) => {
  if (!item?.url) return null;
  const resolvedShape = shape || resolveMediaBehavior(item).overlayShape;
  const isPill = resolvedShape === "pill";
  const resolvedBorder = borderColor || (isPill ? "rgba(11, 31, 58, 0.16)" : PALETTE.lime);
  return (
    <div
      style={{
        height: isPill ? Math.round(size * 0.64) : size,
        width: isPill ? "auto" : size,
        minWidth: isPill ? Math.round(size * 1.55) : undefined,
        maxWidth: isPill ? Math.round(size * 2.8) : undefined,
        borderRadius: isPill ? 8 : "50%",
        backgroundColor: PALETTE.white,
        border: `2px solid ${resolvedBorder}`,
        boxShadow: "0 12px 26px rgba(7, 13, 23, 0.28)",
        padding: isPill ? "8px 16px" : Math.max(10, Math.round(size * 0.16)),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        flexShrink: 0,
        zIndex: 5,
        ...style,
      }}
    >
      <Img
        src={resolveMediaSrc(item.url)}
        style={{
          width: isPill ? "auto" : "100%",
          maxWidth: isPill ? Math.round(size * 2.35) : "100%",
          height: "100%",
          objectFit: "contain",
        }}
      />
    </div>
  );
};

export const FloatingLogoBadge = OverlayBadge;

const MediaTile: React.FC<{
  item: MediaImageItem;
  darkSurface?: boolean;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  forceContain?: boolean;
  showCaptionOverlay?: boolean;
}> = ({
  item,
  darkSurface = false,
  width = "100%",
  height = "100%",
  borderRadius = 12,
  forceContain = false,
  showCaptionOverlay = true,
}) => {
  const b = resolveMediaBehavior(item, darkSurface);
  const contain = forceContain || b.contain;
  const isPlate = b.isChart || b.isLogo;
  const tightContain = contain && !isPlate;
  const caption = cleanMediaCaption(item.caption);
  const frameShadow =
    borderRadius > 0
      ? darkSurface
        ? "0 14px 28px rgba(0, 0, 0, 0.28)"
        : "0 10px 22px rgba(11, 31, 58, 0.08)"
      : undefined;
  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        borderRadius: tightContain ? 0 : borderRadius,
        overflow: "hidden",
        backgroundColor: tightContain ? "transparent" : b.surfaceBg,
        border: !tightContain && borderRadius > 0 ? `1px solid ${b.borderColor}` : "none",
        boxShadow: tightContain ? undefined : frameShadow,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: isPlate ? Math.max(10, b.padding) : 0,
      }}
    >
      <Img
        src={resolveMediaSrc(item.url)}
        style={{
          width: tightContain ? "auto" : "100%",
          height: tightContain ? "auto" : "100%",
          maxWidth: "100%",
          maxHeight: "100%",
          objectFit: contain ? "contain" : "cover",
          objectPosition: contain ? "center center" : b.objectPosition,
          borderRadius: tightContain ? borderRadius : undefined,
          border: tightContain && borderRadius > 0 ? `1px solid ${b.borderColor}` : undefined,
          boxShadow: tightContain ? frameShadow : undefined,
          transform: !contain && b.zoom > 1.001 ? `scale(${b.zoom})` : undefined,
          transformOrigin: `${b.fx}% ${b.fy}%`,
        }}
      />
      {showCaptionOverlay && caption && !b.isLogo && !contain ? (
        <div
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: 12,
            backgroundColor: "rgba(7, 13, 23, 0.86)",
            color: PALETTE.white,
            borderRadius: 6,
            padding: "6px 12px",
            fontFamily: FONT_DISPLAY,
            fontSize: 15,
            fontWeight: 700,
            lineHeight: 1.2,
            textAlign: "center",
          }}
        >
          {caption}
        </div>
      ) : null}
    </div>
  );
};

export const MediaImageStrip: React.FC<{
  images?: MediaImageItem[];
  height?: number;
  darkSurface?: boolean;
}> = ({ images, height = 340, darkSurface = false }) => {
  if (!images || images.length === 0) return null;
  const shown = images.slice(0, 3);
  const overlays = shown.filter((img) => resolveMediaBehavior(img, darkSurface).isOverlay);
  const primaries = shown.filter((img) => !resolveMediaBehavior(img, darkSurface).isOverlay);
  const displayList = primaries.length > 0 ? primaries : shown;

  const cardHeight =
    displayList.length === 1 ? Math.max(height, 420) : displayList.length === 2 ? Math.max(height, 430) : height;

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${displayList.length}, 1fr)`,
          gap: 16,
          width: "100%",
        }}
      >
        {displayList.map((item, idx) => (
          <MediaTile
            key={`${item.url}-${idx}`}
            item={item}
            darkSurface={darkSurface}
            height={cardHeight}
          />
        ))}
      </div>
      {primaries.length >= 1 && overlays.length >= 1 ? (
        <OverlayBadge
          item={overlays[0]}
          size={84}
          style={{ position: "absolute", top: 14, right: 14 }}
        />
      ) : null}
    </div>
  );
};

export const DynamicSlideMedia: React.FC<{
  slide: CarouselSlideData;
  visualStyle?: UnifiedVisualStyle | string;
  darkSurface?: boolean;
}> = ({ slide, visualStyle = "editorial_fullbleed", darkSurface = false }) => {
  const normalizedStyle = normalizeVisualStyle(visualStyle);
  const imgs = (slide.media_images || []).slice(0, 3);
  const overlays = imgs.filter((img) => resolveMediaBehavior(img, darkSurface).isOverlay);
  const primaries = imgs.filter((img) => !resolveMediaBehavior(img, darkSurface).isOverlay);
  const layout = (() => {
    const normalized = normalizeMediaLayout(slide.media_layout);
    if (normalized !== "auto") return normalized;
    if (slide.archetype === "quote_highlight") return "quote_card";
    if (primaries.length >= 2) {
      const hasContain = primaries.some(prefersContainFit);
      const hasFill = primaries.some((i) => !prefersContainFit(i));
      if (hasContain && hasFill) return "split_wide";
      if (hasContain) return "media_pair";
      return "split_columns";
    }
    if (primaries.length === 1) {
      if (prefersContainFit(primaries[0])) return "media_single";
      return normalizedStyle === "editorial_grifado" || normalizedStyle === "editorial_split_dark"
        ? "framed_card"
        : "editorial_below";
    }
    return "media_single";
  })();

  if (layout === "timeline_row" && slide.steps && slide.steps.length > 0) {
    const steps = slide.steps.slice(0, 3);
    const accentBg = darkSurface ? PALETTE.inkCard : PALETTE.white;
    const borderCol = darkSurface ? "rgba(255,255,255,0.14)" : PALETTE.borderLight;
    const pillBg = darkSurface ? PALETTE.lime : PALETTE.navy;
    const pillText = darkSurface ? PALETTE.inkDark : PALETTE.lime;
    return (
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${steps.length}, 1fr)`, gap: 16, width: "100%" }}>
        {steps.map((st, idx) => {
          const stepImg = imgs[idx] || overlays[0];
          return (
            <div
              key={idx}
              style={{
                backgroundColor: accentBg,
                border: `1px solid ${borderCol}`,
                borderRadius: 12,
                padding: "22px 18px",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                textAlign: "left",
                gap: 12,
              }}
            >
              {stepImg ? (
                <div
                  style={{
                    width: 68,
                    height: 54,
                    borderRadius: 8,
                    backgroundColor: PALETTE.white,
                    border: `1px solid ${PALETTE.borderLight}`,
                    padding: 8,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Img
                    src={resolveMediaSrc(stepImg.url)}
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                </div>
              ) : null}
              <span
                style={{
                  backgroundColor: pillBg,
                  color: pillText,
                  fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                  fontSize: 15,
                  fontWeight: 800,
                  padding: "4px 10px",
                  borderRadius: 4,
                  letterSpacing: "0.04em",
                }}
              >
                {st.number}
              </span>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: darkSurface ? PALETTE.white : PALETTE.navy }}>
                {st.title}
              </span>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 500, lineHeight: 1.35, color: darkSurface ? "#CBD5E1" : PALETTE.slate }}>
                {st.detail}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  if (imgs.length === 0) return null;

  if (layout === "split_wide" && primaries.length >= 2) {
    const leftImg = primaries.find((i) => !prefersContainFit(i)) || primaries[0];
    const rightImg = primaries.find((i) => i !== leftImg) || primaries[1];
    return (
      <div style={{ display: "grid", gridTemplateColumns: "46% 54%", gap: 16, width: "100%", height: 480 }}>
        <div style={{ position: "relative" }}>
          <MediaTile item={leftImg} darkSurface={darkSurface} height={480} />
          {overlays[0] ? (
            <OverlayBadge item={overlays[0]} size={72} style={{ position: "absolute", top: 12, right: 12 }} />
          ) : null}
        </div>
        <MediaTile item={rightImg} darkSurface={darkSurface} height={480} forceContain />
      </div>
    );
  }

  if (layout === "split_card_text") {
    const photo = primaries[0] || imgs[0];
    const b = resolveMediaBehavior(photo, true);
    const isUnifiedQuote = slide.archetype === "quote_highlight";
    const wcQuote = String(slide.body_text || "").trim().split(/\s+/).filter(Boolean).length;
    const denseQuote = wcQuote > 32;
    const cardHeight = isUnifiedQuote ? 640 : 460;
    const panelTitle = isUnifiedQuote
      ? slide.headline
      : (slide.highlight_label && slide.highlight_label !== slide.headline ? slide.highlight_label : null) ||
        slide.info_note ||
        slide.highlight_metric ||
        slide.headline;
    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "46% 54%",
          borderRadius: 14,
          overflow: "hidden",
          backgroundColor: PALETTE.inkCard,
          minHeight: cardHeight,
          boxShadow: darkSurface ? "0 18px 38px rgba(0, 0, 0, 0.36)" : "0 16px 36px rgba(11, 31, 58, 0.14)",
          border: `1px solid ${darkSurface ? "rgba(255,255,255,0.16)" : PALETTE.borderLight}`,
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            minHeight: cardHeight,
            backgroundColor: b.surfaceBg,
            padding: b.isChart || b.isLogo ? 14 : 0,
            overflow: "hidden",
          }}
        >
          <Img
            src={resolveMediaSrc(photo.url)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: b.contain ? "contain" : "cover",
              objectPosition: b.contain ? "center center" : b.objectPosition,
              transform: !b.contain && b.zoom > 1.001 ? `scale(${b.zoom})` : undefined,
              transformOrigin: `${b.fx}% ${b.fy}%`,
            }}
          />
        </div>
        <div
          style={{
            padding: isUnifiedQuote ? (denseQuote ? "28px 32px" : "42px 38px") : "28px 32px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: isUnifiedQuote ? (denseQuote ? 14 : 20) : 14,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: denseQuote ? 52 : 64,
              fontWeight: 800,
              lineHeight: 0.55,
              color: PALETTE.lime,
            }}
          >
            “
          </span>
          {panelTitle ? (
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: isUnifiedQuote ? (denseQuote ? 29 : 36) : 30,
                fontWeight: 800,
                lineHeight: 1.2,
                color: PALETTE.white,
              }}
            >
              <RichText text={panelTitle} strongColor={PALETTE.lime} italicColor="#E2F8A8" />
            </div>
          ) : null}
          {isUnifiedQuote && slide.body_text ? (
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: denseQuote ? 20 : 24,
                fontWeight: 500,
                lineHeight: denseQuote ? 1.36 : 1.44,
                color: "#E2E8F0",
              }}
            >
              <RichText text={slide.body_text} strongColor={PALETTE.lime} />
            </div>
          ) : !isUnifiedQuote && slide.info_note && slide.info_note !== panelTitle ? (
            <div style={{ fontSize: 19, color: "#CBD5E1", lineHeight: 1.4 }}>{slide.info_note}</div>
          ) : null}
          {slide.highlight_metric && slide.highlight_metric !== panelTitle ? (
            <div
              style={{
                paddingTop: denseQuote ? 10 : 14,
                borderTop: "1px solid rgba(255,255,255,0.16)",
                fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                fontSize: 15,
                fontWeight: 700,
                color: PALETTE.lime,
                letterSpacing: "0.03em",
              }}
            >
              {slide.highlight_metric}
              {isUnifiedQuote && slide.highlight_label ? ` — ${slide.highlight_label}` : ""}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (layout === "media_pair" && primaries.length >= 2) {
    const pairItems = primaries.slice(0, 2);
    const minAr = Math.min(
      ...pairItems.map((i) => (typeof i.aspect_ratio === "number" && i.aspect_ratio > 0 ? i.aspect_ratio : 1.0)),
    );
    const pairH = Math.max(360, Math.min(580, Math.round(452 / Math.max(0.75, minAr))));
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, width: "100%" }}>
        {pairItems.map((item, idx) => (
          <MediaTile
            key={`${item.url}-${idx}`}
            item={item}
            darkSurface={darkSurface}
            height={pairH}
            forceContain
          />
        ))}
      </div>
    );
  }

  if (layout === "framed_card" || layout === "media_single") {
    const primary = primaries[0] || imgs[0];
    const isContain = layout === "framed_card" || prefersContainFit(primary);
    const hasLongBody = Boolean(slide.body_text && slide.body_text.length > 90);
    const maxH = hasLongBody ? 620 : 690;
    const ar = typeof primary.aspect_ratio === "number" && primary.aspect_ratio > 0 ? primary.aspect_ratio : null;
    const pad = primary.media_type === "logo" || primary.media_type === "chart" ? 24 : 0;
    const frame =
      isContain && ar !== null
        ? computeContainFrameSize(primary, 920, maxH, pad)
        : {
            width: 920,
            height: ar ? Math.max(380, Math.min(maxH, Math.round(920 / ar))) : 520,
          };
    return (
      <div style={{ position: "relative", width: frame.width, margin: "0 auto" }}>
        <MediaTile
          item={primary}
          darkSurface={darkSurface}
          width={frame.width}
          height={frame.height}
          borderRadius={14}
          forceContain={layout === "framed_card"}
        />
        {overlays[0] && primary !== overlays[0] ? (
          <OverlayBadge item={overlays[0]} size={76} style={{ position: "absolute", bottom: 16, right: 16 }} />
        ) : null}
      </div>
    );
  }

  // editorial_below / split_columns / fallback
  const main = primaries[0] || imgs[0];
  if (primaries.length === 1 && isPortraitAsset(main) && main.fit_mode !== "contain") {
    return (
      <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>
        <div style={{ position: "relative", width: 430, height: 520 }}>
          <MediaTile item={main} darkSurface={darkSurface} width={430} height={520} borderRadius={14} />
          {overlays[0] ? (
            <OverlayBadge item={overlays[0]} size={74} style={{ position: "absolute", top: 14, right: 14 }} />
          ) : null}
        </div>
      </div>
    );
  }

  return <MediaImageStrip images={imgs} height={420} darkSurface={darkSurface} />;
};

export function shouldUseFullBleedCover(
  slide: CarouselSlideData,
  visualStyle: UnifiedVisualStyle | string = "editorial_fullbleed",
): boolean {
  if (slide.archetype !== "cover_hook") return false;
  const s = normalizeVisualStyle(visualStyle);
  return s === "editorial_fullbleed" || s === "editorial_grifado" || s === "editorial_split" || s === "editorial_split_dark" || s === "social_thread";
}

export const CoverEditorialHero: React.FC<{
  slide: CarouselSlideData;
  visualStyle?: UnifiedVisualStyle | string;
  totalSlides?: number;
  footerTag?: string | null;
}> = ({ slide, visualStyle = "editorial_fullbleed", totalSlides = 6, footerTag = null }) => {
  const imgs = (slide.media_images || []).slice(0, 3);
  const overlays = imgs.filter((img) => resolveMediaBehavior(img).isOverlay);
  const primaries = imgs.filter((img) => !resolveMediaBehavior(img).isOverlay);
  const visualItems = primaries.length > 0 ? primaries : imgs;
  const primary = visualItems[0];
  const primaryAr =
    primary && typeof primary.aspect_ratio === "number" && primary.aspect_ratio > 0 ? primary.aspect_ratio : null;
  const isSinglePortrait =
    visualItems.length === 1 &&
    primary &&
    !prefersContainFit(primary) &&
    (isPortraitAsset(primary) || (primaryAr !== null && primaryAr < 0.92));

  const renderHeroGrid = (darkBg: boolean, padContain = 16) => (
    <>
      {visualItems.map((item, idx) => {
        const b = resolveMediaBehavior(item, darkBg);
        return (
          <div
            key={`${item.url}-${idx}`}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              backgroundColor: b.surfaceBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: b.contain && (b.isLogo || b.isChart) ? padContain : 0,
              overflow: "hidden",
            }}
          >
            <Img
              src={resolveMediaSrc(item.url)}
              style={{
                width: "100%",
                height: "100%",
                objectFit: b.contain ? "contain" : "cover",
                objectPosition: b.contain ? "center center" : b.objectPosition,
                transform: !b.contain && b.zoom > 1.001 ? `scale(${b.zoom})` : undefined,
                transformOrigin: `${b.fx}% ${b.fy}%`,
              }}
            />
          </div>
        );
      })}
    </>
  );

  // Full-bleed 1080x1350 cover (Editorial Capa Sangrada OR Carbono & Contraste hero_backdrop)
  const normalizedCoverStyle = normalizeVisualStyle(visualStyle);
  if (shouldUseFullBleedCover(slide, normalizedCoverStyle)) {
    const pageLabel = `${String(slide.index).padStart(2, "0")} / ${String(totalSlides).padStart(2, "0")}`;
    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          backgroundColor: PALETTE.carbon,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            gridTemplateColumns: `repeat(${Math.max(1, visualItems.length)}, 1fr)`,
            gap: 3,
          }}
        >
          {renderHeroGrid(true, 18)}
        </div>

        {/* Top & Bottom architectural editorial scrims */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(7,13,23,0.78) 0%, rgba(7,13,23,0.22) 20%, rgba(7,13,23,0.04) 38%, rgba(7,13,23,0.68) 62%, rgba(7,13,23,0.96) 80%, #070D17 100%)",
            pointerEvents: "none",
          }}
        />

        <div style={{ position: "relative", zIndex: 3, padding: "50px 72px 0" }}>
          <EditorialHeader badgeLabel={slide.kicker} pageLabel={pageLabel} darkSurface />
          {primaries.length > 0 && overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={84}
              borderColor="rgba(255,255,255,0.24)"
              style={{ position: "absolute", top: 126, right: 72 }}
            />
          ) : null}
        </div>

        <div style={{ position: "relative", zIndex: 3, padding: "0 72px 58px", display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {slide.highlight_metric ? (
              <span
                style={{
                  alignSelf: "flex-start",
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.inkDark,
                  fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                  fontSize: 15,
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  padding: "6px 12px",
                  borderRadius: 4,
                }}
              >
                {slide.highlight_metric}
              </span>
            ) : null}
            <h1
              style={{
                margin: 0,
                fontFamily: FONT_DISPLAY,
                fontSize: 54,
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: "-0.025em",
                color: PALETTE.white,
              }}
            >
              <RichText
                text={slide.headline}
                strongColor={PALETTE.lime}
                highlightBg={PALETTE.lime}
                highlightColor={PALETTE.inkDark}
                italicColor="#E2F8A8"
              />
            </h1>
            <p
              style={{
                margin: 0,
                fontFamily: FONT_DISPLAY,
                fontSize: 26,
                fontWeight: 500,
                lineHeight: 1.4,
                color: "#E2E8F0",
                borderLeft: `3px solid ${PALETTE.lime}`,
                paddingLeft: 18,
              }}
            >
              <RichText text={slide.body_text} strongColor={PALETTE.lime} />
            </p>
          </div>

          <EditorialFooter
            swipeHint={slide.swipe_hook}
            sourceNote={slide.source_note}
            darkSurface
            footerTag={footerTag}
            accentColor={PALETTE.lime}
          />
        </div>
      </div>
    );
  }

  // Architectural 48/52 horizontal split for single vertical portrait on non-full-bleed covers
  if (isSinglePortrait && normalizedCoverStyle !== "social_thread") {
    const isDark = normalizedCoverStyle !== "editorial_split";
    const textCol = isDark ? PALETTE.white : PALETTE.navy;
    const subCol = isDark ? "#CBD5E1" : PALETTE.slate;
    return (
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "48% 52%",
          gap: 28,
          alignItems: "stretch",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            minHeight: 620,
            borderRadius: 14,
            overflow: "hidden",
            border: `1px solid ${isDark ? "rgba(255,255,255,0.16)" : PALETTE.borderLight}`,
            backgroundColor: PALETTE.inkCard,
          }}
        >
          {renderHeroGrid(isDark, 14)}
          {overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={78}
              style={{ position: "absolute", bottom: 16, right: 16 }}
            />
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 20,
            padding: "12px 4px",
          }}
        >
          {slide.highlight_metric ? (
            <span
              style={{
                alignSelf: "flex-start",
                backgroundColor: isDark ? PALETTE.lime : PALETTE.navy,
                color: isDark ? PALETTE.inkDark : PALETTE.lime,
                fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                fontSize: 14,
                fontWeight: 800,
                padding: "6px 12px",
                borderRadius: 4,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              {slide.highlight_metric}
            </span>
          ) : null}
          <h1
            style={{
              margin: 0,
              fontFamily: FONT_DISPLAY,
              fontSize: 48,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.025em",
              color: textCol,
            }}
          >
            <RichText
              text={slide.headline}
              strongColor={isDark ? PALETTE.lime : PALETTE.navy}
              highlightBg={PALETTE.lime}
              highlightColor={PALETTE.inkDark}
            />
          </h1>
          <div
            style={{
              borderLeft: `3px solid ${PALETTE.lime}`,
              paddingLeft: 18,
            }}
          >
            <p
              style={{
                margin: 0,
                fontFamily: FONT_DISPLAY,
                fontSize: 25,
                fontWeight: 500,
                lineHeight: 1.42,
                color: subCol,
              }}
            >
              <RichText text={slide.body_text} strongColor={textCol} />
            </p>
          </div>
        </div>
      </div>
    );
  }

  const computeCoverFrameSize = (
    item: MediaImageItem,
    maxW: number,
    maxH: number,
    isContainSingle: boolean,
  ): { width: number; height: number } => {
    if (isContainSingle && primaryAr !== null) {
      const b0 = resolveMediaBehavior(item);
      const pad = b0.isLogo || b0.isChart ? 24 : 0;
      return computeContainFrameSize(item, maxW, maxH, pad);
    }
    return {
      width: maxW,
      height: primaryAr ? Math.max(400, Math.min(maxH, Math.round(maxW / primaryAr))) : Math.min(520, maxH),
    };
  };

  // Thread Direta (white canvas, top headline + proportional media frame below)
  if (normalizedCoverStyle === "social_thread") {
    const isContainSingle = visualItems.length === 1 && prefersContainFit(visualItems[0]);
    const isPlateSingle =
      isContainSingle &&
      (resolveMediaBehavior(visualItems[0], false).isLogo || resolveMediaBehavior(visualItems[0], false).isChart);
    const frame = isContainSingle
      ? computeCoverFrameSize(visualItems[0], 928, 560, true)
      : isSinglePortrait
        ? { width: 440, height: 540 }
        : {
            width: 928,
            height:
              visualItems.length === 1 && primaryAr
                ? Math.max(400, Math.min(580, Math.round(928 / primaryAr)))
                : 520,
          };
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 24 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h1 style={{ margin: 0, fontFamily: FONT_DISPLAY, fontSize: 48, fontWeight: 800, lineHeight: 1.12, letterSpacing: "-0.025em", color: PALETTE.navy }}>
            <RichText text={slide.headline} strongColor={PALETTE.navy} highlightBg={PALETTE.lime} highlightColor={PALETTE.inkDark} />
          </h1>
          <p style={{ margin: 0, fontFamily: FONT_DISPLAY, fontSize: 27, fontWeight: 500, lineHeight: 1.42, color: "#1E293B", whiteSpace: "pre-line" }}>
            <RichText text={slide.body_text} strongColor={PALETTE.navy} />
          </p>
        </div>

        <div
          style={{
            position: "relative",
            width: frame.width,
            height: frame.height,
            margin: "0 auto",
            borderRadius: 14,
            overflow: "hidden",
            backgroundColor: isContainSingle && !isPlateSingle ? "transparent" : PALETTE.white,
            border: `1px solid ${PALETTE.borderLight}`,
            display: "grid",
            gridTemplateColumns: `repeat(${Math.max(1, visualItems.length)}, 1fr)`,
            gap: 4,
          }}
        >
          {renderHeroGrid(false, 16)}
          {primaries.length > 0 && overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={84}
              style={{
                position: "absolute",
                right: 16,
                bottom: 16,
              }}
            />
          ) : null}
        </div>
      </div>
    );
  }

  // Carbono & Contraste / Capa Escura (non-full-bleed framed_card or multi-column)
  if (normalizedCoverStyle !== "editorial_split") {
    const isContainSingle = visualItems.length === 1 && prefersContainFit(visualItems[0]);
    const isPlateSingle =
      isContainSingle &&
      (resolveMediaBehavior(visualItems[0], true).isLogo || resolveMediaBehavior(visualItems[0], true).isChart);
    const boxSize = isContainSingle
      ? computeCoverFrameSize(visualItems[0], 928, 590, true)
      : {
          width: 928,
          height:
            visualItems.length === 1 && primaryAr
              ? Math.max(400, Math.min(590, Math.round(928 / primaryAr)))
              : 510,
        };
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 26 }}>
        <div
          style={{
            position: "relative",
            width: boxSize.width,
            height: boxSize.height,
            margin: "0 auto",
            borderRadius: 14,
            overflow: "hidden",
            backgroundColor: isContainSingle && !isPlateSingle ? "transparent" : PALETTE.carbon,
            border: "1px solid rgba(255,255,255,0.12)",
            display: "grid",
            gridTemplateColumns: `repeat(${Math.max(1, visualItems.length)}, 1fr)`,
            gap: 4,
          }}
        >
          {renderHeroGrid(true, 12)}
          {primaries.length > 0 && overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={84}
              style={{ position: "absolute", bottom: 16, right: 16 }}
            />
          ) : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {slide.highlight_metric ? (
            <span style={{ alignSelf: "flex-start", fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 16, fontWeight: 700, color: PALETTE.lime, letterSpacing: "0.04em", textTransform: "uppercase" }}>
              {slide.highlight_metric}
            </span>
          ) : null}
          <h1 style={{ margin: 0, fontFamily: FONT_DISPLAY, fontSize: 50, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.025em", color: PALETTE.white }}>
            <RichText text={slide.headline} strongColor={PALETTE.lime} highlightBg={PALETTE.lime} highlightColor={PALETTE.inkDark} italicColor="#E2F8A8" />
          </h1>
          <p style={{ margin: 0, fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 500, lineHeight: 1.4, color: "#CBD5E1" }}>
            <RichText text={slide.body_text} strongColor={PALETTE.white} />
          </p>
        </div>
      </div>
    );
  }

  // Renda Simples Editorial / Split Compare (light paper architectural cover with proportional top frame + clean card)
  const isLightContainSingle = visualItems.length === 1 && prefersContainFit(visualItems[0]);
  const isLightPlateSingle =
    isLightContainSingle &&
    (resolveMediaBehavior(visualItems[0], false).isLogo || resolveMediaBehavior(visualItems[0], false).isChart);
  const lightBox = isLightContainSingle
    ? computeCoverFrameSize(visualItems[0], 920, 540, true)
    : {
        width: 920,
        height:
          visualItems.length >= 2
            ? 520
            : primaryAr
              ? Math.max(400, Math.min(540, Math.round(920 / primaryAr)))
              : 480,
      };
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 24 }}>
      <div
        style={{
          position: "relative",
          height: lightBox.height,
          width: lightBox.width,
          margin: "0 auto",
          borderRadius: 14,
          overflow: "hidden",
          display: "grid",
          gridTemplateColumns: `repeat(${Math.max(1, visualItems.length)}, 1fr)`,
          gap: 4,
          backgroundColor: isLightContainSingle && !isLightPlateSingle ? "transparent" : isLightContainSingle ? PALETTE.white : PALETTE.navy,
          border: `1px solid ${PALETTE.borderLight}`,
        }}
      >
        {renderHeroGrid(false, 16)}
        {primaries.length > 0 && overlays.length > 0 ? (
          <OverlayBadge
            item={overlays[0]}
            size={84}
            style={{ position: "absolute", right: 18, bottom: 18 }}
          />
        ) : null}
      </div>

      <div
        style={{
          backgroundColor: PALETTE.white,
          borderRadius: 14,
          padding: "28px 32px",
          border: `1px solid ${PALETTE.borderLight}`,
          borderLeft: `4px solid ${PALETTE.lime}`,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          justifyContent: "center",
        }}
      >
        {slide.highlight_metric ? (
          <span style={{ alignSelf: "flex-start", backgroundColor: PALETTE.navy, color: PALETTE.lime, fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 13.5, fontWeight: 800, padding: "5px 10px", borderRadius: 4, letterSpacing: "0.06em", textTransform: "uppercase" }}>
            {slide.highlight_metric}
          </span>
        ) : null}
        <h1 style={{ margin: 0, fontFamily: FONT_DISPLAY, fontSize: 44, fontWeight: 800, lineHeight: 1.12, letterSpacing: "-0.025em", color: PALETTE.navy }}>
          <RichText text={slide.headline} strongColor={PALETTE.navy} highlightBg={PALETTE.lime} highlightColor={PALETTE.inkDark} />
        </h1>
        <p style={{ margin: 0, fontFamily: FONT_DISPLAY, fontSize: 24, fontWeight: 500, lineHeight: 1.38, color: PALETTE.slate }}>
          <RichText text={slide.body_text} strongColor={PALETTE.navy} />
        </p>
      </div>
    </div>
  );
};

export const NewsClippingCard: React.FC<{
  clipping?: NewsClipping | null;
  compact?: boolean;
}> = ({ clipping, compact = false }) => {
  if (!clipping || !clipping.headline) return null;

  return (
    <div
      style={{
        backgroundColor: PALETTE.white,
        border: `2px solid ${PALETTE.navy}`,
        borderRadius: 20,
        padding: compact ? "16px 20px" : "20px 26px",
        boxShadow: "0 14px 30px rgba(11, 31, 58, 0.10)",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: PALETTE.lime,
              border: `2px solid ${PALETTE.navy}`,
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
              fontSize: compact ? 14 : 16,
              fontWeight: 800,
              textTransform: "uppercase",
              color: PALETTE.navy,
            }}
          >
            {clipping.outlet || "NOTÍCIA"}
          </span>
        </div>
        {clipping.date_label ? (
          <span
            style={{
              fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
              fontSize: 14,
              fontWeight: 700,
              color: PALETTE.textMuted,
            }}
          >
            {clipping.date_label}
          </span>
        ) : null}
      </div>

      <p
        style={{
          margin: 0,
          fontFamily: FONT_DISPLAY,
          fontSize: compact ? 22 : 26,
          fontWeight: 800,
          lineHeight: 1.25,
          color: PALETTE.navy,
        }}
      >
        {clipping.headline}
      </p>

      {clipping.highlight_phrase ? (
        <div
          style={{
            backgroundColor: PALETTE.limeSoft,
            borderLeft: `4px solid ${PALETTE.navy}`,
            borderRadius: 8,
            padding: "8px 12px",
            fontFamily: FONT_DISPLAY,
            fontSize: compact ? 17 : 19,
            fontWeight: 700,
            color: PALETTE.navy,
            lineHeight: 1.3,
          }}
        >
          “{clipping.highlight_phrase}”
        </div>
      ) : null}
    </div>
  );
};

export const SocialQuoteCard: React.FC<{
  quote?: SocialQuote | null;
  compact?: boolean;
}> = ({ quote, compact = false }) => {
  if (!quote || !quote.original_text) return null;
  const initials = (quote.author_name || "R")
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div
      style={{
        backgroundColor: PALETTE.white,
        border: `2px solid ${PALETTE.borderLight}`,
        borderRadius: 22,
        padding: compact ? "18px 20px" : "22px 26px",
        boxShadow: "0 16px 34px rgba(11, 31, 58, 0.10)",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {quote.avatar_url ? (
            <Img
              src={resolveMediaSrc(quote.avatar_url)}
              style={{
                width: compact ? 44 : 52,
                height: compact ? 44 : 52,
                borderRadius: "50%",
                objectFit: "cover",
                border: `2px solid ${PALETTE.navy}`,
              }}
            />
          ) : (
            <div
              style={{
                width: compact ? 44 : 52,
                height: compact ? 44 : 52,
                borderRadius: "50%",
                backgroundColor: PALETTE.navy,
                color: PALETTE.lime,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONT_DISPLAY,
                fontSize: 18,
                fontWeight: 800,
              }}
            >
              {initials}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontFamily: FONT_DISPLAY, fontSize: compact ? 19 : 21, fontWeight: 800, color: PALETTE.navy }}>
              {quote.author_name}
            </span>
            {quote.handle ? (
              <span style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 15, fontWeight: 600, color: PALETTE.textMuted }}>
                {quote.handle}
              </span>
            ) : null}
          </div>
        </div>

        <span
          style={{
            fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
            fontSize: 14,
            fontWeight: 800,
            backgroundColor: PALETTE.navy,
            color: PALETTE.lime,
            padding: "5px 12px",
            borderRadius: 999,
          }}
        >
          {quote.platform || "X"}
        </span>
      </div>

      <p
        style={{
          margin: 0,
          fontFamily: FONT_DISPLAY,
          fontSize: compact ? 20 : 23,
          fontWeight: 600,
          lineHeight: 1.32,
          color: PALETTE.slate,
        }}
      >
        “{quote.original_text}”
      </p>

      {quote.translated_text ? (
        <div
          style={{
            backgroundColor: PALETTE.navy,
            color: PALETTE.white,
            borderRadius: 14,
            padding: compact ? "12px 14px" : "14px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: PALETTE.lime,
            }}
          >
            TRADUÇÃO • RENDA SIMPLES
          </span>
          <span style={{ fontFamily: FONT_DISPLAY, fontSize: compact ? 19 : 21, fontWeight: 700, lineHeight: 1.32 }}>
            {quote.translated_text}
          </span>
        </div>
      ) : null}
    </div>
  );
};
