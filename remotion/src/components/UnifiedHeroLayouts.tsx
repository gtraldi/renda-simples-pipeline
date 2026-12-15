import React from "react";
import { Img } from "remotion";
import {
  BrandProfileLockup,
  BrandSeamDivider,
  BrandSignature,
} from "./BrandShell";
import {
  OverlayBadge,
  prefersContainFit,
  resolveMediaSrc,
  RichText,
} from "./DynamicVisuals";
import {
  ChartBarItem,
  FONT_DISPLAY,
  MediaImageItem,
  NewsClipping,
  normalizeVisualStyle,
  PALETTE,
  SignaturePosition,
  SocialQuote,
  UnifiedVisualStyle,
} from "../theme/tokens";

export interface UnifiedHeroProps {
  mode: "radar" | "carousel_cover";
  visualStyle?: UnifiedVisualStyle | string | null;
  signaturePosition?: SignaturePosition | string | null;
  kicker?: string | null;
  headline: string;
  bodyLines?: string[];
  heroNumber?: string | null;
  heroLabel?: string | null;
  swipeHint?: string | null;
  sourceNote?: string | null;
  mediaImages?: MediaImageItem[];
  comparisonItems?: ChartBarItem[];
  newsClipping?: NewsClipping | null;
  socialQuote?: SocialQuote | null;
}

function resolveSignaturePosition(
  style: UnifiedVisualStyle,
  requested?: SignaturePosition | string | null,
): "top_right" | "bottom_right" | "below_text" {
  const raw = String(requested || "auto").trim();
  if (raw === "top_right" || raw === "bottom_right" || raw === "below_text") {
    return raw;
  }
  return style === "editorial_grifado" ? "top_right" : "bottom_right";
}

function splitPrimaryAndOverlayMedia(mediaImages: MediaImageItem[] = []): {
  primaries: MediaImageItem[];
  overlays: MediaImageItem[];
} {
  const overlays: MediaImageItem[] = [];
  const primaries: MediaImageItem[] = [];
  for (const item of mediaImages) {
    if (!item?.url) continue;
    const isOverlay =
      item.fit_mode === "overlay_pill" ||
      item.fit_mode === "overlay_circle" ||
      item.fit_mode === "badge" ||
      (item.fit_mode !== "cover" && item.fit_mode !== "contain" && item.media_type === "logo");
    if (isOverlay && primaries.length > 0) {
      overlays.push(item);
    } else if (isOverlay && mediaImages.length > 1) {
      overlays.push(item);
    } else {
      primaries.push(item);
    }
  }
  if (primaries.length === 0 && overlays.length > 0) {
    primaries.push(overlays.shift()!);
  }
  return { primaries, overlays };
}

function mediaObjectPosition(item: MediaImageItem): string {
  const fx = typeof item.focal_x === "number" ? item.focal_x : 50;
  const fy =
    typeof item.focal_y === "number"
      ? item.focal_y
      : item.media_type === "portrait"
        ? 18
        : 50;
  return `${fx}% ${fy}%`;
}

function plainTextLength(text: string): number {
  return String(text || "").replace(/(==|\*\*|\*)/g, "").trim().length;
}

const PhotoGridFill: React.FC<{ items: MediaImageItem[] }> = ({ items }) => {
  if (items.length === 0) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          background:
            "radial-gradient(circle at 24% 20%, rgba(182, 242, 60, 0.12) 0%, rgba(11, 31, 58, 0.55) 45%, #070D17 100%)",
        }}
      />
    );
  }
  const visible = items.slice(0, 3);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        gridTemplateColumns: `repeat(${visible.length}, 1fr)`,
        gap: visible.length > 1 ? 3 : 0,
        backgroundColor: PALETTE.carbon,
      }}
    >
      {visible.map((item, idx) => {
        const zoom = typeof item.zoom === "number" && item.zoom > 1 ? item.zoom : 1;
        return (
          <div
            key={`${item.url}-${idx}`}
            style={{ width: "100%", height: "100%", overflow: "hidden", position: "relative" }}
          >
            <Img
              src={resolveMediaSrc(item.url)}
              style={{
                width: "100%",
                height: "100%",
                objectFit: prefersContainFit(item) ? "contain" : "cover",
                objectPosition: mediaObjectPosition(item),
                transform: zoom > 1 ? `scale(${zoom})` : undefined,
                transformOrigin: mediaObjectPosition(item),
                display: "block",
              }}
            />
          </div>
        );
      })}
    </div>
  );
};

export const GrifadoHeadline: React.FC<{
  text: string;
  fontSize?: number;
}> = ({ text, fontSize = 52 }) => {
  const tokens = String(text || "").split(/(==[^=]+==|\*\*[^*]+\*\*)/g);
  return (
    <h1
      style={{
        margin: 0,
        fontFamily: FONT_DISPLAY,
        fontSize,
        fontWeight: 800,
        lineHeight: 1.38,
        letterSpacing: "-0.02em",
        color: PALETTE.inkDark,
      }}
    >
      <span
        style={{
          backgroundColor: PALETTE.white,
          color: PALETTE.inkDark,
          padding: "5px 16px",
          borderRadius: 4,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
          boxShadow: "0 6px 24px rgba(7, 13, 23, 0.32)",
        }}
      >
        {tokens.map((part, idx) => {
          if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
            return (
              <span
                key={idx}
                style={{
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.inkDark,
                  padding: "2px 8px",
                  borderRadius: 4,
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
              <strong key={idx} style={{ fontWeight: 900 }}>
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </span>
    </h1>
  );
};

const ThreadVerticalChartCard: React.FC<{
  items: ChartBarItem[];
  title?: string | null;
  sourceNote?: string | null;
}> = ({ items, title, sourceNote }) => {
  const visible = items.slice(0, 8);
  const maxPos = Math.max(0, ...visible.map((i) => (i.value > 0 ? i.value : 0)));
  const maxNeg = Math.max(0, ...visible.map((i) => (i.value < 0 ? Math.abs(i.value) : 0)));
  const hasNegative = maxNeg > 0;
  const totalSpan = Math.max(1e-6, maxPos + maxNeg);
  const posRatio = hasNegative ? Math.min(0.82, Math.max(0.28, maxPos / totalSpan)) : 1;
  const negRatio = 1 - posRatio;

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        width: "100%",
        backgroundColor: "#0D1524",
        border: "1px solid rgba(255, 255, 255, 0.13)",
        borderRadius: 18,
        padding: "28px 32px 24px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 18,
      }}
    >
      {title ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 20,
            fontWeight: 600,
            color: "#CBD5E1",
          }}
        >
          {title}
        </div>
      ) : null}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            position: "relative",
          }}
        >
          {/* Positive zone */}
          <div
            style={{
              flex: posRatio,
              minHeight: 0,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 16,
              paddingTop: 28,
              borderBottom: "1px solid rgba(255,255,255,0.22)",
            }}
          >
            {visible.map((item, idx) => {
              const isPos = item.value >= 0;
              const pct =
                isPos && maxPos > 0
                  ? Math.max(10, Math.round((item.value / maxPos) * 100))
                  : 0;
              const barColor = item.accent ? PALETTE.lime : "#3B82F6";
              return (
                <div
                  key={`pos-${item.label}-${idx}`}
                  style={{
                    flex: 1,
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 8,
                  }}
                >
                  {isPos ? (
                    <>
                      <span
                        style={{
                          fontFamily: FONT_DISPLAY,
                          fontSize: 22,
                          fontWeight: 800,
                          color: item.accent ? PALETTE.lime : PALETTE.white,
                          lineHeight: 1,
                        }}
                      >
                        {item.display_value}
                      </span>
                      <div
                        style={{
                          width: "100%",
                          maxWidth: 72,
                          height: `${pct}%`,
                          minHeight: 12,
                          borderRadius: "10px 10px 4px 4px",
                          backgroundColor: barColor,
                        }}
                      />
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Negative zone (only when negative values exist) */}
          {hasNegative ? (
            <div
              style={{
                flex: negRatio,
                minHeight: 0,
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 16,
                paddingBottom: 24,
              }}
            >
              {visible.map((item, idx) => {
                const isNeg = item.value < 0;
                const pct =
                  isNeg && maxNeg > 0
                    ? Math.max(14, Math.round((Math.abs(item.value) / maxNeg) * 100))
                    : 0;
                return (
                  <div
                    key={`neg-${item.label}-${idx}`}
                    style={{
                      flex: 1,
                      height: "100%",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "flex-start",
                      gap: 8,
                    }}
                  >
                    {isNeg ? (
                      <>
                        <div
                          style={{
                            width: "100%",
                            maxWidth: 72,
                            height: `${pct}%`,
                            minHeight: 12,
                            borderRadius: "4px 4px 10px 10px",
                            backgroundColor: "#FB7185",
                          }}
                        />
                        <span
                          style={{
                            fontFamily: FONT_DISPLAY,
                            fontSize: 22,
                            fontWeight: 800,
                            color: "#FB7185",
                            lineHeight: 1,
                          }}
                        >
                          {item.display_value}
                        </span>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* X-axis labels */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          {visible.map((item, idx) => (
            <span
              key={`lbl-${item.label}-${idx}`}
              style={{
                flex: 1,
                fontFamily: FONT_DISPLAY,
                fontSize: 16,
                fontWeight: 600,
                color: "#94A3B8",
                textAlign: "center",
                lineHeight: 1.2,
              }}
            >
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {sourceNote ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 15,
            fontWeight: 500,
            color: "#64748B",
          }}
        >
          {sourceNote}
        </div>
      ) : null}
    </div>
  );
};

export const UnifiedHeroLayouts: React.FC<UnifiedHeroProps> = ({
  mode,
  visualStyle,
  signaturePosition = "auto",
  kicker,
  headline,
  bodyLines = [],
  heroNumber,
  heroLabel,
  swipeHint,
  sourceNote,
  mediaImages = [],
  comparisonItems = [],
  newsClipping,
  socialQuote,
}) => {
  const style = normalizeVisualStyle(visualStyle);
  const sigPos = resolveSignaturePosition(style, signaturePosition);
  const { primaries, overlays } = splitPrimaryAndOverlayMedia(mediaImages);
  const cleanBody = (bodyLines || []).map((l) => String(l || "").trim()).filter(Boolean);
  const cleanHint = (swipeHint || "").replace(/\s*(?:->|→)+\s*$/g, "").trim();
  const rawSource = String(sourceNote || "").trim();
  const cleanSourceNote = rawSource.replace(/\s*[•·\-]?\s*@rendasimplesbrasil\b/gi, "").replace(/\s{2,}/g, " ").trim();

  // -------------------------------------------------------------------------
  // 1. EDITORIAL FULLBLEED (Foto Cheia Limpa — Bloomberg Línea)
  // -------------------------------------------------------------------------
  if (style === "editorial_fullbleed") {
    const headlineLen = plainTextLength(headline);
    const headlineSize = headlineLen < 48 ? 62 : headlineLen <= 55 ? 58 : headlineLen <= 85 ? 52 : 46;
    const overlayOnLeft = sigPos === "top_right";

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          backgroundColor: PALETTE.carbon,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          fontFamily: FONT_DISPLAY,
        }}
      >
        <div style={{ position: "absolute", inset: 0 }}>
          <PhotoGridFill items={primaries} />
        </div>

        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(7,13,23,0.46) 0%, rgba(7,13,23,0.06) 24%, rgba(7,13,23,0.08) 44%, rgba(7,13,23,0.74) 68%, rgba(7,13,23,0.95) 86%, #070D17 100%)",
            pointerEvents: "none",
          }}
        />

        {overlays.length > 0 ? (
          <OverlayBadge
            item={overlays[0]}
            size={84}
            borderColor="rgba(255,255,255,0.28)"
            style={{
              position: "absolute",
              top: 52,
              ...(overlayOnLeft ? { left: 64 } : { right: 64 }),
              zIndex: 4,
            }}
          />
        ) : null}

        {sigPos === "top_right" ? (
          <div style={{ position: "absolute", top: 54, right: 64, zIndex: 4 }}>
            <BrandSignature darkSurface onPhoto height={28} align="right" />
          </div>
        ) : null}

        <div
          style={{
            position: "relative",
            zIndex: 3,
            padding: "0 64px 56px",
            display: "flex",
            flexDirection: "column",
            gap: 18,
          }}
        >
          {(heroNumber || kicker) ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {heroNumber ? (
                <span
                  style={{
                    backgroundColor: PALETTE.lime,
                    color: PALETTE.inkDark,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 16,
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    padding: "6px 14px",
                    borderRadius: 6,
                  }}
                >
                  {heroNumber}
                </span>
              ) : null}
              {kicker ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: PALETTE.lime,
                  }}
                >
                  {kicker}
                </span>
              ) : null}
            </div>
          ) : null}

          <h1
            style={{
              margin: 0,
              fontFamily: FONT_DISPLAY,
              fontSize: headlineSize,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: "-0.025em",
              color: PALETTE.white,
              textShadow: "0 4px 20px rgba(7, 13, 23, 0.55)",
              maxWidth: sigPos === "bottom_right" && cleanBody.length === 0 ? "82%" : "100%",
            }}
          >
            <RichText
              text={headline}
              strongColor={PALETTE.lime}
              highlightBg={PALETTE.lime}
              highlightColor={PALETTE.inkDark}
            />
          </h1>

          {cleanBody.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                borderLeft: `3px solid ${PALETTE.lime}`,
                paddingLeft: 18,
                maxWidth: sigPos === "bottom_right" ? "76%" : "96%",
              }}
            >
              {cleanBody.slice(0, 2).map((line, i) => (
                <p
                  key={i}
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 25,
                    fontWeight: 500,
                    lineHeight: 1.38,
                    color: "#E2E8F0",
                  }}
                >
                  <RichText text={line} strongColor={PALETTE.lime} />
                </p>
              ))}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 20,
              marginTop: 6,
            }}
          >
            {sigPos === "below_text" ? (
              <BrandSignature darkSurface onPhoto height={27} align="left" />
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                {mode === "carousel_cover" && cleanHint ? (
                  <span
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontSize: 18,
                      fontWeight: 700,
                      color: PALETTE.white,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span style={{ width: 18, height: 3, backgroundColor: PALETTE.lime }} />
                    <span>{cleanHint} →</span>
                  </span>
                ) : cleanSourceNote ? (
                  <span
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontSize: 15,
                      fontWeight: 500,
                      color: "rgba(226, 232, 240, 0.72)",
                    }}
                  >
                    {cleanSourceNote}
                  </span>
                ) : null}
              </div>
            )}

            {sigPos === "bottom_right" ? (
              <BrandSignature darkSurface onPhoto height={27} align="right" />
            ) : mode === "carousel_cover" && cleanHint && sigPos === "below_text" ? (
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 18,
                  fontWeight: 700,
                  color: PALETTE.lime,
                }}
              >
                {cleanHint} →
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. EDITORIAL GRIFADO (Foto Cheia Grifada — InfoMoney + Bloomberg Marca-Texto)
  // -------------------------------------------------------------------------
  if (style === "editorial_grifado") {
    const headlineLen = plainTextLength(headline);
    const headlineSize = headlineLen < 48 ? 56 : headlineLen <= 55 ? 54 : headlineLen <= 85 ? 48 : 44;
    const badgeLabel = heroNumber || kicker;

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          backgroundColor: PALETTE.carbon,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          fontFamily: FONT_DISPLAY,
        }}
      >
        <div style={{ position: "absolute", inset: 0 }}>
          <PhotoGridFill items={primaries} />
        </div>

        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(7,13,23,0.44) 0%, rgba(7,13,23,0.04) 24%, rgba(7,13,23,0.08) 48%, rgba(7,13,23,0.62) 74%, rgba(7,13,23,0.88) 100%)",
            pointerEvents: "none",
          }}
        />

        {overlays.length > 0 ? (
          <OverlayBadge
            item={overlays[0]}
            size={84}
            borderColor="rgba(255,255,255,0.28)"
            style={{
              position: "absolute",
              top: 52,
              left: 64,
              zIndex: 4,
            }}
          />
        ) : null}

        {sigPos === "top_right" ? (
          <div style={{ position: "absolute", top: 54, right: 64, zIndex: 4 }}>
            <BrandSignature darkSurface onPhoto height={28} align="right" />
          </div>
        ) : null}

        <div
          style={{
            position: "relative",
            zIndex: 3,
            padding: "0 64px 56px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {badgeLabel ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  alignSelf: "flex-start",
                  backgroundColor: PALETTE.carbon,
                  border: `1.5px solid ${PALETTE.lime}`,
                  color: PALETTE.lime,
                  fontFamily: FONT_DISPLAY,
                  fontSize: 15,
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  padding: "6px 14px",
                  borderRadius: 6,
                }}
              >
                {badgeLabel}
              </span>
            </div>
          ) : null}

          <div style={{ maxWidth: sigPos === "bottom_right" && cleanBody.length === 0 ? "88%" : "96%" }}>
            <GrifadoHeadline text={headline} fontSize={headlineSize} />
          </div>

          {cleanBody.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginTop: 4,
                maxWidth: sigPos === "bottom_right" ? "76%" : "94%",
              }}
            >
              {cleanBody.slice(0, 2).map((line, i) => (
                <p
                  key={i}
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 23,
                    fontWeight: 600,
                    lineHeight: 1.38,
                    color: PALETTE.white,
                    textShadow: "0 2px 12px rgba(7, 13, 23, 0.8)",
                  }}
                >
                  <RichText text={line} strongColor={PALETTE.lime} />
                </p>
              ))}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 20,
              marginTop: 4,
            }}
          >
            {sigPos === "below_text" ? (
              <BrandSignature darkSurface onPhoto height={27} align="left" />
            ) : (
              <div>
                {mode === "carousel_cover" && cleanHint ? (
                  <span
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontSize: 18,
                      fontWeight: 700,
                      color: PALETTE.white,
                      textShadow: "0 2px 10px rgba(7,13,23,0.8)",
                    }}
                  >
                    {cleanHint} →
                  </span>
                ) : null}
              </div>
            )}

            {sigPos === "bottom_right" ? (
              <BrandSignature darkSurface onPhoto height={27} align="right" />
            ) : mode === "carousel_cover" && cleanHint && sigPos === "below_text" ? (
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 18,
                  fontWeight: 700,
                  color: PALETTE.lime,
                }}
              >
                {cleanHint} →
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 3. EDITORIAL SPLIT (Foto 65% + Bloco Editorial Claro #F6F5F1)
  // -------------------------------------------------------------------------
  if (style === "editorial_split") {
    const hLen = plainTextLength(headline);
    const photoHeight = cleanBody.length === 0 && hLen < 75 ? "65%" : "58%";
    const headlineSize = hLen <= 55 ? 52 : hLen <= 85 ? 45 : 39;

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: PALETTE.paper,
          color: PALETTE.inkDark,
          display: "flex",
          flexDirection: "column",
          fontFamily: FONT_DISPLAY,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: photoHeight,
            flexShrink: 0,
            overflow: "hidden",
            backgroundColor: PALETTE.carbon,
          }}
        >
          <PhotoGridFill items={primaries} />
          {overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={84}
              borderColor="rgba(255,255,255,0.4)"
              style={{
                position: "absolute",
                bottom: 24,
                right: 36,
                zIndex: 4,
              }}
            />
          ) : null}
        </div>

        <div
          style={{
            flex: 1,
            backgroundColor: PALETTE.paper,
            padding: "28px 64px 36px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 14,
            borderTop: `4px solid ${PALETTE.lime}`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                {kicker ? (
                  <span
                    style={{
                      backgroundColor: PALETTE.navy,
                      color: PALETTE.white,
                      fontFamily: FONT_DISPLAY,
                      fontSize: 13.5,
                      fontWeight: 800,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      padding: "6px 14px",
                      borderRadius: 5,
                    }}
                  >
                    {kicker}
                  </span>
                ) : null}
                {heroNumber ? (
                  <span
                    style={{
                      backgroundColor: PALETTE.lime,
                      color: PALETTE.inkDark,
                      fontFamily: FONT_DISPLAY,
                      fontSize: 14,
                      fontWeight: 800,
                      padding: "5px 12px",
                      borderRadius: 5,
                    }}
                  >
                    {heroNumber}
                  </span>
                ) : null}
              </div>

              <BrandSignature darkSurface={false} height={24} align="right" />
            </div>

            <h1
              style={{
                margin: 0,
                fontFamily: FONT_DISPLAY,
                fontSize: headlineSize,
                fontWeight: 800,
                lineHeight: 1.1,
                letterSpacing: "-0.025em",
                color: PALETTE.inkDark,
              }}
            >
              <RichText
                text={headline}
                strongColor={PALETTE.navy}
                highlightBg={PALETTE.lime}
                highlightColor={PALETTE.inkDark}
              />
            </h1>

            {cleanBody.slice(0, 2).map((line, i) => (
              <p
                key={i}
                style={{
                  margin: 0,
                  fontFamily: FONT_DISPLAY,
                  fontSize: 22,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: "#334155",
                }}
              >
                <RichText text={line} strongColor={PALETTE.navy} />
              </p>
            ))}
          </div>

          {(cleanSourceNote || (mode === "carousel_cover" && cleanHint)) ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: 12,
                borderTop: `1px solid ${PALETTE.borderLight}`,
              }}
            >
              {cleanSourceNote ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: PALETTE.textMuted,
                  }}
                >
                  {cleanSourceNote}
                </span>
              ) : <span />}

              {mode === "carousel_cover" && cleanHint ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 17,
                    fontWeight: 800,
                    color: PALETTE.navy,
                  }}
                >
                  {cleanHint} →
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 4. EDITORIAL SPLIT DARK (Foto 60% + Bloco Carbono — Finclass Dark Split)
  // -------------------------------------------------------------------------
  if (style === "editorial_split_dark") {
    const hLen = plainTextLength(headline);
    const bodyShown = cleanBody.slice(0, 2);
    const bLen = plainTextLength(bodyShown.join(" "));
    const totalChars = hLen + bLen;
    const photoHeight = totalChars < 80 ? "62%" : totalChars <= 145 ? "54%" : "48%";
    const headlineSize =
      hLen <= 45
        ? bodyShown.length === 0
          ? 58
          : 52
        : hLen <= 80
          ? bodyShown.length === 0
            ? 50
            : 45
          : hLen <= 120
            ? 43
            : 38;
    const pillText = (cleanHint || "ENTENDA").toUpperCase();

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: PALETTE.carbon,
          color: PALETTE.white,
          display: "flex",
          flexDirection: "column",
          fontFamily: FONT_DISPLAY,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: photoHeight,
            flexShrink: 0,
            overflow: "hidden",
          }}
        >
          <PhotoGridFill items={primaries} />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(7,13,23,0.14) 0%, rgba(7,13,23,0.0) 45%, rgba(7,13,23,0.78) 82%, #070D17 100%)",
              pointerEvents: "none",
            }}
          />
          {overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={84}
              borderColor="rgba(255,255,255,0.28)"
              style={{
                position: "absolute",
                bottom: 34,
                right: 48,
                zIndex: 4,
              }}
            />
          ) : null}
        </div>

        <div style={{ marginTop: -23, position: "relative", zIndex: 5 }}>
          <BrandSeamDivider />
        </div>

        <div
          style={{
            flex: 1,
            padding: "16px 56px 38px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            textAlign: "center",
            gap: 14,
          }}
        >
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 14,
              width: "100%",
            }}
          >
            {kicker && totalChars < 145 ? (
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 14,
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: PALETTE.lime,
                }}
              >
                {kicker}
              </span>
            ) : null}

            <h1
              style={{
                margin: 0,
                fontFamily: FONT_DISPLAY,
                fontSize: headlineSize,
                fontWeight: 800,
                lineHeight: 1.15,
                letterSpacing: "-0.015em",
                textTransform: "uppercase",
                color: PALETTE.white,
                textAlign: "center",
                maxWidth: "95%",
              }}
            >
              <RichText
                text={headline}
                strongColor={PALETTE.lime}
                highlightBg={PALETTE.lime}
                highlightColor={PALETTE.inkDark}
              />
            </h1>

            {bodyShown.map((line, i) => (
              <p
                key={i}
                style={{
                  margin: 0,
                  fontFamily: FONT_DISPLAY,
                  fontSize: 24,
                  fontWeight: 500,
                  lineHeight: 1.36,
                  color: "#CBD5E1",
                  maxWidth: "92%",
                }}
              >
                <RichText text={line} strongColor={PALETTE.lime} />
              </p>
            ))}
          </div>

          {mode === "carousel_cover" ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.inkDark,
                  fontFamily: FONT_DISPLAY,
                  fontSize: 18,
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  padding: "10px 34px",
                  borderRadius: 999,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {pillText}
              </div>
              {cleanSourceNote ? (
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: "rgba(255,255,255,0.62)",
                  }}
                >
                  {cleanSourceNote}
                </span>
              ) : null}
            </div>
          ) : (
            <BrandSignature darkSurface height={27} align="center" />
          )}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 5. SOCIAL THREAD (Post Social / Thread — Finclass X/Threads Dark)
  // -------------------------------------------------------------------------
  const hasChart = comparisonItems && comparisonItems.length > 0;
  const hasMedia = primaries.length > 0;
  const hasVisualCard = hasChart || hasMedia || Boolean(newsClipping || socialQuote);
  const socialHeadlineSize = !hasVisualCard ? 42 : headline.length > 90 ? 34 : 38;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: PALETTE.carbon,
        color: PALETTE.white,
        padding: "56px 64px 48px",
        display: "flex",
        flexDirection: "column",
        gap: 26,
        fontFamily: FONT_DISPLAY,
        overflow: "hidden",
      }}
    >
      <BrandProfileLockup darkSurface size="lg" />

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h1
          style={{
            margin: 0,
            fontFamily: FONT_DISPLAY,
            fontSize: socialHeadlineSize,
            fontWeight: 700,
            lineHeight: 1.24,
            letterSpacing: "-0.015em",
            color: PALETTE.white,
          }}
        >
          <RichText
            text={headline}
            strongColor={PALETTE.lime}
            highlightBg={PALETTE.lime}
            highlightColor={PALETTE.inkDark}
          />
        </h1>

        {cleanBody.map((line, idx) => (
          <p
            key={idx}
            style={{
              margin: 0,
              fontFamily: FONT_DISPLAY,
              fontSize: 28,
              fontWeight: 400,
              lineHeight: 1.4,
              color: "#E2E8F0",
            }}
          >
            <RichText
              text={line}
              strongColor={PALETTE.lime}
              highlightBg={PALETTE.lime}
              highlightColor={PALETTE.inkDark}
            />
          </p>
        ))}
      </div>

      {hasChart ? (
        <ThreadVerticalChartCard
          items={comparisonItems}
          title={heroLabel || kicker}
          sourceNote={sourceNote}
        />
      ) : hasMedia ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            borderRadius: 18,
            overflow: "hidden",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            backgroundColor: prefersContainFit(primaries[0]) ? "#0D1524" : PALETTE.carbon,
            position: "relative",
          }}
        >
          <PhotoGridFill items={primaries} />
          {overlays.length > 0 ? (
            <OverlayBadge
              item={overlays[0]}
              size={72}
              borderColor="rgba(255,255,255,0.28)"
              style={{ position: "absolute", top: 20, right: 20, zIndex: 4 }}
            />
          ) : null}
        </div>
      ) : (newsClipping || socialQuote) ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            borderRadius: 18,
            border: "1px solid rgba(255, 255, 255, 0.14)",
            backgroundColor: "#0D1524",
            padding: "32px 36px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 14,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: PALETTE.lime,
            }}
          >
            {newsClipping ? newsClipping.outlet : socialQuote?.author_name}
          </span>
          <p
            style={{
              margin: 0,
              fontFamily: FONT_DISPLAY,
              fontSize: 28,
              fontWeight: 600,
              lineHeight: 1.38,
              color: PALETTE.white,
            }}
          >
            “{newsClipping ? newsClipping.headline : socialQuote?.translated_text || socialQuote?.original_text}”
          </p>
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            borderRadius: 18,
            border: "1px solid rgba(255, 255, 255, 0.14)",
            borderLeft: `4px solid ${PALETTE.lime}`,
            backgroundColor: "#0D1524",
            padding: "32px 36px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 18,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 15,
              fontWeight: 800,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: PALETTE.lime,
            }}
          >
            {kicker || "LEITURA ESTRUTURAL"}
          </span>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {heroNumber ? (
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 52,
                  fontWeight: 800,
                  lineHeight: 1.05,
                  color: PALETTE.lime,
                }}
              >
                {heroNumber}
              </span>
            ) : null}
            <p
              style={{
                margin: 0,
                fontFamily: FONT_DISPLAY,
                fontSize: 28,
                fontWeight: 600,
                lineHeight: 1.38,
                color: PALETTE.white,
              }}
            >
              <RichText
                text={heroLabel || cleanBody[0] || headline}
                strongColor={PALETTE.lime}
                highlightBg={PALETTE.lime}
                highlightColor={PALETTE.inkDark}
              />
            </p>
          </div>

          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 15,
              fontWeight: 500,
              color: "#64748B",
            }}
          >
            {cleanSourceNote || "Análise factual • Dados públicos"}
          </span>
        </div>
      )}

      {mode === "carousel_cover" && cleanHint ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            paddingTop: 4,
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 18,
              fontWeight: 700,
              color: PALETTE.lime,
            }}
          >
            {cleanHint} →
          </span>
        </div>
      ) : null}
    </div>
  );
};
