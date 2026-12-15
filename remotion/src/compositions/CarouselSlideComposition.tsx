import React from "react";
import { Img, staticFile } from "remotion";
import {
  EditorialFooter,
  EditorialHeader,
  PaperBackdrop,
  ThreadProfileHeader,
} from "../components/BrandShell";
import {
  DynamicSlideMedia,
  MediaImageStrip,
  NewsClippingCard,
  normalizeMediaLayout,
  prefersContainFit,
  resolveMediaSrc,
  RichText,
  SocialQuoteCard,
} from "../components/DynamicVisuals";
import { UnifiedHeroLayouts } from "../components/UnifiedHeroLayouts";
import {
  CarouselSlideCompProps,
  FONT_DISPLAY,
  isDarkVisualStyle,
  normalizeVisualStyle,
  PALETTE,
} from "../theme/tokens";

const SerratedEdge: React.FC<{ flip?: boolean }> = ({ flip = false }) => {
  const teeth = Array.from({ length: 24 });
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: 12,
        overflow: "hidden",
        transform: flip ? "rotate(180deg)" : undefined,
      }}
    >
      {teeth.map((_, idx) => (
        <div
          key={idx}
          style={{
            flex: 1,
            height: 0,
            borderLeft: "18px solid transparent",
            borderRight: "18px solid transparent",
            borderBottom: `12px solid ${PALETTE.white}`,
          }}
        />
      ))}
    </div>
  );
};

const InfoNoteCallout: React.FC<{
  text?: string | null;
  darkSurface?: boolean;
}> = ({ text, darkSurface = false }) => {
  if (!text) return null;
  return (
    <div
      style={{
        backgroundColor: darkSurface ? "rgba(255,255,255,0.05)" : "#ECEAE2",
        border: `1px solid ${darkSurface ? "rgba(255,255,255,0.12)" : PALETTE.borderLight}`,
        borderLeft: `4px solid ${darkSurface ? PALETTE.lime : PALETTE.navy}`,
        borderRadius: 8,
        padding: "14px 20px",
        fontFamily: FONT_DISPLAY,
        fontSize: 19,
        fontWeight: 500,
        lineHeight: 1.4,
        color: darkSurface ? "#E2E8F0" : PALETTE.navy,
      }}
    >
      {text}
    </div>
  );
};

export const CarouselSlideComposition: React.FC<CarouselSlideCompProps> = ({
  slide,
  totalSlides,
  topic,
  visualStyle = "editorial_fullbleed",
  signaturePosition = "auto",
  footerTag,
}) => {
  const style = normalizeVisualStyle(visualStyle);
  const pageLabel = `${String(slide.index).padStart(2, "0")} / ${String(totalSlides).padStart(2, "0")}`;
  const isClosing = slide.archetype === "closing_cta";
  const hasSteps = Boolean(slide.steps && slide.steps.length > 0);
  const hasImages = Boolean(slide.media_images && slide.media_images.length > 0);
  const isDarkTheme = isDarkVisualStyle(style);
  const isThread = style === "social_thread";
  const cardRadius = isThread ? 18 : style === "editorial_grifado" ? 8 : style === "editorial_split" ? 10 : 12;
  const primaryTextColor = isDarkTheme ? PALETTE.white : PALETTE.navy;
  const secondaryTextColor = isDarkTheme ? "#CBD5E1" : PALETTE.slate;
  const mutedTextColor = isDarkTheme ? "#94A3B8" : PALETTE.textMuted;
  const cardSurface = isDarkTheme ? PALETTE.inkCard : PALETTE.white;
  const cardBorder = isDarkTheme ? "rgba(255,255,255,0.14)" : PALETTE.borderLight;
  const highlightBg = PALETTE.lime;
  const resolvedLayout = normalizeMediaLayout(slide.media_layout);
  const isSplitCardText = hasImages && resolvedLayout === "split_card_text";
  const bodyWordCount = (slide.body_text || "").trim().split(/\s+/).filter(Boolean).length;

  const isBcbTopic = /\b(bcb|banco central|selic|cdi|ipca|poupan[çc]a|copom|fgc|lci|lca|cdb|tesouro)\b/i.test(
    `${topic || ""} ${footerTag || ""}`,
  );
  const resolvedFooterTag =
    footerTag || (isBcbTopic ? "DADOS OFICIAIS BCB • EDUCAÇÃO" : "MERCADO & EDUCAÇÃO");

  const handlesOwnMedia =
    slide.archetype === "cover_hook" ||
    slide.archetype === "editorial_statement" ||
    slide.archetype === "media_focus" ||
    slide.archetype === "quote_highlight" ||
    slide.archetype === "closing_cta" ||
    (slide.archetype === "step_by_step" && resolvedLayout === "timeline_row");
  const hasDynamicFooterMedia =
    !handlesOwnMedia &&
    Boolean(hasImages || slide.news_clipping || slide.social_quote);

  if (slide.archetype === "cover_hook") {
    return (
      <UnifiedHeroLayouts
        mode="carousel_cover"
        visualStyle={style}
        signaturePosition={signaturePosition}
        kicker={slide.kicker}
        headline={slide.headline}
        bodyLines={slide.body_text ? [slide.body_text] : []}
        heroNumber={slide.highlight_metric}
        heroLabel={slide.highlight_label}
        swipeHint={slide.swipe_hook}
        sourceNote={slide.source_note}
        mediaImages={slide.media_images}
        comparisonItems={slide.chart_items}
        newsClipping={slide.news_clipping}
        socialQuote={slide.social_quote}
      />
    );
  }

  return (
    <PaperBackdrop variant={visualStyle}>
      <div
        style={{
          position: "relative",
          zIndex: 2,
          width: "100%",
          height: "100%",
          padding: isThread ? "64px 72px" : 76,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        {isThread ? (
          <ThreadProfileHeader pageLabel={pageLabel} darkSurface={isDarkTheme} />
        ) : (
          <EditorialHeader
            badgeLabel={slide.kicker}
            pageLabel={pageLabel}
            darkSurface={isDarkTheme}
          />
        )}

        {/* BODY BY ARCHETYPE */}
        {(slide.archetype === "editorial_statement" || slide.archetype === "media_focus") && (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 24,
              paddingTop: 6,
              paddingBottom: 6,
            }}
          >
            {!isSplitCardText ? (
              <>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 24 }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
                    <h2
                      style={{
                        margin: 0,
                        fontSize: hasImages ? (bodyWordCount > 32 ? 38 : 42) : 46,
                        fontWeight: 800,
                        lineHeight: 1.12,
                        letterSpacing: "-0.025em",
                        fontFamily: FONT_DISPLAY,
                        color: primaryTextColor,
                      }}
                    >
                      <RichText
                        text={slide.headline}
                        strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                        highlightBg={highlightBg}
                        highlightColor={PALETTE.inkDark}
                        italicColor={isDarkTheme ? "#E2F8A8" : undefined}
                      />
                    </h2>
                    <p
                      style={{
                        margin: 0,
                        fontSize: hasImages ? (bodyWordCount > 28 ? 22 : 25) : (bodyWordCount > 28 ? 25 : 29),
                        fontWeight: 500,
                        lineHeight: 1.44,
                        color: secondaryTextColor,
                        whiteSpace: "pre-line",
                      }}
                    >
                      <RichText
                        text={slide.body_text}
                        strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                      />
                    </p>
                  </div>
                </div>

                {slide.highlight_metric ? (
                  <div
                    style={{
                      alignSelf: "flex-start",
                      backgroundColor: isDarkTheme ? "rgba(255,255,255,0.06)" : PALETTE.navy,
                      border: isDarkTheme ? `1px solid ${highlightBg}` : "none",
                      color: PALETTE.white,
                      borderRadius: 8,
                      padding: "10px 18px",
                      display: "flex",
                      alignItems: "baseline",
                      gap: 12,
                    }}
                  >
                    <span style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 30, fontWeight: 800, color: highlightBg }}>
                      {slide.highlight_metric}
                    </span>
                    {slide.highlight_label ? (
                      <span style={{ fontSize: 18, fontWeight: 600 }}>{slide.highlight_label}</span>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}

            <DynamicSlideMedia
              slide={slide}
              visualStyle={visualStyle}
              darkSurface={isDarkTheme}
            />

            <NewsClippingCard clipping={slide.news_clipping} compact />
            <SocialQuoteCard quote={slide.social_quote} compact />
            {!isSplitCardText ? <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} /> : null}
          </div>
        )}

        {slide.archetype === "quote_highlight" && (() => {
          const splitQuote =
            (resolvedLayout === "split_card_text" || slide.media_layout === "split_photo_and_quote") &&
            hasImages;
          if (splitQuote) {
            return (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 }}>
                <DynamicSlideMedia slide={slide} visualStyle={visualStyle} darkSurface={isDarkTheme} />
                <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
              </div>
            );
          }

          const quoteBg = PALETTE.inkCard;
          const portraitImg = (slide.media_images || []).find((i) => !prefersContainFit(i)) || (slide.media_images || [])[0];
          const quoteFontSize = bodyWordCount > 32 ? 29 : 34;
          return (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 }}>
              <div
                style={{
                  backgroundColor: quoteBg,
                  color: PALETTE.white,
                  borderRadius: 14,
                  border: "1px solid rgba(255,255,255,0.14)",
                  borderTop: `4px solid ${PALETTE.lime}`,
                  padding: "40px 42px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 22,
                  boxShadow: "0 18px 36px rgba(7, 13, 23, 0.2)",
                }}
              >
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 82, fontWeight: 800, lineHeight: 0.6, color: PALETTE.lime }}>“</span>
                <p
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: quoteFontSize,
                    fontWeight: 600,
                    lineHeight: 1.36,
                    color: PALETTE.white,
                  }}
                >
                  <RichText text={slide.body_text} strongColor={PALETTE.lime} italicColor="#E2F8A8" />
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 16, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.14)" }}>
                  {portraitImg ? (
                    <div
                      style={{
                        width: 68,
                        height: 68,
                        borderRadius: "50%",
                        overflow: "hidden",
                        border: `2px solid ${PALETTE.lime}`,
                        flexShrink: 0,
                      }}
                    >
                      <Img
                        src={resolveMediaSrc(portraitImg.url)}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          objectPosition: `${portraitImg.focal_x ?? 50}% ${portraitImg.focal_y ?? 20}%`,
                        }}
                      />
                    </div>
                  ) : null}
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 22, fontWeight: 800, color: PALETTE.white }}>
                      <RichText text={slide.highlight_metric || slide.headline} strongColor={PALETTE.lime} />
                    </span>
                    {slide.highlight_label ? (
                      <span style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 15, fontWeight: 600, color: "#94A3B8" }}>
                        {slide.highlight_label}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
              <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
            </div>
          );
        })()}

        {slide.archetype === "context_alert" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 }}>
            <h2 style={{ margin: 0, fontSize: hasSteps ? 44 : 50, fontWeight: 800, lineHeight: 1.16, letterSpacing: "-0.02em", color: primaryTextColor }}>
              <RichText
                text={slide.headline}
                strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                highlightBg={highlightBg}
                highlightColor={PALETTE.inkDark}
              />
            </h2>

            <div
              style={{
                backgroundColor: cardSurface,
                border: `2px solid ${cardBorder}`,
                borderRadius: cardRadius,
                padding: hasSteps ? "24px 28px" : 34,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 24,
                boxShadow: "0 18px 36px rgba(11, 31, 58, 0.07)",
              }}
            >
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12 }}>
                {slide.highlight_metric ? (
                  <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                    <span
                      style={{
                        fontFamily: FONT_DISPLAY,
                        fontVariantNumeric: "tabular-nums",
                        fontSize: hasSteps ? 52 : 64,
                        fontWeight: 800,
                        color: isDarkTheme ? "#FB7185" : PALETTE.danger,
                        lineHeight: 1,
                      }}
                    >
                      {slide.highlight_metric}
                    </span>
                    {slide.highlight_label ? (
                      <span
                        style={{
                          fontFamily: FONT_DISPLAY,
                          fontSize: 18,
                          fontWeight: 700,
                          color: mutedTextColor,
                        }}
                      >
                        {slide.highlight_label}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                <p style={{ margin: 0, fontSize: hasSteps ? 24 : 28, fontWeight: 500, lineHeight: 1.38, color: primaryTextColor }}>
                  <RichText text={slide.body_text} strongColor={isDarkTheme ? highlightBg : PALETTE.navy} />
                </p>
              </div>
            </div>

            {hasSteps ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(slide.steps || []).map((st, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: cardSurface,
                      border: `1.5px solid ${cardBorder}`,
                      borderRadius: 18,
                      padding: "15px 20px",
                      display: "flex",
                      alignItems: "center",
                      gap: 16,
                      boxShadow: "0 8px 18px rgba(11, 31, 58, 0.04)",
                    }}
                  >
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 12,
                        backgroundColor: idx === (slide.steps?.length || 1) - 1 ? highlightBg : isDarkTheme ? "#1E293B" : PALETTE.navy,
                        color: idx === (slide.steps?.length || 1) - 1 ? PALETTE.inkDark : PALETTE.white,
                        border: isDarkTheme && idx !== (slide.steps?.length || 1) - 1 ? "1px solid rgba(255,255,255,0.2)" : undefined,
                        fontFamily: FONT_DISPLAY,
                        fontVariantNumeric: "tabular-nums",
                        fontSize: 21,
                        fontWeight: 800,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {st.number}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span
                        style={{
                          fontFamily: FONT_DISPLAY,
                          fontSize: 17,
                          fontWeight: 800,
                          color: isDarkTheme ? highlightBg : PALETTE.slate,
                          textTransform: "uppercase",
                          letterSpacing: "0.02em",
                        }}
                      >
                        {st.title}
                      </span>
                      <span style={{ fontSize: 21, fontWeight: 600, color: primaryTextColor, lineHeight: 1.3 }}>
                        {st.detail}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
          </div>
        )}

        {slide.archetype === "data_comparison" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20 }}>
              <div style={{ flex: 1 }}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 42,
                    fontWeight: 800,
                    lineHeight: 1.14,
                    letterSpacing: "-0.025em",
                    color: primaryTextColor,
                  }}
                >
                  <RichText
                    text={slide.headline}
                    strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                    highlightBg={highlightBg}
                    highlightColor={PALETTE.inkDark}
                    italicColor={isDarkTheme ? "#E2F8A8" : undefined}
                  />
                </h2>
                <p style={{ margin: "10px 0 0", fontSize: 23, fontWeight: 500, lineHeight: 1.4, color: secondaryTextColor }}>
                  <RichText text={slide.body_text} strongColor={isDarkTheme ? highlightBg : PALETTE.navy} />
                </p>
              </div>
            </div>

            {(() => {
              const items = slide.chart_items || [];
              const hasNumericData =
                items.length > 0 && items.every((item) => /\d/.test(String(item.display_value || "")));

              if (!hasNumericData) {
                return (
                  <div
                    style={{
                      backgroundColor: cardSurface,
                      border: `1px solid ${cardBorder}`,
                      borderTop: `3px solid ${highlightBg}`,
                      borderRadius: 12,
                      padding: "8px 28px",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    {items.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 18,
                          padding: "20px 0",
                          borderBottom: idx < items.length - 1 ? `1px solid ${cardBorder}` : "none",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 16, flex: 1, minWidth: 0 }}>
                          <span
                            style={{
                              fontFamily: FONT_DISPLAY,
                              fontVariantNumeric: "tabular-nums",
                              fontSize: 15,
                              fontWeight: 800,
                              padding: "5px 10px",
                              borderRadius: 4,
                              backgroundColor: item.accent
                                ? highlightBg
                                : isDarkTheme
                                  ? "rgba(255,255,255,0.08)"
                                  : "#ECEAE2",
                              color: item.accent ? PALETTE.inkDark : secondaryTextColor,
                              flexShrink: 0,
                            }}
                          >
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span
                            style={{
                              fontFamily: FONT_DISPLAY,
                              fontSize: 23,
                              fontWeight: 700,
                              lineHeight: 1.28,
                              color: primaryTextColor,
                            }}
                          >
                            {item.label}
                          </span>
                        </div>

                        <span
                          style={{
                            fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                            fontSize: 16,
                            fontWeight: 800,
                            letterSpacing: "0.04em",
                            textTransform: "uppercase",
                            padding: "7px 14px",
                            borderRadius: 6,
                            flexShrink: 0,
                            backgroundColor: item.accent
                              ? highlightBg
                              : isDarkTheme
                                ? "rgba(255,255,255,0.07)"
                                : "#F1F5F9",
                            border: item.accent ? "none" : `1px solid ${cardBorder}`,
                            color: item.accent ? PALETTE.inkDark : secondaryTextColor,
                          }}
                        >
                          {item.display_value}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              }

              const maxVal = Math.max(...items.map((i) => i.value), 1);
              return (
                <div
                  style={{
                    backgroundColor: cardSurface,
                    border: `1px solid ${cardBorder}`,
                    borderTop: `3px solid ${isDarkTheme ? highlightBg : PALETTE.navy}`,
                    borderRadius: 12,
                    padding: "26px 28px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 20,
                  }}
                >
                  {items.map((item, idx) => {
                    const pct = Math.max(12, (item.value / maxVal) * 100);
                    return (
                      <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                          <span style={{ fontSize: 22, fontWeight: 700, color: primaryTextColor }}>{item.label}</span>
                          <span
                            style={{
                              fontFamily: FONT_DISPLAY,
                              fontVariantNumeric: "tabular-nums",
                              fontSize: 25,
                              fontWeight: 800,
                              color: item.accent ? (isDarkTheme ? PALETTE.inkDark : PALETTE.navy) : secondaryTextColor,
                              backgroundColor: item.accent ? highlightBg : "transparent",
                              padding: item.accent ? "3px 10px" : 0,
                              borderRadius: 4,
                            }}
                          >
                            {item.display_value}
                          </span>
                        </div>
                        <div
                          style={{
                            width: "100%",
                            height: 18,
                            backgroundColor: isDarkTheme ? "rgba(255,255,255,0.08)" : "#ECEAE2",
                            borderRadius: 4,
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              backgroundColor: item.accent ? highlightBg : isDarkTheme ? "#475569" : "#94A3B8",
                              borderRadius: 4,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
          </div>
        )}

        {slide.archetype === "receipt_breakdown" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
              <div style={{ flex: 1 }}>
                <h2 style={{ margin: 0, fontSize: 42, fontWeight: 800, lineHeight: 1.16, color: primaryTextColor }}>
                  <RichText
                    text={slide.headline}
                    strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                    highlightBg={highlightBg}
                    highlightColor={PALETTE.inkDark}
                  />
                </h2>
                <p style={{ margin: "10px 0 0", fontSize: 23, fontWeight: 500, color: secondaryTextColor }}>
                  <RichText text={slide.body_text} strongColor={isDarkTheme ? highlightBg : PALETTE.navy} />
                </p>
              </div>
            </div>

            <div style={{ filter: "drop-shadow(0 16px 32px rgba(11, 31, 58, 0.1))" }}>
              <SerratedEdge />
              <div
                style={{
                  backgroundColor: PALETTE.white,
                  padding: "24px 32px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                <div
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 17,
                    fontWeight: 800,
                    letterSpacing: "0.03em",
                    color: PALETTE.textMuted,
                    borderBottom: `2px dashed ${PALETTE.borderLight}`,
                    paddingBottom: 12,
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>DEMONSTRATIVO LÍQUIDO</span>
                  <span>{isBcbTopic ? "DADOS OFICIAIS BCB" : "RESUMO ESTRUTURADO"}</span>
                </div>

                {(slide.receipt_rows || []).map((row, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: row.is_total ? "16px 18px" : "6px 0",
                      backgroundColor: row.is_total ? PALETTE.lime : "transparent",
                      borderRadius: row.is_total ? 14 : 0,
                      borderTop: row.is_total ? `2px solid ${PALETTE.navy}` : undefined,
                    }}
                  >
                    <span
                      style={{
                        fontSize: row.is_total ? 25 : 23,
                        fontWeight: row.is_total ? 800 : 600,
                        color: row.is_deduction ? PALETTE.danger : PALETTE.navy,
                      }}
                    >
                      {row.label}
                    </span>
                    <span
                      style={{
                        fontFamily: FONT_DISPLAY,
                        fontVariantNumeric: "tabular-nums",
                        fontSize: row.is_total ? 28 : 24,
                        fontWeight: 800,
                        color: row.is_deduction ? PALETTE.danger : PALETTE.navy,
                      }}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
              <SerratedEdge flip />
            </div>

            <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
          </div>
        )}

        {slide.archetype === "myth_vs_truth" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
              <div style={{ flex: 1 }}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 42,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    letterSpacing: "-0.025em",
                    color: primaryTextColor,
                  }}
                >
                  <RichText
                    text={slide.headline}
                    strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                    highlightBg={highlightBg}
                    highlightColor={PALETTE.inkDark}
                    italicColor={isDarkTheme ? "#E2F8A8" : undefined}
                  />
                </h2>
                <p style={{ margin: "8px 0 0", fontSize: bodyWordCount > 32 ? 19.5 : 22, fontWeight: 500, lineHeight: 1.38, color: secondaryTextColor }}>
                  <RichText text={slide.body_text} strongColor={isDarkTheme ? highlightBg : PALETTE.navy} />
                </p>
              </div>
            </div>

            <div
              style={{
                backgroundColor: isDarkTheme ? "rgba(225, 29, 72, 0.12)" : PALETTE.dangerSoft,
                border: `1px solid ${isDarkTheme ? "rgba(251, 113, 133, 0.36)" : "#FECDD3"}`,
                borderLeft: `4px solid ${PALETTE.danger}`,
                borderRadius: 10,
                padding: "20px 24px",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <span
                style={{
                  fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                  fontSize: 14,
                  fontWeight: 800,
                  letterSpacing: "0.05em",
                  color: isDarkTheme ? "#FDA4AF" : PALETTE.danger,
                }}
              >
                ✕ PERCEPÇÃO COMUM
              </span>
              <p style={{ margin: 0, fontSize: 24, fontWeight: 600, color: primaryTextColor, lineHeight: 1.35 }}>
                {slide.myth_text || slide.body_text}
              </p>
            </div>

            <div
              style={{
                backgroundColor: isDarkTheme ? PALETTE.inkCard : PALETTE.white,
                border: `1px solid ${isDarkTheme ? "rgba(182, 242, 60, 0.45)" : PALETTE.navy}`,
                borderLeft: `4px solid ${PALETTE.lime}`,
                borderRadius: 10,
                padding: "22px 24px",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <span
                style={{
                  alignSelf: "flex-start",
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.inkDark,
                  fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                  fontSize: 14,
                  fontWeight: 800,
                  letterSpacing: "0.05em",
                  padding: "4px 10px",
                  borderRadius: 4,
                }}
              >
                ✓ EFEITO REAL NOS DADOS
              </span>
              <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: primaryTextColor, lineHeight: 1.35 }}>
                {slide.truth_text || slide.body_text}
              </p>
            </div>

            <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
          </div>
        )}

        {slide.archetype === "step_by_step" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
              <div style={{ flex: 1 }}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 42,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    letterSpacing: "-0.025em",
                    color: primaryTextColor,
                  }}
                >
                  <RichText
                    text={slide.headline}
                    strongColor={isDarkTheme ? highlightBg : PALETTE.navy}
                    highlightBg={highlightBg}
                    highlightColor={PALETTE.inkDark}
                    italicColor={isDarkTheme ? "#E2F8A8" : undefined}
                  />
                </h2>
                <p style={{ margin: "8px 0 0", fontSize: 23, fontWeight: 500, color: mutedTextColor }}>
                  <RichText text={slide.body_text} strongColor={isDarkTheme ? highlightBg : PALETTE.navy} />
                </p>
              </div>
            </div>

            {resolvedLayout === "timeline_row" ? (
              <DynamicSlideMedia slide={slide} visualStyle={visualStyle} darkSurface={isDarkTheme} />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(slide.steps || []).map((st, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: cardSurface,
                      border: `1px solid ${
                        idx === (slide.steps?.length || 1) - 1
                          ? isDarkTheme
                            ? highlightBg
                            : PALETTE.navy
                          : cardBorder
                      }`,
                      borderRadius: 10,
                      padding: "18px 20px",
                      display: "flex",
                      alignItems: "center",
                      gap: 18,
                    }}
                  >
                    <div
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 8,
                        backgroundColor: idx === (slide.steps?.length || 1) - 1 ? highlightBg : PALETTE.navy,
                        color: idx === (slide.steps?.length || 1) - 1 ? PALETTE.inkDark : PALETTE.white,
                        fontFamily: FONT_DISPLAY,
                        fontVariantNumeric: "tabular-nums",
                        fontSize: 22,
                        fontWeight: 800,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {st.number}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <span
                        style={{
                          fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums",
                          fontSize: 16,
                          fontWeight: 800,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase",
                          color: isDarkTheme ? highlightBg : PALETTE.slate,
                        }}
                      >
                        {st.title}
                      </span>
                      <span style={{ fontSize: 22, fontWeight: 600, color: primaryTextColor, lineHeight: 1.32 }}>
                        {st.detail}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />
          </div>
        )}

        {isClosing && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 }}>
            <div
              style={{
                backgroundColor: isDarkTheme ? PALETTE.inkCard : PALETTE.navy,
                border: isDarkTheme ? "1px solid rgba(255,255,255,0.16)" : "none",
                borderTop: `4px solid ${PALETTE.lime}`,
                color: PALETTE.white,
                borderRadius: 14,
                padding: 36,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 24,
              }}
            >
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
                <Img
                  src={staticFile("brand/06-renda-simples-dark-theme-transparente.png")}
                  style={{ height: 34, width: "auto", alignSelf: "flex-start", objectFit: "contain" }}
                />
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONT_DISPLAY,
                    fontSize: 42,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    letterSpacing: "-0.025em",
                    color: PALETTE.white,
                  }}
                >
                  <RichText
                    text={slide.headline}
                    strongColor={highlightBg}
                    highlightBg={highlightBg}
                    highlightColor={PALETTE.inkDark}
                    italicColor="#E2F8A8"
                  />
                </h2>
                <p style={{ margin: 0, fontSize: 24, fontWeight: 500, lineHeight: 1.4, color: "#CBD5E1" }}>
                  <RichText text={slide.body_text} strongColor={highlightBg} />
                </p>
                {slide.highlight_metric ? (
                  <div
                    style={{
                      alignSelf: "flex-start",
                      backgroundColor: highlightBg,
                      color: PALETTE.inkDark,
                      padding: "8px 16px",
                      borderRadius: 6,
                      display: "flex",
                      alignItems: "baseline",
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: FONT_DISPLAY,
                        fontVariantNumeric: "tabular-nums",
                        fontSize: 28,
                        fontWeight: 800,
                      }}
                    >
                      {slide.highlight_metric}
                    </span>
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{slide.highlight_label}</span>
                  </div>
                ) : null}
              </div>
            </div>

            {isClosing && hasImages ? (
              <MediaImageStrip images={slide.media_images} height={240} darkSurface={isDarkTheme} />
            ) : null}

            <InfoNoteCallout text={slide.info_note} darkSurface={isDarkTheme} />

              <div
                style={{
                  backgroundColor: isDarkTheme ? "rgba(255,255,255,0.04)" : PALETTE.white,
                  border: `1px solid ${cardBorder}`,
                  borderRadius: cardRadius,
                  padding: "13px 18px",
                  fontFamily: FONT_DISPLAY,
                  fontSize: 16,
                  fontWeight: 500,
                  color: secondaryTextColor,
                  lineHeight: 1.38,
                }}
              >
                <strong>Aviso Educativo (CVM Res. 20/2021):</strong>{" "}
                {isBcbTopic
                  ? "Conteúdo baseado em dados públicos oficiais do Banco Central do Brasil. Não constitui recomendação de investimento."
                  : "Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."}
              </div>
            </div>
          )}

          {hasDynamicFooterMedia ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <MediaImageStrip
                images={slide.media_images}
                height={slide.news_clipping || slide.social_quote ? 210 : 280}
                darkSurface={isDarkTheme}
              />
              <NewsClippingCard clipping={slide.news_clipping} compact />
              <SocialQuoteCard quote={slide.social_quote} compact />
            </div>
          ) : null}

          <EditorialFooter
            swipeHint={slide.swipe_hook}
            isLast={isClosing}
            sourceNote={slide.source_note}
            darkSurface={isDarkTheme}
            footerTag={resolvedFooterTag}
            accentColor={highlightBg}
            hideHandle={isThread}
          />
        </div>
      </PaperBackdrop>
  );
};
