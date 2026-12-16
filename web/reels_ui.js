import {
  $,
  countWords,
  el,
} from "./dom_utils.js";

export const REELS_PRESETS = [
  { id: "editorial_news", label: "Editorial News (Fotos, prints e evidências)" },
  { id: "motion_explainer", label: "Motion Explainer (Dados, metáforas e gráficos)" },
];

export function normalizeReelPreset(raw) {
  const key = String(raw || "").trim().toLowerCase();
  if (key === "motion_explainer" || key === "motion_graphics" || key === "kinetic_punch") {
    return "motion_explainer";
  }
  return "editorial_news";
}

export const REELS_CAPTION_MODES = [
  { id: "progressive_clean", label: "Legenda Cinética Limpa (Palavra Ativa em Lima)" },
  { id: "highlighted_strip", label: "Faixa Grifada (Contraste Máximo)" },
];

export const REELS_BGM_TRACKS = [
  { id: "editorial_pulse", label: "Editorial Pulse" },
  { id: "calm_ambient", label: "Calm Ambient" },
  { id: "none", label: "Sem trilha (somente voz)" },
];

let cachedBgmTracks = null;

function defaultTrackForPreset(tracks, preset) {
  const realTracks = (tracks || []).filter((t) => t.id !== "none");
  if (!realTracks.length) return "none";
  const idx = preset === "motion_explainer" && realTracks.length > 1 ? 1 : 0;
  return realTracks[idx].id;
}

function hydrateBgmSelect(selectEl, currentId, onTracksReady) {
  const renderOptions = (tracks, activeId) => {
    selectEl.replaceChildren(
      ...tracks.map((b) => el("option", { value: b.id, selected: activeId === b.id }, b.label)),
    );
    if ("value" in selectEl) selectEl.value = activeId;
  };
  const initialTracks = cachedBgmTracks || REELS_BGM_TRACKS;
  renderOptions(initialTracks, currentId);
  if (cachedBgmTracks || typeof fetch !== "function") {
    if (onTracksReady) onTracksReady(initialTracks);
    return;
  }
  fetch("/api/reels/bgm-tracks")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.tracks) && data.tracks.length > 0) {
        cachedBgmTracks = data.tracks;
        const ids = new Set(cachedBgmTracks.map((t) => t.id));
        const nextId = ids.has(currentId) ? currentId : cachedBgmTracks[0].id;
        renderOptions(cachedBgmTracks, nextId);
        if (onTracksReady) onTracksReady(cachedBgmTracks, nextId);
      }
    })
    .catch(() => {});
}

export const REELS_VOICE_PACES = [
  { id: 0.94, label: "Calmo / didático (0.94x)" },
  { id: 1.0, label: "Natural claro — Recomendado (1.00x)" },
  { id: 1.06, label: "Dinâmico leve (1.06x)" },
];

export const REELS_TRANSITIONS = [
  { id: "camera_pan", label: "Panorâmica sequencial" },
  { id: "contrast_flip", label: "Corte seco no respiro" },
  { id: "push", label: "Empurrão tela cheia (100%)" },
  { id: "whip", label: "Whip-pan rápido" },
  { id: "slide", label: "Deslizamento limpo" },
  { id: "dissolve", label: "Dissolve suave" },
];

export const REELS_SFX_OPTIONS = [
  { id: "whoosh", label: "Whoosh (transição)" },
  { id: "pop", label: "Pop (destaque)" },
  { id: "tick", label: "Tick (dado)" },
  { id: "none", label: "Sem efeito" },
];

const ACT_LABELS = {
  FullBleedEditorial: "Mídia Editorial Sangrada",
  EvidenceSpotlight: "Evidência / Print Focado",
  MultiImageGrid: "Destaque Multi-Entidade",
  KineticContrast: "Contraste Tipográfico (Tela Cheia)",
  DominoChain: "Cadeia Causal (Dominós)",
  StressFracture: "Ponto de Ruptura (Fissura)",
  BreakingDataChart: "Gráfico Dinâmico de Dados",
  TerminalRiskPanel: "Painel Analítico de Risco",
  ClosingCTA: "Fechamento com CTA da Marca",
  KineticBeat: "Impacto Tipográfico (Tela Cheia)",
  GenerativeMotion: "Motion Vetorial Sob Medida",
  ProgressiveLineChart: "Curva Matemática Animada",
  AnimatedVersusDuel: "Comparativo Proporcional",
  AnimatedNodeNetwork: "Mapa de Conexões SVG",
  MechanismFlow: "Fluxo Causal Animado",
  GuidedEvidenceTour: "Evidência / Recorte Focado",
  SplitMediaEditorial: "Mídia Editorial Sangrada",
  MediaShowcase: "Mídia Editorial Sangrada",
  NewsClipping: "Manchete Editorial",
  SocialQuote: "Citação Verificada",
  SpotlightLadder: "Escada de Destaques",
  TimelineCounter: "Linha do Tempo",
  HeroThesisBoard: "Tese Principal",
};

const LAYOUT_LABELS = {
  radial_gauge: "Anel Radial",
  balance_scale: "Balança Vetorial",
  concentric_ripple: "Ondas Concêntricas",
  vertical_pillars: "Colunas Verticais",
  funnel_flow: "Funil de Fluxo",
  connected_canvas: "Mapa Conectado",
};

const DEFAULT_STRESS_TEST =
  "O CDB 100% CDI com liquidez D+0 e cobertura do FGC supera a Poupança mesmo após o Imposto de Renda, enquanto o Tesouro IPCA+ protege seu poder de compra no longo prazo.";

function estimateSceneSeconds(scene, pace = 1.0) {
  const words = (scene.spoken_segments || []).reduce(
    (acc, seg) => acc + countWords(seg.spoken_text || seg.display_text || ""),
    0,
  );
  const wps = 2.3 * Math.max(0.85, Math.min(1.25, Number(pace) || 1.0));
  return Math.max(2.0, words / wps);
}

function estimateDurationSeconds(payload) {
  const pace = Number(payload.voice_pace || 1.0);
  const total = (payload.scenes || []).reduce((acc, sc) => acc + estimateSceneSeconds(sc, pace), 0);
  return Math.round(total);
}

function formatClock(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function renderReelsStep2Options(container, stateObj, deps = {}, onChange) {
  container.replaceChildren();
  const initialPreset = normalizeReelPreset(
    stateObj.step2ReelsDirectionMode || stateObj.reelPreset || stateObj.directionMode,
  );
  stateObj.step2ReelsDirectionMode = initialPreset;
  stateObj.reelPreset = initialPreset;
  stateObj.directionMode = initialPreset;
  const initialCaption = stateObj.step2ReelsCaptionMode || stateObj.captionMode || "progressive_clean";
  stateObj.step2ReelsCaptionMode = initialCaption;
  stateObj.captionMode = initialCaption;
  const initialBgm =
    stateObj.step2ReelsBgmTrack ||
    stateObj.bgmTrack ||
    defaultTrackForPreset(cachedBgmTracks || REELS_BGM_TRACKS, initialPreset);
  stateObj.step2ReelsBgmTrack = initialBgm;
  stateObj.bgmTrack = initialBgm;

  const directorCard = el("div", { className: "item-card", style: "margin-bottom:0.85rem;padding:1rem 1.15rem;" }, [
    el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;" }, [
      el("div", {}, [
        el("span", { className: "item-badge" }, "Diretor Inteligente Adaptativo (9:16 • 60fps)"),
        el("h4", { style: "margin:0.45rem 0 0.25rem;font-size:1.02rem;" }, "Vídeo contínuo guiado pelo áudio — 2 Presets Oficiais"),
        el(
          "p",
          { className: "field-hint", style: "margin:0;" },
          "Escolha entre Editorial News (protagonismo de fotos sangradas e prints com pan & zoom) ou Motion Explainer (metáforas visuais, gráficos progressivos e tipografia de tela cheia).",
        ),
      ]),
      deps.openVoiceLab
        ? el(
            "button",
            {
              type: "button",
              className: "btn-secondary",
              onClick: () => deps.openVoiceLab(),
            },
            "Voz & Glossário",
          )
        : null,
    ]),
  ]);

  const bgmSelect = el("select", {
    onChange: (e) => {
      stateObj.step2BgmManual = true;
      stateObj.step2ReelsBgmTrack = e.target.value;
      stateObj.bgmTrack = e.target.value;
      if (onChange) onChange();
    },
  });
  hydrateBgmSelect(bgmSelect, stateObj.bgmTrack, (tracks, resolvedId) => {
    const nextBgm = stateObj.step2BgmManual
      ? resolvedId || stateObj.bgmTrack
      : defaultTrackForPreset(tracks, stateObj.step2ReelsDirectionMode);
    stateObj.step2ReelsBgmTrack = nextBgm;
    stateObj.bgmTrack = nextBgm;
    bgmSelect.replaceChildren(
      ...tracks.map((b) => el("option", { value: b.id, selected: nextBgm === b.id }, b.label)),
    );
  });

  const controls = el("div", { className: "row-3" }, [
    el("div", { className: "field" }, [
      el("label", {}, "Preset oficial de Reels"),
      el(
        "select",
        {
          onChange: (e) => {
            const nextPreset = normalizeReelPreset(e.target.value);
            stateObj.step2ReelsDirectionMode = nextPreset;
            stateObj.reelPreset = nextPreset;
            stateObj.directionMode = nextPreset;
            if (!stateObj.step2BgmManual) {
              const tracks = cachedBgmTracks || REELS_BGM_TRACKS;
              const rotated = defaultTrackForPreset(tracks, nextPreset);
              stateObj.step2ReelsBgmTrack = rotated;
              stateObj.bgmTrack = rotated;
              bgmSelect.replaceChildren(
                ...tracks.map((b) => el("option", { value: b.id, selected: rotated === b.id }, b.label)),
              );
            }
            if (onChange) onChange();
          },
        },
        REELS_PRESETS.map((p) =>
          el("option", { value: p.id, selected: stateObj.step2ReelsDirectionMode === p.id }, p.label),
        ),
      ),
    ]),
    el("div", { className: "field" }, [
      el("label", {}, "Estilo da legenda sincronizada"),
      el(
        "select",
        {
          onChange: (e) => {
            stateObj.step2ReelsCaptionMode = e.target.value;
            stateObj.captionMode = e.target.value;
            if (onChange) onChange();
          },
        },
        REELS_CAPTION_MODES.map((c) =>
          el("option", { value: c.id, selected: stateObj.captionMode === c.id }, c.label),
        ),
      ),
    ]),
    el("div", { className: "field" }, [
      el("label", {}, "Trilha ambiente"),
      bgmSelect,
    ]),
  ]);

  container.appendChild(directorCard);
  container.appendChild(controls);
}

export function populateReelsGuidePanel(panel) {
  if (!panel) return;
  panel.replaceChildren(
    el("div", { className: "guide-section" }, [
      el("h4", {}, "Como funciona o Diretor Inteligente de Reels (9:16 • 60fps)"),
      el(
        "p",
        { className: "field-hint" },
        "Reels são produzidos como vídeo contínuo guiado pela narração — nunca como apresentação de slides. A exportação entrega exclusivamente o arquivo MP4 final e a legenda pronta.",
      ),
      el("div", { className: "guide-list", style: "display:grid;gap:0.6rem;margin-top:0.75rem;" }, [
        el("div", { className: "item-card", style: "padding:0.85rem 1rem;" }, [
          el("strong", {}, "1. Sincronia palavra a palavra no áudio"),
          el("p", { className: "field-hint", style: "margin:0.25rem 0 0;" }, "Cada corte de cena, entrada de dado e destaque na legenda acompanha o timestamp real da fala em 1.00x natural."),
        ]),
        el("div", { className: "item-card", style: "padding:0.85rem 1rem;" }, [
          el("strong", {}, "2. Atos visuais de tela cheia sem sobrecarga"),
          el("p", { className: "field-hint", style: "margin:0.25rem 0 0;" }, "Alternância automática entre impacto tipográfico, gráficos matematicamente fiéis, diagramas SVG causais e mídia editorial sangrada sem fundo borrado em caixa."),
        ]),
        el("div", { className: "item-card", style: "padding:0.85rem 1rem;" }, [
          el("strong", {}, "3. Transições cinematográficas limpas"),
          el("p", { className: "field-hint", style: "margin:0.25rem 0 0;" }, "Corte seco no respiro acústico e transições de tela inteira (100%) sem sobreposição fantasma de textos e sem tremor sub-pixel."),
        ]),
      ]),
    ]),
  );
}

export function renderReelsEditor(payload, deps) {
  const {
    state,
    buildAiItemAdjuster,
    saveWorkingPayload,
    selectDeliverable,
    showStatus,
    openVoiceLab,
  } = deps;

  const resolvedPreset = normalizeReelPreset(payload.reel_preset || payload.direction_mode);
  payload.reel_preset = resolvedPreset;
  payload.direction_mode = resolvedPreset;
  payload.caption_mode = payload.caption_mode || "progressive_clean";
  payload.bgm_track = payload.bgm_track || "editorial_pulse";
  payload.voice_pace = Number(payload.voice_pace || 1.0);

  const container = $("editor-container");
  container.replaceChildren();

  let showSafeZone = Boolean(state.reelsShowSafeZone);
  let forceAudio = Boolean(state.reelsForceAudio);

  const formatDurationBadge = () => {
    const secs = estimateDurationSeconds(payload);
    const n = (payload.scenes || []).length;
    const status = secs < 40 ? " • Curto (<40s)" : secs > 150 ? " • Longo (>2m30)" : " • Ritmo ideal";
    return `~${secs}s • ${n} cenas${status}`;
  };
  const durationBadge = el("span", { className: "word-counter" }, formatDurationBadge());
  const costInfo = state.activeDeliverable?.cost_summary;
  const costBadge = costInfo
    ? el("span", { className: "word-counter", title: "Custo acumulado desta pauta/Reels" }, `Custo deste Reel: US$ ${Number(costInfo.total_usd || 0).toFixed(4)}`)
    : null;

  const toggleAllScenesBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      "aria-expanded": "false",
      onClick: () => {
        const allDetails = Array.from(container.querySelectorAll("details[data-scene-detail]"));
        const expand = toggleAllScenesBtn.getAttribute("aria-expanded") !== "true";
        allDetails.forEach((d) => { d.open = expand; });
        toggleAllScenesBtn.setAttribute("aria-expanded", String(expand));
        toggleAllScenesBtn.textContent = expand ? "Recolher ajustes técnicos" : "Expandir ajustes técnicos";
      },
    },
    "Expandir ajustes técnicos",
  );

  const audioMetaSpan = el(
    "span",
    { className: "studio-collapse-meta" },
    `${payload.caption_mode === "highlighted_strip" ? "Legenda grifada" : "Legenda limpa"} • ${Number(payload.voice_pace || 1.0).toFixed(2)}x`,
  );

  const globalCard = el("article", { className: "item-card reels-global-card" }, [
    el("div", { className: "item-card-head" }, [
      el("span", { className: "item-badge" }, "Diretor Inteligente de Vídeo (9:16 • 60fps)"),
      el("div", { style: "display:flex;align-items:center;gap:10px;flex-wrap:wrap;" }, [
        durationBadge,
        ...(costBadge ? [costBadge] : []),
        toggleAllScenesBtn,
        el(
          "button",
          {
            type: "button",
            className: "btn-secondary",
            onClick: () => openVoiceLab && openVoiceLab(),
          },
          "Voz & Glossário",
        ),
      ]),
    ]),
    el("details", { className: "studio-collapse" }, [
      el("summary", { className: "studio-collapse-summary" }, [
        el("span", { className: "studio-collapse-title" }, "Áudio, legenda, B-roll opcional e render"),
        audioMetaSpan,
      ]),
      el("div", { className: "studio-collapse-body" }, [
        el("div", { className: "row-2", style: "margin-bottom:0.55rem;" }, [
          el("div", { className: "field" }, [
            el("label", {}, "Preset oficial de Reels"),
            el(
              "select",
              {
                onChange: (e) => {
                  const nextPreset = normalizeReelPreset(e.target.value);
                  payload.reel_preset = nextPreset;
                  payload.direction_mode = nextPreset;
                },
              },
              REELS_PRESETS.map((p) =>
                el("option", { value: p.id, selected: payload.reel_preset === p.id }, p.label),
              ),
            ),
          ]),
          el("div", { className: "field" }, [
            el("label", {}, "Ritmo da fala"),
            el(
              "select",
              {
                onChange: (e) => {
                  payload.voice_pace = Number(e.target.value) || 1.0;
                  audioMetaSpan.textContent = `${payload.caption_mode === "highlighted_strip" ? "Legenda grifada" : "Legenda limpa"} • ${Number(payload.voice_pace || 1.0).toFixed(2)}x`;
                  durationBadge.textContent = formatDurationBadge();
                },
              },
              REELS_VOICE_PACES.map((p) =>
                el("option", { value: String(p.id), selected: Math.abs(Number(payload.voice_pace || 1.0) - p.id) < 0.03 }, p.label),
              ),
            ),
          ]),
        ]),
        el("div", { className: "row-2" }, [
          el("div", { className: "field" }, [
            el("label", {}, "Estilo da legenda"),
            el(
              "select",
              {
                onChange: (e) => {
                  payload.caption_mode = e.target.value;
                  audioMetaSpan.textContent = `${payload.caption_mode === "highlighted_strip" ? "Legenda grifada" : "Legenda limpa"} • ${Number(payload.voice_pace || 1.0).toFixed(2)}x`;
                },
              },
              REELS_CAPTION_MODES.map((c) =>
                el("option", { value: c.id, selected: payload.caption_mode === c.id }, c.label),
              ),
            ),
          ]),
          el("div", { className: "field" }, [
            el("label", {}, "Trilha ambiente"),
            (() => {
              const editorBgmSelect = el("select", {
                onChange: (e) => {
                  payload.bgm_track = e.target.value;
                },
              });
              hydrateBgmSelect(editorBgmSelect, payload.bgm_track, (_tracks, resolvedId) => {
                if (resolvedId) payload.bgm_track = resolvedId;
              });
              return editorBgmSelect;
            })(),
          ]),
        ]),
        el("div", { style: "display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:0.55rem;" }, [
          el("label", { style: "display:inline-flex;align-items:center;gap:6px;font-size:0.86rem;cursor:pointer;" }, [
            el("input", {
              type: "checkbox",
              checked: showSafeZone,
              onChange: (e) => {
                showSafeZone = e.target.checked;
                state.reelsShowSafeZone = showSafeZone;
              },
            }),
            "Exibir grade Safe Zone no vídeo final",
          ]),
          el("label", { style: "display:inline-flex;align-items:center;gap:6px;font-size:0.86rem;cursor:pointer;" }, [
            el("input", {
              type: "checkbox",
              checked: forceAudio,
              onChange: (e) => {
                forceAudio = e.target.checked;
                state.reelsForceAudio = forceAudio;
              },
            }),
            "Forçar nova geração de áudio (ignorar cache)",
          ]),
        ]),
      ]),
    ]),
  ]);

  container.appendChild(globalCard);

  let cursorSec = 0;
  const pace = Number(payload.voice_pace || 1.0);

  (payload.scenes || []).forEach((scene) => {
    const segDur = estimateSceneSeconds(scene, pace);
    const startClock = formatClock(cursorSec);
    cursorSec += segDur;
    const endClock = formatClock(cursorSec);

    const actLabel = ACT_LABELS[scene.visual_component] || scene.visual_component || "Ato Visual";
    const mcLayout = scene.motion_canvas?.scene_layout ? LAYOUT_LABELS[scene.motion_canvas.scene_layout] : null;
    const actBadgeText = mcLayout ? `${actLabel} • ${mcLayout}` : actLabel;

    const narrationBox = el("div", { style: "display:grid;gap:0.55rem;" });
    (scene.spoken_segments || []).forEach((seg, sIdx) => {
      narrationBox.appendChild(
        el("div", { className: "field" }, [
          el("label", {}, `Narração — Trecho ${sIdx + 1}`),
          el(
            "textarea",
            {
              rows: 2,
              onInput: (e) => {
                seg.display_text = e.target.value;
                seg.spoken_text = e.target.value;
                durationBadge.textContent = formatDurationBadge();
              },
            },
            seg.display_text || seg.spoken_text || "",
          ),
        ]),
      );
    });

    const aiAdj = buildAiItemAdjuster
      ? buildAiItemAdjuster(scene.index, (updated) => {
          if (selectDeliverable && updated) selectDeliverable(updated);
        })
      : null;

    const card = el("article", { className: "item-card" }, [
      el("div", { className: "item-card-head" }, [
        el("div", { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap;" }, [
          el("span", { className: "item-badge" }, `Cena ${scene.index} • ${startClock}–${endClock}`),
          el("span", { className: "word-counter" }, actBadgeText),
        ]),
        el("span", { className: "history-meta" }, scene.tag || ""),
      ]),
      el("div", { className: "row-2" }, [
        el("div", { className: "field" }, [
          el("label", {}, "Foco visual em tela (4–10 palavras)"),
          el("input", {
            type: "text",
            value: scene.headline || "",
            onInput: (e) => {
              scene.headline = e.target.value;
            },
          }),
        ]),
        el("div", { className: "field" }, [
          el("label", {}, "Número ou destaque principal"),
          el("input", {
            type: "text",
            value: scene.highlight_value || "",
            onInput: (e) => {
              scene.highlight_value = e.target.value || null;
            },
          }),
        ]),
      ]),
      narrationBox,
      el("details", { className: "studio-collapse", dataset: { sceneDetail: "1" } }, [
        el("summary", { className: "studio-collapse-summary" }, [
          el("span", { className: "studio-collapse-title" }, "Ajuste fino de direção e transição"),
          el("span", { className: "studio-collapse-meta" }, `${scene.transition || "camera_pan"} • ${scene.surface_theme || "auto"}`),
        ]),
        el("div", { className: "studio-collapse-body" }, [
          el("div", { className: "row-3" }, [
            el("div", { className: "field" }, [
              el("label", {}, "Transição de entrada"),
              el(
                "select",
                {
                  onChange: (e) => {
                    scene.transition = e.target.value;
                  },
                },
                REELS_TRANSITIONS.map((t) =>
                  el("option", { value: t.id, selected: (scene.transition || "camera_pan") === t.id }, t.label),
                ),
              ),
            ]),
            el("div", { className: "field" }, [
              el("label", {}, "Superfície do ato"),
              el(
                "select",
                {
                  onChange: (e) => {
                    scene.surface_theme = e.target.value;
                  },
                },
                [
                  el("option", { value: "auto", selected: (scene.surface_theme || "auto") === "auto" }, "Automático"),
                  el("option", { value: "dark", selected: scene.surface_theme === "dark" }, "Carbono Escuro"),
                  el("option", { value: "paper", selected: scene.surface_theme === "paper" }, "Papel Editorial"),
                  el("option", { value: "lime", selected: scene.surface_theme === "lime" }, "Impacto Lima"),
                ],
              ),
            ]),
            el("div", { className: "field" }, [
              el("label", {}, "Efeito sonoro (SFX)"),
              el(
                "select",
                {
                  onChange: (e) => {
                    scene.sfx = e.target.value;
                  },
                },
                REELS_SFX_OPTIONS.map((s) =>
                  el("option", { value: s.id, selected: (scene.sfx || "whoosh") === s.id }, s.label),
                ),
              ),
            ]),
          ]),
          aiAdj ? el("div", { className: "item-actions", style: "margin-top:0.5rem;" }, [aiAdj.toggleBtn]) : null,
          aiAdj ? aiAdj.wrapper : null,
        ]),
      ]),
    ]);

    container.appendChild(card);
  });

  container.appendChild(
    el("article", { className: "item-card" }, [
      el("div", { className: "item-card-head" }, [
        el("span", { className: "item-badge" }, "Legenda do Reels (Instagram)"),
      ]),
      el("div", { className: "field" }, [
        el(
          "textarea",
          {
            rows: 5,
            onInput: (e) => {
              payload.instagram_caption = e.target.value;
            },
          },
          payload.instagram_caption || "",
        ),
      ]),
    ]),
  );
}

export async function openVoiceLabDialog(deps) {
  const { apiJson, showStatus, onProfileUpdated, onApiError } = deps;
  const dlg = $("voice-lab-dialog");
  const body = $("voice-lab-body");
  if (!dlg || !body) return;

  body.replaceChildren(el("p", {}, "Carregando vozes nativas PT-BR e glossário..."));
  if (!dlg.open) dlg.showModal();

  let data;
  let glossary;
  try {
    [data, glossary] = await Promise.all([
      apiJson("/api/reels/voices"),
      apiJson("/api/pronunciation-glossary"),
    ]);
  } catch (err) {
    body.replaceChildren(el("p", { className: "status-error" }, err.message || "Falha ao carregar vozes."));
    return;
  }

  let activeProfile = data.profile || {};
  let activeTab = "ptbr";
  let genderFilter = "all";
  const defaultPhrase = data.default_sample_text || DEFAULT_STRESS_TEST;
  let testPhrase = defaultPhrase;
  let stylePrompt = activeProfile.style || "";
  const audioPlayer = el("audio", { controls: true, hidden: true, style: "width:100%;margin-top:0.5rem;" });

  const playCandidate = async (provider, voiceId, btn, voiceObj = null) => {
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = voiceObj && voiceObj.has_sample && testPhrase.trim() === defaultPhrase.trim() ? "Carregando..." : "Gerando...";
    try {
      const resp = await fetch("/api/reels/voice-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tts_provider: provider,
          voice_id: voiceId,
          style: provider === "gemini" ? stylePrompt : null,
          sample_text: testPhrase,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        if (onApiError) onApiError();
        throw new Error(err.detail || "Falha ao sintetizar amostra.");
      }
      const cacheState = resp.headers.get("X-Voice-Sample-Cache");
      if (voiceObj && testPhrase.trim() === defaultPhrase.trim() && !voiceObj.has_sample) {
        voiceObj.has_sample = true;
        renderLab();
      }
      const blob = await resp.blob();
      audioPlayer.src = URL.createObjectURL(blob);
      audioPlayer.hidden = false;
      await audioPlayer.play();
      showStatus(
        cacheState === "HIT"
          ? "Reproduzindo amostra salva em cache ($0)."
          : "Amostra gerada e salva em cache para reuso ($0 nas próximas vezes).",
        "success",
      );
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  };

  const setDefaultVoice = async (provider, voiceId, voiceLabel) => {
    try {
      const res = await apiJson("/api/reels/voice-profile", {
        method: "PUT",
        body: JSON.stringify({
          provider,
          model: provider === "gemini" ? "gemini-3.8-flash-tts" : activeProfile.model || "gemini-3.8-flash-tts",
          voice_id: voiceId,
          voice_label: voiceLabel,
          style: stylePrompt,
        }),
      });
      activeProfile = res.profile;
      if (onProfileUpdated) onProfileUpdated(activeProfile);
      showStatus(`Voz padrão salva: ${activeProfile.voice_label}`, "success");
      renderLab();
    } catch (err) {
      showStatus(err.message, "error");
    }
  };

  const renderLab = () => {
    body.replaceChildren();

    const currentBanner = el("div", { className: "voice-current-banner" }, [
      el("div", {}, [
        el("span", { className: "voice-banner-kicker" }, "VOZ PADRÃO ÚNICA ATIVA"),
        el("strong", {}, `${activeProfile.voice_label || activeProfile.voice_id} (${activeProfile.provider})`),
      ]),
      el("span", { className: "word-counter" }, activeProfile.voice_id || "padrão"),
    ]);

    const testBox = el("div", { className: "voice-test-box" }, [
      el("div", { className: "field" }, [
        el("label", {}, "Frase de teste (PT-BR + termos financeiros em inglês)"),
        el(
          "textarea",
          {
            rows: 2,
            onInput: (e) => { testPhrase = e.target.value; },
          },
          testPhrase,
        ),
      ]),
      el("div", { className: "field" }, [
        el("label", {}, "Direção de estilo / ritmo (Gemini 3.8 speech_metadata.style)"),
        el("input", {
          type: "text",
          value: stylePrompt,
          onInput: (e) => { stylePrompt = e.target.value; },
        }),
      ]),
      audioPlayer,
    ]);

    const tabs = el("div", { className: "guide-tabs", style: "margin-top:0.75rem;" }, [
      el("button", { type: "button", className: `guide-tab-btn ${activeTab === "ptbr" ? "is-active" : ""}`, "aria-selected": String(activeTab === "ptbr"), onClick: () => { activeTab = "ptbr"; renderLab(); } }, "Gemini 3.8 PT-BR Nativas"),
      el("button", { type: "button", className: `guide-tab-btn ${activeTab === "design" ? "is-active" : ""}`, "aria-selected": String(activeTab === "design"), onClick: () => { activeTab = "design"; renderLab(); } }, "Criar Voz Sob Medida (Voice Design)"),
      el("button", { type: "button", className: `guide-tab-btn ${activeTab === "other" ? "is-active" : ""}`, "aria-selected": String(activeTab === "other"), onClick: () => { activeTab = "other"; renderLab(); } }, "Edge TTS (Gratuito)"),
      el("button", { type: "button", className: `guide-tab-btn ${activeTab === "glossary" ? "is-active" : ""}`, "aria-selected": String(activeTab === "glossary"), onClick: () => { activeTab = "glossary"; renderLab(); } }, "Glossário de Pronúncia"),
    ]);

    const panel = el("div", { className: "voice-lab-panel" });

    if (activeTab === "ptbr") {
      const filters = el("div", { className: "tabs-row", style: "margin-bottom:0.6rem;" }, [
        ["all", "Todas"],
        ["male", "Masculinas"],
        ["female", "Femininas"],
      ].map(([val, lbl]) =>
        el(
          "button",
          {
            type: "button",
            className: `btn-zoom-pill ${genderFilter === val ? "is-active-filter" : ""}`,
            onClick: () => { genderFilter = val; renderLab(); },
          },
          lbl,
        ),
      ));
      panel.appendChild(filters);

      const allGemini = [
        ...(data.gemini?.custom_voices || []).map((v) => ({ ...v, group: "Personalizada (Voice Design)" })),
        ...(data.gemini?.ptbr_voices || []).map((v) => ({ ...v, group: "PT-BR Nativa" })),
        ...(data.gemini?.classic_voices || []).map((v) => ({ ...v, group: "Clássica Multilíngue" })),
      ].filter((v) => genderFilter === "all" || v.gender === genderFilter);

      panel.appendChild(
        el(
          "div",
          { className: "voice-list" },
          allGemini.map((v) => {
            const isSelected = activeProfile.provider === "gemini" && activeProfile.voice_id === v.id;
            const hearBtn = el("button", { type: "button", className: "btn-secondary", onClick: () => playCandidate("gemini", v.id, hearBtn, v) }, "▶ Ouvir");
            return el("div", { className: `voice-row ${isSelected ? "is-selected" : ""}` }, [
              el("div", { className: "voice-row-meta" }, [
                el("div", { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap;" }, [
                  el("strong", {}, `${v.display_name}`),
                  v.has_sample ? el("span", { className: "word-counter" }, "Salvo ($0)") : null,
                ]),
                el("span", { className: "history-meta" }, `${v.id} • ${v.group} • ${v.gender === "female" ? "Feminina" : "Masculina"}`),
              ]),
              el("div", { className: "voice-row-actions" }, [
                hearBtn,
                el(
                  "button",
                  {
                    type: "button",
                    className: isSelected ? "btn-primary" : "btn-secondary",
                    onClick: () => setDefaultVoice("gemini", v.id, `${v.display_name} (${v.language_code})`),
                  },
                  isSelected ? "✓ Padrão ativa" : "Definir padrão",
                ),
              ]),
            ]);
          }),
        ),
      );
    } else if (activeTab === "design") {
      let nameVal = "Narrador Renda Simples";
      let genderVal = "male";
      let promptVal =
        "Narrador brasileiro de 35 anos, sotaque paulista neutro, timbre grave e acolhedor estilo documentário financeiro. Dicção cristalina, ritmo seguro e natural ao pronunciar termos financeiros em inglês.";
      const resultBox = el("div", { style: "margin-top:0.75rem;" });
      const createBtn = el(
        "button",
        {
          type: "button",
          className: "btn-primary",
          onClick: async () => {
            const prev = createBtn.textContent;
            createBtn.disabled = true;
            createBtn.textContent = "Criando voz no Gemini 3.8...";
            try {
              const res = await apiJson("/api/reels/voices/design", {
                method: "POST",
                body: JSON.stringify({
                  display_name: nameVal,
                  gender: genderVal,
                  prompt_description: promptVal,
                }),
              });
              const v = res.voice;
              data.gemini.custom_voices = [
                { id: v.voice_id, display_name: v.display_name, gender: v.gender, language_code: "pt-BR", type: "prompted" },
                ...(data.gemini.custom_voices || []),
              ];
              if (v.sample_audio_b64) {
                audioPlayer.src = `data:${v.sample_mime_type || "audio/wav"};base64,${v.sample_audio_b64}`;
                audioPlayer.hidden = false;
                await audioPlayer.play().catch(() => {});
              }
              const testBtn = el("button", { type: "button", className: "btn-secondary", onClick: () => playCandidate("gemini", v.voice_id, testBtn) }, "▶ Testar na frase acima");
              resultBox.replaceChildren(
                el("div", { className: "voice-row is-selected" }, [
                  el("div", {}, [
                    el("strong", {}, `Voz criada: ${v.display_name}`),
                    el("div", { className: "history-meta" }, `ID permanente: ${v.voice_id}`),
                  ]),
                  el("div", { className: "voice-row-actions" }, [
                    testBtn,
                    el("button", { type: "button", className: "btn-primary", onClick: () => setDefaultVoice("gemini", v.voice_id, `${v.display_name} (Voice Design)`) }, "Definir como Voz Padrão"),
                  ]),
                ]),
              );
              showStatus("Voz sob medida criada e salva na sua conta Gemini!", "success");
            } catch (err) {
              showStatus(err.message, "error");
            } finally {
              createBtn.disabled = false;
              createBtn.textContent = prev;
            }
          },
        },
        "Gerar Voz Sob Medida (PT-BR)",
      );

      panel.appendChild(
        el("div", { className: "voice-design-form" }, [
          el("p", { className: "field-hint" }, "O Gemini 3.8 Voice Design cria uma voz exclusiva persistente (voice_...) em PT-BR a partir da sua descrição."),
          el("div", { className: "row-2" }, [
            el("div", { className: "field" }, [
              el("label", {}, "Nome da voz"),
              el("input", { type: "text", value: nameVal, onInput: (e) => { nameVal = e.target.value; } }),
            ]),
            el("div", { className: "field" }, [
              el("label", {}, "Gênero"),
              el(
                "select",
                { onChange: (e) => { genderVal = e.target.value; } },
                [
                  el("option", { value: "male", selected: true }, "Masculina"),
                  el("option", { value: "female" }, "Feminina"),
                ],
              ),
            ]),
          ]),
          el("div", { className: "field" }, [
            el("label", {}, "Descrição do timbre, idade, sotaque e ritmo"),
            el("textarea", { rows: 3, onInput: (e) => { promptVal = e.target.value; } }, promptVal),
          ]),
          createBtn,
          resultBox,
        ]),
      );
    } else if (activeTab === "other") {
      panel.appendChild(
        el("div", { className: "voice-list" }, [
          ...(data.edge || []).map((v) => {
            const isSel = activeProfile.provider === "edge" && activeProfile.voice_id === v.id;
            const b = el("button", { type: "button", className: "btn-secondary", onClick: () => playCandidate("edge", v.id, b, v) }, "▶ Ouvir");
            return el("div", { className: `voice-row ${isSel ? "is-selected" : ""}` }, [
              el("div", { className: "voice-row-meta" }, [
                el("div", { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap;" }, [
                  el("strong", {}, v.display_name),
                  v.has_sample ? el("span", { className: "word-counter" }, "Salvo ($0)") : null,
                ]),
                el("span", { className: "history-meta" }, `Edge TTS (Gratuito) • ${v.id}`),
              ]),
              el("div", { className: "voice-row-actions" }, [
                b,
                el("button", { type: "button", className: isSel ? "btn-primary" : "btn-secondary", onClick: () => setDefaultVoice("edge", v.id, v.display_name) }, isSel ? "✓ Padrão ativa" : "Definir padrão"),
              ]),
            ]);
          }),
        ]),
      );
    } else if (activeTab === "glossary") {
      const multiMap = { ...(glossary.multilingual_overrides || {}) };
      const listEl = el("div", { className: "voice-list" });
      const renderGlossaryRows = () => {
        listEl.replaceChildren();
        Object.entries(multiMap).forEach(([term, repl]) => {
          listEl.appendChild(
            el("div", { className: "voice-row" }, [
              el("div", { className: "voice-row-meta" }, [
                el("strong", {}, `${term} → ${repl}`),
                el("span", { className: "history-meta" }, "Override aplicado na voz multilíngue"),
              ]),
              el(
                "button",
                {
                  type: "button",
                  className: "btn-zoom-pill",
                  onClick: () => {
                    delete multiMap[term];
                    renderGlossaryRows();
                  },
                },
                "×",
              ),
            ]),
          );
        });
      };
      renderGlossaryRows();

      const termInput = el("input", { type: "text", placeholder: "Termo escrito (ex.: IPCA+, P/L, EBITDA)" });
      const replInput = el("input", { type: "text", placeholder: "Como pronunciar (ex.: IPCA mais, P sobre L)" });

      panel.appendChild(
        el("div", { className: "voice-design-form" }, [
          el("p", { className: "field-hint" }, "Correções cirúrgicas aplicadas antes da síntese (mesmo em vozes nativas PT-BR). Não altera o texto da legenda na tela."),
          el("div", { className: "row-2" }, [termInput, replInput]),
          el("div", { className: "item-actions" }, [
            el(
              "button",
              {
                type: "button",
                className: "btn-secondary",
                onClick: () => {
                  const k = termInput.value.trim();
                  const v = replInput.value.trim();
                  if (!k || !v) return;
                  multiMap[k] = v;
                  termInput.value = "";
                  replInput.value = "";
                  renderGlossaryRows();
                },
              },
              "+ Adicionar regra",
            ),
            el(
              "button",
              {
                type: "button",
                className: "btn-primary",
                onClick: async () => {
                  try {
                    glossary = await apiJson("/api/pronunciation-glossary", {
                      method: "PUT",
                      body: JSON.stringify({
                        multilingual_overrides: multiMap,
                        pt_br_acronyms: glossary.pt_br_acronyms || {},
                        english_terms_phonetic_pt: glossary.english_terms_phonetic_pt || {},
                      }),
                    });
                    showStatus("Glossário de pronúncia salvo!", "success");
                  } catch (err) {
                    showStatus(err.message, "error");
                  }
                },
              },
              "Salvar glossário",
            ),
          ]),
          listEl,
        ]),
      );
    }

    body.appendChild(currentBanner);
    body.appendChild(testBox);
    body.appendChild(tabs);
    body.appendChild(panel);
  };

  renderLab();
}
