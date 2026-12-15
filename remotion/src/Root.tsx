import React from "react";
import { Composition } from "remotion";
import { CarouselSlideComposition } from "./compositions/CarouselSlideComposition";
import { RadarPostComposition } from "./compositions/RadarPostComposition";
import { ReelsComposition } from "./compositions/ReelsComposition";
import {
  CarouselSlideCompProps,
  RadarPostCompProps,
  ReelsVideoCompProps,
} from "./theme/tokens";

const DEFAULT_CAROUSEL_PROPS: CarouselSlideCompProps = {
  topic: "Poupança vs CDB 100% CDI",
  totalSlides: 7,
  visualStyle: "editorial_fullbleed",
  signaturePosition: "auto",
  footerTag: "DADOS OFICIAIS BCB • EDUCAÇÃO",
  slide: {
    index: 1,
    archetype: "cover_hook",
    kicker: "SELIC META • BANCO CENTRAL",
    headline: "R$ 10.000 parados custam caro em 12 meses",
    body_text: "Compare Poupança e CDB 100% CDI com taxas oficiais de hoje.",
    highlight_metric: "+R$ 510",
    highlight_label: "Diferença líquida estimada",
    prop_id: null,
    swipe_hook: "Deslize para ver a conta",
  },
};

const DEFAULT_RADAR_PROPS: RadarPostCompProps = {
  visual_style: "editorial_fullbleed",
  signature_position: "auto",
  media_layout: "auto",
  footer_tag: "DADOS OFICIAIS BCB • EDUCAÇÃO",
  kicker: "RADAR ECONÔMICO • BCB",
  headline: "Selic em 14,75% mantém juro real elevado na renda fixa",
  hero_number: "+9,40%",
  hero_label: "Juro real do CDI acima do IPCA 12m",
  summary_lines: [
    "Com **CDI em 14,65% a.a.**, aplicações conservadoras superam a inflação com folga.",
  ],
  comparison_items: [
    { label: "CDI Anual", value: 14.65, display_value: "14,65%", accent: true },
    { label: "IPCA 12m", value: 4.8, display_value: "4,80%", accent: false },
  ],
  source_label: "Fonte: Banco Central do Brasil (SGS)",
};

const DEFAULT_REELS_PROPS: ReelsVideoCompProps = {
  topic: "Preview Renda Simples",
  reelPreset: "motion_explainer",
  directionMode: "motion_explainer",
  visualStyle: "editorial_grifado",
  bgmTrack: "editorial_pulse",
  audioFile: "",
  showSafeZone: false,
  scenes: [
    {
      index: 1,
      tag: "01 // GANCHO",
      headline: "R$ 10.000 na ==Poupança== custam caro em 12 meses",
      highlight_value: "R$ 10.000",
      sub_label: "Simulação em 12 meses",
      act_type: "KineticContrast",
      act_payload: {
        false_premise: "Poupança protege seu dinheiro",
        true_premise: "Você deixa rendimento na mesa",
        strike_style: "danger_strike",
      },
      action_word: "Poupança",
      sfx_cue: "pop",
      prop_id: null,
      transition: "push",
      sfx: "pop",
    },
  ],
  alignment: {
    fps: 60,
    total_duration_s: 3,
    total_frames: 180,
    scenes: [
      { scene_index: 1, start_s: 0, end_s: 3, start_frame: 0, end_frame: 180, action_frame: 81 },
    ],
    display_words: [
      { word: "R$", start_s: 0, end_s: 0.4, scene_index: 1 },
      { word: "10.000", start_s: 0.4, end_s: 0.9, scene_index: 1 },
      { word: "na", start_s: 0.9, end_s: 1.2, scene_index: 1 },
      { word: "Poupança?", start_s: 1.2, end_s: 2.2, scene_index: 1 },
    ],
  },
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CarouselSlide"
        component={CarouselSlideComposition as React.FC<any>}
        durationInFrames={1}
        fps={1}
        width={1080}
        height={1350}
        defaultProps={DEFAULT_CAROUSEL_PROPS}
      />

      <Composition
        id="RadarPost"
        component={RadarPostComposition as React.FC<any>}
        durationInFrames={1}
        fps={1}
        width={1080}
        height={1350}
        defaultProps={DEFAULT_RADAR_PROPS}
      />

      <Composition
        id="ReelsVideo"
        component={ReelsComposition as React.FC<any>}
        durationInFrames={180}
        fps={60}
        width={1080}
        height={1920}
        defaultProps={DEFAULT_REELS_PROPS}
        calculateMetadata={({ props }) => {
          const typed = props as unknown as ReelsVideoCompProps;
          const totalFrames = Math.max(60, typed?.alignment?.total_frames || 180);
          return {
            durationInFrames: totalFrames,
            fps: typed?.alignment?.fps || 60,
            width: 1080,
            height: 1920,
          };
        }}
      />
    </>
  );
};
