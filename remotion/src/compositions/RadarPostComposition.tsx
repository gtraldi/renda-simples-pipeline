import React from "react";
import { UnifiedHeroLayouts } from "../components/UnifiedHeroLayouts";
import { RadarPostCompProps } from "../theme/tokens";

export const RadarPostComposition: React.FC<RadarPostCompProps> = ({
  visual_style = "editorial_fullbleed",
  signature_position = "auto",
  kicker,
  headline,
  hero_number,
  hero_label,
  summary_lines = [],
  comparison_items = [],
  source_label,
  media_images = [],
  news_clipping,
  social_quote,
}) => {
  return (
    <UnifiedHeroLayouts
      mode="radar"
      visualStyle={visual_style}
      signaturePosition={signature_position}
      kicker={kicker}
      headline={headline}
      bodyLines={summary_lines}
      heroNumber={hero_number}
      heroLabel={hero_label}
      sourceNote={source_label}
      mediaImages={media_images}
      comparisonItems={comparison_items}
      newsClipping={news_clipping}
      socialQuote={social_quote}
    />
  );
};
