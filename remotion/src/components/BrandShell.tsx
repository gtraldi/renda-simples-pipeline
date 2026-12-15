import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import {
  FONT_DISPLAY,
  isDarkVisualStyle,
  PALETTE,
  UnifiedVisualStyle,
} from "../theme/tokens";

export const PaperBackdrop: React.FC<{
  children: React.ReactNode;
  variant?: UnifiedVisualStyle | string;
}> = ({ children, variant }) => {
  const isDarkCarbon = variant ? isDarkVisualStyle(variant) : false;
  const bgColor = isDarkCarbon ? PALETTE.carbon : PALETTE.paper;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: bgColor,
        color: isDarkCarbon ? PALETTE.white : PALETTE.navy,
        fontFamily: FONT_DISPLAY,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  );
};

export const BrandSignature: React.FC<{
  darkSurface?: boolean;
  onPhoto?: boolean;
  height?: number;
  align?: "left" | "right" | "center";
}> = ({
  darkSurface = true,
  onPhoto = false,
  height = 28,
  align = "left",
}) => {
  const wordmarkSrc = darkSurface
    ? staticFile("brand/06-renda-simples-dark-theme-transparente.png")
    : staticFile("brand/05-renda-simples-light-theme-transparente.png");
  const alignItems = align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems,
        filter: onPhoto ? "drop-shadow(0 2px 10px rgba(7, 13, 23, 0.72))" : undefined,
      }}
    >
      <Img
        src={wordmarkSrc}
        style={{
          height,
          width: "auto",
          objectFit: "contain",
          display: "block",
        }}
      />
    </div>
  );
};

export const BrandProfileLockup: React.FC<{
  darkSurface?: boolean;
  size?: "md" | "lg";
  pageLabel?: string;
}> = ({ darkSurface = true, size = "md", pageLabel }) => {
  const avatarSize = size === "lg" ? 64 : 46;
  const nameSize = size === "lg" ? 26 : 20;
  const handleSize = size === "lg" ? 18 : 14;
  const badgeSize = size === "lg" ? 20 : 16;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        gap: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: size === "lg" ? 16 : 12 }}>
        <div
          style={{
            width: avatarSize,
            height: avatarSize,
            borderRadius: "50%",
            overflow: "hidden",
            border: "1.5px solid rgba(182, 242, 60, 0.72)",
            backgroundColor: PALETTE.inkCard,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Img
            src={staticFile("brand/02-r-simbolo-dark-theme-transparente.png")}
            style={{ width: "56%", height: "56%", objectFit: "contain", display: "block" }}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: nameSize,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: darkSurface ? PALETTE.white : PALETTE.navy,
                lineHeight: 1.15,
              }}
            >
              Renda Simples
            </span>
            <svg width={badgeSize} height={badgeSize} viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10.5" fill={PALETTE.lime} />
              <path
                d="M7.8 12.2l2.8 2.8 5.8-5.8"
                stroke={PALETTE.carbon}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: handleSize,
              fontWeight: 500,
              color: darkSurface ? "#94A3B8" : PALETTE.textMuted,
              lineHeight: 1.2,
            }}
          >
            @rendasimplesbrasil
          </span>
        </div>
      </div>

      {pageLabel ? (
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: "0.06em",
            color: darkSurface ? PALETTE.slateLight : PALETTE.textMuted,
          }}
        >
          {pageLabel}
        </span>
      ) : null}
    </div>
  );
};

export const BrandSeamDivider: React.FC<{
  lineColor?: string;
}> = ({ lineColor = "rgba(255, 255, 255, 0.28)" }) => {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        width: "76%",
        margin: "0 auto",
      }}
    >
      <div style={{ flex: 1, height: 1.5, backgroundColor: lineColor }} />
      <div
        style={{
          width: 46,
          height: 46,
          borderRadius: "50%",
          overflow: "hidden",
          border: "1.5px solid rgba(182, 242, 60, 0.72)",
          backgroundColor: PALETTE.inkCard,
          boxShadow: "0 4px 16px rgba(7, 13, 23, 0.85)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Img
          src={staticFile("brand/02-r-simbolo-dark-theme-transparente.png")}
          style={{ width: "60%", height: "60%", objectFit: "contain", display: "block" }}
        />
      </div>
      <div style={{ flex: 1, height: 1.5, backgroundColor: lineColor }} />
    </div>
  );
};

export const ThreadProfileHeader: React.FC<{
  pageLabel?: string;
  darkSurface?: boolean;
}> = ({ pageLabel, darkSurface = false }) => {
  const hairline = darkSurface ? "rgba(255,255,255,0.14)" : PALETTE.borderSoft;
  return (
    <div
      style={{
        width: "100%",
        paddingBottom: 16,
        borderBottom: `1px solid ${hairline}`,
      }}
    >
      <BrandProfileLockup darkSurface={darkSurface} size="md" pageLabel={pageLabel} />
    </div>
  );
};

export const EditorialHeader: React.FC<{
  badgeLabel: string;
  pageLabel?: string;
  darkSurface?: boolean;
}> = ({ badgeLabel, pageLabel, darkSurface = false }) => {
  const hairline = darkSurface ? "rgba(255,255,255,0.16)" : PALETTE.borderLight;
  const kickerCol = darkSurface ? "#E2E8F0" : PALETTE.slate;
  const pageCol = darkSurface ? PALETTE.slateLight : PALETTE.textMuted;
  const wordmarkSrc = darkSurface
    ? staticFile("brand/06-renda-simples-dark-theme-transparente.png")
    : staticFile("brand/05-renda-simples-light-theme-transparente.png");

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        paddingBottom: 16,
        borderBottom: `1px solid ${hairline}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
        <Img
          src={wordmarkSrc}
          style={{
            height: 22,
            width: "auto",
            objectFit: "contain",
            display: "block",
            flexShrink: 0,
          }}
        />
        <span
          style={{
            width: 1,
            height: 18,
            backgroundColor: hairline,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            width: 9,
            height: 9,
            borderRadius: 2,
            backgroundColor: PALETTE.lime,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 14.5,
            fontWeight: 700,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
            color: kickerCol,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {badgeLabel}
        </span>
      </div>

      {pageLabel ? (
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: "0.06em",
            color: pageCol,
            whiteSpace: "nowrap",
            flexShrink: 0,
            marginLeft: 16,
          }}
        >
          {pageLabel}
        </span>
      ) : null}
    </div>
  );
};

export const EditorialFooter: React.FC<{
  swipeHint?: string | null;
  isLast?: boolean;
  sourceNote?: string | null;
  darkSurface?: boolean;
  footerTag?: string | null;
  accentColor?: string;
  hideHandle?: boolean;
}> = ({
  swipeHint,
  isLast = false,
  sourceNote,
  darkSurface = false,
  footerTag,
  accentColor = PALETTE.lime,
  hideHandle = false,
}) => {
  const borderCol = darkSurface ? "rgba(255,255,255,0.16)" : PALETTE.borderLight;
  const textCol = darkSurface ? "#CBD5E1" : PALETTE.slate;
  const mutedCol = darkSurface ? PALETTE.slateLight : PALETTE.textMuted;
  const resolvedTag = footerTag || "RENDA SIMPLES • EDUCAÇÃO";
  const cleanHint = (swipeHint || "").replace(/\s*(?:->|→)+\s*$/g, "").trim();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
        paddingTop: 14,
        borderTop: `1px solid ${borderCol}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {!hideHandle ? (
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 1,
                backgroundColor: accentColor,
                display: "inline-block",
                flexShrink: 0,
              }}
            />
          ) : null}
          <span
            style={{
              fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: mutedCol,
            }}
          >
            {resolvedTag}
          </span>
        </div>

        {!isLast && cleanHint ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontFamily: FONT_DISPLAY,
              fontSize: 17.5,
              fontWeight: 700,
              letterSpacing: "0.01em",
              color: darkSurface ? PALETTE.white : PALETTE.navy,
            }}
          >
            <span
              style={{
                width: 18,
                height: 3,
                backgroundColor: accentColor,
                display: "inline-block",
              }}
            />
            <span>{cleanHint}</span>
            <span style={{ color: darkSurface ? accentColor : PALETTE.navy, fontWeight: 800 }}>→</span>
          </div>
        ) : (
          <div />
        )}
      </div>

      {sourceNote ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 13.5,
            fontWeight: 500,
            color: mutedCol,
            lineHeight: 1.35,
            letterSpacing: "0.005em",
          }}
        >
          {sourceNote}
        </div>
      ) : null}
    </div>
  );
};

export const PropArtwork: React.FC<{
  propId?: string | null;
  height?: number;
  animated?: boolean;
  style?: React.CSSProperties;
}> = ({ propId, height = 280, animated = false, style }) => {
  if (!propId) return null;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = animated
    ? spring({ frame, fps, config: { damping: 14, stiffness: 110 } })
    : 1;
  const floatY = animated ? Math.sin(frame / 18) * 7 : 0;

  return (
    <Img
      src={staticFile(`props/${propId}.png`)}
      style={{
        height,
        width: "auto",
        maxWidth: "100%",
        maxHeight: "100%",
        objectFit: "contain",
        filter: "drop-shadow(0 16px 26px rgba(7, 11, 18, 0.22))",
        transform: `translateY(${floatY + (1 - enter) * 28}px) scale(${0.9 + 0.1 * enter})`,
        opacity: enter,
        ...style,
      }}
    />
  );
};

export const AnimatedCurvedArrow: React.FC<{
  width?: number;
  height?: number;
  animated?: boolean;
  color?: string;
}> = ({ width = 120, height = 64, animated = false, color = PALETTE.navy }) => {
  const frame = useCurrentFrame();
  const progress = animated ? interpolate(frame, [6, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const dashLen = 190;

  return (
    <svg width={width} height={height} viewBox="0 0 120 64" fill="none">
      <path
        d="M8 46 C 36 10, 74 10, 108 32"
        stroke={color}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={dashLen}
        strokeDashoffset={dashLen * (1 - progress)}
      />
      <path
        d="M95 20 L110 33 L94 42"
        stroke={color}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={progress > 0.75 ? 1 : 0}
      />
    </svg>
  );
};
