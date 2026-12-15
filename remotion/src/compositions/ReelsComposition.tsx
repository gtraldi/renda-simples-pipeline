import React from "react";
import {
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  BrandProfileLockup,
  BrandSeamDivider,
  BrandSignature,
} from "../components/BrandShell";
import {
  NewsClippingCard,
  RichText,
  SocialQuoteCard,
  prefersContainFit,
  resolveMediaSrc,
} from "../components/DynamicVisuals";
import {
  CameraRigLayer,
  FluidEditorialSurface,
} from "../components/reels/primitives/FluidCameraWorld";
import { GenerativeMotionStage } from "../components/GenerativeMotionStage";
import {
  AnimatedNodeNetworkVisual,
  AnimatedVersusDuelVisual,
  GuidedEvidenceTourVisual,
  HeroThesisBoardVisual,
  KineticBeatVisual,
  MechanismFlowVisual,
  MultiImageGridVisual,
  ProgressiveBeatsStack,
  ProgressiveLineChartVisual,
  SplitMediaEditorialVisual,
  SpotlightLadderVisual,
  TimelineCounterVisual,
} from "../components/ReelsMotionVisuals";
import {
  DisplayWordTiming,
  FONT_DISPLAY,
  MediaImageItem,
  PALETTE,
  ReelsCaptionMode,
  ReelsDirectionMode,
  ReelsSceneData,
  ReelsTransitionMode,
  ReelsVideoCompProps,
  SPRING_EDITORIAL,
  SceneTiming,
  UnifiedVisualStyle,
  normalizeVisualStyle,
} from "../theme/tokens";

const SafeZoneOverlay: React.FC = () => (
  <div style={{ position: "absolute", inset: 0, zIndex: 99, pointerEvents: "none" }}>
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 220, backgroundColor: "rgba(225, 29, 72, 0.22)", borderBottom: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", top: 1500, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(225, 29, 72, 0.22)", borderTop: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", top: 220, bottom: 420, left: 0, width: 72, backgroundColor: "rgba(225, 29, 72, 0.16)", borderRight: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", top: 220, bottom: 420, right: 0, width: 140, backgroundColor: "rgba(225, 29, 72, 0.22)", borderLeft: "2px dashed #E11D48" }} />
  </div>
);

/** Resolves effective scene surface ("dark" #070D17, "paper" #F6F5F1, or "lime" #B6F23C). */
function resolveSceneSurface(
  scene: ReelsSceneData | undefined,
  visualStyle: UnifiedVisualStyle,
): "dark" | "paper" | "lime" {
  if (!scene) return visualStyle === "editorial_split" ? "paper" : "dark";
  if (scene.visual_component === "KineticBeat" && scene.visual_data?.theme === "lime") {
    return "lime";
  }
  if (scene.surface_theme === "lime") return "lime";
  if (scene.surface_theme === "paper") return "paper";
  if (scene.surface_theme === "dark") return "dark";
  return visualStyle === "editorial_split" ? "paper" : "dark";
}

/** Checks if a scene's primary media is suited for full-bleed / upper-split 9:16 portrait coverage without side-chopping. */
function isPortraitFullBleedCandidate(scene: ReelsSceneData): boolean {
  // Multi-image scenes (2..4 attached photos) MUST render in MultiImageGrid — never drop images[1..N]!
  if ((scene.media_images?.length || 0) >= 2) {
    return false;
  }
  if (
    scene.visual_component === "GenerativeMotion" ||
    scene.visual_component === "KineticBeat" ||
    scene.visual_component === "MultiImageGrid" ||
    scene.visual_component === "AnimatedNodeNetwork" ||
    scene.visual_component === "AnimatedVersusDuel" ||
    scene.visual_component === "SplitMediaEditorial" ||
    scene.visual_component === "GuidedEvidenceTour" ||
    scene.visual_component === "MechanismFlow" ||
    scene.visual_component === "ProgressiveLineChart" ||
    scene.visual_component === "SpotlightLadder" ||
    scene.visual_component === "TimelineCounter" ||
    scene.visual_component === "ComparisonScale" ||
    scene.visual_component === "ReceiptRollout"
  ) {
    return false;
  }
  const firstImg = scene.media_images?.[0];
  if (!firstImg?.url) return false;
  if (prefersContainFit(firstImg)) return false;
  // Horizontal landscape photos (aspect_ratio >= 1.12) must NEVER be side-chopped in 9:16 full-bleed
  if (typeof firstImg.aspect_ratio === "number" && firstImg.aspect_ratio >= 1.12) {
    return false;
  }
  return firstImg.media_type === "portrait" || firstImg.media_type === "photo" || !firstImg.media_type;
}

/** Renders headline with white/carbon highlight strips + lime ==accent== (editorial_grifado). */
const HighlightedHeadline: React.FC<{
  text: string;
  fontSize?: number;
  align?: "left" | "center";
  darkSurface?: boolean;
}> = ({ text, fontSize = 50, align = "left", darkSurface = true }) => {
  const tokens = String(text || "").split(/(==[^=]+==)/g).filter(Boolean);
  return (
    <div
      style={{
        fontFamily: FONT_DISPLAY,
        fontSize,
        fontWeight: 800,
        lineHeight: 1.24,
        letterSpacing: "-0.025em",
        textAlign: align,
      }}
    >
      <span
        style={{
          backgroundColor: darkSurface ? PALETTE.white : PALETTE.carbon,
          color: darkSurface ? PALETTE.carbon : PALETTE.white,
          padding: "4px 14px",
          borderRadius: 6,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }}
      >
        {tokens.map((tok, i) => {
          if (tok.startsWith("==") && tok.endsWith("==")) {
            return (
              <span
                key={i}
                style={{
                  backgroundColor: PALETTE.lime,
                  color: PALETTE.carbon,
                  padding: "1px 10px",
                  borderRadius: 6,
                  margin: "0 2px",
                }}
              >
                {tok.slice(2, -2)}
              </span>
            );
          }
          return <React.Fragment key={i}>{tok}</React.Fragment>;
        })}
      </span>
    </div>
  );
};

/** Clean borderless kinetic captions adapting cleanly to dark, paper, and lime surfaces. */
const KineticCaption: React.FC<{
  words: DisplayWordTiming[];
  currentTimeS: number;
  captionMode?: ReelsCaptionMode;
  surface?: "dark" | "paper" | "lime";
}> = ({ words, currentTimeS, captionMode = "progressive_clean", surface = "dark" }) => {
  if (!words || words.length === 0) return null;

  let activeIdx = words.findIndex((w) => currentTimeS >= w.start_s && currentTimeS <= w.end_s);
  if (activeIdx === -1) {
    for (let i = words.length - 1; i >= 0; i--) {
      if (currentTimeS >= words[i].start_s) {
        activeIdx = i;
        break;
      }
    }
  }
  if (activeIdx === -1) activeIdx = 0;

  const chunkSize = 4;
  const chunkStart = Math.floor(activeIdx / chunkSize) * chunkSize;
  const visible = words.slice(chunkStart, chunkStart + chunkSize);
  const isStrip = captionMode === "highlighted_strip" || surface === "paper";
  const onLight = surface === "paper" || surface === "lime";

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "8px 14px",
        padding: "6px 12px",
      }}
    >
      {visible.map((w, idx) => {
        const globalIdx = chunkStart + idx;
        const isActive = globalIdx === activeIdx;
        const isPast = globalIdx < activeIdx;

        if (isStrip && isActive) {
          return (
            <span
              key={`${globalIdx}-${w.word}`}
              style={{
                fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
                fontSize: 42,
                fontWeight: 800,
                lineHeight: 1.15,
                letterSpacing: "-0.02em",
                backgroundColor: surface === "lime" ? PALETTE.carbon : PALETTE.lime,
                color: surface === "lime" ? PALETTE.lime : PALETTE.carbon,
                padding: "4px 14px",
                borderRadius: 8,
                transform: "scale(1.04)",
                display: "inline-block",
              }}
            >
              {w.word}
            </span>
          );
        }

        const color = onLight
          ? isActive
            ? PALETTE.carbon
            : isPast
              ? "rgba(7, 13, 23, 0.88)"
              : "rgba(7, 13, 23, 0.42)"
          : isActive
            ? PALETTE.lime
            : isPast
              ? "#F8FAFC"
              : "rgba(226, 232, 240, 0.44)";

        return (
          <span
            key={`${globalIdx}-${w.word}`}
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 42,
              fontWeight: 800,
              lineHeight: 1.2,
              letterSpacing: "-0.02em",
              color,
              textShadow: onLight
                ? "none"
                : isActive
                  ? "0 4px 22px rgba(0, 0, 0, 0.95), 0 0 18px rgba(182, 242, 60, 0.24)"
                  : "0 4px 18px rgba(0, 0, 0, 0.95), 0 1px 4px rgba(0, 0, 0, 0.98)",
              transform: isActive ? "scale(1.05)" : "scale(1)",
              display: "inline-block",
            }}
          >
            {w.word}
          </span>
        );
      })}
    </div>
  );
};

/** Deterministic Ken Burns motion strictly for portrait/square photos (never side-chops wide 16:9 photos). */
const KenBurnsPhotoLayer: React.FC<{
  image: MediaImageItem;
  durationFrames: number;
  heightPct?: number;
  direction?: 1 | -1;
  paperFade?: boolean;
}> = ({ image, durationFrames, heightPct = 100, direction = 1, paperFade = false }) => {
  const frame = useCurrentFrame();
  const safeDur = Math.max(30, durationFrames);
  const scale = Number(interpolate(frame, [0, safeDur], [1.0, 1.06], { extrapolateRight: "clamp" }).toFixed(4));
  const panY = Number(interpolate(frame, [0, safeDur], [0, direction * -16], { extrapolateRight: "clamp" }).toFixed(2));
  const fx = typeof image.focal_x === "number" ? image.focal_x : 50;
  const fy = typeof image.focal_y === "number" ? image.focal_y : 18;
  const endHex = paperFade ? PALETTE.paper : PALETTE.carbon;

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: `${heightPct}%`,
        overflow: "hidden",
      }}
    >
      <Img
        src={resolveMediaSrc(image.url)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: `${fx}% ${fy}%`,
          transform: `scale(${scale}) translateY(${panY}px)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            heightPct < 100
              ? `linear-gradient(180deg, rgba(7,13,23,0.40) 0%, rgba(7,13,23,0.08) 45%, ${endHex} 100%)`
              : "linear-gradient(180deg, rgba(7,13,23,0.68) 0%, rgba(7,13,23,0.22) 32%, rgba(7,13,23,0.72) 66%, rgba(7,13,23,0.96) 92%, #070D17 100%)",
        }}
      />
    </div>
  );
};

/** Full-Stage Visual Dispatcher — 100% Plus Jakarta Sans. */
const SceneVisualStage: React.FC<{
  scene: ReelsSceneData;
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  durationFrames: number;
  hasFullBleedPhoto: boolean;
  darkSurface: boolean;
}> = ({ scene, sceneWords, sceneTiming, durationFrames, hasFullBleedPhoto, darkSurface }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: SPRING_EDITORIAL });
  const vd = scene.visual_data || {};
  const beats = scene.visual_beats || [];
  const hasImages = Boolean(scene.media_images && scene.media_images.length > 0);
  const firstImg = scene.media_images?.[0];
  const cardBg = darkSurface ? PALETTE.inkCard : PALETTE.white;
  const borderCol = darkSurface ? "rgba(255, 255, 255, 0.14)" : PALETTE.borderLight;
  const textPrimary = darkSurface ? PALETTE.white : PALETTE.carbon;
  const textSecondary = darkSurface ? "#CBD5E1" : "#334155";
  const shadow = darkSurface ? "0 20px 48px rgba(0, 0, 0, 0.45)" : "0 16px 36px rgba(7, 13, 23, 0.08)";

  if (hasFullBleedPhoto) {
    return (
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 16 }}>
        {(scene.highlight_value || scene.sub_label) ? (
          <div
            style={{
              alignSelf: "flex-start",
              backgroundColor: "rgba(7, 13, 23, 0.84)",
              border: `1.5px solid ${PALETTE.lime}`,
              borderRadius: 999,
              padding: "9px 20px",
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 21,
              fontWeight: 800,
              color: PALETTE.lime,
              opacity: enter,
            }}
          >
            {scene.highlight_value || scene.sub_label}
          </div>
        ) : null}
        {beats.length > 0 ? (
          <ProgressiveBeatsStack
            beats={beats.slice(0, 2)}
            sceneWords={sceneWords}
            sceneStartS={sceneTiming?.start_s || 0}
            durationFrames={durationFrames}
            darkSurface
            compact
          />
        ) : null}
      </div>
    );
  }

  // Brand-constrained Generative Motion Stage (custom SVG metaphors, gauges, balances, connected photos)
  if (scene.visual_component === "GenerativeMotion" && scene.motion_canvas && (scene.motion_canvas.nodes?.length || 0) > 0) {
    return (
      <GenerativeMotionStage
        canvas={scene.motion_canvas}
        mediaImages={scene.media_images || []}
        sceneWords={sceneWords}
        sceneTiming={sceneTiming}
        durationFrames={durationFrames}
        darkSurface={darkSurface}
      />
    );
  }

  // 2..4 attached images ALWAYS render via MultiImageGrid; 1-image scenes NEVER fall into MultiImageGrid (prevents cropping screenshots!)
  if ((scene.media_images?.length || 0) >= 2) {
    return (
      <MultiImageGridVisual
        images={scene.media_images || []}
        beats={beats}
        sceneWords={sceneWords}
        sceneTiming={sceneTiming}
        durationFrames={durationFrames}
        darkSurface={darkSurface}
      />
    );
  }

  // Non-portrait web photos or screenshots attached to generic components route automatically to zero-crop layouts
  if (
    hasImages &&
    (scene.visual_component === "SplitMediaEditorial" ||
      scene.visual_component === "MultiImageGrid" ||
      scene.visual_component === "MediaShowcase" ||
      scene.visual_component === "GuidedEvidenceTour")
  ) {
    const isTour =
      scene.visual_component === "GuidedEvidenceTour" ||
      (firstImg ? prefersContainFit(firstImg) : false);
    if (isTour) {
      return (
        <GuidedEvidenceTourVisual
          images={scene.media_images || []}
          beats={beats}
          sceneWords={sceneWords}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subLabel={scene.sub_label}
          highlightValue={scene.highlight_value}
        />
      );
    }
    return (
      <SplitMediaEditorialVisual
        images={scene.media_images || []}
        beats={beats}
        sceneWords={sceneWords}
        sceneTiming={sceneTiming}
        durationFrames={durationFrames}
        darkSurface={darkSurface}
        subLabel={scene.sub_label}
        highlightValue={scene.highlight_value}
      />
    );
  }

  switch (scene.visual_component) {
    case "SplitMediaEditorial":
      return (
        <SplitMediaEditorialVisual
          images={scene.media_images || []}
          beats={beats}
          sceneWords={sceneWords}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subLabel={scene.sub_label}
          highlightValue={scene.highlight_value}
        />
      );

    case "GuidedEvidenceTour":
      return (
        <GuidedEvidenceTourVisual
          images={scene.media_images || []}
          beats={beats}
          sceneWords={sceneWords}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subLabel={scene.sub_label}
          highlightValue={scene.highlight_value}
        />
      );

    case "MechanismFlow":
      return (
        <MechanismFlowVisual
          data={vd}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subLabel={scene.sub_label}
        />
      );

    case "ProgressiveLineChart":
      return (
        <ProgressiveLineChartVisual
          data={vd}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          highlightValue={scene.highlight_value}
          subLabel={scene.sub_label}
        />
      );

    case "SpotlightLadder":
      return (
        <SpotlightLadderVisual
          data={vd}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subLabel={scene.sub_label}
        />
      );

    case "TimelineCounter":
      return (
        <TimelineCounterVisual
          data={vd}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          highlightValue={scene.highlight_value}
          subLabel={scene.sub_label}
        />
      );

    case "AnimatedNodeNetwork":
      return (
        <AnimatedNodeNetworkVisual
          data={vd}
          beats={beats}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          subLabel={scene.sub_label}
          highlightValue={scene.highlight_value}
        />
      );

    case "AnimatedVersusDuel":
      return (
        <AnimatedVersusDuelVisual
          data={vd}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          highlightValue={scene.highlight_value}
          subLabel={scene.sub_label}
        />
      );

    case "KineticBeat":
      return (
        <KineticBeatVisual
          data={vd}
          headline={scene.headline}
          subLabel={scene.sub_label}
          highlightValue={scene.highlight_value}
          mediaImages={scene.media_images}
          darkSurface={darkSurface}
        />
      );

    case "BankNotification":
      return (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              width: "100%",
              backgroundColor: cardBg,
              borderRadius: 26,
              padding: "30px 32px",
              border: `1.5px solid ${borderCol}`,
              boxShadow: shadow,
              opacity: enter,
              transform: `translateY(${((1 - enter) * 24).toFixed(2)}px)`,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: PALETTE.lime }} />
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: textSecondary, textTransform: "uppercase" }}>
                  {vd.app || "Alerta de Mercado"}
                </span>
              </div>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 17, fontWeight: 800, color: darkSurface ? PALETTE.lime : PALETTE.carbon }}>
                AGORA
              </span>
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 34, fontWeight: 800, color: textPrimary, lineHeight: 1.2 }}>
              {vd.title || scene.headline}
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 24, color: textSecondary, marginTop: 10, lineHeight: 1.35 }}>
              {vd.subtitle || scene.sub_label || ""}
            </div>
            {(vd.amount || scene.highlight_value) ? (
              <div
                style={{
                  marginTop: 20,
                  display: "inline-block",
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 40,
                  fontWeight: 800,
                  color: PALETTE.carbon,
                  backgroundColor: PALETTE.lime,
                  padding: "8px 20px",
                  borderRadius: 12,
                }}
              >
                {vd.amount || scene.highlight_value}
              </div>
            ) : null}
          </div>
          {beats.length > 0 ? (
            <ProgressiveBeatsStack
              beats={beats.slice(0, 2)}
              sceneWords={sceneWords}
              sceneStartS={sceneTiming?.start_s || 0}
              durationFrames={durationFrames}
              darkSurface={darkSurface}
              compact
            />
          ) : null}
        </div>
      );

    case "ComparisonScale": {
      const items: Array<{ label: string; value: number; display_value: string; accent?: boolean }> =
        Array.isArray(vd.items) && vd.items.length > 0
          ? vd.items
          : [
              { label: "Referência Base", value: 7.5, display_value: "7,5% a.a.", accent: false },
              { label: "Alternativa Líquida", value: 11.0, display_value: "11,0% a.a.", accent: true },
            ];
      const maxVal = Math.max(...items.map((i) => Math.abs(Number(i.value) || 1)), 1);

      return (
        <div
          style={{
            width: "100%",
            backgroundColor: cardBg,
            borderRadius: 26,
            padding: "30px 32px",
            border: `1.5px solid ${borderCol}`,
            boxShadow: shadow,
            display: "flex",
            flexDirection: "column",
            gap: 24,
            opacity: enter,
          }}
        >
          {items.map((item, idx) => {
            const barSpring = spring({ frame: Math.max(0, frame - idx * 8), fps, config: SPRING_EDITORIAL });
            const pct = Math.max(14, (Math.abs(Number(item.value) || 0) / maxVal) * 100 * barSpring);
            return (
              <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontFamily: FONT_DISPLAY, fontSize: 25, fontWeight: 700, color: item.accent ? textPrimary : textSecondary }}>
                    {item.label}
                  </span>
                  <span style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 30, fontWeight: 800, color: item.accent ? (darkSurface ? PALETTE.lime : PALETTE.carbon) : textSecondary }}>
                    {item.display_value}
                  </span>
                </div>
                <div style={{ width: "100%", height: 26, backgroundColor: darkSurface ? "rgba(255,255,255,0.08)" : "#E2E8F0", borderRadius: 12, overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${pct.toFixed(2)}%`,
                      height: "100%",
                      borderRadius: 12,
                      backgroundColor: item.accent ? PALETTE.lime : "#64748B",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    case "ReceiptRollout": {
      const rows: Array<{ label: string; value: string; is_deduction?: boolean; is_total?: boolean }> =
        Array.isArray(vd.rows) && vd.rows.length > 0
          ? vd.rows
          : [
              { label: "01. Critério Base", value: "Verificado" },
              { label: "02. Resultado Líquido", value: scene.highlight_value || "Destaque", is_total: true },
            ];

      return (
        <div
          style={{
            width: "100%",
            backgroundColor: cardBg,
            borderRadius: 26,
            padding: "28px 32px",
            border: `1.5px solid ${borderCol}`,
            boxShadow: shadow,
            display: "flex",
            flexDirection: "column",
            gap: 16,
            opacity: enter,
          }}
        >
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 19, fontWeight: 800, color: darkSurface ? PALETTE.lime : PALETTE.carbon, letterSpacing: "0.05em", textTransform: "uppercase" }}>
            {vd.title || scene.sub_label || "DETALHAMENTO"}
          </div>
          {rows.map((r, idx) => {
            const rowP = spring({ frame: Math.max(0, frame - idx * 8), fps, config: SPRING_EDITORIAL });
            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: r.is_total ? "16px 18px" : "12px 0",
                  borderTop: idx > 0 && !r.is_total ? `1px solid ${borderCol}` : "none",
                  borderRadius: r.is_total ? 14 : 0,
                  backgroundColor: r.is_total ? (darkSurface ? "rgba(182, 242, 60, 0.14)" : "rgba(182, 242, 60, 0.30)") : "transparent",
                  border: r.is_total ? `1.5px solid ${PALETTE.lime}` : undefined,
                  opacity: rowP,
                  transform: `translateX(${((1 - rowP) * 16).toFixed(2)}px)`,
                }}
              >
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 24, fontWeight: r.is_total ? 800 : 600, color: r.is_total ? textPrimary : textSecondary }}>
                  {r.label}
                </span>
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: r.is_total ? 30 : 25,
                    fontWeight: 800,
                    color: r.is_total ? (darkSurface ? PALETTE.lime : PALETTE.carbon) : r.is_deduction ? "#E11D48" : textPrimary,
                  }}
                >
                  {r.value}
                </span>
              </div>
            );
          })}
        </div>
      );
    }

    case "RateMagnifier":
      return (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ width: "100%", display: "flex", gap: 18, opacity: enter, transform: `scale(${(0.95 + 0.05 * enter).toFixed(4)})` }}>
            <div
              style={{
                flex: 1,
                backgroundColor: cardBg,
                borderRadius: 24,
                padding: "28px 24px",
                border: `1.5px solid ${borderCol}`,
                boxShadow: shadow,
              }}
            >
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 700, color: textSecondary, textTransform: "uppercase" }}>
                {vd.nominal_label || "Cenário A"}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 38, fontWeight: 800, color: textPrimary, marginTop: 12, lineHeight: 1.15 }}>
                {vd.nominal_value || "—"}
              </div>
            </div>
            <div
              style={{
                flex: 1,
                backgroundColor: darkSurface ? PALETTE.inkCard : PALETTE.carbon,
                borderRadius: 24,
                padding: "28px 24px",
                border: `2px solid ${PALETTE.lime}`,
                boxShadow: "0 18px 42px rgba(182, 242, 60, 0.14)",
              }}
            >
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 800, color: PALETTE.lime, textTransform: "uppercase" }}>
                {vd.real_label || "Cenário B"}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 40, fontWeight: 800, color: PALETTE.white, marginTop: 12, lineHeight: 1.15 }}>
                {vd.real_value || scene.highlight_value || "—"}
              </div>
            </div>
          </div>
          {beats.length > 0 ? (
            <ProgressiveBeatsStack
              beats={beats.slice(0, 2)}
              sceneWords={sceneWords}
              sceneStartS={sceneTiming?.start_s || 0}
              durationFrames={durationFrames}
              darkSurface={darkSurface}
              compact
            />
          ) : null}
        </div>
      );

    case "NewsClipping": {
      const clip = scene.news_clipping || {
        outlet: vd.outlet || "MERCADO",
        headline: vd.headline || scene.headline,
        date_label: vd.date_label,
        highlight_phrase: vd.highlight_phrase,
      };
      return (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 18, opacity: enter }}>
          <NewsClippingCard clipping={clip} compact={false} />
          {beats.length > 0 ? (
            <ProgressiveBeatsStack
              beats={beats.slice(0, 2)}
              sceneWords={sceneWords}
              sceneStartS={sceneTiming?.start_s || 0}
              durationFrames={durationFrames}
              darkSurface={darkSurface}
              compact
            />
          ) : null}
        </div>
      );
    }

    case "SocialQuote": {
      const quote = scene.social_quote || {
        author_name: vd.author_name || "Declaração Pública",
        handle: vd.handle,
        original_text: vd.original_text || vd.quote || scene.headline,
        translated_text: vd.translated_text,
        platform: vd.platform || "Declaração",
      };
      return (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 18, opacity: enter }}>
          <SocialQuoteCard quote={quote} compact={false} />
          {beats.length > 0 ? (
            <ProgressiveBeatsStack
              beats={beats.slice(0, 2)}
              sceneWords={sceneWords}
              sceneStartS={sceneTiming?.start_s || 0}
              durationFrames={durationFrames}
              darkSurface={darkSurface}
              compact
            />
          ) : null}
        </div>
      );
    }

    case "HeroThesisBoard":
    case "CoinStack":
    case "CharacterInsight":
    default:
      return (
        <HeroThesisBoardVisual
          data={vd}
          beats={beats}
          sceneWords={sceneWords}
          sceneTiming={sceneTiming}
          durationFrames={durationFrames}
          darkSurface={darkSurface}
          highlightValue={scene.highlight_value}
          subLabel={scene.sub_label}
        />
      );
  }
};

const TRANSITION_FRAMES = 10;

const SceneVisualLayer: React.FC<{
  scene: ReelsSceneData;
  sceneIdx: number;
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  baseDurationFrames: number;
  exitTransition: ReelsTransitionMode | null;
  visualStyle: UnifiedVisualStyle;
  directionMode: ReelsDirectionMode;
}> = ({ scene, sceneIdx, sceneWords, sceneTiming, baseDurationFrames, exitTransition, visualStyle }) => {
  const surface = resolveSceneSurface(scene, visualStyle);
  const darkSurface = surface === "dark";
  const isKineticBeat = scene.visual_component === "KineticBeat";
  const isFullBleedPhoto = isPortraitFullBleedCandidate(scene);
  const firstImg = scene.media_images?.[0];
  const isSplitStyle = visualStyle === "editorial_split_dark" || visualStyle === "editorial_split";
  const isSplitPortrait = isSplitStyle && isFullBleedPhoto;
  const isGrifado = visualStyle === "editorial_grifado";
  const isThreadStyle = visualStyle === "social_thread";

  return (
    <CameraRigLayer
      sceneIdx={sceneIdx}
      durationFrames={baseDurationFrames}
      transition={scene.transition}
      exitTransition={exitTransition}
      cameraMove={scene.camera_move || "push_in"}
    >
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", fontFamily: FONT_DISPLAY }}>
        <FluidEditorialSurface
          surface={surface}
          durationFrames={baseDurationFrames}
          cameraMove={scene.camera_move || "push_in"}
        />

        {/* Structural 2-zone top architectural band for editorial_split / editorial_split_dark even without portrait photo */}
        {isSplitStyle && !isFullBleedPhoto && !isKineticBeat ? (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: "24%",
              backgroundColor: visualStyle === "editorial_split" ? "rgba(7, 13, 23, 0.05)" : "rgba(255, 255, 255, 0.03)",
              borderBottom: `1px solid ${visualStyle === "editorial_split" ? PALETTE.borderLight : "rgba(255,255,255,0.08)"}`,
              pointerEvents: "none",
            }}
          />
        ) : null}

        {isFullBleedPhoto && firstImg ? (
          <KenBurnsPhotoLayer
            image={firstImg}
            durationFrames={baseDurationFrames}
            heightPct={isSplitPortrait ? 52 : 100}
            direction={sceneIdx % 2 === 0 ? 1 : -1}
            paperFade={surface === "paper"}
          />
        ) : null}

        {/* Main Safe-Zone Center Stage: strict clearance above bottom captions (bottom >= 535px) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: isSplitPortrait || isFullBleedPhoto ? "275px 80px 540px 80px" : "275px 80px 535px 80px",
            display: "flex",
            flexDirection: "column",
            justifyContent: isSplitPortrait || isFullBleedPhoto ? "flex-end" : "center",
            gap: 22,
            overflow: "hidden",
          }}
        >
          {isSplitStyle && !isKineticBeat ? (
            <div style={{ marginBottom: 2 }}>
              <BrandSeamDivider />
            </div>
          ) : null}

          <div
            style={
              isThreadStyle && !isKineticBeat
                ? {
                    borderLeft: `3.5px solid ${PALETTE.lime}`,
                    paddingLeft: 24,
                    display: "flex",
                    flexDirection: "column",
                    gap: 20,
                  }
                : {
                    display: "flex",
                    flexDirection: "column",
                    gap: 22,
                  }
            }
          >
            {!isKineticBeat ? (
              isGrifado ? (
                <HighlightedHeadline
                  text={scene.headline}
                  fontSize={sceneIdx === 0 ? 48 : 42}
                  align="left"
                  darkSurface={darkSurface || isFullBleedPhoto}
                />
              ) : (
                <div
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: sceneIdx === 0 ? 50 : 42,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    letterSpacing: "-0.025em",
                    color: darkSurface || isFullBleedPhoto ? PALETTE.white : PALETTE.carbon,
                    textAlign: isSplitStyle ? "center" : "left",
                    textShadow: isFullBleedPhoto && !isSplitPortrait ? "0 4px 24px rgba(0,0,0,0.85)" : "none",
                  }}
                >
                  <RichText
                    text={scene.headline}
                    strongColor={darkSurface || isFullBleedPhoto ? PALETTE.lime : PALETTE.carbon}
                  />
                </div>
              )
            ) : null}

            <SceneVisualStage
              scene={scene}
              sceneWords={sceneWords}
              sceneTiming={sceneTiming}
              durationFrames={baseDurationFrames}
              hasFullBleedPhoto={isFullBleedPhoto}
              darkSurface={darkSurface}
            />
          </div>
        </div>
      </div>
    </CameraRigLayer>
  );
};

export const ReelsComposition: React.FC<ReelsVideoCompProps> = ({
  directionMode,
  visualStyle,
  captionMode,
  bgmTrack,
  scenes,
  alignment,
  audioFile,
  showSafeZone = false,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const resolvedStyle = normalizeVisualStyle(visualStyle || "editorial_grifado");
  const resolvedDirectionMode: ReelsDirectionMode =
    directionMode === "motion_graphics" ||
    directionMode === "radar_news" ||
    directionMode === "kinetic_punch" ||
    directionMode === "explainer_editorial"
      ? directionMode
      : "adaptive_director";
  const resolvedCaptionMode: ReelsCaptionMode =
    captionMode === "highlighted_strip" ? "highlighted_strip" : "progressive_clean";
  const timingByIndex = new Map(alignment.scenes.map((s) => [s.scene_index, s]));
  const resolvedBgm = bgmTrack && bgmTrack !== "none" ? `bgm/${bgmTrack}.mp3` : null;
  const isThread = resolvedStyle === "social_thread";

  let activeIdx = 0;
  for (let i = 0; i < scenes.length; i++) {
    const t = timingByIndex.get(scenes[i].index) || alignment.scenes[i];
    if (t && frame >= t.start_frame) {
      activeIdx = i;
    }
  }
  const activeScene = scenes[activeIdx] || scenes[0];
  const activeTiming = timingByIndex.get(activeScene.index) || alignment.scenes[activeIdx];
  const activeLocalFrame = activeTiming ? Math.max(0, frame - activeTiming.start_frame) : 999;
  const bottomCaptionOpacity =
    activeIdx > 0 && activeScene?.transition === "push" && activeLocalFrame < TRANSITION_FRAMES
      ? interpolate(activeLocalFrame, [0, 6, TRANSITION_FRAMES], [0, 0.08, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const activeSurface = resolveSceneSurface(activeScene, resolvedStyle);
  const hudDarkSurface = activeSurface === "dark";
  const currentTimeS = frame / fps;
  const overallProgressPct = Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames)) * 100));

  return (
    <div style={{ position: "relative", width: 1080, height: 1920, backgroundColor: PALETTE.carbon, overflow: "hidden" }}>
      {audioFile ? <Audio src={staticFile(audioFile)} volume={1.0} /> : null}

      {resolvedBgm ? (
        <Audio
          src={staticFile(resolvedBgm)}
          loop
          volume={(f) => {
            const fadeIn = interpolate(f, [0, Math.round(fps * 0.6)], [0, 0.08], { extrapolateRight: "clamp" });
            const fadeOut = interpolate(
              f,
              [Math.max(0, durationInFrames - Math.round(fps * 1.2)), durationInFrames],
              [0.08, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );
            return Math.min(fadeIn, fadeOut);
          }}
        />
      ) : null}

      {scenes.map((scene, idx) => {
        const t = timingByIndex.get(scene.index) || alignment.scenes[idx];
        if (!t) return null;
        const baseDur = Math.max(15, t.end_frame - t.start_frame);
        const nextScene = scenes[idx + 1];
        const exitPad =
          nextScene && nextScene.transition !== "contrast_flip" && t.end_frame < durationInFrames
            ? Math.min(TRANSITION_FRAMES, durationInFrames - t.end_frame)
            : 0;
        const sfxFile = scene.sfx && scene.sfx !== "none" ? `sfx/${scene.sfx}.wav` : null;
        const sceneWords = alignment.display_words.filter((w) => w.scene_index === scene.index);

        return (
          <React.Fragment key={scene.index}>
            {sfxFile ? (
              <Sequence from={t.start_frame} durationInFrames={Math.min(baseDur, 45)}>
                <Audio src={staticFile(sfxFile)} volume={0.16} />
              </Sequence>
            ) : null}
            <Sequence from={t.start_frame} durationInFrames={baseDur + exitPad}>
              <SceneVisualLayer
                scene={scene}
                sceneIdx={idx}
                sceneWords={sceneWords}
                sceneTiming={t}
                baseDurationFrames={baseDur}
                exitTransition={nextScene ? nextScene.transition : null}
                visualStyle={resolvedStyle}
                directionMode={resolvedDirectionMode}
              />
            </Sequence>
          </React.Fragment>
        );
      })}

      {/* Persistent Top HUD */}
      <div
        style={{
          position: "absolute",
          top: 196,
          left: 80,
          right: 80,
          zIndex: 40,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: bottomCaptionOpacity,
          pointerEvents: "none",
        }}
      >
        {isThread ? (
          <BrandProfileLockup darkSurface={hudDarkSurface} />
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
                fontSize: 17,
                fontWeight: 700,
                color: PALETTE.lime,
                backgroundColor: PALETTE.carbon,
                border: `1px solid ${hudDarkSurface ? "rgba(182, 242, 60, 0.42)" : PALETTE.carbon}`,
                padding: "6px 14px",
                borderRadius: 999,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: PALETTE.lime }} />
              {activeScene?.tag || `0${activeIdx + 1}`}
            </span>
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
                fontSize: 16,
                color: hudDarkSurface ? "rgba(255,255,255,0.62)" : "rgba(7,13,23,0.62)",
                fontWeight: 700,
              }}
            >
              {String(activeIdx + 1).padStart(2, "0")}/{String(scenes.length).padStart(2, "0")}
            </span>
          </div>
        )}
        {!isThread ? <BrandSignature darkSurface={hudDarkSurface} height={26} /> : null}
      </div>

      {/* Persistent Bottom Safe-Zone: Kinetic Captions + Progress Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 390,
          left: 80,
          right: 80,
          zIndex: 40,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          alignItems: "center",
          opacity: bottomCaptionOpacity,
          pointerEvents: "none",
        }}
      >
        <KineticCaption
          words={alignment.display_words}
          currentTimeS={currentTimeS}
          captionMode={resolvedCaptionMode}
          surface={activeSurface}
        />

        <div style={{ width: "100%", display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              flex: 1,
              height: 4,
              backgroundColor: hudDarkSurface ? "rgba(255,255,255,0.16)" : "rgba(7,13,23,0.18)",
              borderRadius: 99,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${overallProgressPct.toFixed(2)}%`,
                height: "100%",
                backgroundColor: activeSurface === "lime" ? PALETTE.carbon : PALETTE.lime,
              }}
            />
          </div>
          <span
            style={{
              fontFamily: FONT_DISPLAY,
                fontVariantNumeric: "tabular-nums",
              fontSize: 14,
              color: hudDarkSurface ? "rgba(255,255,255,0.58)" : "rgba(7,13,23,0.64)",
              fontWeight: 600,
            }}
          >
            CVM Res. 20/2021 • Educativo
          </span>
        </div>
      </div>

      {showSafeZone ? <SafeZoneOverlay /> : null}
    </div>
  );
};
