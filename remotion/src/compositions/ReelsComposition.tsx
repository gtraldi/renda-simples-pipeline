import React from "react";
import {
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  BrandProfileLockup,
  BrandSeamDivider,
  BrandSignature,
} from "../components/BrandShell";
import { RichText } from "../components/DynamicVisuals";
import {
  ReelsActStage,
  resolveSceneActType,
} from "../components/reels/acts";
import {
  CameraRigLayer,
  EditorialTicker,
  FluidEditorialSurface,
  resolveActionFrame,
} from "../components/reels/primitives";
import {
  DisplayWordTiming,
  FONT_DISPLAY,
  PALETTE,
  REELS_SAFE_ZONE,
  REELS_STAGE,
  ReelPreset,
  ReelsActType,
  ReelsCaptionMode,
  ReelsSceneData,
  ReelsTransitionMode,
  ReelsVideoCompProps,
  SceneTiming,
  UnifiedVisualStyle,
  normalizeVisualStyle,
} from "../theme/tokens";

const SafeZoneOverlay: React.FC = () => (
  <div style={{ position: "absolute", inset: 0, zIndex: 99, pointerEvents: "none" }}>
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: REELS_SAFE_ZONE.SAFE_TOP, backgroundColor: "rgba(225, 29, 72, 0.22)", borderBottom: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: REELS_SAFE_ZONE.SAFE_BOTTOM, backgroundColor: "rgba(225, 29, 72, 0.22)", borderTop: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", top: REELS_SAFE_ZONE.SAFE_TOP, bottom: REELS_SAFE_ZONE.SAFE_BOTTOM, left: 0, width: REELS_SAFE_ZONE.SAFE_LEFT, backgroundColor: "rgba(225, 29, 72, 0.16)", borderRight: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", top: REELS_SAFE_ZONE.SAFE_TOP, bottom: REELS_SAFE_ZONE.SAFE_BOTTOM, right: 0, width: REELS_SAFE_ZONE.SAFE_RIGHT, backgroundColor: "rgba(225, 29, 72, 0.22)", borderLeft: "2px dashed #E11D48" }} />
    <div style={{ position: "absolute", top: REELS_SAFE_ZONE.CAPTION_TOP, height: REELS_SAFE_ZONE.CAPTION_HEIGHT, left: REELS_SAFE_ZONE.SAFE_LEFT, right: REELS_SAFE_ZONE.SAFE_RIGHT, border: "2px dashed #B6F23C", backgroundColor: "rgba(182, 242, 60, 0.08)" }} />
  </div>
);

function resolveReelPreset(reelPreset?: string | null, directionMode?: string | null): ReelPreset {
  const key = String(reelPreset || directionMode || "").trim().toLowerCase();
  if (key === "motion_explainer" || key === "motion_graphics" || key === "kinetic_punch") {
    return "motion_explainer";
  }
  return "editorial_news";
}

/** Resolves effective scene surface ("dark" #070D17, "paper" #F6F5F1, or "lime" #B6F23C). */
function resolveSceneSurface(
  scene: ReelsSceneData | undefined,
  visualStyle: UnifiedVisualStyle,
): "dark" | "paper" | "lime" {
  if (!scene) return visualStyle === "editorial_split" ? "paper" : "dark";
  if (scene.visual_data?.theme === "lime" || scene.surface_theme === "lime") return "lime";
  if (scene.surface_theme === "paper") return "paper";
  if (scene.surface_theme === "dark") return "dark";
  return visualStyle === "editorial_split" ? "paper" : "dark";
}

/** Renders headline with white/carbon highlight strips + lime ==accent== (editorial_grifado). */
const HighlightedHeadline: React.FC<{
  text: string;
  fontSize?: number;
  align?: "left" | "center";
  darkSurface?: boolean;
}> = ({ text, fontSize = 46, align = "left", darkSurface = true }) => {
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

const TRANSITION_FRAMES = 10;

const SELF_HEADLINED_ACTS: ReadonlySet<ReelsActType> = new Set([
  "FullBleedEditorial",
  "KineticContrast",
  "ClosingCTA",
]);

const SceneVisualLayer: React.FC<{
  scene: ReelsSceneData;
  actType: ReelsActType;
  actionFrame: number;
  sceneIdx: number;
  sceneWords: DisplayWordTiming[];
  sceneTiming?: SceneTiming;
  baseDurationFrames: number;
  enterTransition: ReelsTransitionMode;
  exitTransition: ReelsTransitionMode | null;
  visualStyle: UnifiedVisualStyle;
  hasTopTicker: boolean;
}> = ({
  scene,
  actType,
  actionFrame,
  sceneIdx,
  sceneWords,
  sceneTiming,
  baseDurationFrames,
  enterTransition,
  exitTransition,
  visualStyle,
  hasTopTicker,
}) => {
  const localFrame = useCurrentFrame();
  const surface = resolveSceneSurface(scene, visualStyle);
  const darkSurface = surface === "dark";
  const isFullBleed = actType === "FullBleedEditorial";
  const ownsHeadline = SELF_HEADLINED_ACTS.has(actType);
  const isSplitStyle = visualStyle === "editorial_split_dark" || visualStyle === "editorial_split";
  const isGrifado = visualStyle === "editorial_grifado";
  const isThreadStyle = visualStyle === "social_thread";
  const stageTop = hasTopTicker ? REELS_STAGE.tickerStageTop : REELS_STAGE.top;
  const stageHeight = hasTopTicker ? REELS_STAGE.tickerStageHeight : REELS_STAGE.height;
  const stageT = interpolate(localFrame, [0, Math.max(30, baseDurationFrames)], [0, 1], {
    extrapolateRight: "clamp",
  });
  const stageDriftScale =
    scene.camera_move === "pull_out" ? 1.0 - 0.028 * stageT : 0.972 + 0.028 * stageT;

  return (
    <CameraRigLayer
      sceneIdx={sceneIdx}
      durationFrames={baseDurationFrames}
      transition={enterTransition}
      exitTransition={exitTransition}
      cameraMove={scene.camera_move || "push_in"}
      enableMicroDrift={isFullBleed}
    >
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", fontFamily: FONT_DISPLAY }}>
        <FluidEditorialSurface
          surface={surface}
          durationFrames={baseDurationFrames}
          cameraMove={scene.camera_move || "push_in"}
          hairlineTop={stageTop - 4}
        />

        {isSplitStyle && !ownsHeadline ? (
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

        {isFullBleed ? (
          <ReelsActStage
            actType={actType}
            scene={scene}
            surface={surface}
            durationFrames={baseDurationFrames}
            actionFrame={actionFrame}
            sceneWords={sceneWords}
            sceneTiming={sceneTiming}
            visualStyle={visualStyle}
            sceneIdx={sceneIdx}
          />
        ) : (
          <div
            style={{
              position: "absolute",
              top: stageTop,
              left: REELS_STAGE.left,
              width: REELS_STAGE.width,
              height: stageHeight,
              display: "flex",
              flexDirection: "column",
              justifyContent: ownsHeadline ? "center" : "flex-start",
              gap: 20,
              overflow: "hidden",
            }}
          >
            {isSplitStyle && !ownsHeadline ? (
              <div style={{ marginBottom: 2 }}>
                <BrandSeamDivider />
              </div>
            ) : null}

            <div
              style={
                isThreadStyle && !ownsHeadline
                  ? {
                      borderLeft: `3.5px solid ${PALETTE.lime}`,
                      paddingLeft: 24,
                      flex: 1,
                      minHeight: 0,
                      width: "100%",
                      display: "flex",
                      flexDirection: "column",
                      gap: 20,
                    }
                  : {
                      flex: 1,
                      minHeight: 0,
                      width: "100%",
                      display: "flex",
                      flexDirection: "column",
                      gap: 20,
                    }
              }
            >
              {!ownsHeadline ? (
                isGrifado && surface !== "lime" ? (
                  <HighlightedHeadline
                    text={scene.headline}
                    fontSize={sceneIdx === 0 ? 48 : 42}
                    align="left"
                    darkSurface={darkSurface}
                  />
                ) : (
                  <div
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontSize: sceneIdx === 0 ? 50 : 42,
                      fontWeight: 800,
                      lineHeight: 1.15,
                      letterSpacing: "-0.025em",
                      color: darkSurface ? PALETTE.white : PALETTE.carbon,
                      textAlign: isSplitStyle ? "center" : "left",
                    }}
                  >
                    <RichText
                      text={scene.headline}
                      strongColor={darkSurface ? PALETTE.lime : PALETTE.carbon}
                    />
                  </div>
                )
              ) : null}

              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  width: "100%",
                  display: "flex",
                  flexDirection: "column",
                  transform: `scale(${stageDriftScale.toFixed(4)})`,
                  transformOrigin: "50% 50%",
                  willChange: "transform",
                }}
              >
                <ReelsActStage
                  actType={actType}
                  scene={scene}
                  surface={surface}
                  durationFrames={baseDurationFrames}
                  actionFrame={actionFrame}
                  sceneWords={sceneWords}
                  sceneTiming={sceneTiming}
                  visualStyle={visualStyle}
                  sceneIdx={sceneIdx}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </CameraRigLayer>
  );
};

export const ReelsComposition: React.FC<ReelsVideoCompProps> = ({
  topic,
  reelPreset,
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
  const resolvedPreset = resolveReelPreset(reelPreset, directionMode);
  const resolvedCaptionMode: ReelsCaptionMode =
    captionMode === "highlighted_strip" ? "highlighted_strip" : "progressive_clean";
  const timingByIndex = new Map(alignment.scenes.map((s) => [s.scene_index, s]));
  const resolvedBgm =
    bgmTrack && bgmTrack !== "none"
      ? /\.(mp3|wav)$/i.test(bgmTrack)
        ? `bgm/${bgmTrack}`
        : `bgm/${bgmTrack}.mp3`
      : null;
  const isThread = resolvedStyle === "social_thread";

  let activeIdx = 0;
  for (let i = 0; i < scenes.length; i++) {
    const t = timingByIndex.get(scenes[i].index) || alignment.scenes[i];
    if (t && frame >= t.start_frame) {
      activeIdx = i;
    }
  }
  const activeScene = scenes[activeIdx] || scenes[0];
  const activeAct = resolveSceneActType(activeScene);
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
  const hudDarkSurface = activeSurface === "dark" || activeAct === "FullBleedEditorial";
  const currentTimeS = frame / fps;
  const overallProgressPct = Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames)) * 100));

  const tickerItems = [
    topic,
    ...scenes
      .slice(0, -1)
      .map((s) => (s.highlight_value ? `${s.tag}: ${s.highlight_value}` : s.tag))
      .filter(Boolean),
  ];

  const showTicker =
    resolvedPreset === "motion_explainer" &&
    activeAct !== "FullBleedEditorial" &&
    activeAct !== "ClosingCTA";

  return (
    <div style={{ position: "relative", width: 1080, height: 1920, backgroundColor: PALETTE.carbon, overflow: "hidden" }}>
      {audioFile ? <Audio src={staticFile(audioFile)} volume={1.0} /> : null}

      {resolvedBgm ? (
        <Audio
          src={staticFile(resolvedBgm)}
          loop
          volume={(f) => {
            const tS = f / fps;
            const isSpeaking = alignment.display_words.some(
              (w) => tS >= w.start_s - 0.12 && tS <= w.end_s + 0.18,
            );
            const targetVol = isSpeaking ? 0.04 : 0.08;
            const fadeIn = interpolate(f, [0, Math.round(fps * 0.6)], [0, targetVol], { extrapolateRight: "clamp" });
            const fadeOut = interpolate(
              f,
              [Math.max(0, durationInFrames - Math.round(fps * 1.2)), durationInFrames],
              [targetVol, 0],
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
        const prevScene = idx > 0 ? scenes[idx - 1] : null;
        const nextScene = scenes[idx + 1];
        const currSurf = resolveSceneSurface(scene, resolvedStyle);
        const prevSurf = prevScene ? resolveSceneSurface(prevScene, resolvedStyle) : null;
        const nextSurf = nextScene ? resolveSceneSurface(nextScene, resolvedStyle) : null;
        const prevAct = prevScene ? resolveSceneActType(prevScene) : null;
        const enterTransition: ReelsTransitionMode =
          prevSurf !== null && prevSurf !== currSurf ? "contrast_flip" : scene.transition;
        const nextCutsClean =
          !nextScene || nextScene.transition === "contrast_flip" || (nextSurf !== null && nextSurf !== currSurf);
        const exitPad =
          !nextCutsClean && t.end_frame < durationInFrames
            ? Math.min(TRANSITION_FRAMES, durationInFrames - t.end_frame)
            : 0;
        const exitTransition: ReelsTransitionMode | null = !nextScene
          ? null
          : nextCutsClean
            ? "contrast_flip"
            : nextScene.transition;
        const sceneWords = alignment.display_words.filter((w) => w.scene_index === scene.index);
        const actType = resolveSceneActType(scene);
        const actionFrame = resolveActionFrame(t, sceneWords, baseDur, scene.action_word, fps);
        const sceneHasTicker =
          resolvedPreset === "motion_explainer" &&
          actType !== "FullBleedEditorial" &&
          actType !== "ClosingCTA";

        const cue = scene.sfx_cue || scene.sfx || "whoosh";
        const transitionWhoosh =
          cue !== "none" && idx > 0 && (actType !== prevAct || currSurf !== prevSurf);
        const impactCue = cue === "whoosh" ? "pop" : cue;
        const impactStart = Math.min(t.end_frame - 8, t.start_frame + actionFrame);
        const payloadObj = (scene.act_payload && typeof scene.act_payload === "object" ? scene.act_payload : {}) as Record<string, any>;
        const tickCount =
          cue === "none"
            ? 0
            : actType === "TerminalRiskPanel"
              ? Math.min(4, Array.isArray(payloadObj.rows) && payloadObj.rows.length > 0 ? payloadObj.rows.length : 3)
              : actType === "BreakingDataChart" &&
                  (payloadObj.layout_variant === "vertical_bars" || payloadObj.chart_kind === "bars")
                ? Math.min(3, Array.isArray(payloadObj.points) && payloadObj.points.length > 0 ? payloadObj.points.length : 2)
                : 0;

        return (
          <React.Fragment key={scene.index}>
            {transitionWhoosh ? (
              <Sequence from={t.start_frame} durationInFrames={Math.min(baseDur, 20)}>
                <Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} />
              </Sequence>
            ) : null}
            {cue !== "none" && impactStart >= t.start_frame ? (
              <Sequence from={impactStart} durationInFrames={Math.min(baseDur, 20)}>
                <Audio src={staticFile(`sfx/${impactCue}.wav`)} volume={impactCue === "tick" ? 0.35 : 0.6} />
              </Sequence>
            ) : null}
            {Array.from({ length: tickCount }).map((_, k) => {
              const tickFrame = t.start_frame + k * 6;
              if (tickFrame >= t.end_frame - 6) return null;
              return (
                <Sequence key={`tick-${k}`} from={tickFrame} durationInFrames={10}>
                  <Audio src={staticFile("sfx/tick.wav")} volume={0.35} />
                </Sequence>
              );
            })}
            <Sequence from={t.start_frame} durationInFrames={baseDur + exitPad}>
              <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
                <SceneVisualLayer
                  scene={scene}
                  actType={actType}
                  actionFrame={actionFrame}
                  sceneIdx={idx}
                  sceneWords={sceneWords}
                  sceneTiming={t}
                  baseDurationFrames={baseDur}
                  enterTransition={enterTransition}
                  exitTransition={exitTransition}
                  visualStyle={resolvedStyle}
                  hasTopTicker={sceneHasTicker}
                />
              </div>
            </Sequence>
          </React.Fragment>
        );
      })}

      {showTicker ? (
        <EditorialTicker items={tickerItems} surface={activeSurface} top={REELS_SAFE_ZONE.SAFE_TOP} />
      ) : null}

      {/* Persistent Top HUD (always >= SAFE_TOP=180, never collides with EditorialTicker) */}
      <div
        style={{
          position: "absolute",
          top: showTicker ? 212 : 182,
          left: REELS_SAFE_ZONE.SAFE_LEFT,
          right: REELS_SAFE_ZONE.SAFE_LEFT,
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

      {/* Persistent Bottom Safe-Zone: Exclusive Karaoke Band y=1360..1520, right=140 */}
      <div
        style={{
          position: "absolute",
          top: REELS_SAFE_ZONE.CAPTION_TOP,
          height: REELS_SAFE_ZONE.CAPTION_HEIGHT,
          left: REELS_SAFE_ZONE.SAFE_LEFT,
          right: REELS_SAFE_ZONE.SAFE_RIGHT,
          zIndex: 40,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 10,
          alignItems: "center",
          opacity: bottomCaptionOpacity,
          pointerEvents: "none",
        }}
      >
        <KineticCaption
          words={alignment.display_words}
          currentTimeS={currentTimeS}
          captionMode={resolvedCaptionMode}
          surface={activeAct === "FullBleedEditorial" ? "dark" : activeSurface}
        />

        {activeAct !== "FullBleedEditorial" ? (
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
        ) : null}
      </div>

      {showSafeZone ? <SafeZoneOverlay /> : null}
    </div>
  );
};
