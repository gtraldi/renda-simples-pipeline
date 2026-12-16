import {
  $,
  appendRichText,
  clampNum,
  countWords,
  el,
  formatBrl,
  formatPct,
  isDarkVisualStyle,
  normalizeMediaLayoutId,
  normalizeVisualStyleId,
  trimWords,
} from "./dom_utils.js";
import {
  buildBrandProfileLockup,
  buildRichHeroSampleCopy,
  renderUnifiedHeroLive,
} from "./hero_preview.js";
import {
  renderRadarEditor,
  renderRadarStyleGrid,
} from "./radar_ui.js";
import {
  openVoiceLabDialog,
  populateReelsGuidePanel,
  renderReelsEditor as renderReelsEditorModule,
  renderReelsStep2Options,
} from "./reels_ui.js";

const state = {
  features: { reels_enabled: false },
  props: [],
  carouselModels: {
    carousel_styles: [],
    radar_styles: [],
    media_types: [],
    media_fit_modes: [],
    media_layouts: [],
    carousel_archetypes: [],
    caption_styles: [],
  },
  step2VisualStyle: "auto",
  step2RadarVisualStyle: "auto",
  step2ReelsDirectionMode: "explainer_editorial",
  step2ReelsVisualStyle: "editorial_grifado",
  step2ReelsCaptionMode: "progressive_clean",
  step2ReelsBgmTrack: "editorial_pulse",
  reelsShowSafeZone: false,
  voiceProfile: null,
  mediaAssets: [],
  currentStep: 1,
  currentBrief: null,
  deliverables: [],
  activeDeliverable: null,
  workingPayload: null,
  pollTimer: null,
  lightboxItems: [],
  lightboxIndex: 0,
};

const FORMAT_LABELS = {
  carrossel: "Carrossel",
  radar: "Post Radar",
  reels: "Reels",
};

function isReelsEnabled() {
  return Boolean(state.features?.reels_enabled);
}

function applyFeatureFlagsUi() {
  const enabled = isReelsEnabled();
  const reelsPill = $("format-pill-reels") || document.querySelector('input[name="format"][value="reels"]')?.closest(".format-pill");
  if (reelsPill) reelsPill.hidden = !enabled;
  const reelsRadio = document.querySelector('input[name="format"][value="reels"]');
  if (!enabled && reelsRadio && reelsRadio.checked) {
    const carrosselRadio = document.querySelector('input[name="format"][value="carrossel"]');
    if (carrosselRadio) carrosselRadio.checked = true;
  }
  const guideTabReels = $("guide-tab-btn-reels");
  if (guideTabReels) guideTabReels.hidden = !enabled;
  const guidePanelReels = $("guide-panel-reels");
  if (guidePanelReels && !enabled) guidePanelReels.hidden = true;
  const guideTitle = $("media-guide-title");
  if (guideTitle) {
    guideTitle.textContent = enabled
      ? "Guia Visual — Carrossel, Radar & Reels"
      : "Guia Visual — Carrossel & Radar";
  }
  const ttsOpts = $("reels-tts-options");
  if (ttsOpts && !enabled) ttsOpts.hidden = true;
}

const ARCHETYPE_LABELS = {
  cover_hook: "Capa (Gancho)",
  editorial_statement: "Thread / Editorial",
  media_focus: "Foco em Mídia",
  quote_highlight: "Citação Marcante",
  context_alert: "Alerta / Cenário",
  data_comparison: "Comparação em Barras",
  step_by_step: "Etapas / Timeline",
  myth_vs_truth: "Mito vs. Realidade",
  receipt_breakdown: "Extrato / Recibo",
  closing_cta: "Fechamento / CTA",
};

const MEDIA_TYPE_OPTIONS = [
  ["photo", "Foto / Cenário"],
  ["portrait", "Retrato / Pessoa"],
  ["logo", "Logo / Marca"],
  ["screenshot", "Captura / Documento"],
  ["chart", "Gráfico / Dados"],
];

const MEDIA_FIT_OPTIONS = [
  ["auto", "Exibição: Automática (pelo tipo)"],
  ["contain", "Inteira no quadro (sem cortes)"],
  ["cover", "Preencher quadro todo"],
  ["overlay_pill", "Selo pílula / retangular sobreposto"],
  ["overlay_circle", "Selo circular sobreposto"],
];

const ARCHETYPE_OPTIONS = [
  ["cover_hook", "Capa (Gancho)"],
  ["editorial_statement", "Thread / Editorial"],
  ["media_focus", "Foco em Mídia / Evidência"],
  ["quote_highlight", "Card de Citação Marcante"],
  ["context_alert", "Alerta / Cenário"],
  ["data_comparison", "Comparação em Barras"],
  ["step_by_step", "Etapas / Timeline"],
  ["myth_vs_truth", "Mito vs. Realidade"],
  ["receipt_breakdown", "Extrato / Recibo"],
  ["closing_cta", "Fechamento / CTA"],
];

function showStatus(message, kind = "info") {
  const banner = $("status-banner");
  if (!banner) return;
  if (!message) {
    banner.hidden = true;
    banner.replaceChildren();
    banner.setAttribute("aria-live", "polite");
    return;
  }
  banner.hidden = false;
  banner.className = `status-banner is-${kind}`;
  if (kind === "loading") {
    banner.setAttribute("aria-live", "off");
    banner.replaceChildren(
      el("progress", { className: "loading-spinner", "aria-label": "Processando" }),
      el("span", {}, message),
    );
  } else {
    banner.setAttribute("aria-live", "polite");
    banner.replaceChildren(el("span", {}, message));
  }
}

function aiProvider() {
  return $("ai-provider-select").value || "orchestra";
}

function syncAiModeUi() {
  const provider = aiProvider();
  const labels = {
    orchestra: "Orquestra IA",
    gemini: "Gemini",
    mock: "Simulado",
    deepseek: "DeepSeek",
    claude: "Claude",
  };
  const tag = labels[provider] || "IA";
  $("btn-create-brief").textContent = `Planejar Pauta (${tag})`;
  $("btn-generate-draft").textContent = `Gerar Roteiro (${tag})`;
}

function updateCostPill(costs) {
  if (!costs) return;
  $("cost-pill").textContent = `Gasto: US$ ${Number(costs.total_usd || 0).toFixed(4)}`;
}

function renderApiHealthUi(health) {
  if (!health) return;
  state.systemHealth = health;
  const pill = $("api-health-pill");
  const label = $("api-health-label");
  const banner = $("api-alert-banner");
  const iconEl = $("api-alert-icon");
  const titleEl = $("api-alert-title");
  const textEl = $("api-alert-text");
  const edgeBtn = $("btn-api-alert-edge");

  const alerts = health.active_alerts || [];
  const topAlert = alerts[0] || null;
  const isRate = health.status === "rate_limited";
  const isErr = health.status === "error";

  if (pill && label) {
    pill.classList.remove("is-ok", "is-warn", "is-error");
    if (isRate) {
      pill.classList.add("is-warn");
      label.textContent = topAlert && topAlert.service === "gemini_tts" ? "Voz em pausa" : "Limite temporário";
    } else if (isErr) {
      pill.classList.add("is-error");
      label.textContent = "Aviso no Studio";
    } else {
      pill.classList.add("is-ok");
      label.textContent = "Serviços ativos";
    }
  }

  if (banner && titleEl && textEl) {
    if (topAlert) {
      banner.hidden = false;
      banner.classList.toggle("is-rate-limit", isRate);
      if (iconEl) iconEl.textContent = isRate ? "⏱" : "!";
      titleEl.textContent = topAlert.title || (isRate ? "Limite temporário atingido" : "Aviso no Studio");
      textEl.textContent = topAlert.summary || "";
      if (edgeBtn) {
        edgeBtn.hidden = !(topAlert.service === "gemini_tts" && topAlert.code === "rate_limit");
      }
    } else {
      banner.hidden = true;
    }
  }
}

async function refreshApiHealth() {
  try {
    const res = await fetch("/api/system/health");
    if (res.ok) {
      const data = await res.json();
      renderApiHealthUi(data);
      return data;
    }
  } catch (_) {}
  return null;
}

async function switchToEdgeFallbackVoice() {
  try {
    const res = await apiJson("/api/reels/voice-profile", {
      method: "PUT",
      body: JSON.stringify({
        provider: "edge",
        model: "gemini-3.8-flash-tts",
        voice_id: "pt-BR-ThalitaMultilingualNeural",
        voice_label: "Thalita Multilingual (Gratuita)",
        style: "",
      }),
    });
    updateVoiceBadgeUi(res.profile);
    const cleared = await apiJson("/api/system/health/clear", { method: "POST" });
    renderApiHealthUi(cleared);
    showStatus("Pronto! A voz gratuita alternativa (Thalita) foi ativada. Você já pode gerar seus vídeos normalmente.", "success");
  } catch (err) {
    showStatus(err.message, "error");
  }
}

async function openApiHealthDialog() {
  const dlg = $("api-health-dialog");
  const body = $("api-health-body");
  if (!dlg || !body) return;
  body.replaceChildren(el("p", {}, "Consultando status do Studio..."));
  if (!dlg.open) dlg.showModal();

  const health = (await refreshApiHealth()) || state.systemHealth;
  if (!health) {
    body.replaceChildren(el("p", { className: "status-error" }, "Não foi possível consultar o status agora."));
    return;
  }

  const ttsCalls = health.usage_today?.gemini_tts_calls ?? 0;
  const hasTtsRateLimit = (health.active_alerts || []).some((a) => a.service === "gemini_tts" && a.code === "rate_limit");

  const actionsRow = el("div", { className: "item-actions", style: "margin-bottom:0.9rem;" }, [
    hasTtsRateLimit
      ? el("button", { type: "button", className: "btn-primary", onClick: async () => { await switchToEdgeFallbackVoice(); openApiHealthDialog(); } }, "Usar voz alternativa grátis")
      : null,
    el("button", { type: "button", className: "btn-secondary", onClick: () => openApiHealthDialog() }, "Atualizar"),
    (health.active_alerts || []).length > 0
      ? el(
          "button",
          {
            type: "button",
            className: "btn-secondary",
            onClick: async () => {
              const cleared = await apiJson("/api/system/health/clear", { method: "POST" });
              renderApiHealthUi(cleared);
              openApiHealthDialog();
            },
          },
          "Dispensar avisos",
        )
      : null,
  ]);

  const servicesGrid = el(
    "div",
    { className: "health-service-grid" },
    (health.services || []).map((svc) => {
      const badgeText = svc.status === "rate_limited" ? "Em pausa hoje" : svc.status === "error" ? "Instável" : "Pronto";
      const badgeCls = svc.status === "rate_limited" ? "is-warn" : svc.status === "error" ? "is-error" : "is-ok";
      return el("div", { className: `health-service-card ${badgeCls}` }, [
        el("div", { className: "reels-dir-head" }, [
          el("strong", {}, svc.label),
          el("span", { className: `health-status-tag ${badgeCls}` }, badgeText),
        ]),
        svc.id === "gemini_tts"
          ? el("div", { className: "history-meta", style: "margin-top:0.35rem;" }, `Vídeos narrados hoje: ${ttsCalls} de 10 no plano gratuito`)
          : null,
        svc.last_error
          ? el("p", { className: "health-error-msg" }, svc.last_error.summary)
          : el("p", { className: "history-meta", style: "margin:0.35rem 0 0;" }, svc.last_ok_at ? `Funcionando normalmente (último uso às ${svc.last_ok_at}).` : "Pronto para uso."),
      ]);
    }),
  );

  const events = health.recent_events || [];
  const eventsNode =
    events.length === 0
      ? el("p", { className: "history-meta" }, "Tudo certo — nenhum aviso registrado nesta sessão.")
      : el(
          "div",
          { className: "voice-list" },
          events.map((ev) =>
            el("div", { className: "health-event-row" }, [
              el("div", { className: "reels-dir-head" }, [
                el("strong", {}, `${ev.title || ev.label}`),
                el("span", { className: "history-meta" }, ev.retry_human ? `${ev.at} • volta em ${ev.retry_human}` : ev.at),
              ]),
              el("div", { className: "history-meta", style: "margin-top:0.2rem;" }, ev.summary),
              ev.detail
                ? el("details", { className: "health-tech-details" }, [
                    el("summary", {}, "Detalhes técnicos"),
                    el("code", {}, `${ev.http_status ? `HTTP ${ev.http_status} • ` : ""}${ev.model ? `${ev.model} • ` : ""}${ev.detail}`),
                  ])
                : null,
            ]),
          ),
        );

  body.replaceChildren(
    actionsRow,
    el("h3", { className: "guide-section-title" }, "Como estão os serviços"),
    servicesGrid,
    el("h3", { className: "guide-section-title", style: "margin-block-start:1.2rem;" }, "Avisos recentes"),
    eventsNode,
  );
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429 || res.status >= 500) {
      refreshApiHealth();
    }
    throw new Error(data.detail || `Erro HTTP ${res.status}`);
  }
  return data;
}

function goToStep(step, focusHeading = true) {
  state.currentStep = step;
  const panels = [1, 2, 3];
  for (const n of panels) {
    const panel = $(`step-${n}`);
    const tab = document.querySelector(`.step-tab[data-step="${n}"]`);
    const active = n === step;
    panel.hidden = !active;
    tab.classList.toggle("is-active", active);
    if (active) {
      tab.setAttribute("aria-current", "step");
    } else {
      tab.removeAttribute("aria-current");
    }
    if (n === 2) tab.disabled = !state.currentBrief;
    if (n === 3) tab.disabled = !state.activeDeliverable;
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  const scrollContainer = $("studio-scroll");
  if (scrollContainer && scrollContainer.scrollTop) {
    scrollContainer.scrollTop = 0;
  }
  if (focusHeading) {
    const heading = $(`step-${step}-heading`);
    if (heading) heading.focus({ preventScroll: true });
  }
}

async function loadMeta() {
  const meta = await apiJson("/api/meta");
  state.features = meta.features || { reels_enabled: false };
  applyFeatureFlagsUi();
  state.props = meta.props || [];
  state.carouselModels = meta.carousel_models || { carousel_styles: [], media_layouts: [], caption_styles: [] };
  const providerSel = $("ai-provider-select");
  if (providerSel) {
    const claudeOpt = providerSel.querySelector('option[value="claude"]');
    if (claudeOpt) {
      claudeOpt.disabled = !meta.claude_configured;
      claudeOpt.textContent = meta.claude_configured
        ? "Claude (Anthropic)"
        : "Claude (adicione ANTHROPIC_API_KEY)";
    }
  }
  if (meta.default_ai_provider) {
    $("ai-provider-select").value = meta.default_ai_provider;
    syncAiModeUi();
  }
  updateCostPill(meta.costs);
  if (meta.system_health) {
    renderApiHealthUi(meta.system_health);
  }
  renderStep2CarouselStyleOptions();
}

/* ==========================================================================
   LIGHTBOX (IMAGES & LIVE HTML 4:5 PREVIEWS)
   ========================================================================== */

function renderLightboxFrame() {
  const items = state.lightboxItems;
  if (!items.length) return;
  const item = items[state.lightboxIndex] || items[0];
  const imgEl = $("lightbox-img");
  const htmlEl = $("lightbox-html");
  const itemTitle = (typeof item.title === "function" ? item.title() : item.title) || "Prévia Ampliada";
  const itemSubtitle = (typeof item.subtitle === "function" ? item.subtitle() : item.subtitle) || "";

  if (item.mode === "html" && typeof item.render === "function") {
    imgEl.hidden = true;
    imgEl.removeAttribute("src");
    htmlEl.hidden = false;
    htmlEl.replaceChildren(item.render());
  } else {
    htmlEl.hidden = true;
    htmlEl.replaceChildren();
    imgEl.src = item.url;
    imgEl.alt = itemTitle;
    imgEl.hidden = false;
  }

  $("lightbox-title").textContent = itemTitle;
  const counterPrefix = items.length > 1 ? `${state.lightboxIndex + 1} de ${items.length} — ` : "";
  $("lightbox-subtitle").textContent = `${counterPrefix}${itemSubtitle}`;
  $("btn-lightbox-prev").hidden = items.length <= 1;
  $("btn-lightbox-next").hidden = items.length <= 1;
  $("btn-lightbox-prev").disabled = state.lightboxIndex <= 0;
  $("btn-lightbox-next").disabled = state.lightboxIndex >= items.length - 1;
}

function openLightbox(items, startIndex = 0) {
  if (!items || !items.length) return;
  state.lightboxItems = items;
  state.lightboxIndex = Math.max(0, Math.min(startIndex, items.length - 1));
  renderLightboxFrame();
  $("zoom-lightbox-dialog").showModal();
}

/* ==========================================================================
   TOPIC-AWARE CONTEXT & MEDIA SCOPING (ZERO CROSS-TOPIC / MUSK LEAKS)
   ========================================================================== */

const GENERIC_ASSET_WORDS = new Set([
  "sobre", "como", "para", "entre", "antes", "depois", "quando", "porque", "onde",
  "brasil", "banco", "bancos", "mercado", "mercados", "economia", "financeiro", "financeira",
  "acoes", "ações", "investimento", "investimentos", "investir", "dinheiro", "renda", "valor",
  "cenario", "cenário", "analise", "análise", "impacto", "efeito", "dados", "hoje", "meses",
  "screenshot", "captura", "screen", "shot", "print", "upload", "image", "img", "logo",
  "empresa", "empresas", "global", "united", "states", "federal", "reserve", "central",
]);

const ENTITY_STOPWORDS_JS = new Set([
  ...GENERIC_ASSET_WORDS,
  "a", "o", "os", "as", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
  "por", "com", "sem", "após", "apos", "que", "alta", "baixa", "queda", "subida",
  "vale", "qual", "quais", "entenda", "saiba", "veja", "porque", "quem",
]);

function extractTopicEntitiesJS(topic) {
  const t = (topic || "").trim();
  if (!t) return [];
  const known = [
    [/\b(?:banco do brasil|bbas3)\b/i, "Banco do Brasil"],
    [/\b(?:ita[úu](?:\s+unibanco)?|itub4|itub3)\b/i, "Itaú Unibanco"],
    [/\b(?:(?:banco\s+)?bradesco|bbdc4|bbdc3)\b/i, "Banco Bradesco"],
    [/\b(?:nubank|nu\s+holdings|roxo34)\b/i, "Nubank"],
    [/\b(?:btg(?:\s+pactual)?|bpac11)\b/i, "BTG Pactual"],
    [/\b(?:santander(?:\s+brasil)?|sanb11)\b/i, "Santander Brasil"],
    [/\b(?:banco central(?:\s+do\s+brasil)?|copom)\b/i, "Banco Central"],
    [/\btesouro\s+direto\b/i, "Tesouro Direto"],
    [/\b(?:petrobras|petr4|petr3)\b/i, "Petrobras"],
    [/\b(?:vale3|vale5|vale\s+s\.?a\.?)\b/i, "Vale S.A."],
    [/\b(?:weg|wege3)\b/i, "WEG"],
    [/\b(?:ambev|abev3)\b/i, "Ambev"],
    [/\b(?:b3|ibovespa)\b/i, "B3"],
    [/\bnvidia\b/i, "Nvidia"],
    [/\b(?:elon\s+musk|musk)\b/i, "Elon Musk"],
  ];
  const out = [];
  for (const [rx, name] of known) {
    if (rx.test(t) && !out.includes(name)) out.push(name);
  }
  const capRx = /\b([A-ZÀ-Ý][a-zà-ÿ0-9]+(?:\s+(?:de|da|do|dos|das)?\s*[A-ZÀ-Ý][a-zà-ÿ0-9]+)*)\b/g;
  for (const m of t.matchAll(capRx)) {
    let phrase = m[1].trim();
    const lower = phrase.toLowerCase();
    if (ENTITY_STOPWORDS_JS.has(lower) || phrase.length < 3) continue;
    if (lower === "vale") {
      const after = t.slice(m.index + m[0].length).toLowerCase().trimStart();
      if (/^(a pena|muito|pouco|cada|investir)/.test(after)) continue;
    }
    const words = phrase.split(/\s+/);
    while (words.length > 1 && ENTITY_STOPWORDS_JS.has(words[0].toLowerCase())) {
      words.shift();
    }
    phrase = words.join(" ").trim();
    if (phrase.length >= 3 && !ENTITY_STOPWORDS_JS.has(phrase.toLowerCase()) && !out.includes(phrase)) {
      out.push(phrase);
    }
  }
  return out;
}

function getBriefScopedMediaAssets() {
  const brief = state.currentBrief;
  if (!brief) return { briefAssets: [], otherAssets: [] };
  const attachedUrls = new Set();
  for (const d of state.deliverables || []) {
    const p = d.payload || {};
    const containers = [p, ...(p.slides || []), ...(p.scenes || [])];
    for (const c of containers) {
      for (const img of c.media_images || []) {
        if (img && img.url) attachedUrls.add(img.url);
      }
    }
  }
  if (state.workingPayload) {
    const wp = state.workingPayload;
    for (const c of [wp, ...(wp.slides || []), ...(wp.scenes || [])]) {
      for (const img of c.media_images || []) {
        if (img && img.url) attachedUrls.add(img.url);
      }
    }
  }

  const entities = extractTopicEntitiesJS(brief.topic);
  const entityPhrases = entities.map((e) => e.toLowerCase());
  const topicWords = (brief.topic || "")
    .toLowerCase()
    .split(/[^a-zà-ÿ0-9]+/i)
    .filter((w) => w.length >= 5 && !GENERIC_ASSET_WORDS.has(w));
  const entityWords = entities
    .flatMap((e) => e.toLowerCase().split(/[^a-zà-ÿ0-9]+/i))
    .filter((w) => w.length >= 4 && !GENERIC_ASSET_WORDS.has(w));
  const tokens = Array.from(new Set([...topicWords, ...entityWords]));

  const briefAssets = [];
  const otherAssets = [];
  for (const asset of state.mediaAssets || []) {
    if (!asset || !asset.url) continue;
    if (asset.brief_id === brief.id || attachedUrls.has(asset.url)) {
      briefAssets.push(asset);
      continue;
    }
    if (asset.brief_id !== null && asset.brief_id !== undefined && asset.brief_id !== brief.id) {
      otherAssets.push(asset);
      continue;
    }
    // Global/legacy asset without brief_id: only match if clearly about this topic's entities/tokens
    const hay = `${asset.label || ""} ${asset.description || ""}`.toLowerCase();
    const hitPhrase = entityPhrases.some((p) => hay.includes(p));
    const hitTok = tokens.some((tok) => new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(hay));
    if (hitPhrase || hitTok) {
      briefAssets.push(asset);
    } else {
      otherAssets.push(asset);
    }
  }
  return { briefAssets, otherAssets };
}

function getDynamicTopicContext() {
  const brief = state.currentBrief;
  const topic = (brief && brief.topic) || "Alocação consciente e leitura de fundamentos";
  const category = (brief && brief.theme_category) || "educacao_geral";
  const themeLabel = (brief && brief.theme_label) || "Educação Financeira";
  const isBcb =
    category === "renda_fixa_sim" ||
    /\b(bcb|banco central|selic|cdi|ipca|poupan[çc]a|copom|fgc|lci|lca|cdb|tesouro)\b/i.test(topic);
  const entities = extractTopicEntitiesJS(topic);
  const subject = entities[0] || (topic.length <= 44 ? topic : `${topic.slice(0, 42).trim()}…`);
  const proposal = (brief && brief.proposal) || {};
  const angles = proposal.angles || [];
  const checkedAngleEl = document.querySelector('input[name="angle"]:checked');
  const angleIndex = Number(
    (state.currentStep === 2 && checkedAngleEl && checkedAngleEl.value) ||
      (brief && brief.selected_angle) ||
      1,
  );
  const selectedAngle = angles.find((a) => a.index === angleIndex) || angles[0] || {};
  const concepts = proposal.implicit_technical_concepts || [
    "Previsibilidade de resultados e geração de caixa",
    "Equilíbrio entre risco, liquidez e prazo",
    "Separação entre ruído diário e fundamento",
  ];
  const coreThesis =
    proposal.core_thesis ||
    `Analisar ${subject} com método significa separar manchetes pontuais dos fundamentos que sustentam o resultado no longo prazo.`;

  const { briefAssets } = getBriefScopedMediaAssets();
  const cvmNote = isBcb
    ? "Conteúdo baseado em dados públicos oficiais do Banco Central do Brasil. Não constitui recomendação de investimento."
    : "Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento.";

  return {
    hasBrief: Boolean(brief),
    topic,
    subject,
    category,
    themeLabel,
    isBcb,
    entities,
    selectedAngle,
    concepts,
    coreThesis,
    briefAssets,
    cvmNote,
    rates: (brief && brief.bcb_snapshot) || null,
    math: (brief && brief.math_snapshot) || null,
  };
}

function getTopicSearchPlaceholder() {
  const ctx = getDynamicTopicContext();
  if (ctx.entities.length > 0) {
    const primary = ctx.entities[0];
    return `Ex.: logo ${primary}, prédio ${primary}, gráfico`;
  }
  if (ctx.hasBrief) {
    return `Ex.: logo ou foto sobre ${ctx.subject}`;
  }
  return "Ex.: logo Banco do Brasil, B3, sede empresa";
}

function resolveAutoCaptionStyleId() {
  const checkedFmt = document.querySelector('input[name="format"]:checked')?.value || "carrossel";
  const isRadarActive =
    (state.currentStep === 3 && state.activeDeliverable && state.activeDeliverable.format === "radar") ||
    (state.currentStep === 2 && checkedFmt === "radar");
  if (isRadarActive) {
    const rawRadar =
      (state.currentStep === 3 && state.workingPayload && state.workingPayload.visual_style) ||
      (state.step2RadarVisualStyle && state.step2RadarVisualStyle !== "auto" ? state.step2RadarVisualStyle : "editorial_fullbleed");
    const activeRadar = normalizeVisualStyleId(rawRadar);
    const rMeta = (state.carouselModels.radar_styles || []).find((s) => s.id === activeRadar);
    return (rMeta && rMeta.default_caption_style) || "analitico_mercado";
  }
  const rawVisual =
    (state.currentStep === 3 && state.workingPayload && state.workingPayload.visual_style) ||
    (state.step2VisualStyle && state.step2VisualStyle !== "auto" ? state.step2VisualStyle : "editorial_fullbleed");
  const activeVisual = normalizeVisualStyleId(rawVisual);
  const styleMeta = (state.carouselModels.carousel_styles || []).find((s) => s.id === activeVisual);
  return (styleMeta && styleMeta.default_caption_style) || "analitico_mercado";
}

function buildTopicCaptionExample(captionStyleId, ctx) {
  const styleId = captionStyleId === "auto" ? resolveAutoCaptionStyleId() : captionStyleId;
  const b1 = ctx.concepts[0] || "Qualidade da operação e geração de caixa";
  const b2 = ctx.concepts[1] || "Riscos e sensibilidade ao cenário";
  const b3 = ctx.concepts[2] || "Alinhamento com seu horizonte de prazo";

  if (styleId === "didatico_direto") {
    return (
      `O que muita gente deixa passar ao analisar ${ctx.subject} logo após a manchete do dia?\n\n` +
      `${ctx.coreThesis}\n\n` +
      `Três pontos práticos para observar antes de tirar conclusões:\n` +
      `• ${b1};\n` +
      `• ${b2};\n` +
      `• ${b3}.\n\n` +
      `Salve este resumo para consultar depois e envie a quem acompanha ${ctx.subject} com calma.\n\n` +
      `⚖️ Aviso Legal (CVM Resolução 20/2021): ${ctx.cvmNote}`
    );
  }
  if (styleId === "patrimonial_dados") {
    return (
      `Em janelas de longo prazo, decisões sobre ${ctx.subject} dependem mais de método do que da manchete da semana.\n\n` +
      `${ctx.coreThesis}\n\n` +
      `Observe no carrossel como ${b1.toLowerCase()} pesa acima de movimentos pontuais de curto prazo.\n\n` +
      `Qual critério você coloca em primeiro lugar ao avaliar ${ctx.subject} para os próximos anos?\n\n` +
      `⚖️ Aviso Legal (CVM Resolução 20/2021): ${ctx.cvmNote}`
    );
  }
  return (
    `${ctx.topic}: quais números e fatores realmente explicam o cenário além do noticiário?\n\n` +
    `${ctx.coreThesis}\n\n` +
    `No carrossel acima, detalhamos os vetores centrais de ${ctx.subject}: ${b1.toLowerCase()} e ${b2.toLowerCase()}.\n\n` +
    `Como você enxerga esse equilíbrio hoje? Comente sua leitura abaixo.\n\n` +
    `⚖️ Aviso Legal (CVM Resolução 20/2021): ${ctx.cvmNote}`
  );
}

/* ==========================================================================
   LIVE CONTAINER-QUERY 4:5 MINIATURE SLIDE RENDERER
   ========================================================================== */

const ANALYTICAL_BODY_ARCHETYPES = new Set([
  "editorial_statement",
  "quote_highlight",
  "myth_vs_truth",
]);

function getSlideBodyWordLimit(archetype) {
  return ANALYTICAL_BODY_ARCHETYPES.has(archetype) ? 45 : 25;
}

function lookupAssetByUrl(url) {
  if (!url) return null;
  return (state.mediaAssets || []).find((a) => a.url === url) || null;
}

function getEnrichedMediaGeometry(img) {
  if (!img) return {};
  const bank = lookupAssetByUrl(img.url);
  return {
    width: img.width || bank?.width || null,
    height: img.height || bank?.height || null,
    aspect_ratio: img.aspect_ratio || bank?.aspect_ratio || null,
    orientation: img.orientation || bank?.orientation || null,
    has_alpha: img.has_alpha ?? bank?.has_alpha ?? null,
  };
}

function isOverlayFit(img) {
  if (!img) return false;
  if (img.fit_mode === "overlay_pill" || img.fit_mode === "overlay_circle" || img.fit_mode === "badge") return true;
  if (img.fit_mode === "cover" || img.fit_mode === "contain") return false;
  return img.media_type === "logo";
}

function isLogoAsset(img) {
  if (!img) return false;
  if (isOverlayFit(img)) return true;
  if (img.fit_mode === "cover" || img.fit_mode === "contain") return false;
  if (img.media_type === "logo") return true;
  if (img.media_type === "screenshot" || img.media_type === "chart" || img.media_type === "portrait") return false;
  const geom = getEnrichedMediaGeometry(img);
  if (geom.has_alpha) return true;
  return /\blogo\b|logotipo|marca|\.svg/i.test(`${img.caption || ""} ${img.url || ""}`);
}

function isPortraitAsset(img) {
  if (!img || isLogoAsset(img)) return false;
  if (img.media_type === "portrait") return true;
  const geom = getEnrichedMediaGeometry(img);
  if (img.media_type === "photo") {
    return typeof geom.aspect_ratio === "number" && geom.aspect_ratio > 0 && geom.aspect_ratio < 0.78;
  }
  if (geom.orientation === "portrait") {
    return img.media_type !== "screenshot" && img.media_type !== "chart";
  }
  return false;
}

function isContainFit(img) {
  if (!img) return false;
  if (img.fit_mode === "contain" || isOverlayFit(img)) return true;
  if (img.fit_mode === "cover") return false;
  return img.media_type === "logo" || img.media_type === "screenshot" || img.media_type === "chart";
}

function resolveImgFocalStyle(img, contain) {
  if (contain) return "object-position: center center;";
  const portrait = isPortraitAsset(img);
  const fx = clampNum(img.focal_x, 0, 100, 50);
  const fy = clampNum(img.focal_y, 0, 100, portrait ? 22 : 50);
  const zoom = clampNum(img.zoom, 1.0, 2.0, 1.0);
  const transformCss = zoom > 1.001 ? ` transform: scale(${zoom}); transform-origin: ${fx}% ${fy}%;` : "";
  return `object-position: ${fx}% ${fy}%;${transformCss}`;
}

function resolveOverlayBadgeClass(ov) {
  const geom = getEnrichedMediaGeometry(ov);
  const isWideLogo = isLogoAsset(ov) && typeof geom.aspect_ratio === "number" && geom.aspect_ratio >= 1.35;
  if (isWideLogo || ov.fit_mode === "overlay_pill") return "is-pill";
  if (ov.fit_mode === "overlay_circle" || ov.fit_mode === "badge") return "is-circle";
  return "is-circle";
}

function shouldUseFullBleedLive(slide, visualStyle) {
  if ((slide.archetype || "editorial_statement") !== "cover_hook") return false;
  const s = normalizeVisualStyleId(visualStyle);
  return s === "editorial_fullbleed" || s === "editorial_grifado";
}

function buildLiveMediaBlock(images, layout = "auto", darkSurface = false) {
  const imgs = (images || []).slice(0, 3);
  if (!imgs.length) return null;
  const overlays = imgs.filter(isOverlayFit);
  const primaries = imgs.filter((i) => !isOverlayFit(i));
  const visualList = primaries.length ? primaries : imgs;
  const normLayout = normalizeMediaLayoutId(layout);
  const cols = normLayout === "split_wide" && visualList.length >= 2 ? "46% 54%" : `repeat(${visualList.length}, 1fr)`;

  const isSingleContain =
    visualList.length === 1 &&
    (normLayout === "framed_card" || normLayout === "media_single" || isContainFit(visualList[0]));
  const isSinglePortraitFrame =
    visualList.length === 1 &&
    !isSingleContain &&
    normLayout !== "hero_backdrop" &&
    isPortraitAsset(visualList[0]);

  if (isSinglePortraitFrame) {
    const item = visualList[0];
    const frame = el("div", {
      className: "ls-media-portrait-frame",
      style: `background: ${darkSurface ? "#070d17" : "#0b1f3a"};`,
    }, [
      el("img", {
        src: item.url,
        alt: item.caption || "",
        style: resolveImgFocalStyle(item, false),
      }),
    ]);
    if (primaries.length > 0 && overlays.length > 0) {
      const ov = overlays[0];
      frame.appendChild(
        el(
          "div",
          { className: `ls-overlay-badge ${resolveOverlayBadgeClass(ov)}`, style: "top: 1cqw; bottom: auto; right: 1cqw;" },
          el("img", { src: ov.url, alt: ov.caption || "" }),
        ),
      );
    }
    return frame;
  }

  const geom0 = getEnrichedMediaGeometry(visualList[0]);
  let gridStyle = `grid-template-columns: ${cols}; position: relative;`;
  if (isSingleContain && typeof geom0.aspect_ratio === "number" && geom0.aspect_ratio > 0) {
    const ar = geom0.aspect_ratio;
    const maxW = 87.2;
    const maxH = 54.6;
    const pctW = ar < maxW / maxH ? Math.max(36, Math.round(((maxH * ar) / maxW) * 1000) / 10) : 100;
    gridStyle += ` width: ${pctW}%; aspect-ratio: ${ar}; margin-inline: auto;`;
  }

  const grid = el("div", {
    className: `ls-media-grid ${isSingleContain ? "is-contain-fit" : ""}`,
    style: gridStyle,
  });

  for (const item of visualList) {
    const contain = normLayout === "framed_card" || normLayout === "media_single" || normLayout === "media_pair" || isContainFit(item);
    const isPlate = item.media_type === "chart" || item.media_type === "logo";
    const bg = item.media_type === "chart" ? "#f8fafc" : item.media_type === "logo" ? "#ffffff" : contain ? "transparent" : (darkSurface ? "#070d17" : "#0b1f3a");
    grid.appendChild(
      el(
        "div",
        {
          className: `ls-media-tile ${contain ? "is-contain" : ""} ${contain && isPlate ? "is-plate" : ""}`,
          style: `background: ${bg};`,
        },
        el("img", {
          src: item.url,
          alt: item.caption || "",
          style: resolveImgFocalStyle(item, contain),
        }),
      ),
    );
  }

  if (primaries.length > 0 && overlays.length > 0) {
    const ov = overlays[0];
    grid.appendChild(
      el(
        "div",
        { className: `ls-overlay-badge ${resolveOverlayBadgeClass(ov)}` },
        el("img", { src: ov.url, alt: ov.caption || "" }),
      ),
    );
  }
  return grid;
}

function buildLiveEditorialHeader(slide, pageLabel, isThread, isDark = false) {
  if (isThread) {
    return el("div", { className: "ls-thread-head" }, [
      buildBrandProfileLockup({ darkSurface: isDark, size: "md", pageLabel }),
    ]);
  }
  const wordmarkUrl = isDark
    ? "/assets/brand/06-renda-simples-dark-theme-transparente.png"
    : "/assets/brand/05-renda-simples-light-theme-transparente.png";
  return el("div", { className: "ls-header" }, [
    el("div", { className: "ls-header-left" }, [
      el("img", { className: "ls-brand-word-img", src: wordmarkUrl, alt: "Renda Simples" }),
      el("span", { className: "ls-header-sep" }),
      el("span", { className: "ls-lime-sq" }),
      el("span", { className: "ls-kicker" }, slide.kicker || "ANÁLISE"),
    ]),
    el("span", { className: "ls-page" }, pageLabel),
  ]);
}

function buildLiveEditorialFooter(slide, isLast, resolvedFooterTag, hideHandle = false) {
  const cleanSwipe = (slide.swipe_hook || "").replace(/\s*(?:->|→)+\s*$/g, "").trim();
  const leftNode = el("span", { style: "display: inline-flex; align-items: center; gap: 0.75cqw;" }, [
    !hideHandle ? el("span", { className: "ls-lime-sq" }) : null,
    el("span", { style: "font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1.35cqw; opacity: 0.78;" }, resolvedFooterTag),
  ]);
  const topRow = el("div", { className: "ls-footer-row" }, [
    leftNode,
    !isLast && cleanSwipe
      ? el("span", { className: "ls-swipe-cue" }, `${cleanSwipe} →`)
      : el("span"),
  ]);
  const children = [topRow];
  if (slide.source_note) {
    children.push(el("div", { className: "ls-footer-source" }, slide.source_note));
  }
  return el("div", { className: "ls-footer" }, children);
}

function renderLiveSlideElement(slide, opts = {}) {
  const visualStyle = normalizeVisualStyleId(opts.visualStyle || "editorial_fullbleed");
  const signaturePosition = opts.signaturePosition || "auto";
  const totalSlides = opts.totalSlides || 6;
  const topic = opts.topic || "";
  const footerTag = opts.footerTag || null;
  const isDark = isDarkVisualStyle(visualStyle);
  const isCarbon = isDark;
  const isThread = visualStyle === "social_thread";
  const accentHex = "#b6f23c";
  const pageLabel = `${String(slide.index || 1).padStart(2, "0")} / ${String(totalSlides).padStart(2, "0")}`;
  const isBcb = /\b(bcb|banco central|selic|cdi|ipca|poupan[çc]a|copom|fgc|lci|lca|cdb|tesouro)\b/i.test(
    `${topic} ${footerTag || ""}`,
  );
  const resolvedFooterTag = footerTag || (isBcb ? "DADOS OFICIAIS BCB • EDUCAÇÃO" : "MERCADO & EDUCAÇÃO");

  const imgs = slide.media_images || [];
  const hasImgs = imgs.length > 0;
  const arch = slide.archetype || "editorial_statement";
  const isLast = arch === "closing_cta";
  const normLayout = normalizeMediaLayoutId(slide.media_layout || "auto");

  if (arch === "cover_hook") {
    const heroNode = renderUnifiedHeroLive({
      mode: "carousel_cover",
      visualStyle,
      signaturePosition,
      kicker: slide.kicker || "ANÁLISE",
      headline: slide.headline || topic,
      bodyLines: slide.body_text ? [slide.body_text] : [],
      heroNumber: slide.highlight_metric || null,
      heroLabel: slide.highlight_label || null,
      swipeHint: slide.swipe_hook || null,
      sourceNote: slide.source_note || null,
      mediaImages: imgs,
      comparisonItems: slide.chart_items || [],
      newsClipping: slide.news_clipping || null,
      socialQuote: slide.social_quote || null,
    });
    return el("div", { className: "live-slide-viewport" }, heroNode);
  }

  const canvasClass = [
    "live-slide-canvas",
    isCarbon ? "is-carbon" : "is-light",
    `style-${visualStyle}`,
  ].join(" ");

  const headerNode = buildLiveEditorialHeader(slide, pageLabel, isThread, isDark);
  const bodyNode = el("div", { className: "ls-body" });

  if (arch === "quote_highlight") {
    const isSplitQuote = (normLayout === "split_card_text") && hasImgs;
    if (isSplitQuote) {
      const primaries = imgs.filter((i) => !isOverlayFit(i));
      const photo = primaries[0] || imgs[0];
      const contain = isContainFit(photo);
      const wcQuote = countWords(slide.body_text || "");
      const compactQuote = wcQuote > 32;
      const splitCard = el("div", {
        style: `display: grid; grid-template-columns: 46% 54%; border-radius: 1.3cqw; overflow: hidden; background: #0e1726; border: 1px solid ${isDark ? "rgba(255,255,255,0.16)" : "#d6d3cb"}; min-block-size: ${compactQuote ? "52cqw" : "46cqw"};`,
      }, [
        el("div", { className: `ls-media-tile ${contain ? "is-contain" : ""}` }, [
          el("img", { src: photo.url, alt: photo.caption || "", style: resolveImgFocalStyle(photo, contain) }),
        ]),
        el("div", { style: `padding: ${compactQuote ? "2.2cqw 2.4cqw" : "3cqw"}; display: flex; flex-direction: column; justify-content: center; gap: ${compactQuote ? "0.95cqw" : "1.4cqw"}; color: #ffffff;` }, (() => {
          const panelNodes = [el("span", { className: "ls-quote-mark", style: `font-size: ${compactQuote ? "4.6cqw" : "5.5cqw"};` }, "“")];
          const qTitle = el("h4", { className: "ls-headline", style: `font-size: ${compactQuote ? "2.55cqw" : "3.1cqw"}; color: #ffffff;` });
          appendRichText(qTitle, slide.headline || "", { strongColor: accentHex });
          panelNodes.push(qTitle);
          if (slide.body_text) {
            const qBody = el("p", { className: "ls-copy", style: `font-size: ${compactQuote ? "1.78cqw" : "2.15cqw"}; line-height: 1.38; color: #cbd5e1;` });
            appendRichText(qBody, slide.body_text, { strongColor: accentHex });
            panelNodes.push(qBody);
          }
          if (slide.highlight_metric && slide.highlight_metric !== slide.headline) {
            panelNodes.push(
              el("div", { style: "padding-top: 1cqw; border-top: 1px solid rgba(255,255,255,0.16); font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1.35cqw; font-weight: 700; color: #b6f23c;" },
                `${slide.highlight_metric}${slide.highlight_label ? ` — ${slide.highlight_label}` : ""}`),
            );
          }
          return panelNodes;
        })()),
      ]);
      bodyNode.appendChild(splitCard);
    } else {
      const qBox = el("div", { className: "ls-quote-card" });
      const qt = el("p", { className: "ls-quote-text" });
      appendRichText(qt, slide.body_text || slide.headline, { strongColor: accentHex });
      const attrEl = el("div", { style: "font-size: 2cqw; font-weight: 800; color: #ffffff;" });
      appendRichText(attrEl, slide.highlight_metric || slide.headline || "Renda Simples", { strongColor: accentHex });
      qBox.append(el("span", { className: "ls-quote-mark" }, "“"), qt, attrEl);
      if (slide.highlight_label) {
        qBox.appendChild(el("div", { style: "font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1.45cqw; font-weight: 600; color: #94a3b8;" }, slide.highlight_label));
      }
      bodyNode.appendChild(qBox);
    }
  } else if (arch === "context_alert") {
    const h2 = el("h4", { className: "ls-headline", style: "font-size: 3.9cqw;" });
    appendRichText(h2, slide.headline || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
    const box = el("div", { className: "ls-card-box" });
    if (slide.highlight_metric) {
      box.appendChild(
        el("div", { style: "display: flex; align-items: baseline; gap: 1.5cqw;" }, [
          el("span", { style: `font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 4.8cqw; font-weight: 800; font-variant-numeric: tabular-nums; color: ${isDark ? "#fb7185" : "#e11d48"};` }, slide.highlight_metric),
          slide.highlight_label ? el("span", { style: "font-size: 1.85cqw; font-weight: 700; opacity: 0.8;" }, slide.highlight_label) : null,
        ].filter(Boolean)),
      );
    }
    const p = el("p", { className: "ls-copy" });
    appendRichText(p, slide.body_text || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
    box.appendChild(p);
    bodyNode.append(h2, box);
    if (Array.isArray(slide.steps) && slide.steps.length > 0) {
      const stList = el("div", { style: "display: grid; gap: 0.9cqw;" });
      for (const st of slide.steps.slice(0, 3)) {
        stList.appendChild(
          el("div", { className: "ls-card-box", style: "padding: 1.3cqw 1.6cqw; display: flex; align-items: center; gap: 1.2cqw;" }, [
            el("span", { className: "ls-step-pill" }, st.number),
            el("div", { style: "font-size: 1.85cqw; font-weight: 700; line-height: 1.25;" }, `${st.title}: ${st.detail}`),
          ]),
        );
      }
      bodyNode.appendChild(stList);
    }
  } else if (arch === "data_comparison") {
    const h2 = el("h4", { className: "ls-headline", style: "font-size: 3.9cqw;" });
    appendRichText(h2, slide.headline || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
    bodyNode.appendChild(h2);
    if (slide.body_text) {
      const p = el("p", { className: "ls-copy", style: "font-size: 2.15cqw;" });
      appendRichText(p, slide.body_text, { strongColor: isDark ? accentHex : "#0b1f3a" });
      bodyNode.appendChild(p);
    }
    const items = (slide.chart_items && slide.chart_items.length)
      ? slide.chart_items
      : [
          { label: "Alternativa A", value: 85, display_value: "85%", accent: true },
          { label: "Alternativa B", value: 52, display_value: "52%", accent: false },
        ];
    const hasNumericData = items.every((i) => /\d/.test(String(i.display_value || "")));
    const chartBox = el("div", {
      className: "ls-card-box",
      style: `border-top: 0.35cqw solid ${accentHex}; gap: ${hasNumericData ? "1.3cqw" : "0"}; padding-block: ${hasNumericData ? "2.1cqw" : "0.7cqw"};`,
    });
    if (!hasNumericData) {
      items.slice(0, 4).forEach((item, idx) => {
        chartBox.appendChild(
          el("div", { className: "ls-matrix-row" }, [
            el("div", { className: "ls-matrix-left" }, [
              el("span", { className: `ls-matrix-num ${item.accent ? "is-accent" : ""}` }, String(idx + 1).padStart(2, "0")),
              el("span", { style: "font-size: 2.05cqw; font-weight: 700; line-height: 1.25;" }, item.label),
            ]),
            el("span", { className: `ls-matrix-val ${item.accent ? "is-accent" : ""}` }, item.display_value),
          ]),
        );
      });
    } else {
      const maxV = Math.max(...items.map((i) => Number(i.value) || 0), 1);
      for (const item of items.slice(0, 4)) {
        const pct = Math.max(12, Math.min(100, ((Number(item.value) || 0) / maxV) * 100));
        chartBox.appendChild(
          el("div", { style: "display: grid; gap: 0.65cqw;" }, [
            el("div", { style: "display: flex; justify-content: space-between; font-size: 2.05cqw; font-weight: 700; gap: 1cqw;" }, [
              el("span", {}, item.label),
              el("span", { style: "font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-variant-numeric: tabular-nums;" }, item.display_value),
            ]),
            el("div", { className: "ls-bar-track" }, el("div", { className: `ls-bar-fill ${item.accent ? "is-accent" : ""}`, style: `width: ${pct}%;` })),
          ]),
        );
      }
    }
    bodyNode.appendChild(chartBox);
  } else if (arch === "receipt_breakdown") {
    const h2 = el("h4", { className: "ls-headline", style: "font-size: 3.9cqw;" });
    appendRichText(h2, slide.headline || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
    bodyNode.appendChild(h2);
    if (slide.body_text) {
      const p = el("p", { className: "ls-copy", style: "font-size: 2.15cqw;" });
      appendRichText(p, slide.body_text, { strongColor: isDark ? accentHex : "#0b1f3a" });
      bodyNode.appendChild(p);
    }
    const rec = el("div", { className: "ls-receipt" }, [
      el("div", { style: "display: flex; justify-content: space-between; font-size: 1.5cqw; font-weight: 800; letter-spacing: 0.04em; color: #64748b; border-bottom: 1.5px dashed #cbd5e1; padding-bottom: 0.9cqw;" }, [
        el("span", {}, "DEMONSTRATIVO"),
        el("span", {}, isBcb ? "DADOS OFICIAIS BCB" : "RESUMO ESTRUTURADO"),
      ]),
    ]);
    const rows = (slide.receipt_rows && slide.receipt_rows.length)
      ? slide.receipt_rows
      : [
          { label: "Base analisada", value: "100%", is_deduction: false, is_total: false },
          { label: "Deduções / custos", value: "-15%", is_deduction: true, is_total: false },
          { label: "Resultado líquido", value: "85%", is_deduction: false, is_total: true },
        ];
    for (const r of rows.slice(0, 5)) {
      rec.appendChild(
        el("div", { className: `ls-receipt-row ${r.is_deduction ? "is-deduction" : ""} ${r.is_total ? "is-total" : ""}` }, [
          el("span", {}, r.label),
          el("span", { style: "font-variant-numeric: tabular-nums; font-weight: 700;" }, r.value),
        ]),
      );
    }
    bodyNode.appendChild(rec);
  } else if (arch === "myth_vs_truth") {
    const h2 = el("h4", { className: "ls-headline", style: "font-size: 3.9cqw;" });
    appendRichText(h2, slide.headline || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
    bodyNode.appendChild(h2);
    if (slide.body_text) {
      const p = el("p", { className: "ls-copy", style: "font-size: 2.1cqw;" });
      appendRichText(p, slide.body_text, { strongColor: isDark ? accentHex : "#0b1f3a" });
      bodyNode.appendChild(p);
    }
    bodyNode.append(
      el("div", { className: "ls-myth-card" }, [
        el("span", { style: `font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1.45cqw; font-weight: 800; color: ${isDark ? "#fda4af" : "#e11d48"};` }, "✕ PERCEPÇÃO COMUM"),
        el("div", { style: "font-size: 2.25cqw; font-weight: 600;" }, slide.myth_text || slide.body_text),
      ]),
      el("div", { className: "ls-truth-card" }, [
        el("span", { style: "align-self: flex-start; background: #b6f23c; color: #070d17; padding: 0.3cqw 0.9cqw; border-radius: 0.45cqw; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1.45cqw; font-weight: 800;" }, "✓ EFEITO REAL NOS DADOS"),
        el("div", { style: "font-size: 2.25cqw; font-weight: 700;" }, slide.truth_text || slide.body_text),
      ]),
    );
  } else if (arch === "step_by_step") {
    const h2 = el("h4", { className: "ls-headline", style: "font-size: 3.9cqw;" });
    appendRichText(h2, slide.headline || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
    bodyNode.appendChild(h2);
    if (slide.body_text) {
      const p = el("p", { className: "ls-copy", style: "font-size: 2.1cqw;" });
      appendRichText(p, slide.body_text, { strongColor: isDark ? accentHex : "#0b1f3a" });
      bodyNode.appendChild(p);
    }
    const steps = (slide.steps && slide.steps.length)
      ? slide.steps.slice(0, 3)
      : [
          { number: "01", title: "Base", detail: "Leitura inicial do cenário." },
          { number: "02", title: "Mecanismo", detail: "Efeito prático nos dados." },
          { number: "03", title: "Decisão", detail: "Aplicação com calma." },
        ];
    const isRow = normLayout === "timeline_row";
    const stepsWrap = el("div", { className: isRow ? "ls-step-grid-3" : "" });
    if (!isRow) stepsWrap.style.cssText = "display: grid; gap: 1.1cqw;";
    for (const st of steps) {
      stepsWrap.appendChild(
        el("div", { className: "ls-card-box", style: isRow ? "text-align: left; justify-items: start;" : "" }, [
          el("span", { className: "ls-step-pill" }, st.number),
          el("div", { style: "font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1.65cqw; font-weight: 800; text-transform: uppercase;" }, st.title),
          el("div", { style: "font-size: 1.95cqw; line-height: 1.3; opacity: 0.9;" }, st.detail),
        ]),
      );
    }
    bodyNode.appendChild(stepsWrap);
  } else if (arch === "closing_cta") {
    const closeTitle = el("h4", { className: "ls-headline", style: "font-size: 3.9cqw; color: #ffffff;" });
    appendRichText(closeTitle, slide.headline || "Decisão clara acima de manchete", { strongColor: accentHex });
    const closeBody = el("p", { className: "ls-copy", style: "color: #cbd5e1;" });
    appendRichText(closeBody, slide.body_text || "", { strongColor: accentHex });
    const closeCard = el("div", { className: "ls-closing-card" }, [
      el("img", { className: "ls-brand-word-img", src: "/assets/brand/06-renda-simples-dark-theme-transparente.png", alt: "Renda Simples", style: "align-self: flex-start; height: 2.5cqw;" }),
      closeTitle,
      closeBody,
      slide.highlight_metric
        ? el("span", { className: "ls-metric-pill" }, `${slide.highlight_metric}${slide.highlight_label ? ` • ${slide.highlight_label}` : ""}`)
        : null,
    ].filter(Boolean));
    bodyNode.appendChild(closeCard);
    if (hasImgs) {
      const strip = buildLiveMediaBlock(imgs, slide.media_layout || "auto", isDark);
      strip.style.minBlockSize = "16cqw";
      strip.style.maxBlockSize = "22cqw";
      bodyNode.appendChild(strip);
    }
    if (slide.info_note) {
      bodyNode.appendChild(el("div", { className: "ls-cvm-note" }, slide.info_note));
    }
    const cvmBox = el("div", { className: "ls-cvm-note" }, isBcb
      ? "Aviso Educativo (CVM Res. 20/2021): Dados públicos oficiais do Banco Central."
      : "Aviso Educativo (CVM Res. 20/2021): Conteúdo educativo com dados públicos verificados.");
    bodyNode.appendChild(cvmBox);
  } else {
    // editorial_statement / media_focus
    if (normLayout === "split_card_text" && hasImgs) {
      const primaries = imgs.filter((i) => !isOverlayFit(i));
      const photo = primaries[0] || imgs[0];
      const contain = isContainFit(photo);
      const wcStmt = countWords(slide.body_text || "");
      const compactStmt = wcStmt > 32;
      const splitCard = el("div", {
        style: `display: grid; grid-template-columns: 46% 54%; border-radius: 1.3cqw; overflow: hidden; background: #0e1726; border: 1px solid ${isDark ? "rgba(255,255,255,0.16)" : "#d6d3cb"}; min-block-size: ${compactStmt ? "48cqw" : "42cqw"};`,
      }, [
        el("div", { className: `ls-media-tile ${contain ? "is-contain" : ""}` }, [
          el("img", { src: photo.url, alt: photo.caption || "", style: resolveImgFocalStyle(photo, contain) }),
        ]),
        el("div", { style: `padding: ${compactStmt ? "2.1cqw 2.4cqw" : "2.8cqw"}; display: flex; flex-direction: column; justify-content: center; gap: ${compactStmt ? "0.95cqw" : "1.3cqw"}; color: #ffffff;` }, (() => {
          const panelNodes = [el("span", { className: "ls-quote-mark", style: `font-size: ${compactStmt ? "4.4cqw" : "5cqw"};` }, "“")];
          const sTitle = el("h4", { className: "ls-headline", style: `font-size: ${compactStmt ? "2.5cqw" : "2.9cqw"}; color: #ffffff;` });
          appendRichText(sTitle, slide.headline || "", { strongColor: accentHex });
          panelNodes.push(sTitle);
          if (slide.body_text) {
            const sBody = el("p", { className: "ls-copy", style: `font-size: ${compactStmt ? "1.78cqw" : "2.05cqw"}; line-height: 1.38; color: #cbd5e1;` });
            appendRichText(sBody, slide.body_text, { strongColor: accentHex });
            panelNodes.push(sBody);
          }
          return panelNodes;
        })()),
      ]);
      bodyNode.appendChild(splitCard);
    } else {
      const wc = countWords(slide.body_text || "");
      const h2 = el("h4", {
        className: "ls-headline",
        style: `font-size: ${hasImgs || opts.showMediaPlaceholders ? "3.65cqw" : "4.2cqw"};`,
      });
      appendRichText(h2, slide.headline || "", {
        strongColor: isDark ? accentHex : "#0b1f3a",
      });
      const copyFontSize = hasImgs || opts.showMediaPlaceholders
        ? (wc > 28 ? "2.05cqw" : "2.28cqw")
        : (wc > 28 ? "2.35cqw" : "2.7cqw");
      const p = el("p", { className: "ls-copy", style: `font-size: ${copyFontSize};` });
      appendRichText(p, slide.body_text || "", { strongColor: isDark ? accentHex : "#0b1f3a" });
      bodyNode.append(h2, p);
      if (slide.highlight_metric) {
        bodyNode.appendChild(el("span", { className: "ls-metric-pill" }, slide.highlight_metric));
      }
      if (hasImgs) {
        bodyNode.appendChild(buildLiveMediaBlock(imgs, slide.media_layout || "auto", isDark));
      } else if (arch === "media_focus" && opts.showMediaPlaceholders) {
        bodyNode.appendChild(
          el("div", { className: "ls-media-grid", style: "grid-template-columns: 1fr 1fr;" }, [
            el("div", { className: "ls-media-placeholder" }, "Quadro 1 • Documento / Gráfico"),
            el("div", { className: "ls-media-placeholder" }, "Quadro 2 • Evidência inteira"),
          ]),
        );
      }
      if (slide.info_note) {
        bodyNode.appendChild(
          el("div", { className: "ls-card-box", style: `border-left: 0.35cqw solid ${accentHex};` }, slide.info_note),
        );
      }
    }
  }

  const footerNode = buildLiveEditorialFooter(slide, isLast, resolvedFooterTag, isThread);
  return el("div", { className: "live-slide-viewport" }, el("div", { className: canvasClass }, [headerNode, bodyNode, footerNode]));
}

function buildStylePreviewSlide(styleObj, ctx) {
  const photos = (ctx.briefAssets || []).filter((a) => a.media_type === "photo" || a.media_type === "portrait").slice(0, 2);
  const logos = (ctx.briefAssets || []).filter((a) => a.media_type === "logo").slice(0, 1);
  const mediaImages = [...photos, ...logos].map((a) => ({
    url: a.url,
    caption: a.label,
    media_type: a.media_type,
    aspect_ratio: a.aspect_ratio,
    width: a.width,
    height: a.height,
  }));

  const rawTitle = (ctx.selectedAngle && ctx.selectedAngle.title) || ctx.themeLabel;
  const styleId = normalizeVisualStyleId(styleObj.id);
  const sampleCopy = buildRichHeroSampleCopy(styleId, ctx);
  const chartItems =
    styleId === "social_thread" && !photos.length
      ? (ctx.isBcb && ctx.rates
          ? [
              { label: "Selic Meta", value: Number(ctx.rates.selic_meta) || 14.75, display_value: formatPct(ctx.rates.selic_meta), accent: true },
              { label: "IPCA 12m", value: Number(ctx.rates.ipca_12m) || 4.8, display_value: formatPct(ctx.rates.ipca_12m), accent: false },
              { label: "Juro Real", value: Number(ctx.rates.real_rate_cdi) || 9.4, display_value: formatPct(ctx.rates.real_rate_cdi), accent: false },
            ]
          : [
              { label: "Geração de caixa", value: 84, display_value: "84 pts", accent: true },
              { label: "Margem líquida", value: 66, display_value: "66 pts", accent: false },
              { label: "Risco percebido", value: 38, display_value: "38 pts", accent: false },
            ])
      : [];

  return {
    index: 1,
    archetype: "cover_hook",
    kicker: ctx.hasBrief ? ctx.themeLabel.toUpperCase() : "RENDA SIMPLES",
    headline: sampleCopy.headline,
    body_text: sampleCopy.bodyLine,
    highlight_metric: styleId !== "social_thread" && styleId !== "editorial_split_dark" ? trimWords(rawTitle, 4, "") : null,
    media_layout: styleObj.default_media_layout || "hero_backdrop",
    media_images: mediaImages,
    chart_items: chartItems,
    swipe_hook: "Entenda",
    source_note: ctx.isBcb ? "Fonte: Banco Central (SGS)" : "Fonte: Dados públicos de mercado",
  };
}

/* ==========================================================================
   EDITORIAL GUIDE MODAL (4:5 DIAGRAMS, DYNAMIC ARCHETYPES & IG SIMULATOR)
   ========================================================================== */

function buildGuideDiagram45(kind) {
  const stage = el("div", { className: "guide-diagram-stage" });
  const isDark = kind === "screenshot" || kind === "split_card_text" || kind === "hero_backdrop";
  const card = el("div", { className: `guide-diagram-45 ${isDark ? "is-dark" : ""}` });

  card.appendChild(
    el("div", { className: "gd-bar" }, [
      el("span", { className: "gd-dot" }),
      el("span", { className: "gd-pill" }),
    ]),
  );

  const textZone = el("div", { className: "gd-zone-text" }, [
    el("div", { className: "gd-line", style: "inline-size: 88%;" }),
    el("div", { className: "gd-line is-muted" }),
  ]);

  const canvas = el("div", { className: "gd-canvas" });
  const box = (style, label) => el("div", { className: "gd-box", style }, label);

  if (kind === "hero_backdrop") {
    const heroFrame = el(
      "div",
      {
        className: "gd-hero-backdrop",
      },
      [
        el("span", { className: "gd-hero-badge" }, "SELO"),
        el("span", { className: "gd-hero-caption" }, "Foto protagonista"),
        el("div", { className: "gd-hero-lines" }, [
          el("div", { className: "gd-line", style: "inline-size: 92%; background: #ffffff;" }),
          el("div", { className: "gd-line", style: "inline-size: 62%; background: #b6f23c;" }),
        ]),
      ],
    );
    canvas.appendChild(heroFrame);
    card.append(canvas);
    card.appendChild(
      el("div", { className: "gd-bar" }, [
        el("span", { className: "gd-pill", style: "inline-size: 38%;" }),
        el("span", { className: "gd-pill", style: "inline-size: 24%; background: #b6f23c;" }),
      ]),
    );
    stage.appendChild(card);
    return stage;
  }

  if (kind === "photo" || kind === "cover") {
    canvas.appendChild(box("flex: 1; background: linear-gradient(135deg,#334155,#64748b); color: #fff;", "Foto 50% centro"));
  } else if (kind === "portrait") {
    canvas.appendChild(box("flex: 1; background: #475569; color: #fff; align-content: start; padding-top: 8px;", "Foco topo 16% (rosto)"));
  } else if (kind === "logo" || kind === "contain") {
    canvas.appendChild(box("inline-size: 82%; align-self: center; block-size: 72%; background: #ffffff; border: 2px solid #b6f23c; color: #0b1f3a;", "100% íntegra (contain)"));
  } else if (kind === "screenshot") {
    canvas.appendChild(box("inline-size: 88%; align-self: center; block-size: 84%; background: #1e293b; border: 1.5px solid #94a3b8; color: #e2e8f0;", "Captura inteira legível"));
  } else if (kind === "chart") {
    canvas.appendChild(box("inline-size: 90%; align-self: center; block-size: 80%; background: #f8fafc; border: 2px solid #cbd5e1; color: #0b1f3a;", "Gráfico em painel claro"));
  } else if (kind === "fit_auto") {
    canvas.append(
      box("flex: 1; background: #334155; color: #fff;", "Foto → Preencher"),
      box("flex: 1; background: #ffffff; border: 1.5px solid #b6f23c; color: #0b1f3a;", "Logo/Print → Íntegra"),
    );
  } else if (kind === "overlay_pill") {
    const bg = box("flex: 1; background: #334155; color: #e2e8f0;", "Mídia base");
    bg.appendChild(box("position: absolute; right: 6px; bottom: 6px; background: #ffffff; color: #0b1f3a; border: 1.5px solid #b6f23c; border-radius: 6px; padding: 2px 7px; font-size: 7.5px;", "SELO"));
    canvas.appendChild(bg);
  } else if (kind === "overlay_circle") {
    const bg = box("flex: 1; background: #334155; color: #e2e8f0;", "Mídia base");
    bg.appendChild(box("position: absolute; right: 6px; bottom: 6px; inline-size: 24px; block-size: 24px; border-radius: 50%; background: #ffffff; color: #0b1f3a; border: 2px solid #b6f23c;", "◎"));
    canvas.appendChild(bg);
  } else if (kind === "split_columns" || kind === "media_pair") {
    canvas.append(
      box("flex: 1; background: #475569; color: #fff;", "Col. 1"),
      box("flex: 1; background: #64748b; color: #fff;", "Col. 2"),
    );
  } else if (kind === "split_wide") {
    canvas.append(
      box("inline-size: 44%; background: #475569; color: #fff;", "46% Foto"),
      box("inline-size: 56%; background: #f8fafc; border: 1px solid #cbd5e1; color: #0b1f3a;", "54% Dados"),
    );
  } else if (kind === "split_card_text") {
    canvas.append(
      box("inline-size: 46%; background: #334155; color: #fff;", "Foto"),
      box("inline-size: 54%; background: #0b1f3a; color: #b6f23c;", "Tese"),
    );
  } else if (kind === "timeline_row") {
    canvas.append(
      box("flex: 1; background: #f1f5f9; border: 1px solid #cbd5e1; color: #0b1f3a;", "01"),
      box("flex: 1; background: #f1f5f9; border: 1px solid #cbd5e1; color: #0b1f3a;", "02"),
      box("flex: 1; background: #b6f23c; color: #0b1f3a;", "03"),
    );
  } else if (kind === "framed_card") {
    canvas.appendChild(box("inline-size: 86%; align-self: center; block-size: 82%; background: #0e1726; color: #b6f23c; border: 1.5px solid #b6f23c; border-radius: 8px;", "Moldura central"));
  } else if (kind === "quote_card") {
    canvas.appendChild(box("flex: 1; background: #1d4ed8; color: #fff;", "“ Citação ”"));
  } else if (kind === "media_single") {
    canvas.appendChild(box("flex: 1; background: #f8fafc; border: 1.5px solid #0b1f3a; color: #0b1f3a;", "Quadro amplo único"));
  } else if (kind === "editorial_below") {
    textZone.appendChild(el("div", { className: "gd-line is-muted", style: "inline-size: 62%;" }));
    canvas.appendChild(box("inline-size: 76%; align-self: center; block-size: 92%; background: linear-gradient(135deg,#334155,#475569); color: #fff; border: 1.5px solid #cbd5e1;", "Mídia abaixo"));
  } else if (kind === "auto") {
    canvas.style.flexDirection = "column";
    canvas.append(
      el("div", { style: "display: flex; gap: 4px; flex: 1;" }, [
        box("flex: 1; background: #eff6ff; border: 1px solid #93c5fd; color: #0b1f3a;", "1 → Quadro"),
        box("flex: 1; background: #e2e8f0; color: #0b1f3a;", "2 → 50/50"),
      ]),
      box("flex: 0.9; background: #ffffff; border: 1.5px solid #b6f23c; color: #0b1f3a;", "Print/Logo → Sem corte"),
    );
  } else {
    canvas.appendChild(box("flex: 1; background: #334155; color: #fff;", "Bloco adaptativo"));
  }

  card.append(textZone, canvas);
  card.appendChild(
    el("div", { className: "gd-bar" }, [
      el("span", { className: "gd-pill", style: "inline-size: 38%;" }),
      el("span", { className: "gd-pill", style: "inline-size: 24%; background: #b6f23c;" }),
    ]),
  );
  stage.appendChild(card);
  return stage;
}

function buildArchetypeExampleSlide(archId, ctx) {
  const baseTitle = ctx.hasBrief ? ctx.subject : "Fundamentos & Prazo";
  const b1 = ctx.concepts[0] || "Qualidade da operação e geração de caixa";
  const b2 = ctx.concepts[1] || "Margem de segurança e risco percebido";
  const b3 = ctx.concepts[2] || "Consistência no horizonte de longo prazo";

  const map = {
    cover_hook: {
      index: 1,
      archetype: "cover_hook",
      kicker: ctx.themeLabel.toUpperCase(),
      headline: ctx.hasBrief ? ctx.topic : "Como avaliar ativos além da manchete",
      body_text: trimWords(ctx.selectedAngle?.hook || ctx.coreThesis, 16),
      highlight_metric: ctx.selectedAngle?.title || "Leitura Direta",
      swipe_hook: "Entenda",
    },
    editorial_statement: {
      index: 2,
      archetype: "editorial_statement",
      kicker: "01 • CONTEXTO",
      headline: `O que realmente move ${baseTitle}`,
      body_text: trimWords(`Além do pregão de um dia, observe **${b1.toLowerCase()}**.`, 18),
      swipe_hook: "Veja os dados",
    },
    media_focus: {
      index: 3,
      archetype: "media_focus",
      kicker: "02 • EVIDÊNCIA",
      headline: `Registros e números de ${baseTitle}`,
      body_text: "Quadros integrais preservam textos, gráficos e tabelas sem cortes.",
      media_images: ctx.briefAssets.slice(0, 2).map((a) => ({ url: a.url, media_type: a.media_type })),
      media_layout: "media_pair",
      swipe_hook: "Impacto",
    },
    quote_highlight: {
      index: 4,
      archetype: "quote_highlight",
      kicker: "PRINCÍPIO",
      headline: `Leitura sobre ${baseTitle}`,
      body_text: trimWords(ctx.coreThesis, 18),
      highlight_metric: ctx.themeLabel,
      swipe_hook: "Próximo",
    },
    context_alert: {
      index: 3,
      archetype: "context_alert",
      kicker: "ALERTA DE CENÁRIO",
      headline: `Ponto de atenção em ${baseTitle}`,
      highlight_metric: ctx.isBcb && ctx.rates ? formatPct(ctx.rates.ipca_12m) : "Atenção",
      highlight_label: ctx.isBcb ? "IPCA acumulado 12m" : b2,
      body_text: trimWords(`Variações em ${b1.toLowerCase()} exigem leitura calma antes de decidir.`, 16),
      swipe_hook: "Compare",
    },
    data_comparison: {
      index: 4,
      archetype: "data_comparison",
      kicker: "COMPARATIVO",
      headline: `Comparação prática: ${baseTitle}`,
      chart_items: ctx.isBcb && ctx.math
        ? [
            { label: "CDB 100% CDI", value: ctx.math.cdb.net_total, display_value: formatBrl(ctx.math.cdb.net_total), accent: true },
            { label: "Poupança", value: ctx.math.poupanca.net_total, display_value: formatBrl(ctx.math.poupanca.net_total), accent: false },
          ]
        : [
            { label: "Consistência operacional", value: 86, display_value: "Peso alto", accent: true },
            { label: "Oscilação de manchete", value: 34, display_value: "Ruído curto", accent: false },
          ],
      swipe_hook: "Detalhamento",
    },
    step_by_step: {
      index: 5,
      archetype: "step_by_step",
      kicker: "ETAPAS",
      headline: `3 pontos sobre ${baseTitle}`,
      media_layout: "timeline_row",
      steps: [
        { number: "01", title: "Base", detail: trimWords(b1, 7) },
        { number: "02", title: "Risco", detail: trimWords(b2, 7) },
        { number: "03", title: "Prazo", detail: trimWords(b3, 7) },
      ],
      swipe_hook: "Conclusão",
    },
    myth_vs_truth: {
      index: 4,
      archetype: "myth_vs_truth",
      kicker: "CLAREZA",
      headline: `Mito vs. realidade em ${baseTitle}`,
      myth_text: "Manchete isolada de um dia define o valor de longo prazo.",
      truth_text: trimWords(b1, 14),
      swipe_hook: "Resumo",
    },
    receipt_breakdown: {
      index: 5,
      archetype: "receipt_breakdown",
      kicker: "EXTRATO",
      headline: `Decomposição de ${baseTitle}`,
      receipt_rows: ctx.isBcb && ctx.math
        ? [
            { label: "Aplicado", value: formatBrl(ctx.math.inputs.principal) },
            { label: "Lucro bruto", value: `+${formatBrl(ctx.math.cdb.gross_profit)}` },
            { label: "IR", value: `-${formatBrl(ctx.math.cdb.ir_paid)}`, is_deduction: true },
            { label: "Líquido", value: formatBrl(ctx.math.cdb.net_total), is_total: true },
          ]
        : [
            { label: "Resultado bruto", value: "Base 100%" },
            { label: "Custos e impostos", value: "Dedução", is_deduction: true },
            { label: "Retorno efetivo", value: "Líquido", is_total: true },
          ],
      swipe_hook: "Fechamento",
    },
    closing_cta: {
      index: 6,
      archetype: "closing_cta",
      kicker: "RENDA SIMPLES",
      headline: "Método acima de pressa",
      body_text: trimWords(`Salve este guia sobre ${baseTitle} para revisar antes de decidir.`, 16),
      highlight_metric: null,
    },
  };
  return map[archId] || map.editorial_statement;
}

function buildInstagramSimulatorCard(captionStyleObj, ctx, interactiveFold = true) {
  const fullText = buildTopicCaptionExample(captionStyleObj.id, ctx);
  const foldLimit = 125;
  const flowParts = (captionStyleObj.structure || "")
    .split(/[•|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let expanded = !interactiveFold;
  const captionBox = el("div", { className: "ig-sim-caption" });
  const toggleBtn = interactiveFold && fullText.length > foldLimit
    ? el("button", { type: "button", className: "ig-sim-more-btn" }, "... ver mais")
    : null;

  const renderCapText = () => {
    captionBox.replaceChildren();
    if (expanded || fullText.length <= foldLimit) {
      const headPart = fullText.slice(0, foldLimit);
      const restPart = fullText.slice(foldLimit);
      captionBox.appendChild(document.createTextNode(headPart));
      if (restPart) {
        captionBox.appendChild(el("div", { className: "ig-sim-fold-line" }, "Corte aproximado do feed (~125 caracteres)"));
        captionBox.appendChild(document.createTextNode(restPart));
      }
      if (toggleBtn) toggleBtn.textContent = "Recolher legenda";
    } else {
      captionBox.appendChild(document.createTextNode(`${fullText.slice(0, foldLimit).trimEnd()}…`));
      if (toggleBtn) toggleBtn.textContent = "... ver mais";
    }
  };
  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      expanded = !expanded;
      renderCapText();
    });
  }
  renderCapText();

  return el("article", { className: "ig-sim-card" }, [
    el("div", { className: "ig-sim-head" }, [
      el("div", { className: "ig-sim-profile" }, [
        el("div", { className: "ig-sim-avatar" }, el("img", { src: "/assets/brand/foto-perfil-instagram-1080x1080.png", alt: "@rendasimplesbrasil", style: "width:100%;height:100%;object-fit:cover;border-radius:50%;" })),
        el("div", {}, [
          el("div", { className: "ig-sim-handle" }, "@rendasimplesbrasil"),
          el("div", { className: "ig-sim-sub" }, `${captionStyleObj.label} • ${ctx.subject}`),
        ]),
      ]),
      el("span", { className: "ig-flow-chip" }, captionStyleObj.tone ? captionStyleObj.tone.split("(")[0].trim() : "Editorial"),
    ]),
    el("div", { className: "ig-sim-body" }, [
      el("p", { style: "margin: 0; font-size: 0.8rem; color: var(--text-main);" }, captionStyleObj.description),
      flowParts.length
        ? el("div", { className: "ig-sim-chips" }, flowParts.map((part) => el("span", { className: "ig-flow-chip" }, part)))
        : null,
      captionBox,
      toggleBtn,
    ]),
  ]);
}

function updateCaptionExplainBox(boxEl, captionStyleId) {
  if (!boxEl) return;
  const list = state.carouselModels.caption_styles || [];
  const item = list.find((c) => c.id === captionStyleId) || list[0];
  if (!item) return;
  const ctx = getDynamicTopicContext();

  boxEl.replaceChildren(
    el("div", {}, item.description),
    el("details", {}, [
      el("summary", {}, `Prévia no feed para "${ctx.subject}"`),
      el("div", { style: "margin-top: 0.45rem;" }, buildInstagramSimulatorCard(item, ctx, true)),
    ]),
  );
}

function renderMicroExplain(boxEl, summaryText, guideTab) {
  if (!boxEl) return;
  boxEl.replaceChildren(
    el("p", { className: "select-micro-hint" }, [
      summaryText || "",
      guideTab ? " " : "",
      guideTab
        ? el("button", {
            type: "button",
            className: "btn-link-guide",
            onClick: () => openMediaGuide(guideTab),
          }, "Ver guia")
        : null,
    ]),
  );
}

function updateArchetypeExplainBox(boxEl, archetypeId) {
  const list = state.carouselModels.carousel_archetypes || [];
  const item = list.find((a) => a.id === archetypeId);
  if (!item) return;
  renderMicroExplain(boxEl, item.visual_summary, "archetypes");
}

function updateLayoutExplainBox(boxEl, layoutId) {
  const norm = normalizeMediaLayoutId(layoutId || "auto");
  const list = state.carouselModels.media_layouts || [];
  const item = list.find((m) => m.id === norm);
  if (!item) return;
  renderMicroExplain(boxEl, item.description, "layouts");
}

function switchGuideTab(tabKey) {
  const keys = isReelsEnabled()
    ? ["types", "layouts", "archetypes", "captions", "reels"]
    : ["types", "layouts", "archetypes", "captions"];
  const active = keys.includes(tabKey) ? tabKey : "types";
  for (const k of keys) {
    const btn = $(`guide-tab-btn-${k}`);
    const panel = $(`guide-panel-${k}`);
    const isSel = k === active;
    if (btn) {
      btn.setAttribute("aria-selected", String(isSel));
      btn.setAttribute("tabindex", isSel ? "0" : "-1");
      if (isSel) {
        try {
          btn.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
        } catch {
          btn.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }
    }
    if (panel) {
      panel.hidden = !isSel;
      if (isSel) panel.setAttribute("tabindex", "0");
      else panel.removeAttribute("tabindex");
    }
  }
}

function buildGuideContextBanner(ctx, hintText) {
  return el("div", { className: "guide-context-banner" }, [
    el("div", { className: "guide-context-pills" }, [
      el("span", { className: "guide-topic-badge" }, ctx.themeLabel),
      el("span", { className: "guide-subject-chip" }, ctx.hasBrief ? `Tema ativo: ${ctx.subject}` : `Exemplo: ${ctx.subject}`),
    ]),
    el("span", { className: "guide-context-tip" }, hintText),
  ]);
}

function populateGuideDialog() {
  const m = state.carouselModels;
  const ctx = getDynamicTopicContext();
  const subEl = $("guide-context-subtitle");
  if (subEl) {
    subEl.textContent = ctx.hasBrief
      ? `Exemplos adaptados dinamicamente à pauta atual: "${ctx.topic}".`
      : "Exemplos editoriais Renda Simples (abra ou crie uma pauta para ver os exemplos aplicados ao seu tema).";
  }

  const typesPanel = $("guide-panel-types");
  if (typesPanel) {
    typesPanel.replaceChildren(
      buildGuideContextBanner(ctx, "Escolha o Tipo conforme o arquivo real; em Exibição, use Selo para logos sobre fotos."),
      el("h3", { className: "guide-section-title" }, "1. Como cada Tipo de Mídia é tratado automaticamente"),
      el("div", { className: "guide-grid" }, (m.media_types || []).map((t) =>
        el("div", { className: "guide-card" }, [
          buildGuideDiagram45(t.id),
          el("div", { className: "guide-card-head-row" }, [
            el("div", { className: "guide-card-head" }, t.label),
            el("span", { className: "guide-mode-tag" }, t.id === "photo" || t.id === "portrait" ? "Enquadramento" : "Sem corte"),
          ]),
          el("p", {}, t.visual_rule),
          el("div", { className: "guide-when-pill" }, `Indicado para: ${t.when_to_use}`),
        ]),
      )),
      el("h3", { className: "guide-section-title", style: "margin-block-start: 1.35rem;" }, "2. Formas de Exibição na Lâmina"),
      el("div", { className: "guide-grid" }, (m.media_fit_modes || []).map((f) =>
        el("div", { className: "guide-card" }, [
          buildGuideDiagram45(f.id === "auto" ? "fit_auto" : f.id),
          el("div", { className: "guide-card-head" }, f.label),
          el("p", {}, f.short_hint),
          el("div", { className: "guide-when-pill" }, `Quando escolher: ${f.when_to_use}`),
        ]),
      )),
    );
  }

  const layoutsPanel = $("guide-panel-layouts");
  if (layoutsPanel) {
    layoutsPanel.replaceChildren(
      buildGuideContextBanner(ctx, "Os diagramas abaixo mostram a proporção real no slide 4:5 (1080×1350)."),
      el("h3", { className: "guide-section-title" }, "Composições proporcionais disponíveis no formato 4:5"),
      el("div", { className: "guide-grid" }, (m.media_layouts || []).map((l) =>
        el("div", { className: "guide-card" }, [
          buildGuideDiagram45(l.id),
          el("div", { className: "guide-card-head" }, l.label),
          el("p", {}, l.description),
        ]),
      )),
    );
  }

  const archPanel = $("guide-panel-archetypes");
  if (archPanel) {
    const activeStyle = normalizeVisualStyleId(
      (state.workingPayload && state.workingPayload.visual_style) ||
      (state.step2VisualStyle !== "auto" ? state.step2VisualStyle : "editorial_fullbleed"),
    );
    const archetypes = m.carousel_archetypes || [];
    const archSlides = archetypes.map((a) => ({
      arch: a,
      slide: buildArchetypeExampleSlide(a.id, ctx),
    }));
    const archLightbox = archSlides.map(({ arch, slide }) => ({
      mode: "html",
      title: `${arch.label} — ${ctx.subject}`,
      subtitle: arch.when_to_use,
      render: () => renderLiveSlideElement(slide, {
        visualStyle: activeStyle,
        totalSlides: 6,
        topic: ctx.topic,
        showMediaPlaceholders: true,
      }),
    }));

    archPanel.replaceChildren(
      buildGuideContextBanner(ctx, "Clique em Ampliar em qualquer cartão para ver o exemplo em tela cheia."),
      el("h3", { className: "guide-section-title" }, `Modelos de Lâmina aplicados a "${ctx.subject}"`),
      el("div", { className: "guide-grid" }, archSlides.map(({ arch: a, slide: sampleSlide }, idx) => {
        const renderArchPreview = () => renderLiveSlideElement(sampleSlide, {
          visualStyle: activeStyle,
          totalSlides: 6,
          topic: ctx.topic,
          showMediaPlaceholders: true,
        });
        const previewWrap = el(
          "div",
          {
            className: "preview-dwell-wrap is-clickable",
            title: "Clique para ampliar",
            onClick: () => openLightbox(archLightbox, idx),
          },
          renderArchPreview(),
        );
        const card = el("div", { className: "guide-card" }, [
          previewWrap,
          el("div", { className: "guide-card-head-row" }, [
            el("div", { className: "guide-card-head" }, a.label),
            el(
              "button",
              {
                type: "button",
                className: "btn-zoom-pill",
                "aria-label": `Ampliar modelo ${a.label}`,
                onClick: () => openLightbox(archLightbox, idx),
              },
              "Ampliar",
            ),
          ]),
          el("p", {}, a.visual_summary),
          el("div", { className: "guide-when-pill" }, a.when_to_use),
        ]);
        return card;
      })),
    );
  }

  const capPanel = $("guide-panel-captions");
  if (capPanel) {
    capPanel.replaceChildren(
      buildGuideContextBanner(ctx, "A linha pontilhada marca o corte aproximado do feed (~125 caracteres) antes do '... ver mais'."),
      el("h3", { className: "guide-section-title" }, `Simulador de Legenda no Feed para "${ctx.subject}"`),
      el("div", { className: "guide-grid-wide" }, (m.caption_styles || []).map((c) =>
        buildInstagramSimulatorCard(c, ctx, true),
      )),
    );
  }

  const reelsPanel = $("guide-panel-reels");
  if (reelsPanel) {
    populateReelsGuidePanel(reelsPanel, ctx, { buildGuideContextBanner, openLightbox });
  }
}

function openMediaGuide(initialTab = "types") {
  populateGuideDialog();
  const dlg = $("media-guide-dialog");
  if (!dlg.open) dlg.showModal();
  switchGuideTab(initialTab);
  const activeTabBtn = $(`guide-tab-btn-${initialTab}`);
  if (activeTabBtn && typeof activeTabBtn.focus === "function") {
    activeTabBtn.focus({ preventScroll: true });
  }
}

/* ==========================================================================
   STYLE GRID (SYMMETRIC 3x2 + FULL-WIDTH AUTO BANNER + DYNAMIC 4:5 PREVIEWS)
   ========================================================================== */

function syncStyleGridSelection(container, selectedStyle) {
  if (!container) return;
  const isAutoSel = !selectedStyle || selectedStyle === "auto";
  const autoBtn = container.querySelector('.style-auto-banner[data-style-id="auto"]');
  if (autoBtn) {
    autoBtn.classList.toggle("is-selected", isAutoSel);
    autoBtn.setAttribute("aria-pressed", String(isAutoSel));
    const badge = autoBtn.querySelector(".style-auto-badge");
    if (badge) badge.textContent = isAutoSel ? "Selecionado" : "Recomendado";
  }
  for (const card of container.querySelectorAll(".style-option-card")) {
    const btn = card.querySelector(".style-card-select[data-style-id]");
    if (!btn) continue;
    const isSel = selectedStyle === btn.dataset.styleId;
    card.classList.toggle("is-selected", isSel);
    btn.setAttribute("aria-pressed", String(isSel));
  }
}

function renderCarouselStyleGrid(container, selectedStyle, onSelect, includeAutoCard = false, opts = {}) {
  if (!container) return;
  const activeStyleId =
    opts.focusStyleId ||
    (container.contains(document.activeElement)
      ? document.activeElement?.closest("[data-style-id]")?.dataset?.styleId
      : null);

  container.replaceChildren();
  const allStyles = state.carouselModels.carousel_styles || [];
  const styles = allStyles.filter((s) => s.primary !== false || s.id === selectedStyle);
  const ctx = getDynamicTopicContext();

  if (includeAutoCard) {
    const isAutoSel = !selectedStyle || selectedStyle === "auto";
    const autoBtn = el(
      "button",
      {
        type: "button",
        className: `style-auto-banner ${isAutoSel ? "is-selected" : ""}`,
        "aria-pressed": String(isAutoSel),
        dataset: { styleId: "auto" },
        onClick: () => {
          syncStyleGridSelection(container, "auto");
          onSelect("auto");
        },
      },
      [
        el("div", {}, [
          el("div", { className: "style-option-title" }, "Automático (IA escolhe o melhor estilo)"),
          el("div", { className: "style-option-sub" }, `Adapta cores, tipografia e enquadramento para "${ctx.subject}".`),
        ]),
        el("span", { className: "style-auto-badge" }, isAutoSel ? "Selecionado" : "Recomendado"),
      ],
    );
    container.appendChild(autoBtn);
  }

  const styleSlides = styles.map((st) => ({
    style: st,
    slide: buildStylePreviewSlide(st, ctx),
  }));

  const lightboxGallery = styleSlides.map(({ style, slide }) => ({
    mode: "html",
    title: `${style.name} — ${ctx.subject}`,
    subtitle: style.reference_note || style.subtitle,
    render: () => renderLiveSlideElement(slide, { visualStyle: style.id, totalSlides: 6, topic: ctx.topic }),
  }));

  styleSlides.forEach(({ style: st, slide }, idx) => {
    const isSel = selectedStyle === st.id;
    const renderPreview = () => renderLiveSlideElement(slide, {
      visualStyle: st.id,
      totalSlides: 6,
      topic: ctx.topic,
    });
    const previewWrap = el("div", { className: "preview-dwell-wrap" }, renderPreview());

    const selectBtn = el(
      "button",
      {
        type: "button",
        className: "style-card-select",
        "aria-pressed": String(isSel),
        dataset: { styleId: st.id },
        onClick: () => {
          syncStyleGridSelection(container, st.id);
          onSelect(st.id);
        },
      },
      [
        previewWrap,
        el("div", { className: "style-option-title" }, st.name),
        el("div", { className: "style-option-sub" }, st.subtitle),
      ],
    );

    const swatches = el(
      "div",
      { className: "style-swatches", "aria-hidden": "true" },
      (st.swatch || []).map((hex) => el("span", { className: "swatch-dot", style: `background: ${hex};` })),
    );

    const zoomBtn = el(
      "button",
      {
        type: "button",
        className: "btn-zoom-pill",
        "aria-label": `Ampliar modelo ${st.name}`,
        onClick: () => openLightbox(lightboxGallery, idx),
      },
      "Ampliar",
    );

    const card = el("article", { className: `style-option-card ${isSel ? "is-selected" : ""}` }, [
      selectBtn,
      el("div", { className: "style-card-footer" }, [swatches, zoomBtn]),
    ]);

    container.appendChild(card);
  });

  if (activeStyleId) {
    const targetBtn = container.querySelector(`[data-style-id="${CSS.escape(activeStyleId)}"]`);
    if (targetBtn && typeof targetBtn.focus === "function") {
      targetBtn.focus({ preventScroll: true });
    }
  }
}

function renderStep2CarouselStyleOptions() {
  const checkedFmt = document.querySelector('input[name="format"]:checked')?.value || "carrossel";
  const grid = $("step2-style-grid");
  const capSel = $("step2-caption-style");
  const capRow = capSel ? capSel.closest(".row-2") : null;
  const explainBox = $("step2-caption-explain");
  const legendEl = $("step2-style-legend");
  if (legendEl) {
    legendEl.textContent =
      checkedFmt === "reels"
        ? "Modo de direção e estilo visual do Reels (9:16)"
        : checkedFmt === "radar"
          ? "Modelo visual e estilo de legenda do Post Radar (opcional)"
          : "Modelo visual e estilo de legenda do Carrossel (opcional)";
  }
  const presetChip = $("step2-active-preset-chip");
  if (presetChip) {
    presetChip.textContent =
      checkedFmt === "reels"
        ? `Reels • ${state.step2ReelsDirectionMode || "explainer_editorial"}`
        : checkedFmt === "radar"
          ? `Radar • ${state.step2RadarVisualStyle === "auto" ? "Padrão automático" : state.step2RadarVisualStyle}`
          : `Carrossel • ${state.step2VisualStyle === "auto" ? "Padrão automático" : state.step2VisualStyle}`;
  }
  if (capRow) {
    capRow.hidden = checkedFmt === "reels";
  }
  if (grid) {
    if (checkedFmt === "reels") {
      renderReelsStep2Options(grid, state, { getDynamicTopicContext, openLightbox });
      return;
    }
    if (checkedFmt === "radar") {
      renderRadarStyleGrid(grid, state.step2RadarVisualStyle, (val) => {
        state.step2RadarVisualStyle = val;
        if (capSel && explainBox && (capSel.value || "auto") === "auto") {
          updateCaptionExplainBox(explainBox, "auto");
        }
      }, true, getRadarDeps());
    } else {
      renderCarouselStyleGrid(grid, state.step2VisualStyle, (val) => {
        state.step2VisualStyle = val;
        if (capSel && explainBox && (capSel.value || "auto") === "auto") {
          updateCaptionExplainBox(explainBox, "auto");
        }
      }, true);
    }
  }
  if (capSel) {
    const prevVal = capSel.value || "auto";
    const caps = state.carouselModels.caption_styles || [
      { id: "auto", label: "Automático pelo modelo visual", description: "Combina voz recomendada ao estilo visual." },
      { id: "analitico_mercado", label: "Analítico de Mercado (Jornalístico)", description: "Abertura factual direta e causa/efeito econômico." },
      { id: "didatico_direto", label: "Didático Conversacional (Thread / Direto)", description: "Quebra de expectativa e tópicos objetivos." },
      { id: "patrimonial_dados", label: "Dados & Longo Prazo (Patrimonial)", description: "Contraste entre ruído diário e fundamento." },
    ];
    capSel.replaceChildren(
      ...caps.map((c) => el("option", { value: c.id }, c.label)),
    );
    capSel.value = caps.some((c) => c.id === prevVal) ? prevVal : "auto";
    updateCaptionExplainBox(explainBox, capSel.value || "auto");
    capSel.onchange = () => updateCaptionExplainBox(explainBox, capSel.value);
  }
}

/* ==========================================================================
   MEDIA ASSETS & BRIEF ISOLATION
   ========================================================================== */

function notifyMediaBankUpdated() {
  document.dispatchEvent(new CustomEvent("media-bank-updated"));
}

function upsertLocalMediaAsset(asset) {
  if (!asset || !asset.url) return;
  state.mediaAssets = [asset, ...state.mediaAssets.filter((a) => a.url !== asset.url && a.id !== asset.id)];
  notifyMediaBankUpdated();
}

async function loadMediaAssets() {
  try {
    const data = await apiJson("/api/media");
    state.mediaAssets = data.assets || [];
    notifyMediaBankUpdated();
  } catch {
    state.mediaAssets = [];
  }
}

async function loadRadar() {
  try {
    const data = await apiJson("/api/radar");
    const r = data.rates;
    $("radar-rates-text").textContent =
      `Selic ${formatPct(r.selic_meta)} a.a. • CDI ${formatPct(r.cdi_annual)} a.a. • ` +
      `IPCA 12m ${formatPct(r.ipca_12m)} • Poupança ~${formatPct(r.poupanca_annual_equiv)} a.a.`;

    const chips = $("headline-chips");
    chips.replaceChildren();
    const suggestions = data.suggestions || data.headlines || [];
    if (suggestions.length > 0) {
      $("headline-suggestions").hidden = false;
      for (const h of suggestions.slice(0, 4)) {
        chips.appendChild(
          el(
            "button",
            {
              type: "button",
              className: "chip-btn",
              onClick: () => {
                $("topic-input").value = h.title;
                $("topic-input").focus();
              },
            },
            h.title,
          ),
        );
      }
    }
  } catch (err) {
    $("radar-rates-text").textContent = `Não foi possível atualizar o Radar agora (${err.message}).`;
  }
}

function renderStep2() {
  const brief = state.currentBrief;
  if (!brief) return;

  $("step-2-topic").textContent = `Pauta #${brief.id}: ${brief.topic}`;
  const r = brief.bcb_snapshot;
  const sim = brief.math_snapshot;
  const isFixedIncomeSim = brief.theme_category === "renda_fixa_sim";
  const concepts = (brief.proposal && brief.proposal.implicit_technical_concepts) || [];

  const stats = $("bcb-summary-cards");
  if (isFixedIncomeSim) {
    stats.replaceChildren(
      el("div", { className: "stat-card" }, [
        el("span", { className: "stat-label" }, "Selic / CDI oficial"),
        el("span", { className: "stat-value" }, `${formatPct(r.selic_meta)} / ${formatPct(r.cdi_annual)} a.a.`),
      ]),
      el("div", { className: "stat-card" }, [
        el("span", { className: "stat-label" }, "Poupança vs IPCA 12m"),
        el("span", { className: "stat-value" }, `${formatPct(r.poupanca_annual_equiv)} vs ${formatPct(r.ipca_12m)}`),
      ]),
      el("div", { className: "stat-card" }, [
        el("span", { className: "stat-label" }, `Diferença líquida (${brief.months}m)`),
        el("span", { className: "stat-value" }, `+ ${formatBrl(sim.cdb_vs_poupanca_diff)} no CDB`),
      ]),
    );
  } else {
    stats.replaceChildren(
      el("div", { className: "stat-card" }, [
        el("span", { className: "stat-label" }, "Editoria identificada"),
        el("span", { className: "stat-text" }, brief.theme_label || "Economia & Mercados"),
      ]),
      el("div", { className: "stat-card" }, [
        el("span", { className: "stat-label" }, "Conceito-chave 1"),
        el("span", { className: "stat-text" }, concepts[0] || "Impacto econômico real"),
      ]),
      el("div", { className: "stat-card" }, [
        el("span", { className: "stat-label" }, "Conceito-chave 2"),
        el("span", { className: "stat-text" }, concepts[1] || "Leitura factual sem ruído"),
      ]),
    );
  }

  $("brief-thesis-text").textContent = brief.proposal.core_thesis;

  const anglesGrid = $("angles-grid");
  anglesGrid.replaceChildren();
  const selectedAngle = brief.selected_angle || 1;
  for (const ang of brief.proposal.angles || []) {
    const radio = el("input", {
      type: "radio",
      name: "angle",
      value: String(ang.index),
      checked: ang.index === selectedAngle,
      onChange: () => {
        renderStep2CarouselStyleOptions();
      },
    });
    const recFmt =
      !isReelsEnabled() && ang.recommended_primary_format === "reels"
        ? "carrossel"
        : ang.recommended_primary_format;
    anglesGrid.appendChild(
      el("label", { className: "angle-card" }, [
        el("div", { className: "angle-head" }, [radio, el("span", {}, `${ang.index}. ${ang.title}`)]),
        el("p", { className: "angle-hook" }, ang.hook),
        el("span", { className: "angle-tag" }, `Sugerido: ${FORMAT_LABELS[recFmt] || recFmt}`),
      ]),
    );
  }
  $("notes-input").value = brief.approval_notes || "";
  renderStep2CarouselStyleOptions();
}

function renderDeliverableBar() {
  const brief = state.currentBrief;
  if (!brief) return;

  const tabs = $("brief-deliverables-tabs");
  tabs.replaceChildren();
  const visibleDeliverables = isReelsEnabled()
    ? state.deliverables
    : state.deliverables.filter((item) => item.format !== "reels");
  for (const d of visibleDeliverables) {
    const active = state.activeDeliverable && state.activeDeliverable.id === d.id;
    const labelText = `${FORMAT_LABELS[d.format]} #${d.id} (${d.status === "RENDERED" ? "Pronto" : "Rascunho"})`;
    tabs.appendChild(
      el("div", { className: `tab-pill-group ${active ? "is-selected" : ""}` }, [
        el(
          "button",
          {
            type: "button",
            className: "tab-pill-main",
            onClick: async () => {
              try {
                const res = await apiJson(`/api/deliverables/${d.id}`);
                selectDeliverable(res.deliverable);
              } catch (err) {
                showStatus(err.message, "error");
              }
            },
          },
          labelText,
        ),
        el(
          "button",
          {
            type: "button",
            className: "tab-pill-close",
            "aria-label": `Excluir versão ${labelText}`,
            title: "Excluir esta versão",
            onClick: (e) => {
              e.stopPropagation();
              promptDeleteDeliverable(d, labelText);
            },
          },
          "×",
        ),
      ]),
    );
  }

  const derive = $("derive-format-buttons");
  derive.replaceChildren();
  const deriveFormats = isReelsEnabled() ? ["carrossel", "radar", "reels"] : ["carrossel", "radar"];
  for (const fmt of deriveFormats) {
    derive.appendChild(
      el(
        "button",
        {
          type: "button",
          className: "tab-pill",
          onClick: () => deriveFormat(fmt),
        },
        `+ ${FORMAT_LABELS[fmt]}`,
      ),
    );
  }
}

function promptDeleteDeliverable(deliverable, labelText) {
  const dialog = $("confirm-delete-deliverable-dialog");
  const msgEl = $("confirm-del-message");
  const cancelBtn = $("btn-cancel-delete-deliverable");
  const confirmBtn = $("btn-confirm-delete-deliverable");
  if (!dialog || !msgEl || !cancelBtn || !confirmBtn) return;

  msgEl.textContent =
    `Você está prestes a excluir permanentemente a versão "${labelText}". ` +
    "Isso removerá este roteiro da pauta (a pauta principal e as outras versões serão mantidas). Deseja realmente excluir?";

  cancelBtn.onclick = () => dialog.close();
  confirmBtn.onclick = async () => {
    confirmBtn.disabled = true;
    try {
      await apiJson(`/api/deliverables/${deliverable.id}`, { method: "DELETE" });
      dialog.close();
      state.deliverables = state.deliverables.filter((item) => item.id !== deliverable.id);
      const wasActive = state.activeDeliverable && state.activeDeliverable.id === deliverable.id;

      if (wasActive) {
        const remaining = isReelsEnabled()
          ? state.deliverables
          : state.deliverables.filter((item) => item.format !== "reels");
        if (remaining.length > 0) {
          const nextRes = await apiJson(`/api/deliverables/${remaining[0].id}`);
          selectDeliverable(nextRes.deliverable);
        } else {
          state.activeDeliverable = null;
          state.workingPayload = null;
          $("editor-container").replaceChildren();
          $("render-toolbar").hidden = true;
          $("result-panel").hidden = true;
          renderDeliverableBar();
          goToStep(2);
        }
      } else {
        renderDeliverableBar();
      }
      showStatus(`Versão "${labelText}" excluída.`, "success");
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      confirmBtn.disabled = false;
    }
  };

  dialog.showModal();
}

async function deriveFormat(fmt) {
  if (!state.currentBrief) return;
  showStatus(`Gerando roteiro de ${FORMAT_LABELS[fmt]} para esta pauta...`, "loading");
  try {
    if (state.currentBrief.status !== "APPROVED") {
      const appRes = await apiJson(`/api/briefs/${state.currentBrief.id}/approve`, {
        method: "POST",
        body: JSON.stringify({
          angle: state.currentBrief.selected_angle || 1,
          notes: state.currentBrief.approval_notes || null,
        }),
      });
      state.currentBrief = appRes.brief;
    }
    const res = await apiJson("/api/deliverables", {
      method: "POST",
      body: JSON.stringify({
        brief_id: state.currentBrief.id,
        format: fmt,
        ai_provider: aiProvider(),
      }),
    });
    updateCostPill(res.costs);
    state.deliverables = [res.deliverable, ...state.deliverables];
    selectDeliverable(res.deliverable);
    showStatus(`Roteiro de ${FORMAT_LABELS[fmt]} gerado com sucesso.`, "success");
  } catch (err) {
    showStatus(err.message, "error");
  }
}

async function saveWorkingPayload(quiet = false) {
  if (!state.activeDeliverable || !state.workingPayload) return null;
  const res = await apiJson(`/api/deliverables/${state.activeDeliverable.id}`, {
    method: "PATCH",
    body: JSON.stringify({ payload: state.workingPayload }),
  });
  state.activeDeliverable = res.deliverable;
  state.workingPayload = structuredClone(res.deliverable.payload);
  state.deliverables = state.deliverables.map((d) => (d.id === res.deliverable.id ? res.deliverable : d));
  renderDeliverableBar();
  syncRenderButtonState(res.deliverable, false);
  if (!quiet) showStatus("Alterações salvas localmente (custo $0 de IA).", "success");
  return res.deliverable;
}

function buildAiItemAdjuster(itemIndex, onUpdated) {
  const wrapper = el("div", { className: "ai-inline-row", hidden: true });
  const input = el("input", {
    type: "text",
    placeholder: "Ex.: Deixar o texto mais curto e direto",
  });
  const applyBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: async () => {
        const instruction = input.value.trim();
        if (instruction.length < 2) {
          showStatus("Escreva uma instrução curta para ajustar este bloco.", "error");
          input.focus();
          return;
        }
        applyBtn.disabled = true;
        showStatus(`Ajustando bloco #${itemIndex} com IA...`, "loading");
        try {
          await saveWorkingPayload(true);
          const res = await apiJson(`/api/deliverables/${state.activeDeliverable.id}/edit-item`, {
            method: "POST",
            body: JSON.stringify({
              index: itemIndex,
              instruction,
              ai_provider: aiProvider(),
            }),
          });
          updateCostPill(res.costs);
          onUpdated(res.deliverable);
          showStatus(`Bloco #${itemIndex} atualizado.`, "success");
        } catch (err) {
          showStatus(err.message, "error");
        } finally {
          applyBtn.disabled = false;
        }
      },
    },
    "Aplicar ajuste IA",
  );
  wrapper.append(input, applyBtn);

  const toggleBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: () => {
        wrapper.hidden = !wrapper.hidden;
        if (!wrapper.hidden) input.focus();
      },
    },
    "Pedir ajuste com IA",
  );

  return { toggleBtn, wrapper };
}

function normalizeFitModeId(fit) {
  if (!fit || fit === "auto") return "auto";
  if (fit === "badge") return "overlay_circle";
  return fit;
}

function resolveThumbFraming(mediaType, fitMode, isPortrait = false) {
  const t = mediaType || "photo";
  const f = normalizeFitModeId(fitMode);
  const portraitLike = t === "portrait" || (t === "photo" && isPortrait);
  if (f === "contain") {
    return {
      imgClass: t === "chart" ? "is-thumb-chart" : t === "screenshot" ? "is-thumb-screenshot" : "is-thumb-contain",
      chipText: t === "chart" ? "Inteira • Painel claro de dados" : "Inteira no quadro (sem cortes)",
    };
  }
  if (f === "overlay_pill") {
    return { imgClass: "is-thumb-contain", chipText: "Selo pílula sobreposto (íntegra)" };
  }
  if (f === "overlay_circle") {
    return { imgClass: "is-thumb-contain", chipText: "Selo circular sobreposto" };
  }
  if (f === "cover") {
    return {
      imgClass: portraitLike ? "is-thumb-portrait" : "is-thumb-photo",
      chipText: portraitLike ? "Preencher · Foco topo (rosto)" : "Preencher · Foco central",
    };
  }
  if (t === "logo") return { imgClass: "is-thumb-contain", chipText: "Logo íntegra (auto: selo ou bloco)" };
  if (t === "chart") return { imgClass: "is-thumb-chart", chipText: "Gráfico inteiro em painel claro" };
  if (t === "screenshot") return { imgClass: "is-thumb-screenshot", chipText: "Captura inteira sem corte lateral" };
  if (portraitLike) return { imgClass: "is-thumb-portrait", chipText: "Retrato · Foco superior (22%)" };
  return { imgClass: "is-thumb-photo", chipText: "Cenário · Foco central equilibrado" };
}

function buildMediaFitSelect(currentFit, onChange) {
  const normalized = normalizeFitModeId(currentFit);
  return el(
    "select",
    {
      className: "media-type-select",
      title: "Como exibir esta imagem na lâmina",
      onChange: (e) => onChange(e.target.value),
    },
    MEDIA_FIT_OPTIONS.map(([val, lbl]) =>
      el("option", { value: val, selected: normalized === val }, lbl),
    ),
  );
}

function buildMediaTypeSelect(currentType, onChange, className = "media-type-select", includeAuto = false) {
  const opts = includeAuto
    ? [["auto", "Tipo: Auto (Detectar)"], ...MEDIA_TYPE_OPTIONS]
    : MEDIA_TYPE_OPTIONS;
  return el(
    "select",
    {
      className,
      onChange: (e) => onChange(e.target.value),
    },
    opts.map(([val, lbl]) =>
      el("option", { value: val, selected: (currentType || (includeAuto ? "auto" : "photo")) === val }, lbl),
    ),
  );
}

function inferUploadMediaType(filename, explicitType = null) {
  if (explicitType) return explicitType;
  const lower = (filename || "").toLowerCase();
  if (/^(screenshot|captura|screen\s*shot|img[_-]?\d|pasted|whatsapp)/.test(lower)) return "screenshot";
  if (/logo/.test(lower)) return "logo";
  return "photo";
}

function renderMediaBankCard(asset, { targetObj, onAttach }) {
  const actions = [];
  if (typeof onAttach === "function") {
    actions.push(
      el(
        "button",
        {
          type: "button",
          className: "btn-primary",
          onClick: () => {
            onAttach(asset);
            $("media-bank-dialog").close();
          },
        },
        "Usar aqui",
      ),
    );
  }
  actions.push(
    el(
      "button",
      {
        type: "button",
        className: "btn-secondary",
        onClick: async () => {
          try {
            await apiJson(`/api/media/${asset.id}`, { method: "DELETE" });
            state.mediaAssets = state.mediaAssets.filter((a) => a.id !== asset.id);
            notifyMediaBankUpdated();
            renderMediaBankBody(targetObj, onAttach);
          } catch (err) {
            showStatus(err.message, "error");
          }
        },
      },
      "Excluir",
    ),
  );

  const bankFraming = resolveThumbFraming(asset.media_type || "photo", "auto");
  const bankThumbImg = el("img", {
    src: asset.url,
    alt: asset.label || "Asset",
    width: 160,
    height: 98,
    className: bankFraming.imgClass,
  });
  const cardTypeSelect = buildMediaTypeSelect(asset.media_type || "photo", async (newType) => {
    bankThumbImg.className = resolveThumbFraming(newType, "auto").imgClass;
    try {
      const updated = await apiJson(`/api/media/${asset.id}`, {
        method: "PATCH",
        body: JSON.stringify({ media_type: newType }),
      });
      if (updated.asset) upsertLocalMediaAsset(updated.asset);
    } catch (err) {
      showStatus(err.message, "error");
    }
  });
  const cardDescInput = el("input", {
    type: "text",
    value: asset.description || "",
    placeholder: "Contexto para IA (opcional)",
    onChange: async (e) => {
      try {
        const updated = await apiJson(`/api/media/${asset.id}`, {
          method: "PATCH",
          body: JSON.stringify({ description: e.target.value.trim() }),
        });
        if (updated.asset) upsertLocalMediaAsset(updated.asset);
      } catch (err) {
        showStatus(err.message, "error");
      }
    },
  });

  return el("div", { className: "media-thumb-card" }, [
    bankThumbImg,
    el("strong", { className: "media-bank-label" }, asset.label || "Imagem"),
    asset.brief_topic ? el("span", { className: "thumb-effect-chip" }, trimWords(asset.brief_topic, 5)) : null,
    cardTypeSelect,
    cardDescInput,
    el("div", { className: "media-bank-actions" }, actions),
  ]);
}

function renderMediaBankBody(targetObj = null, onAttach = null) {
  const container = $("media-bank-body");
  if (!container) return;
  container.replaceChildren();

  const briefId = state.currentBrief ? state.currentBrief.id : null;
  const labelInput = el("input", {
    id: "bank-label-input",
    type: "text",
    placeholder: "Etiqueta (ex.: Logo da empresa, Retrato, Captura)",
  });
  let selectedType = "auto";
  const typeSelect = buildMediaTypeSelect(selectedType, (val) => { selectedType = val; }, "media-type-select", true);
  const descInput = el("input", {
    id: "bank-desc-input",
    type: "text",
    placeholder: "Contexto para IA (opcional, ex.: Nota do relatório trimestral)",
  });

  const fileInput = el("input", {
    id: "bank-file-input",
    type: "file",
    accept: "image/png,image/jpeg,image/webp",
    className: "visually-hidden",
    onChange: (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const cleanName = labelInput.value.trim() || file.name.replace(/\.[^.]+$/, "").slice(0, 48);
          const inferredType =
            selectedType === "auto"
              ? "auto"
              : selectedType !== "photo"
                ? selectedType
                : inferUploadMediaType(file.name);
          const res = await apiJson("/api/media/upload", {
            method: "POST",
            body: JSON.stringify({
              filename: file.name,
              label: cleanName,
              media_type: inferredType,
              description: descInput.value.trim() || null,
              brief_id: briefId,
              data_url: String(reader.result || ""),
            }),
          });
          if (res.asset) upsertLocalMediaAsset(res.asset);
          else await loadMediaAssets();
          labelInput.value = "";
          descInput.value = "";
          renderMediaBankBody(targetObj, onAttach);
          showStatus("Imagem salva no Banco de Imagens.", "success");
        } catch (err) {
          showStatus(err.message, "error");
        } finally {
          fileInput.value = "";
        }
      };
      reader.readAsDataURL(file);
    },
  });

  const urlInput = el("input", {
    id: "bank-url-input",
    type: "url",
    placeholder: "Ou cole URL de imagem (https://...)",
  });
  const saveUrlBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: async () => {
        const u = urlInput.value.trim();
        if (!u) return;
        const lbl = labelInput.value.trim() || u.split("/").pop()?.split("?")[0]?.slice(0, 48) || "Imagem externa";
        saveUrlBtn.disabled = true;
        try {
          const res = await apiJson("/api/media", {
            method: "POST",
            body: JSON.stringify({
              label: lbl,
              url: u,
              source: "url",
              media_type: selectedType,
              description: descInput.value.trim() || null,
              brief_id: briefId,
            }),
          });
          if (res.asset) upsertLocalMediaAsset(res.asset);
          urlInput.value = "";
          labelInput.value = "";
          descInput.value = "";
          renderMediaBankBody(targetObj, onAttach);
          showStatus("URL salva no Banco de Imagens.", "success");
        } catch (err) {
          showStatus(err.message, "error");
        } finally {
          saveUrlBtn.disabled = false;
        }
      },
    },
    "Salvar URL no Banco",
  );

  const bankSearchInput = el("input", {
    id: "bank-search-input",
    type: "text",
    placeholder: `Buscar fotos públicas (${getTopicSearchPlaceholder()})`,
  });
  const bankSuggestStrip = el("div", { className: "suggest-strip", hidden: true });
  const bankSearchBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: async () => {
        const q = bankSearchInput.value.trim();
        if (!q) return;
        bankSearchBtn.disabled = true;
        bankSearchBtn.textContent = "Buscando...";
        try {
          const res = await apiJson(`/api/media/search?q=${encodeURIComponent(q)}`);
          const items = res.items || [];
          bankSuggestStrip.replaceChildren();
          bankSuggestStrip.hidden = false;
          if (items.length === 0) {
            bankSuggestStrip.appendChild(
              el("span", { className: "field-hint" }, "Nenhuma foto pública encontrada. Tente termos separados por vírgula (ex.: logo Banco do Brasil, B3)."),
            );
            return;
          }
          for (const item of items) {
            bankSuggestStrip.appendChild(
              el(
                "button",
                {
                  type: "button",
                  className: "suggest-card",
                  onClick: async () => {
                    try {
                      const inferredSugType = /logo/i.test(item.title || "")
                        ? "logo"
                        : item.source && item.source.includes("Wikipedia")
                          ? "portrait"
                          : selectedType;
                      const saved = await apiJson("/api/media", {
                        method: "POST",
                        body: JSON.stringify({
                          label: item.caption || item.title,
                          url: item.url,
                          source: item.source || "public",
                          media_type: inferredSugType,
                          description: descInput.value.trim() || null,
                          brief_id: briefId,
                        }),
                      });
                      if (saved.asset) upsertLocalMediaAsset(saved.asset);
                      if (typeof onAttach === "function") {
                        onAttach(saved.asset || { url: item.url, label: item.caption || item.title });
                        $("media-bank-dialog").close();
                      } else {
                        renderMediaBankBody(targetObj, onAttach);
                      }
                    } catch (err) {
                      showStatus(err.message, "error");
                    }
                  },
                },
                [
                  el("img", { src: item.url, alt: "", width: 38, height: 38 }),
                  el("span", {}, `+ ${item.title} (${item.source})`),
                ],
              ),
            );
          }
        } catch (err) {
          showStatus(err.message, "error");
        } finally {
          bankSearchBtn.disabled = false;
          bankSearchBtn.textContent = "Buscar fotos";
        }
      },
    },
    "Buscar fotos",
  );
  bankSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      bankSearchBtn.click();
    }
  });

  container.appendChild(
    el("div", { className: "media-subblock" }, [
      el("span", { className: "media-subblock-title" }, "Adicionar ao Banco de Imagens"),
      el("div", { className: "media-inline-bar" }, [
        labelInput,
        typeSelect,
        el("label", { for: "bank-file-input", className: "btn-secondary upload-label" }, [
          fileInput,
          "+ Subir arquivo",
        ]),
      ]),
      el("div", { className: "media-inline-bar" }, [descInput]),
      el("div", { className: "media-inline-bar" }, [urlInput, saveUrlBtn]),
      el("div", { className: "media-inline-bar" }, [bankSearchInput, bankSearchBtn]),
      bankSuggestStrip,
    ]),
  );

  if (state.mediaAssets.length === 0) {
    container.appendChild(
      el("p", { className: "field-hint" }, "Nenhuma imagem salva ainda. Suba capturas, logos ou fotos acima para reutilizar em qualquer lâmina."),
    );
    return;
  }

  if (state.currentBrief) {
    const { briefAssets, otherAssets } = getBriefScopedMediaAssets();
    container.appendChild(el("div", { className: "media-scope-heading" }, `Mídias desta pauta (${briefAssets.length})`));
    if (briefAssets.length > 0) {
      container.appendChild(
        el("div", { className: "media-bank-grid" }, briefAssets.map((a) => renderMediaBankCard(a, { targetObj, onAttach }))),
      );
    } else {
      container.appendChild(
        el("p", { className: "field-hint" }, "Nenhuma imagem vinculada a esta pauta ainda."),
      );
    }
    if (otherAssets.length > 0) {
      container.appendChild(
        el("details", { className: "advanced-box" }, [
          el("summary", {}, `Acervo geral e outras pautas (${otherAssets.length})`),
          el("div", { className: "media-bank-grid", style: "margin-top: 0.65rem;" }, otherAssets.map((a) => renderMediaBankCard(a, { targetObj, onAttach }))),
        ]),
      );
    }
  } else {
    container.appendChild(
      el("div", { className: "media-bank-grid" }, state.mediaAssets.map((a) => renderMediaBankCard(a, { targetObj, onAttach }))),
    );
  }
}

async function openMediaBankDialog(targetObj = null, onAttach = null) {
  const dialog = $("media-bank-dialog");
  const container = $("media-bank-body");
  container.replaceChildren(el("p", { className: "field-hint" }, "Carregando banco de imagens..."));
  dialog.showModal();
  await loadMediaAssets();
  renderMediaBankBody(targetObj, onAttach);
}

function buildDynamicMediaPanel(targetObj, uid, onMediaChanged = null) {
  targetObj.media_images = Array.isArray(targetObj.media_images) ? targetObj.media_images : [];
  const wrapper = el("div", { className: "dynamic-media-panel" });
  const body = el("div", { className: "advanced-content" });

  const thumbsWrap = el("div", { className: "media-thumbs-grid" });
  const bankStrip = el("div", { className: "suggest-strip", hidden: true });
  const suggestStrip = el("div", { className: "suggest-strip", hidden: true });

  const notifyChange = () => {
    if (typeof onMediaChanged === "function") onMediaChanged();
  };

  function estimateTargetAspectRatio(img) {
    const visualStyle = normalizeVisualStyleId((state.workingPayload && state.workingPayload.visual_style) || "editorial_fullbleed");
    const normLayout = normalizeMediaLayoutId(targetObj.media_layout || "auto");
    const primaries = (targetObj.media_images || []).filter((i) => !isOverlayFit(i));
    const colCount = Math.max(1, primaries.length || (targetObj.media_images || []).length || 1);

    if (targetObj.archetype === "cover_hook" || (state.activeDeliverable && state.activeDeliverable.format === "radar")) {
      if (visualStyle === "editorial_fullbleed" || visualStyle === "editorial_grifado") {
        return Number((0.8 / colCount).toFixed(3));
      }
      if (visualStyle === "editorial_split") {
        return Number((1.29 / colCount).toFixed(3));
      }
      if (visualStyle === "editorial_split_dark") {
        return Number((1.44 / colCount).toFixed(3));
      }
      if (visualStyle === "social_thread") {
        return Number((1.65 / colCount).toFixed(3));
      }
    }
    if (normLayout === "split_card_text") {
      return targetObj.archetype === "quote_highlight" ? 0.66 : 0.92;
    }
    if (normLayout === "split_wide") {
      return 0.88;
    }
    if (colCount === 1 && isPortraitAsset(img)) {
      return 0.827;
    }
    if (colCount >= 2) {
      return Number(((920 / colCount) / 420).toFixed(3));
    }
    return 1.77;
  }

  function evaluatePostability(img) {
    const geom = getEnrichedMediaGeometry(img);
    const width = geom.width;
    const height = geom.height;
    const ar = geom.aspect_ratio;
    const contain = isContainFit(img);
    const logo = isLogoAsset(img);
    const dimLabel = width && height ? `${width}×${height}` : "";

    if (logo && typeof ar === "number" && ar >= 1.35 && (img.fit_mode === "overlay_circle" || img.fit_mode === "badge")) {
      return {
        status: "warn",
        badge: "⚠ Logo horizontal em selo circular",
        note: `Proporção ${ar.toFixed(2)}:1 corta as laterais no círculo.`,
        fixLabel: "Ajustar para pílula",
        onFix: () => { img.fit_mode = "overlay_pill"; },
      };
    }

    if (width && width < 420 && !logo) {
      return {
        status: "danger",
        badge: `✕ Baixa resolução (${dimLabel})`,
        note: "Abaixo de 420 px tende a pixelar na exportação 1080×1350.",
        fixLabel: null,
        onFix: null,
      };
    }

    if (!contain && typeof ar === "number" && ar > 0) {
      const targetAr = estimateTargetAspectRatio(img);
      const cropLossPct = Math.round((1 - Math.min(ar / targetAr, targetAr / ar)) * 100);
      if (cropLossPct > 45) {
        return {
          status: "warn",
          badge: `⚠ Corte alto (~${cropLossPct}%)`,
          note: `Imagem ${dimLabel || ""} sofre corte nesta moldura.`,
          fixLabel: "Ajustar moldura sem corte",
          onFix: () => { img.fit_mode = "contain"; },
        };
      }
      return {
        status: "ok",
        badge: dimLabel ? `✓ Postável (${dimLabel})` : "✓ Enquadramento OK",
        note: cropLossPct > 0 ? `Corte estimado de ${cropLossPct}% dentro do limite.` : null,
        fixLabel: null,
        onFix: null,
      };
    }

    return {
      status: "ok",
      badge: dimLabel ? `✓ Sem cortes (${dimLabel})` : "✓ Sem cortes no quadro",
      note: null,
      fixLabel: null,
      onFix: null,
    };
  }

  function redrawThumbs() {
    thumbsWrap.replaceChildren();
    targetObj.media_images.forEach((img, idx) => {
      const framing = resolveThumbFraming(img.media_type || "photo", img.fit_mode || "auto", isPortraitAsset(img));
      const syncThumbVisual = () => {
        const next = resolveThumbFraming(img.media_type || "photo", img.fit_mode || "auto", isPortraitAsset(img));
        const contain = isContainFit(img);
        thumbImg.className = next.imgClass;
        chipEl.textContent = next.chipText;
        const zm = clampNum(img.zoom, 0.55, 2.0, 1.0);
        if (!contain) {
          const fx = clampNum(img.focal_x, 0, 100, 50);
          const fy = clampNum(img.focal_y, 0, 100, isPortraitAsset(img) ? 22 : 50);
          thumbImg.style.objectPosition = `${fx}% ${fy}%`;
          thumbImg.style.transform = Math.abs(zm - 1.0) > 0.01 ? `scale(${zm})` : "";
          thumbImg.style.transformOrigin = `${fx}% ${fy}%`;
        } else {
          thumbImg.style.objectPosition = "center center";
          thumbImg.style.transform = Math.abs(zm - 1.0) > 0.01 ? `scale(${zm})` : "";
          thumbImg.style.transformOrigin = "center center";
        }
      };

      const thumbImg = el("img", {
        src: img.url,
        alt: img.caption || "Mídia anexada",
        width: 160,
        height: 98,
        className: framing.imgClass,
      });
      const chipEl = el("span", { className: "thumb-effect-chip" }, framing.chipText);

      const postabilitySlot = el("div");
      const focalSlot = el("div");

      const refreshDiagAndFocal = () => {
        syncThumbVisual();
        const diag = evaluatePostability(img);
        const diagActions = [];
        if (diag.onFix && diag.fixLabel) {
          diagActions.push(
            el("button", {
              type: "button",
              className: "btn-mini",
              onClick: () => {
                diag.onFix();
                redrawThumbs();
                notifyChange();
              },
            }, diag.fixLabel),
          );
        }
        if (diag.status !== "ok") {
          diagActions.push(
            el("button", {
              type: "button",
              className: "btn-mini",
              onClick: () => openMediaBankDialog(targetObj, (asset) => {
                const bankFit =
                  (asset.media_type === "logo" && asset.aspect_ratio >= 1.35) ? "overlay_pill" : null;
                targetObj.media_images[idx] = {
                  url: asset.url,
                  caption: isGenericFilenameLabel(asset.label) ? null : (asset.label || null),
                  media_type: asset.media_type || null,
                  fit_mode: bankFit,
                  width: asset.width || null,
                  height: asset.height || null,
                  aspect_ratio: asset.aspect_ratio || null,
                  orientation: asset.orientation || null,
                  has_alpha: asset.has_alpha ?? null,
                  focal_x: 50,
                  focal_y: isPortraitAsset(asset) ? 22 : 50,
                  zoom: 1.0,
                };
                redrawThumbs();
                notifyChange();
              }),
            }, "Trocar foto"),
          );
        }
        postabilitySlot.replaceChildren(
          el("div", { className: "postability-box" }, [
            el("span", { className: `postability-badge is-${diag.status}` }, diag.badge),
            diag.note ? el("p", { className: "postability-note" }, diag.note) : null,
            diagActions.length ? el("div", { className: "postability-actions" }, diagActions) : null,
          ].filter(Boolean)),
        );

        const isLogo = isLogoAsset(img);
        const isContainNow = isContainFit(img);
        if (!isLogo) {
          const fxVal = clampNum(img.focal_x, 0, 100, 50);
          const fyVal = clampNum(img.focal_y, 0, 100, isPortraitAsset(img) ? 22 : 50);
          const zmVal = clampNum(img.zoom, 0.55, 2.0, 1.0);
          const fxSpan = el("span", { className: "media-focal-val" }, `${Math.round(fxVal)}%`);
          const fySpan = el("span", { className: "media-focal-val" }, `${Math.round(fyVal)}%`);
          const zmSpan = el("span", { className: "media-focal-val" }, `${Math.round(zmVal * 100)}%`);

          const fitQuickToggle = el(
            "button",
            {
              type: "button",
              className: "btn-mini",
              onClick: () => {
                img.fit_mode = isContainNow ? "cover" : "contain";
                if (img.fit_mode === "contain" && (img.zoom || 1) > 1.0) img.zoom = 1.0;
                refreshDiagAndFocal();
                notifyChange();
              },
            },
            isContainNow ? "Modo atual: Inteira sem corte (trocar p/ Preencher)" : "Ajustar inteira sem cortar",
          );

          const rows = [fitQuickToggle];
          if (!isContainNow) {
            rows.push(
              el("label", { className: "media-focal-row" }, [
                el("span", {}, "Foco H"),
                el("input", {
                  type: "range",
                  min: 0,
                  max: 100,
                  step: 1,
                  value: Math.round(fxVal),
                  onInput: (e) => {
                    img.focal_x = Number(e.target.value);
                    fxSpan.textContent = `${Math.round(img.focal_x)}%`;
                    syncThumbVisual();
                    notifyChange();
                  },
                }),
                fxSpan,
              ]),
              el("label", { className: "media-focal-row" }, [
                el("span", {}, "Foco V"),
                el("input", {
                  type: "range",
                  min: 0,
                  max: 100,
                  step: 1,
                  value: Math.round(fyVal),
                  onInput: (e) => {
                    img.focal_y = Number(e.target.value);
                    fySpan.textContent = `${Math.round(img.focal_y)}%`;
                    syncThumbVisual();
                    notifyChange();
                  },
                }),
                fySpan,
              ]),
            );
          }
          rows.push(
            el("label", { className: "media-focal-row" }, [
              el("span", {}, "Tamanho"),
              el("input", {
                type: "range",
                min: 0.55,
                max: 2.0,
                step: 0.05,
                value: zmVal,
                onInput: (e) => {
                  img.zoom = Number(e.target.value);
                  zmSpan.textContent = `${Math.round(img.zoom * 100)}%`;
                  syncThumbVisual();
                  notifyChange();
                },
              }),
              zmSpan,
            ]),
          );
          focalSlot.replaceChildren(el("div", { className: "media-focal-box" }, rows));
        } else {
          focalSlot.replaceChildren();
        }
      };

      const syncPreviewState = () => {
        refreshDiagAndFocal();
        notifyChange();
      };
      refreshDiagAndFocal();

      thumbsWrap.appendChild(
        el("div", { className: "media-thumb-card" }, [
          el("div", { style: "overflow: hidden; border-radius: 6px;" }, thumbImg),
          chipEl,
          postabilitySlot,
          focalSlot,
          el("input", {
            type: "text",
            value: img.caption || "",
            placeholder: "Legenda curta (opcional)",
            onInput: (e) => {
              img.caption = e.target.value.trim() || null;
              notifyChange();
            },
          }),
          el("div", { className: "media-thumb-controls" }, [
            buildMediaTypeSelect(img.media_type || "photo", (val) => {
              img.media_type = val;
              syncPreviewState();
            }),
            buildMediaFitSelect(img.fit_mode || "auto", (val) => {
              img.fit_mode = val === "auto" ? null : val;
              syncPreviewState();
            }),
          ]),
          el(
            "button",
            {
              type: "button",
              className: "btn-secondary",
              onClick: () => {
                targetObj.media_images.splice(idx, 1);
                redrawThumbs();
                notifyChange();
              },
            },
            "Remover",
          ),
        ]),
      );
    });
  }

  function isGenericFilenameLabel(label) {
    if (!label) return true;
    return /^(screenshot|captura|screen\s*shot|img[_-]?\d|pasted|whatsapp|print[_-]?anexado|image[_-]?\d)/i.test(
      label.trim(),
    );
  }

  function attachImageToTarget(url, caption, mediaType = null, assetObj = null) {
    if (targetObj.media_images.some((m) => m.url === url)) {
      showStatus("Essa imagem já está nesta lâmina.", "info");
      return;
    }
    if (targetObj.media_images.length >= 3) {
      showStatus("Máximo de 3 imagens por lâmina/cena.", "error");
      return;
    }
    const bank = assetObj || lookupAssetByUrl(url);
    const resolvedType = mediaType || bank?.media_type || null;
    const ar = bank?.aspect_ratio || null;
    const initialFit =
      resolvedType === "logo" && typeof ar === "number" && ar >= 1.35 ? "overlay_pill" : null;
    targetObj.media_images.push({
      url,
      caption: isGenericFilenameLabel(caption) ? null : (caption || null),
      media_type: resolvedType,
      fit_mode: initialFit,
      width: bank?.width || null,
      height: bank?.height || null,
      aspect_ratio: ar,
      orientation: bank?.orientation || null,
      has_alpha: bank?.has_alpha ?? null,
      focal_x: 50,
      focal_y: isPortraitAsset({ ...bank, media_type: resolvedType }) ? 22 : 50,
      zoom: 1.0,
    });
    if ("prop_id" in targetObj) targetObj.prop_id = null;
    redrawThumbs();
    notifyChange();
  }

  function redrawBankStrip() {
    const { briefAssets, otherAssets } = getBriefScopedMediaAssets();
    const scopedCount = state.currentBrief ? briefAssets.length : state.mediaAssets.length;
    bankToggleBtn.textContent = `Banco desta pauta (${scopedCount})`;
    if (bankStrip.hidden) return;
    bankStrip.replaceChildren();
    if (state.mediaAssets.length === 0) {
      bankStrip.appendChild(
        el("span", { className: "field-hint" }, "Banco vazio — suba uma imagem ou salve uma URL abaixo."),
      );
      return;
    }

    const renderGroup = (label, list) => {
      if (!list.length) return;
      bankStrip.appendChild(el("div", { className: "media-scope-heading", style: "flex-basis: 100%;" }, label));
      for (const asset of list) {
        bankStrip.appendChild(
          el(
            "button",
            {
              type: "button",
              className: "suggest-card",
              onClick: () => attachImageToTarget(asset.url, asset.label, asset.media_type),
            },
            [
              el("img", { src: asset.url, alt: "", width: 38, height: 38 }),
              el("span", {}, `+ ${asset.label}`),
            ],
          ),
        );
      }
    };

    if (state.currentBrief) {
      if (briefAssets.length) renderGroup("Desta pauta", briefAssets);
      else bankStrip.appendChild(el("span", { className: "field-hint", style: "flex-basis: 100%;" }, "Nenhuma imagem vinculada a esta pauta ainda."));
      if (otherAssets.length) {
        bankStrip.appendChild(
          el("details", { style: "flex-basis: 100%; margin-top: 0.25rem;" }, [
            el("summary", { className: "field-hint", style: "cursor: pointer; font-weight: 700;" }, `Ver acervo de outras pautas (${otherAssets.length})`),
            el("div", { className: "suggest-strip", style: "margin-top: 0.45rem;" }, otherAssets.map((asset) =>
              el(
                "button",
                {
                  type: "button",
                  className: "suggest-card",
                  onClick: () => attachImageToTarget(asset.url, asset.label, asset.media_type),
                },
                [
                  el("img", { src: asset.url, alt: "", width: 38, height: 38 }),
                  el("span", {}, `+ ${asset.label}`),
                ],
              ),
            )),
          ]),
        );
      }
    } else {
      renderGroup("Acervo salvo", state.mediaAssets);
    }
  }

  const bankToggleBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: async () => {
        bankStrip.hidden = !bankStrip.hidden;
        if (!bankStrip.hidden) {
          if (state.mediaAssets.length === 0) await loadMediaAssets();
          redrawBankStrip();
        }
      },
    },
    "Banco desta pauta",
  );
  redrawBankStrip();

  const onBankSync = () => {
    if (!wrapper.isConnected) {
      document.removeEventListener("media-bank-updated", onBankSync);
      return;
    }
    redrawBankStrip();
  };
  document.addEventListener("media-bank-updated", onBankSync);

  redrawThumbs();

  const fileInput = el("input", {
    id: `${uid}-file`,
    type: "file",
    accept: "image/png,image/jpeg,image/webp",
    className: "visually-hidden",
    onChange: (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          showStatus("Enviando imagem para o banco...", "loading");
          const rawStem = file.name.replace(/\.[^.]+$/, "").slice(0, 48);
          const cleanLabel = isGenericFilenameLabel(rawStem)
            ? `Captura ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
            : rawStem;
          const inferredType = inferUploadMediaType(file.name);
          const res = await apiJson("/api/media/upload", {
            method: "POST",
            body: JSON.stringify({
              filename: file.name,
              label: cleanLabel,
              media_type: inferredType,
              brief_id: state.currentBrief ? state.currentBrief.id : null,
              data_url: String(reader.result || ""),
            }),
          });
          if (res.asset) upsertLocalMediaAsset(res.asset);
          attachImageToTarget(
            res.url,
            isGenericFilenameLabel(rawStem) ? null : cleanLabel.slice(0, 32),
            (res.asset && res.asset.media_type) || inferredType,
          );
          showStatus("Imagem salva no Banco e anexada. Clique em Salvar ($0) para persistir na lâmina.", "success");
        } catch (err) {
          showStatus(err.message, "error");
        } finally {
          fileInput.value = "";
        }
      };
      reader.readAsDataURL(file);
    },
  });

  const searchInput = el("input", {
    id: `${uid}-wiki-q`,
    type: "text",
    placeholder: getTopicSearchPlaceholder(),
  });
  const searchBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: async () => {
        if (!state.currentBrief) return;
        searchBtn.disabled = true;
        searchBtn.textContent = "Buscando...";
        try {
          const q = searchInput.value.trim();
          const qs = q ? `?q=${encodeURIComponent(q)}` : "";
          const res = await apiJson(`/api/briefs/${state.currentBrief.id}/media-suggestions${qs}`);
          const items = res.items || [];
          suggestStrip.replaceChildren();
          suggestStrip.hidden = false;
          if (items.length === 0) {
            suggestStrip.appendChild(
              el("span", { className: "field-hint" }, "Nenhuma foto pública encontrada. Tente termos separados por vírgula (ex.: logo Banco do Brasil, B3)."),
            );
            return;
          }
          for (const item of items) {
            suggestStrip.appendChild(
              el(
                "button",
                {
                  type: "button",
                  className: "suggest-card",
                  onClick: async () => {
                    try {
                      const inferredSugType = /logo/i.test(item.title || "")
                        ? "logo"
                        : item.source && item.source.includes("Wikipedia")
                          ? "portrait"
                          : "photo";
                      const saved = await apiJson("/api/media", {
                        method: "POST",
                        body: JSON.stringify({
                          label: item.caption || item.title,
                          url: item.url,
                          source: item.source || "public",
                          media_type: inferredSugType,
                          brief_id: state.currentBrief ? state.currentBrief.id : null,
                        }),
                      });
                      if (saved.asset) upsertLocalMediaAsset(saved.asset);
                      attachImageToTarget(
                        item.url,
                        item.caption,
                        (saved.asset && saved.asset.media_type) || inferredSugType,
                      );
                      return;
                    } catch {
                      // Anexa mesmo se o registro no banco falhar
                    }
                    attachImageToTarget(item.url, item.caption);
                  },
                },
                [
                  el("img", { src: item.url, alt: "", width: 38, height: 38 }),
                  el("span", {}, `+ ${item.title} (${item.source})`),
                ],
              ),
            );
          }
        } catch (err) {
          showStatus(err.message, "error");
        } finally {
          searchBtn.disabled = false;
          searchBtn.textContent = "Buscar fotos";
        }
      },
    },
    "Buscar fotos",
  );
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      searchBtn.click();
    }
  });

  const urlInput = el("input", {
    id: `${uid}-url`,
    type: "url",
    placeholder: "Ou cole URL de imagem (salva nesta pauta + anexa aqui)",
  });
  const urlBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      onClick: async () => {
        const u = urlInput.value.trim();
        if (!u) return;
        const lbl = u.split("/").pop()?.split("?")[0]?.slice(0, 48) || "Imagem externa";
        urlBtn.disabled = true;
        try {
          const res = await apiJson("/api/media", {
            method: "POST",
            body: JSON.stringify({
              label: lbl,
              url: u,
              source: "url",
              brief_id: state.currentBrief ? state.currentBrief.id : null,
            }),
          });
          if (res.asset) upsertLocalMediaAsset(res.asset);
        } catch {
          // Segue anexando a URL nesta lâmina
        } finally {
          urlBtn.disabled = false;
        }
        attachImageToTarget(u, null);
        urlInput.value = "";
      },
    },
    "+ URL",
  );
  urlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      urlBtn.click();
    }
  });

  body.appendChild(
    el("div", { className: "media-subblock" }, [
      el("div", { className: "media-subblock-head" }, [
        el("span", { className: "media-subblock-title" }, "Imagens desta lâmina / cena (até 3)"),
        el("div", { className: "media-subblock-actions" }, [
          el("button", {
            type: "button",
            className: "btn-link-guide",
            onClick: () => openMediaGuide("types"),
          }, "Guia visual: o que muda?"),
          bankToggleBtn,
        ]),
      ]),
      thumbsWrap,
      bankStrip,
      el("div", { className: "media-inline-bar" }, [
        el("label", { for: `${uid}-file`, className: "btn-secondary upload-label" }, [
          fileInput,
          "Subir imagem / captura",
        ]),
        el("div", { className: "media-search-pair" }, [searchInput, searchBtn]),
      ]),
      suggestStrip,
      el("div", { className: "media-inline-bar" }, [urlInput, urlBtn]),
    ]),
  );

  wrapper.appendChild(body);
  wrapper._refreshDiag = redrawThumbs;
  return wrapper;
}

/* ==========================================================================
   PASSO 3 CAROUSEL EDITOR: LIVE 4:5 PREVIEW + STRUCTURED REPEATER EDITING
   ========================================================================== */

function scaffoldArchetypeDefaults(slide, ctx) {
  if (slide.archetype === "data_comparison" && (!slide.chart_items || !slide.chart_items.length)) {
    slide.chart_items = [
      { label: `${ctx.subject} — Indicador A`, value: 82, display_value: "82%", accent: true },
      { label: "Referência de mercado", value: 54, display_value: "54%", accent: false },
    ];
  } else if (slide.archetype === "step_by_step" && (!slide.steps || !slide.steps.length)) {
    slide.steps = [
      { number: "01", title: "Contexto", detail: trimWords(ctx.concepts[0] || "Fato inicial", 9) },
      { number: "02", title: "Impacto", detail: trimWords(ctx.concepts[1] || "Reflexo nos dados", 9) },
      { number: "03", title: "Leitura", detail: trimWords(ctx.concepts[2] || "Aplicação prática", 9) },
    ];
  } else if (slide.archetype === "receipt_breakdown" && (!slide.receipt_rows || !slide.receipt_rows.length)) {
    slide.receipt_rows = [
      { label: "Valor / Base", value: "100%", is_deduction: false, is_total: false },
      { label: "Custos / Dedução", value: "-15%", is_deduction: true, is_total: false },
      { label: "Resultado líquido", value: "85%", is_deduction: false, is_total: true },
    ];
  } else if (slide.archetype === "myth_vs_truth") {
    if (!slide.myth_text) slide.myth_text = "Reagir apenas à manchete de curto prazo.";
    if (!slide.truth_text) slide.truth_text = trimWords(ctx.coreThesis, 16);
  }
}

function buildStructuredFieldsPanel(slide, ctx, onChanged) {
  const container = el("div", { className: "structured-fields-container" });

  function redraw() {
    container.replaceChildren();
    const arch = slide.archetype;

    if (arch === "data_comparison") {
      slide.chart_items = Array.isArray(slide.chart_items) ? slide.chart_items : [];
      const listEl = el("div", { className: "structured-list" });
      slide.chart_items.forEach((item, idx) => {
        listEl.appendChild(
          el("div", { className: "structured-row" }, [
            el("input", {
              type: "text",
              value: item.label || "",
              placeholder: "Rótulo da barra",
              "aria-label": `Rótulo da barra ${idx + 1}`,
              onInput: (e) => { item.label = e.target.value; onChanged(); },
            }),
            el("input", {
              type: "number",
              step: "any",
              value: item.value ?? 0,
              placeholder: "Valor",
              "aria-label": `Valor numérico da barra ${idx + 1}`,
              onInput: (e) => { item.value = Number(e.target.value || 0); onChanged(); },
            }),
            el("input", {
              type: "text",
              value: item.display_value || "",
              placeholder: "Texto exibido",
              "aria-label": `Valor exibido da barra ${idx + 1}`,
              onInput: (e) => { item.display_value = e.target.value; onChanged(); },
            }),
            el("label", { className: "structured-check" }, [
              el("input", {
                type: "checkbox",
                checked: Boolean(item.accent),
                onChange: (e) => { item.accent = e.target.checked; onChanged(); },
              }),
              "Destaque",
            ]),
            el("button", {
              type: "button",
              className: "btn-mini is-danger",
              disabled: slide.chart_items.length <= 1,
              onClick: () => {
                slide.chart_items.splice(idx, 1);
                redraw();
                onChanged();
              },
            }, "Remover"),
          ]),
        );
      });
      container.appendChild(
        el("div", { className: "structured-box" }, [
          el("div", { className: "structured-box-head" }, [
            el("strong", {}, "Barras do gráfico comparativo"),
            el("button", {
              type: "button",
              className: "btn-mini",
              disabled: slide.chart_items.length >= 4,
              onClick: () => {
                slide.chart_items.push({ label: "Novo item", value: 50, display_value: "50%", accent: false });
                redraw();
                onChanged();
              },
            }, "+ Barra"),
          ]),
          listEl,
        ]),
      );
    }

    if (arch === "step_by_step" || ((arch === "context_alert" || arch === "cover_hook") && slide.steps && slide.steps.length > 0)) {
      slide.steps = Array.isArray(slide.steps) ? slide.steps : [];
      const listEl = el("div", { className: "structured-list" });
      slide.steps.forEach((st, idx) => {
        listEl.appendChild(
          el("div", { className: "structured-row" }, [
            el("input", {
              type: "text",
              value: st.number || `0${idx + 1}`,
              placeholder: "01",
              "aria-label": `Número da etapa ${idx + 1}`,
              onInput: (e) => { st.number = e.target.value; onChanged(); },
            }),
            el("input", {
              type: "text",
              value: st.title || "",
              placeholder: "Título da etapa",
              "aria-label": `Título da etapa ${idx + 1}`,
              onInput: (e) => { st.title = e.target.value; onChanged(); },
            }),
            el("input", {
              type: "text",
              value: st.detail || "",
              placeholder: "Descrição curta",
              "aria-label": `Descrição da etapa ${idx + 1}`,
              onInput: (e) => { st.detail = e.target.value; onChanged(); },
            }),
            el("button", {
              type: "button",
              className: "btn-mini is-danger",
              disabled: slide.steps.length <= 1,
              onClick: () => {
                slide.steps.splice(idx, 1);
                redraw();
                onChanged();
              },
            }, "Remover"),
          ]),
        );
      });
      container.appendChild(
        el("div", { className: "structured-box" }, [
          el("div", { className: "structured-box-head" }, [
            el("strong", {}, "Etapas / Timeline"),
            el("button", {
              type: "button",
              className: "btn-mini",
              disabled: slide.steps.length >= 4,
              onClick: () => {
                slide.steps.push({ number: `0${slide.steps.length + 1}`, title: "Nova etapa", detail: "Detalhe objetivo." });
                redraw();
                onChanged();
              },
            }, "+ Etapa"),
          ]),
          listEl,
        ]),
      );
    }

    if (arch === "receipt_breakdown") {
      slide.receipt_rows = Array.isArray(slide.receipt_rows) ? slide.receipt_rows : [];
      const listEl = el("div", { className: "structured-list" });
      slide.receipt_rows.forEach((row, idx) => {
        listEl.appendChild(
          el("div", { className: "structured-row" }, [
            el("input", {
              type: "text",
              value: row.label || "",
              placeholder: "Linha do extrato",
              "aria-label": `Linha ${idx + 1} do extrato`,
              onInput: (e) => { row.label = e.target.value; onChanged(); },
            }),
            el("input", {
              type: "text",
              value: row.value || "",
              placeholder: "Valor",
              "aria-label": `Valor da linha ${idx + 1}`,
              onInput: (e) => { row.value = e.target.value; onChanged(); },
            }),
            el("label", { className: "structured-check" }, [
              el("input", {
                type: "checkbox",
                checked: Boolean(row.is_deduction),
                onChange: (e) => { row.is_deduction = e.target.checked; onChanged(); },
              }),
              "Dedução (-)",
            ]),
            el("label", { className: "structured-check" }, [
              el("input", {
                type: "checkbox",
                checked: Boolean(row.is_total),
                onChange: (e) => { row.is_total = e.target.checked; onChanged(); },
              }),
              "Total (=)",
            ]),
            el("button", {
              type: "button",
              className: "btn-mini is-danger",
              disabled: slide.receipt_rows.length <= 1,
              onClick: () => {
                slide.receipt_rows.splice(idx, 1);
                redraw();
                onChanged();
              },
            }, "Remover"),
          ]),
        );
      });
      container.appendChild(
        el("div", { className: "structured-box" }, [
          el("div", { className: "structured-box-head" }, [
            el("strong", {}, "Linhas do Demonstrativo / Recibo"),
            el("button", {
              type: "button",
              className: "btn-mini",
              disabled: slide.receipt_rows.length >= 6,
              onClick: () => {
                slide.receipt_rows.push({ label: "Nova linha", value: "R$ 0", is_deduction: false, is_total: false });
                redraw();
                onChanged();
              },
            }, "+ Linha"),
          ]),
          listEl,
        ]),
      );
    }

    if (arch === "myth_vs_truth" || Boolean(slide.myth_text) || Boolean(slide.truth_text)) {
      container.appendChild(
        el("div", { className: "structured-box" }, [
          el("div", { className: "structured-box-head" }, el("strong", {}, "Confronto Mito vs. Realidade")),
          el("div", { className: "row-2" }, [
            el("div", { className: "field" }, [
              el("label", {}, "Percepção comum (Mito)"),
              el("input", {
                type: "text",
                value: slide.myth_text || "",
                onInput: (e) => { slide.myth_text = e.target.value || null; onChanged(); },
              }),
            ]),
            el("div", { className: "field" }, [
              el("label", {}, "Efeito real nos dados (Verdade)"),
              el("input", {
                type: "text",
                value: slide.truth_text || "",
                onInput: (e) => { slide.truth_text = e.target.value || null; onChanged(); },
              }),
            ]),
          ]),
        ]),
      );
    }
  }

  redraw();
  return { element: container, redraw };
}

function buildLiveCaptionEditorCard(payload, ctx) {
  const capSimSlot = el("div");
  const refreshCapSim = () => {
    const text = payload.instagram_caption || "";
    const fold = 125;
    const head = text.slice(0, fold);
    const rest = text.slice(fold);
    const box = el("div", { className: "ig-sim-caption" });
    box.appendChild(document.createTextNode(head));
    if (rest) {
      box.appendChild(el("div", { className: "ig-sim-fold-line" }, "Corte aproximado do feed (~125 caracteres)"));
      box.appendChild(document.createTextNode(rest));
    }
    capSimSlot.replaceChildren(
      el("div", { className: "ig-sim-card" }, [
        el("div", { className: "ig-sim-head" }, [
          el("div", { className: "ig-sim-profile" }, [
            el("div", { className: "ig-sim-avatar" }, el("img", { src: "/assets/brand/foto-perfil-instagram-1080x1080.png", alt: "@rendasimplesbrasil", style: "width:100%;height:100%;object-fit:cover;border-radius:50%;" })),
            el("div", {}, [
              el("div", { className: "ig-sim-handle" }, "@rendasimplesbrasil"),
              el("div", { className: "ig-sim-sub" }, `Prévia da legenda • ${ctx.subject}`),
            ]),
          ]),
        ]),
        el("div", { className: "ig-sim-body" }, box),
      ]),
    );
  };

  const captionInput = el(
    "textarea",
    {
      rows: 6,
      onInput: (e) => {
        payload.instagram_caption = e.target.value;
        refreshCapSim();
      },
    },
    payload.instagram_caption || "",
  );
  refreshCapSim();

  return el("article", { className: "item-card" }, [
    el("div", { className: "row-2" }, [
      el("div", { className: "field" }, [
        el("label", {}, "Legenda do Instagram (aviso legal CVM garantido automaticamente)"),
        captionInput,
      ]),
      el("div", { className: "field" }, [
        el("label", {}, "Simulação visual no feed"),
        capSimSlot,
      ]),
    ]),
  ]);
}

function renderCarouselEditor(payload, focusSelector = null) {
  const container = $("editor-container");
  container.replaceChildren();

  payload.visual_style = normalizeVisualStyleId(payload.visual_style || "editorial_fullbleed");
  if (!payload.signature_position) payload.signature_position = "auto";
  if (!payload.caption_style) payload.caption_style = "auto";
  const ctx = getDynamicTopicContext();
  const refreshRegistry = [];

  const refreshAllPreviews = () => {
    for (const fn of refreshRegistry) fn();
  };

  const sigPosField = el("div", { className: "field" });
  const sigPosSelect = el(
    "select",
    {
      onChange: (e) => {
        payload.signature_position = e.target.value;
        refreshAllPreviews();
      },
    },
    [
      el("option", { value: "auto" }, "Automático (padrão do estilo)"),
      el("option", { value: "top_right" }, "Topo direito"),
      el("option", { value: "bottom_right" }, "Canto inferior direito"),
      el("option", { value: "below_text" }, "Abaixo do texto"),
    ],
  );
  sigPosSelect.value = payload.signature_position || "auto";
  sigPosField.append(el("label", {}, "Posição da assinatura (Capa)"), sigPosSelect);

  const syncSigPosVisibility = () => {
    const st = normalizeVisualStyleId(payload.visual_style);
    sigPosField.style.display = st === "editorial_fullbleed" || st === "editorial_grifado" ? "" : "none";
  };
  syncSigPosVisibility();

  const styleGrid = el("div", { className: "carousel-style-grid" });
  renderCarouselStyleGrid(styleGrid, payload.visual_style, (val) => {
    payload.visual_style = val;
    syncSigPosVisibility();
    refreshAllPreviews();
    if (captionStyleSelect.value === "auto") {
      updateCaptionExplainBox(captionExplainBox, "auto");
    }
  });

  const captionStyleOptions = state.carouselModels.caption_styles || [
    { id: "auto", label: "Automático pelo modelo visual", description: "Combina voz recomendada ao estilo visual." },
    { id: "analitico_mercado", label: "Analítico de Mercado (Jornalístico)", description: "Abertura factual direta." },
    { id: "didatico_direto", label: "Didático Conversacional (Thread / Direto)", description: "Quebra de expectativa e tópicos objetivos." },
    { id: "patrimonial_dados", label: "Dados & Longo Prazo (Patrimonial)", description: "Contraste entre ruído diário e fundamento." },
  ];
  const captionExplainBox = el("div", { className: "select-explain-box" });
  const captionStyleSelect = el(
    "select",
    {
      onChange: (e) => {
        payload.caption_style = e.target.value;
        updateCaptionExplainBox(captionExplainBox, e.target.value);
      },
    },
    captionStyleOptions.map((c) =>
      el("option", { value: c.id, selected: (payload.caption_style || "auto") === c.id }, c.label),
    ),
  );
  updateCaptionExplainBox(captionExplainBox, payload.caption_style || "auto");

  const footerTagInput = el("input", {
    type: "text",
    value: payload.footer_tag || "",
    placeholder: ctx.isBcb ? "DADOS OFICIAIS BCB • EDUCAÇÃO" : `${ctx.themeLabel.toUpperCase()} • EDUCAÇÃO`,
    onInput: (e) => {
      payload.footer_tag = e.target.value.trim() || null;
      refreshAllPreviews();
    },
  });

  const reRenderQuickBtn = el(
    "button",
    {
      type: "button",
      className: "btn-primary",
      dataset: { role: "quick-render-btn" },
      onClick: () => $("btn-render").click(),
    },
    "Aplicar e Renderizar ($0 IA)",
  );

  const styleMetaChip = el("span", { className: "studio-collapse-meta" }, payload.visual_style || "editorial_fullbleed");
  container.appendChild(
    el("section", { className: "carousel-style-panel" }, [
      el("div", { className: "carousel-style-head" }, [
        el("div", {}, [
          el("h3", {}, "Estilo Visual do Carrossel & Legenda"),
          el("span", { className: "field-hint" }, "Clique em Ampliar em qualquer cartão para inspecionar em tela cheia."),
        ]),
        el("div", { style: "display: flex; align-items: center; gap: 0.65rem;" }, [
          el("button", { type: "button", className: "btn-secondary", onClick: () => openMediaGuide("archetypes") }, "Guia de Lâminas e Copy"),
          reRenderQuickBtn,
        ]),
      ]),
      el("details", { className: "studio-collapse" }, [
        el("summary", { className: "studio-collapse-summary" }, [
          el("span", { className: "studio-collapse-title" }, "Trocar estilo visual, assinatura ou modelo de legenda"),
          styleMetaChip,
        ]),
        el("div", { className: "studio-collapse-body" }, [
          styleGrid,
          el("div", { className: "row-3" }, [
            el("div", { className: "field" }, [
              el("div", { className: "field-label-row" }, [
                el("label", {}, "Estilo de copy/legenda"),
                el("button", { type: "button", className: "btn-link-guide", onClick: () => openMediaGuide("captions") }, "Ver exemplos completos"),
              ]),
              captionStyleSelect,
              captionExplainBox,
            ]),
            el("div", { className: "field" }, [el("label", {}, "Tag do rodapé (opcional)"), footerTagInput]),
            sigPosField,
          ]),
        ]),
      ]),
    ]),
  );

  const reindexSlides = () => {
    payload.slides.forEach((s, i) => {
      s.index = i + 1;
    });
    if (payload.slides.length >= 2) {
      payload.slides[0].archetype = "cover_hook";
      payload.slides[payload.slides.length - 1].archetype = "closing_cta";
    }
  };
  reindexSlides();

  const navStrip = el("div", { className: "slide-nav-strip" }, [
    el("div", { className: "slide-nav-pills" }, [
      el("span", { className: "bar-label" }, `Lâminas (${payload.slides.length}/8):`),
      ...payload.slides.map((s) =>
        el(
          "button",
          {
            type: "button",
            className: "slide-nav-pill",
            onClick: () => {
              const targetCard = $(`editor-slide-${s.index}`);
              if (targetCard) targetCard.scrollIntoView({ behavior: "smooth", block: "start" });
            },
          },
          `${String(s.index).padStart(2, "0")} ${ARCHETYPE_LABELS[s.archetype] || s.archetype}`,
        ),
      ),
    ]),
    el(
      "button",
      {
        id: "btn-add-slide",
        type: "button",
        className: "btn-secondary",
        disabled: payload.slides.length >= 8,
        onClick: () => {
          if (payload.slides.length >= 8) return;
          const insertAt = Math.max(1, payload.slides.length - 1);
          payload.slides.splice(insertAt, 0, {
            index: insertAt + 1,
            archetype: "editorial_statement",
            kicker: `${String(insertAt).padStart(2, "0")} • NOVO BLOCO`,
            headline: `Ponto complementar sobre ${ctx.subject}`,
            body_text: trimWords(ctx.concepts[0] || "Explique o mecanismo econômico em linguagem direta.", 20),
            highlight_metric: null,
            highlight_label: null,
            prop_id: null,
            chart_items: [],
            steps: [],
            receipt_rows: [],
            myth_text: null,
            truth_text: null,
            swipe_hook: "Continue",
            info_note: null,
            source_note: null,
            media_layout: null,
            media_images: [],
          });
          reindexSlides();
          renderCarouselEditor(payload, `#editor-slide-${insertAt + 1} select`);
        },
      },
      "+ Adicionar lâmina",
    ),
  ]);
  container.appendChild(navStrip);

  const mediaLayoutOptions = (state.carouselModels.media_layouts || []).length
    ? state.carouselModels.media_layouts
    : [
        { id: "auto", label: "Automática (inspetor geométrico)" },
        { id: "hero_backdrop", label: "Fundo protagonista" },
        { id: "split_columns", label: "Colunas lado a lado (50/50)" },
        { id: "framed_card", label: "Moldura proporcional central" },
        { id: "split_wide", label: "Assimétrico 46% / 54%" },
        { id: "media_single", label: "Quadro único amplo" },
        { id: "media_pair", label: "Dupla de quadros lado a lado" },
        { id: "split_card_text", label: "Cartão 50/50 (mídia + destaque)" },
        { id: "quote_card", label: "Card de citação em destaque" },
        { id: "timeline_row", label: "Linha do tempo horizontal (3 colunas)" },
        { id: "editorial_below", label: "Texto acima e mídia abaixo" },
      ];

  const liveLightboxGallery = payload.slides.map((s) => ({
    mode: "html",
    title: () => `Lâmina ${s.index} — ${ARCHETYPE_LABELS[s.archetype] || s.archetype}`,
    subtitle: () => s.headline || ctx.topic,
    render: () => renderLiveSlideElement(s, {
      visualStyle: payload.visual_style,
      signaturePosition: payload.signature_position || "auto",
      totalSlides: payload.slides.length,
      topic: payload.topic || ctx.topic,
      footerTag: payload.footer_tag,
    }),
  }));

  payload.slides.forEach((slide, slideIdx) => {
    const isFirst = slideIdx === 0;
    const isLast = slideIdx === payload.slides.length - 1;
    const badgeEl = el("span", { className: "item-badge" }, `Lâmina ${slide.index} de ${payload.slides.length} • ${ARCHETYPE_LABELS[slide.archetype] || slide.archetype}`);
    let maxBodyWords = getSlideBodyWordLimit(slide.archetype);
    const wcLabel = el(
      "span",
      { className: `word-counter ${countWords(slide.body_text) > maxBodyWords ? "is-over" : ""}` },
      `${countWords(slide.body_text)}/${maxBodyWords} palavras`,
    );

    let mediaPanelEl = null;
    const previewSlot = el("div");
    const renderThisSlide = () => renderLiveSlideElement(slide, {
      visualStyle: payload.visual_style,
      signaturePosition: payload.signature_position || "auto",
      totalSlides: payload.slides.length,
      topic: payload.topic || ctx.topic,
      footerTag: payload.footer_tag,
    });
    const refreshSlidePreview = () => {
      previewSlot.replaceChildren(renderThisSlide());
    };
    const refreshSlideAndDiag = () => {
      refreshSlidePreview();
      if (mediaPanelEl && typeof mediaPanelEl._refreshDiag === "function") {
        mediaPanelEl._refreshDiag();
      }
    };
    refreshSlidePreview();
    refreshRegistry.push(refreshSlideAndDiag);

    const previewDwellWrap = el(
      "div",
      {
        className: "preview-dwell-wrap is-clickable",
        title: "Clique para ampliar",
        onClick: () => openLightbox(liveLightboxGallery, slideIdx),
      },
      previewSlot,
    );
    const zoomSlideBtn = el(
      "button",
      {
        type: "button",
        className: "btn-secondary",
        style: "width: 100%; min-block-size: 36px; font-size: 0.8rem;",
        onClick: () => openLightbox(liveLightboxGallery, slideIdx),
      },
      "Ampliar prévia da lâmina",
    );
    const previewAside = el("div", { className: "slide-preview-aside" }, [
      previewDwellWrap,
      zoomSlideBtn,
    ]);

    const structuredPanel = buildStructuredFieldsPanel(slide, ctx, refreshSlidePreview);
    const metricLabelPrimary = el("label", {}, slide.archetype === "quote_highlight" ? "Atribuição / Destaque curto" : "Número destaque");
    const metricLabelSecondary = el("label", {}, slide.archetype === "quote_highlight" ? "Contexto / fonte da citação" : "Rótulo do destaque");

    const archetypeExplainBox = el("div");
    const allowedArchetypes = isFirst
      ? ARCHETYPE_OPTIONS.filter(([v]) => v === "cover_hook")
      : isLast
        ? ARCHETYPE_OPTIONS.filter(([v]) => v === "closing_cta")
        : ARCHETYPE_OPTIONS.filter(([v]) => v !== "cover_hook" && v !== "closing_cta");

    const archetypeSelect = el(
      "select",
      {
        disabled: isFirst || isLast,
        onChange: (e) => {
          slide.archetype = e.target.value;
          maxBodyWords = getSlideBodyWordLimit(slide.archetype);
          const wc = countWords(slide.body_text);
          wcLabel.textContent = `${wc}/${maxBodyWords} palavras`;
          wcLabel.classList.toggle("is-over", wc > maxBodyWords);
          badgeEl.textContent = `Lâmina ${slide.index} de ${payload.slides.length} • ${ARCHETYPE_LABELS[slide.archetype] || slide.archetype}`;
          metricLabelPrimary.textContent = slide.archetype === "quote_highlight" ? "Atribuição / Destaque curto" : "Número destaque";
          metricLabelSecondary.textContent = slide.archetype === "quote_highlight" ? "Contexto / fonte da citação" : "Rótulo do destaque";
          scaffoldArchetypeDefaults(slide, ctx);
          updateArchetypeExplainBox(archetypeExplainBox, slide.archetype);
          structuredPanel.redraw();
          refreshSlidePreview();
        },
      },
      allowedArchetypes.map(([val, lbl]) =>
        el("option", { value: val, selected: slide.archetype === val }, lbl),
      ),
    );
    updateArchetypeExplainBox(archetypeExplainBox, slide.archetype);

    const layoutExplainBox = el("div");
    const normalizedSlideLayout = normalizeMediaLayoutId(slide.media_layout || "auto");
    const mediaLayoutSelect = el(
      "select",
      {
        onChange: (e) => {
          slide.media_layout = e.target.value === "auto" ? null : e.target.value;
          updateLayoutExplainBox(layoutExplainBox, e.target.value);
          refreshSlideAndDiag();
        },
      },
      mediaLayoutOptions.map((m) =>
        el("option", { value: m.id, selected: normalizedSlideLayout === m.id }, m.label),
      ),
    );
    updateLayoutExplainBox(layoutExplainBox, normalizedSlideLayout);

    const kickerInput = el("input", {
      type: "text",
      value: slide.kicker || "",
      onInput: (e) => {
        slide.kicker = e.target.value;
        refreshSlidePreview();
      },
    });

    const headlineInput = el("input", {
      type: "text",
      value: slide.headline || "",
      onInput: (e) => {
        slide.headline = e.target.value;
        refreshSlidePreview();
      },
    });

    const bodyInput = el(
      "textarea",
      {
        rows: 2,
        onInput: (e) => {
          slide.body_text = e.target.value;
          const wc = countWords(slide.body_text);
          maxBodyWords = getSlideBodyWordLimit(slide.archetype);
          wcLabel.textContent = `${wc}/${maxBodyWords} palavras`;
          wcLabel.classList.toggle("is-over", wc > maxBodyWords);
          refreshSlidePreview();
        },
      },
      slide.body_text || "",
    );

    const metricInput = el("input", {
      type: "text",
      value: slide.highlight_metric || "",
      placeholder: "Opcional (ex.: +14,2% a.a.)",
      onInput: (e) => {
        slide.highlight_metric = e.target.value.trim() || null;
        refreshSlidePreview();
      },
    });

    const metricLabelInput = el("input", {
      type: "text",
      value: slide.highlight_label || "",
      placeholder: "Descrição do destaque",
      onInput: (e) => {
        slide.highlight_label = e.target.value.trim() || null;
        refreshSlidePreview();
      },
    });

    const advFields = el("div", { className: "advanced-content" }, [
      el("div", { className: "row-2" }, [
        el("div", { className: "field" }, [
          el("label", {}, "Etiqueta superior (Kicker)"),
          kickerInput,
        ]),
        el("div", { className: "field" }, [
          el("label", {}, "Chamada da seta (rodapé)"),
          el("input", {
            type: "text",
            value: slide.swipe_hook || "",
            placeholder: isLast ? "Sem seta na última lâmina" : "Ex.: Entenda",
            disabled: isLast,
            onInput: (e) => {
              slide.swipe_hook = e.target.value.trim() || null;
              refreshSlidePreview();
            },
          }),
        ]),
      ]),
      el("div", { className: "field" }, [
        el("label", {}, "Fonte / crédito no rodapé"),
        el("input", {
          type: "text",
          value: slide.source_note || "",
          placeholder: "Ex.: Dados públicos de mercado",
          onInput: (e) => {
            slide.source_note = e.target.value.trim() || null;
            refreshSlidePreview();
          },
        }),
      ]),
      el("div", { className: "field" }, [
        el("label", {}, "Nota complementar (rodapé do card)"),
        el("textarea", {
          rows: 2,
          placeholder: "Nota prática opcional",
          onInput: (e) => {
            slide.info_note = e.target.value.trim() || null;
            refreshSlidePreview();
          },
        }, slide.info_note || ""),
      ]),
    ]);

    const moveUpBtn = el("button", {
      type: "button",
      className: "btn-mini",
      dataset: { action: "move-up" },
      "aria-label": `Mover lâmina ${slide.index} para cima`,
      disabled: isFirst || isLast || slideIdx <= 1,
      onClick: () => {
        if (slideIdx <= 1 || isLast) return;
        const [moved] = payload.slides.splice(slideIdx, 1);
        payload.slides.splice(slideIdx - 1, 0, moved);
        reindexSlides();
        const nextIndex = slideIdx;
        const nextAction = nextIndex <= 2 ? "move-down" : "move-up";
        renderCarouselEditor(payload, `#editor-slide-${nextIndex} [data-action="${nextAction}"]`);
      },
    }, "↑ Subir");

    const moveDownBtn = el("button", {
      type: "button",
      className: "btn-mini",
      dataset: { action: "move-down" },
      "aria-label": `Mover lâmina ${slide.index} para baixo`,
      disabled: isFirst || isLast || slideIdx >= payload.slides.length - 2,
      onClick: () => {
        if (isFirst || slideIdx >= payload.slides.length - 2) return;
        const [moved] = payload.slides.splice(slideIdx, 1);
        payload.slides.splice(slideIdx + 1, 0, moved);
        reindexSlides();
        const nextIndex = slideIdx + 2;
        const nextAction = nextIndex >= payload.slides.length - 1 ? "move-up" : "move-down";
        renderCarouselEditor(payload, `#editor-slide-${nextIndex} [data-action="${nextAction}"]`);
      },
    }, "↓ Descer");

    const deleteSlideBtn = el("button", {
      type: "button",
      className: "btn-mini is-danger",
      dataset: { action: "delete" },
      "aria-label": `Remover lâmina ${slide.index}`,
      disabled: isFirst || isLast || payload.slides.length <= 6,
      title: isFirst || isLast ? "Capa e fechamento são obrigatórios" : payload.slides.length <= 6 ? "Mínimo de 6 lâminas" : "Remover lâmina",
      onClick: () => {
        if (isFirst || isLast || payload.slides.length <= 6) return;
        payload.slides.splice(slideIdx, 1);
        reindexSlides();
        const fallbackIdx = Math.min(slideIdx + 1, payload.slides.length - 1);
        const fallbackSel = payload.slides.length > 6
          ? `#editor-slide-${fallbackIdx} [data-action="delete"]`
          : `#editor-slide-${fallbackIdx} select`;
        renderCarouselEditor(payload, fallbackSel);
      },
    }, "Excluir");

    const aiAdj = buildAiItemAdjuster(slide.index, (updated) => selectDeliverable(updated));
    const saveSlideBtn = el(
      "button",
      {
        type: "button",
        className: "btn-secondary",
        onClick: async () => {
          try {
            await saveWorkingPayload();
          } catch (err) {
            showStatus(err.message, "error");
          }
        },
      },
      "Salvar ($0)",
    );

    const slideImgCount = (slide.media_images || []).filter((m) => m && m.url).length;
    mediaPanelEl = buildDynamicMediaPanel(slide, `slide-${slide.index}`, refreshSlidePreview);
    const fieldsColumn = el("div", { className: "slide-editor-fields" }, [
      el("div", { className: "field" }, [el("label", {}, "Título"), headlineInput]),
      el("div", { className: "field" }, [el("label", {}, "Texto principal"), bodyInput]),
      el("div", { className: "item-actions" }, [saveSlideBtn, aiAdj.toggleBtn]),
      aiAdj.wrapper,
      el("details", { className: "studio-collapse" }, [
        el("summary", { className: "studio-collapse-summary" }, [
          el("span", { className: "studio-collapse-title" }, "Layout, imagens e gráficos da lâmina"),
          el("span", { className: "studio-collapse-meta" }, `${ARCHETYPE_LABELS[slide.archetype] || slide.archetype}${slideImgCount ? ` • ${slideImgCount} img` : ""}`),
        ]),
        el("div", { className: "studio-collapse-body" }, [
          el("div", { className: "slide-layout-controls" }, [
            el("div", { className: "field" }, [
              el("div", { className: "field-label-row" }, [
                el("label", {}, "Modelo da lâmina"),
                el("button", { type: "button", className: "btn-link-guide", onClick: () => openMediaGuide("archetypes") }, "Ver diferenças"),
              ]),
              archetypeSelect,
              archetypeExplainBox,
            ]),
            el("div", { className: "field" }, [
              el("div", { className: "field-label-row" }, [
                el("label", {}, "Composição das imagens"),
                el("button", { type: "button", className: "btn-link-guide", onClick: () => openMediaGuide("layouts") }, "Ver diagramas"),
              ]),
              mediaLayoutSelect,
              layoutExplainBox,
            ]),
          ]),
          mediaPanelEl,
          el("div", { className: "row-2" }, [
            el("div", { className: "field" }, [metricLabelPrimary, metricInput]),
            el("div", { className: "field" }, [metricLabelSecondary, metricLabelInput]),
          ]),
          structuredPanel.element,
        ]),
      ]),
      el("details", { className: "studio-collapse advanced-box" }, [
        el("summary", { className: "studio-collapse-summary" }, [
          el("span", { className: "studio-collapse-title" }, "Rodapé, etiqueta e notas opcionais"),
        ]),
        el("div", { className: "studio-collapse-body" }, [advFields]),
      ]),
    ]);

    container.appendChild(
      el("article", { id: `editor-slide-${slide.index}`, className: "item-card" }, [
        el("div", { className: "item-card-head" }, [
          badgeEl,
          el("div", { className: "item-head-actions" }, [
            wcLabel,
            moveUpBtn,
            moveDownBtn,
            deleteSlideBtn,
          ]),
        ]),
        el("div", { className: "slide-editor-split" }, [
          previewAside,
          fieldsColumn,
        ]),
      ]),
    );
  });

  container.appendChild(buildLiveCaptionEditorCard(payload, ctx));
  if (focusSelector) {
    const focusEl = container.querySelector(focusSelector);
    if (focusEl && !focusEl.disabled && typeof focusEl.focus === "function") {
      focusEl.focus({ preventScroll: true });
    }
  }
}

function updateVoiceBadgeUi(profile) {
  if (profile) state.voiceProfile = profile;
  const badge = $("reels-active-voice-badge");
  if (!badge) return;
  const p = state.voiceProfile;
  if (!p) {
    badge.textContent = "Padrão do servidor";
    return;
  }
  badge.textContent = `${p.voice_label || p.voice_id} (${p.provider})`;
}

async function loadVoiceProfileBadge() {
  try {
    const res = await apiJson("/api/reels/voices");
    updateVoiceBadgeUi(res.profile);
  } catch (_) {
    updateVoiceBadgeUi(null);
  }
}

function openStudioVoiceLab() {
  openVoiceLabDialog({
    apiJson,
    showStatus,
    onProfileUpdated: (profile) => updateVoiceBadgeUi(profile),
    onApiError: () => refreshApiHealth(),
  });
}

function getReelsDeps() {
  return {
    state,
    openLightbox,
    buildDynamicMediaPanel,
    buildAiItemAdjuster,
    saveWorkingPayload,
    selectDeliverable,
    showStatus,
    openVoiceLab: openStudioVoiceLab,
    onApiError: () => refreshApiHealth(),
  };
}

function renderReelsEditor(payload) {
  renderReelsEditorModule(payload, getReelsDeps());
}

/* ==========================================================================
   RESULTS PANEL (SEPARATED OVERVIEW GRID vs INDIVIDUAL SLIDES)
   ========================================================================== */

function renderResultsPanel(deliv) {
  const exports = deliv.exports || {};
  const hasMedia = (exports.images && exports.images.length > 0) || (exports.videos && exports.videos.length > 0);
  const panel = $("result-panel");
  if (!hasMedia) {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;
  $("result-path-badge").textContent = `${FORMAT_LABELS[deliv.format]} • Pronto`;
  const mediaContainer = $("result-media");
  mediaContainer.replaceChildren();

  if (exports.videos && exports.videos.length > 0) {
    const vidSection = el("div", { className: "result-section" }, [
      el("h4", { className: "result-section-title" }, "Vídeo exportado (9:16)"),
      el("div", { className: "result-slides-grid" }, exports.videos.map((vid) =>
        el("div", { className: "media-card" }, [
          el("video", { className: "media-video", controls: true, width: 320, height: 568, src: vid.url }),
          el("div", { className: "media-footer" }, [
            el("span", {}, vid.name),
            el("a", { href: vid.url, download: vid.name }, "Baixar MP4"),
          ]),
        ]),
      )),
    ]);
    mediaContainer.appendChild(vidSection);
  }

  const allImages = deliv.format === "reels" ? [] : (exports.images || []);
  const gridImages = allImages.filter((i) => i.name.includes("preview_grid"));
  const individualImages = allImages.filter((i) => !i.name.includes("preview_grid"));
  const orderedForLightbox = [...individualImages, ...gridImages];
  const lightboxList = orderedForLightbox.map((img) => ({
    url: img.url,
    title: img.name,
    subtitle: `${FORMAT_LABELS[deliv.format]} — Clique fora ou pressione Esc para fechar`,
  }));

  if (gridImages.length > 0) {
    const overviewSection = el("div", { className: "result-section" }, [
      el("h4", { className: "result-section-title" }, "Grade de visão geral"),
      ...gridImages.map((img) => {
        const lbIndex = orderedForLightbox.findIndex((item) => item.url === img.url);
        const overviewImg = el("img", { src: img.url, alt: "Visão geral das lâminas do carrossel" });
        const dwellWrap = el("div", { className: "preview-dwell-wrap is-clickable" }, overviewImg);
        dwellWrap.addEventListener("click", () => openLightbox(lightboxList, Math.max(0, lbIndex)));
        return el("div", { className: "result-overview-card" }, [
          dwellWrap,
          el("div", { className: "media-footer" }, [
            el("span", {}, img.name),
            el("div", { className: "media-footer-actions" }, [
              el("button", {
                type: "button",
                className: "btn-zoom-pill",
                "aria-label": `Ampliar ${img.name}`,
                onClick: () => openLightbox(lightboxList, Math.max(0, lbIndex)),
              }, "Ampliar"),
              el("a", { href: img.url, download: img.name }, "Baixar grade"),
            ]),
          ]),
        ]);
      }),
    ]);
    mediaContainer.appendChild(overviewSection);
  }

  if (individualImages.length > 0) {
    const slidesSection = el("div", { className: "result-section" }, [
      el("h4", { className: "result-section-title" }, deliv.format === "carrossel" ? "Lâminas individuais (1080×1350)" : "Arquivos de imagem"),
      el("div", { className: "result-slides-grid" }, individualImages.map((img) => {
        const lbIndex = orderedForLightbox.findIndex((item) => item.url === img.url);
        const thumb = el("img", { src: img.url, alt: img.name, width: 460, height: 575 });
        const dwellWrap = el("div", { className: "preview-dwell-wrap is-clickable" }, thumb);
        dwellWrap.addEventListener("click", () => openLightbox(lightboxList, Math.max(0, lbIndex)));
        return el("div", { className: "media-card" }, [
          dwellWrap,
          el("div", { className: "media-footer" }, [
            el("span", {}, img.name),
            el("div", { className: "media-footer-actions" }, [
              el("button", {
                type: "button",
                className: "btn-zoom-pill",
                "aria-label": `Ampliar ${img.name}`,
                onClick: () => openLightbox(lightboxList, Math.max(0, lbIndex)),
              }, "Ampliar"),
              el("a", { href: img.url, download: img.name }, "Baixar PNG"),
            ]),
          ]),
        ]);
      })),
    ]);
    mediaContainer.appendChild(slidesSection);
  }

  if (exports.caption_text) {
    $("result-caption-box").hidden = false;
    $("final-caption").value = exports.caption_text;
  } else {
    $("result-caption-box").hidden = true;
  }
}

function stopRenderPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

function syncRenderButtonState(deliv, isRendering = false) {
  const btn = $("btn-render");
  if (btn) {
    btn.disabled = isRendering;
    btn.textContent = isRendering
      ? "Renderizando arquivos..."
      : deliv && deliv.status === "RENDERED"
        ? "Renderizar Novamente ($0 IA)"
        : "Aprovar e Gerar Arquivos ($0 IA)";
  }
  const quickBtn = document.querySelector('[data-role="quick-render-btn"]');
  if (quickBtn) {
    quickBtn.disabled = isRendering;
    quickBtn.textContent = isRendering ? "Renderizando arquivos..." : "Aplicar e Renderizar ($0 IA)";
  }
}

function startRenderPolling(deliverableId) {
  stopRenderPolling();
  state.pollTimer = setInterval(async () => {
    try {
      const res = await apiJson(`/api/deliverables/${deliverableId}`);
      if (!state.activeDeliverable || state.activeDeliverable.id !== deliverableId) {
        stopRenderPolling();
        return;
      }
      const deliv = res.deliverable;
      const job = deliv.render_job || {};
      if (job.state === "rendering" && job.stage) {
        showStatus(`Renderizando: ${job.stage}`, "loading");
      } else if (job.state === "done") {
        stopRenderPolling();
        syncRenderButtonState(deliv, false);
        selectDeliverable(deliv);
        refreshApiHealth();
        showStatus("Renderização concluída! Arquivos prontos abaixo.", "success");
      } else if (job.state === "error") {
        stopRenderPolling();
        state.activeDeliverable = deliv;
        syncRenderButtonState(deliv, false);
        refreshApiHealth();
        showStatus(`Falha ao renderizar: ${job.error || "erro desconhecido"}`, "error");
      }
    } catch (err) {
      if (!state.activeDeliverable || state.activeDeliverable.id !== deliverableId) {
        stopRenderPolling();
        return;
      }
      stopRenderPolling();
      syncRenderButtonState(state.activeDeliverable, false);
      showStatus(`Falha ao consultar status da renderização: ${err.message || "erro de rede"}`, "error");
    }
  }, 1500);
}

function selectDeliverable(deliv) {
  stopRenderPolling();
  state.activeDeliverable = deliv;
  state.workingPayload = structuredClone(deliv.payload);
  $("step-3-subtitle").textContent =
    `${state.currentBrief.topic} — ${FORMAT_LABELS[deliv.format]} #${deliv.id}`;

  renderDeliverableBar();

  if (deliv.format === "carrossel") {
    renderCarouselEditor(state.workingPayload);
  } else if (deliv.format === "radar") {
    renderRadarEditor(state.workingPayload, getRadarDeps());
  } else if (deliv.format === "reels") {
    renderReelsEditor(state.workingPayload);
  }

  $("render-toolbar").hidden = false;
  $("reels-tts-options").hidden = deliv.format !== "reels";
  if (deliv.format === "reels") {
    updateVoiceBadgeUi();
  }

  const isRendering = Boolean(deliv.render_job && deliv.render_job.state === "rendering");
  syncRenderButtonState(deliv, isRendering);

  if (isRendering) {
    startRenderPolling(deliv.id);
  }
  renderResultsPanel(deliv);
}

/* ==========================================================================
   HISTORY & REFERENCES
   ========================================================================== */

async function loadEditorialReferences() {
  const list = $("references-list");
  list.replaceChildren(el("p", {}, "Carregando referências..."));
  try {
    const data = await apiJson("/api/references");
    list.replaceChildren();
    const refs = data.references || [];
    if (refs.length === 0) {
      list.appendChild(
        el("p", {}, "Nenhuma referência editorial salva ainda. Na Etapa 3, clique em '★ Salvar como referência' em qualquer roteiro exemplar."),
      );
      return;
    }
    for (const ref of refs) {
      list.appendChild(
        el("div", { className: "history-item" }, [
          el("div", {}, [
            el("strong", {}, [
              el(
                "span",
                { className: ref.is_positive ? "ref-badge-good" : "ref-badge-bad" },
                ref.is_positive ? "Seguir" : "Evitar",
              ),
              `${ref.title} (${FORMAT_LABELS[ref.format] || ref.format})`,
            ]),
            el(
              "span",
              { className: "history-meta" },
              `${ref.theme_category}${ref.editorial_notes ? ` • ${ref.editorial_notes}` : ""}`,
            ),
          ]),
          el(
            "button",
            {
              type: "button",
              className: "btn-secondary",
              onClick: async () => {
                try {
                  await apiJson(`/api/references/${ref.id}`, { method: "DELETE" });
                  await loadEditorialReferences();
                } catch (err) {
                  showStatus(err.message, "error");
                }
              },
            },
            "Excluir",
          ),
        ]),
      );
    }
  } catch (err) {
    list.replaceChildren(el("p", {}, err.message));
  }
}

function switchHistoryTab(tab) {
  const isRefs = tab === "refs";
  $("tab-history-briefs").classList.toggle("is-selected", !isRefs);
  $("tab-history-briefs").setAttribute("aria-selected", String(!isRefs));
  $("tab-history-refs").classList.toggle("is-selected", isRefs);
  $("tab-history-refs").setAttribute("aria-selected", String(isRefs));
  $("history-list").hidden = isRefs;
  $("references-list").hidden = !isRefs;
  $("history-subtitle").textContent = isRefs
    ? "Exemplos salvos que alimentam automaticamente a IA conforme formato e editoria."
    : "Clique em qualquer pauta salva para revisar textos, derivar formatos ou baixar arquivos.";
  if (isRefs) loadEditorialReferences();
}

async function loadHistoryBriefs() {
  const dialog = $("history-dialog");
  const list = $("history-list");
  list.replaceChildren(el("p", {}, "Carregando histórico..."));
  try {
    const data = await apiJson("/api/briefs");
    list.replaceChildren();
    const briefs = data.briefs || [];
    if (briefs.length === 0) {
      list.appendChild(el("p", {}, "Nenhuma pauta salva ainda."));
      return;
    }
    for (const b of briefs) {
      list.appendChild(
        el("div", { className: "history-item" }, [
          el("div", {}, [
            el("strong", {}, `#${b.id} — ${b.topic}`),
            el(
              "span",
              { className: "history-meta meta-tabular" },
              `${formatBrl(b.principal_amount)} • ${b.months} meses • ${b.deliverables_count} roteiro(s) • ${b.status}`,
            ),
          ]),
          el("div", { className: "history-item-actions" }, [
            el(
              "button",
              {
                type: "button",
                className: "btn-secondary",
                onClick: async () => {
                  dialog.close();
                  await loadSavedBrief(b.id);
                },
              },
              "Abrir",
            ),
            el(
              "button",
              {
                type: "button",
                className: "btn-secondary",
                onClick: async () => {
                  if (!window.confirm(`Excluir a pauta #${b.id} ("${b.topic}") e seus roteiros?`)) return;
                  try {
                    await apiJson(`/api/briefs/${b.id}`, { method: "DELETE" });
                    if (state.currentBrief && state.currentBrief.id === b.id) {
                      $("btn-new").click();
                    }
                    await loadHistoryBriefs();
                  } catch (err) {
                    showStatus(err.message, "error");
                  }
                },
              },
              "Excluir",
            ),
          ]),
        ]),
      );
    }
  } catch (err) {
    list.replaceChildren(el("p", {}, err.message));
  }
}

async function openHistoryDialog() {
  const dialog = $("history-dialog");
  switchHistoryTab("briefs");
  dialog.showModal();
  await loadHistoryBriefs();
}

async function loadSavedBrief(briefId) {
  showStatus("Carregando pauta salva...", "loading");
  try {
    const data = await apiJson(`/api/briefs/${briefId}`);
    state.currentBrief = data.brief;
    state.deliverables = data.deliverables || [];
    renderStep2();
    const checkedFmt = document.querySelector('input[name="format"]:checked')?.value || "carrossel";
    $("step2-carousel-options").hidden = false;
    renderStep2CarouselStyleOptions();
    const visibleDeliverables = isReelsEnabled()
      ? state.deliverables
      : state.deliverables.filter((item) => item.format !== "reels");
    if (visibleDeliverables.length > 0) {
      selectDeliverable(visibleDeliverables[0]);
      goToStep(3);
    } else {
      state.activeDeliverable = null;
      state.workingPayload = null;
      $("result-panel").hidden = true;
      $("editor-container").replaceChildren();
      goToStep(2);
    }
    showStatus("");
  } catch (err) {
    showStatus(err.message, "error");
  }
}

/* ==========================================================================
   EVENT WIRING & INITIALIZATION
   ========================================================================== */

function wireEvents() {
  $("ai-provider-select").addEventListener("change", syncAiModeUi);

  for (const tab of document.querySelectorAll(".step-tab")) {
    tab.addEventListener("click", () => {
      const step = Number(tab.dataset.step);
      if (step === 2 && !state.currentBrief) return;
      if (step === 3 && !state.activeDeliverable) return;
      goToStep(step);
    });
  }

  $("btn-new").addEventListener("click", () => {
    stopRenderPolling();
    state.currentBrief = null;
    state.deliverables = [];
    state.activeDeliverable = null;
    state.workingPayload = null;
    state.step2VisualStyle = "auto";
    state.step2RadarVisualStyle = "auto";
    syncRenderButtonState(null, false);
    $("form-brief").reset();
    $("form-plan").reset();
    $("step2-carousel-options").hidden = false;
    $("editor-container").replaceChildren();
    $("render-toolbar").hidden = true;
    $("result-panel").hidden = true;
    $("save-ref-panel").hidden = true;
    renderStep2CarouselStyleOptions();
    showStatus("");
    goToStep(1);
    $("topic-input").focus();
  });

  $("btn-back-step-1").addEventListener("click", () => goToStep(1));
  $("btn-media-bank").addEventListener("click", () => openMediaBankDialog());
  $("btn-history").addEventListener("click", openHistoryDialog);
  $("tab-history-briefs").addEventListener("click", () => switchHistoryTab("briefs"));
  $("tab-history-refs").addEventListener("click", () => switchHistoryTab("refs"));

  $("btn-save-reference").addEventListener("click", () => {
    const panel = $("save-ref-panel");
    panel.hidden = !panel.hidden;
    if (!panel.hidden) $("save-ref-notes").focus();
  });
  $("btn-cancel-save-ref").addEventListener("click", () => {
    $("save-ref-panel").hidden = true;
  });
  $("btn-confirm-save-ref").addEventListener("click", async () => {
    if (!state.activeDeliverable) return;
    const btn = $("btn-confirm-save-ref");
    btn.disabled = true;
    try {
      await saveWorkingPayload(true);
      await apiJson("/api/references", {
        method: "POST",
        body: JSON.stringify({
          deliverable_id: state.activeDeliverable.id,
          is_positive: $("save-ref-polarity").value === "positive",
          editorial_notes: $("save-ref-notes").value.trim() || null,
        }),
      });
      $("save-ref-notes").value = "";
      $("save-ref-panel").hidden = true;
      showStatus("Roteiro salvo na base de Referências IA (Few-Shot)!", "success");
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  $("btn-refine-brief").addEventListener("click", async () => {
    if (!state.currentBrief) return;
    const instruction = $("notes-input").value.trim();
    if (instruction.length < 3) {
      showStatus("Escreva uma instrução para a IA refinar o planejamento.", "error");
      $("notes-input").focus();
      return;
    }
    const btn = $("btn-refine-brief");
    btn.disabled = true;
    showStatus("Refinando planejamento e ângulos com IA...", "loading");
    try {
      const res = await apiJson(`/api/briefs/${state.currentBrief.id}/refine`, {
        method: "POST",
        body: JSON.stringify({ instruction, ai_provider: aiProvider() }),
      });
      state.currentBrief = res.brief;
      updateCostPill(res.costs);
      renderStep2();
      showStatus("Planejamento refinado com sua instrução!", "success");
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  $("btn-refine-deliverable").addEventListener("click", async () => {
    if (!state.activeDeliverable) return;
    const instruction = $("global-ai-input").value.trim();
    if (instruction.length < 3) {
      showStatus("Descreva como deseja ajustar o roteiro inteiro.", "error");
      $("global-ai-input").focus();
      return;
    }
    const btn = $("btn-refine-deliverable");
    btn.disabled = true;
    showStatus("Ajustando roteiro completo com IA...", "loading");
    try {
      await saveWorkingPayload(true);
      const res = await apiJson(`/api/deliverables/${state.activeDeliverable.id}/refine`, {
        method: "POST",
        body: JSON.stringify({ instruction, ai_provider: aiProvider() }),
      });
      updateCostPill(res.costs);
      selectDeliverable(res.deliverable);
      $("global-ai-input").value = "";
      showStatus("Roteiro inteiro atualizado com IA!", "success");
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  const enableLightDismiss = (dialog) => {
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e)) dialog.close();
    });
  };
  enableLightDismiss($("history-dialog"));
  enableLightDismiss($("media-bank-dialog"));
  enableLightDismiss($("media-guide-dialog"));
  enableLightDismiss($("zoom-lightbox-dialog"));

  const guideTabBtns = Array.from(document.querySelectorAll("#media-guide-dialog .guide-tab-btn"));
  for (const btn of guideTabBtns) {
    btn.addEventListener("click", () => switchGuideTab(btn.dataset.guideTab));
    btn.addEventListener("keydown", (e) => {
      const idx = guideTabBtns.indexOf(btn);
      let nextIdx = -1;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % guideTabBtns.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + guideTabBtns.length) % guideTabBtns.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = guideTabBtns.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        const nextBtn = guideTabBtns[nextIdx];
        switchGuideTab(nextBtn.dataset.guideTab);
        nextBtn.focus();
      }
    });
  }

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-guide-tab]");
    if (trigger && !trigger.closest("#media-guide-dialog")) {
      openMediaGuide(trigger.dataset.guideTab);
    }
  });

  const stepLightbox = (delta) => {
    const nextIdx = state.lightboxIndex + delta;
    if (nextIdx < 0 || nextIdx >= state.lightboxItems.length) return;
    const activeId = document.activeElement?.id;
    state.lightboxIndex = nextIdx;
    renderLightboxFrame();
    const prevBtn = $("btn-lightbox-prev");
    const nextBtn = $("btn-lightbox-next");
    const closeBtn = document.querySelector('#zoom-lightbox-dialog button[value="close"]');
    if (activeId === "btn-lightbox-prev" && prevBtn?.disabled) {
      (nextBtn && !nextBtn.disabled ? nextBtn : closeBtn)?.focus();
    } else if (activeId === "btn-lightbox-next" && nextBtn?.disabled) {
      (prevBtn && !prevBtn.disabled ? prevBtn : closeBtn)?.focus();
    }
  };

  $("btn-lightbox-prev").addEventListener("click", () => stepLightbox(-1));
  $("btn-lightbox-next").addEventListener("click", () => stepLightbox(1));
  document.addEventListener("keydown", (e) => {
    const lb = $("zoom-lightbox-dialog");
    if (!lb || !lb.open) return;
    if (e.key === "ArrowLeft") {
      stepLightbox(-1);
    } else if (e.key === "ArrowRight") {
      stepLightbox(1);
    }
  });

  $("form-brief").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("btn-create-brief");
    btn.disabled = true;
    showStatus("Consultando Banco Central e montando planejamento...", "loading");
    try {
      const res = await apiJson("/api/briefs", {
        method: "POST",
        body: JSON.stringify({
          topic: $("topic-input").value.trim(),
          force: $("force-input").checked,
          ai_provider: aiProvider(),
        }),
      });
      state.currentBrief = res.brief;
      state.deliverables = [];
      state.activeDeliverable = null;
      state.workingPayload = null;
      state.step2VisualStyle = "auto";
      state.step2RadarVisualStyle = "auto";
      $("step2-carousel-options").hidden = false;
      const carRadio = document.querySelector('input[name="format"][value="carrossel"]');
      if (carRadio) carRadio.checked = true;
      updateCostPill(res.costs);
      renderStep2();
      goToStep(2);
      showStatus("Planejamento criado. Escolha um ângulo e o formato para gerar o roteiro.", "success");
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  for (const radio of document.querySelectorAll('input[name="format"]')) {
    radio.addEventListener("change", () => {
      const box = $("step2-carousel-options");
      if (box) box.hidden = false;
      renderStep2CarouselStyleOptions();
    });
  }

  $("form-plan").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.currentBrief) return;
    const btn = $("btn-generate-draft");
    btn.disabled = true;
    const formData = new FormData(e.target);
    const angle = Number(formData.get("angle") || 1);
    const format = String(formData.get("format") || "carrossel");
    const notes = String(formData.get("notes") || "").trim() || null;
    const hasStyleOpts = format === "carrossel" || format === "radar";
    const captionStyle = hasStyleOpts ? String(formData.get("caption_style") || "auto") : null;
    const visualStyle =
      format === "carrossel"
        ? state.step2VisualStyle
        : format === "radar"
          ? state.step2RadarVisualStyle
          : format === "reels"
            ? state.step2ReelsVisualStyle
            : null;
    const directionMode = format === "reels" ? state.step2ReelsDirectionMode : null;

    showStatus(`Aprovando ângulo e gerando roteiro de ${FORMAT_LABELS[format]}...`, "loading");
    try {
      const appRes = await apiJson(`/api/briefs/${state.currentBrief.id}/approve`, {
        method: "POST",
        body: JSON.stringify({ angle, notes }),
      });
      state.currentBrief = appRes.brief;

      const draftRes = await apiJson("/api/deliverables", {
        method: "POST",
        body: JSON.stringify({
          brief_id: state.currentBrief.id,
          format,
          ai_provider: aiProvider(),
          visual_style: visualStyle,
          caption_style: captionStyle,
          direction_mode: directionMode,
        }),
      });
      if (format === "reels" && draftRes.deliverable?.payload) {
        if (state.step2ReelsBgmTrack) draftRes.deliverable.payload.bgm_track = state.step2ReelsBgmTrack;
        if (state.step2ReelsCaptionMode) draftRes.deliverable.payload.caption_mode = state.step2ReelsCaptionMode;
      }
      updateCostPill(draftRes.costs);
      state.deliverables = [draftRes.deliverable, ...state.deliverables];
      selectDeliverable(draftRes.deliverable);
      goToStep(3);
      showStatus("Roteiro pronto para revisão! Edite texto, estrutura ou imagens ($0) antes de gerar os arquivos.", "success");
    } catch (err) {
      showStatus(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  $("btn-save-all").addEventListener("click", async () => {
    try {
      await saveWorkingPayload();
    } catch (err) {
      showStatus(err.message, "error");
    }
  });

  $("btn-open-voice-lab")?.addEventListener("click", openStudioVoiceLab);
  $("api-health-pill")?.addEventListener("click", openApiHealthDialog);
  $("btn-api-alert-details")?.addEventListener("click", openApiHealthDialog);
  $("btn-api-alert-edge")?.addEventListener("click", switchToEdgeFallbackVoice);
  $("btn-api-alert-dismiss")?.addEventListener("click", async () => {
    const banner = $("api-alert-banner");
    if (banner) banner.hidden = true;
    try {
      const cleared = await apiJson("/api/system/health/clear", { method: "POST" });
      renderApiHealthUi(cleared);
    } catch (_) {}
  });

  $("btn-render").addEventListener("click", async () => {
    if (!state.activeDeliverable) return;
    syncRenderButtonState(state.activeDeliverable, true);
    const fmtLabel = FORMAT_LABELS[state.activeDeliverable.format] || "arquivos";
    const ttsOverride = state.reelsRenderTtsOverride || null;
    state.reelsRenderTtsOverride = null;
    showStatus(`Salvando edição e iniciando renderização local (${fmtLabel}) no Remotion...`, "loading");
    try {
      await saveWorkingPayload(true);
      const body = {
        bgm_track: state.workingPayload?.bgm_track || "editorial_pulse",
        show_safe_zone: Boolean(state.reelsShowSafeZone && state.activeDeliverable.format === "reels"),
        force_regenerate_audio: Boolean(state.reelsForceAudio && state.activeDeliverable.format === "reels"),
      };
      if (ttsOverride && state.activeDeliverable.format === "reels") {
        body.tts_provider = ttsOverride;
      }
      const res = await apiJson(`/api/deliverables/${state.activeDeliverable.id}/render`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      selectDeliverable(res.deliverable);
      showStatus(
        state.activeDeliverable.format === "reels"
          ? "Gerando narração (ou reaproveitando cache sincronizado) e renderizando vídeo Reels 60fps..."
          : "Renderizando lâminas PNG em segundo plano. Aguarde alguns segundos...",
        "loading",
      );
    } catch (err) {
      syncRenderButtonState(state.activeDeliverable, false);
      showStatus(err.message, "error");
    }
  });

  $("btn-copy-caption").addEventListener("click", async () => {
    const text = $("final-caption").value;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    const btn = $("btn-copy-caption");
    const prev = btn.textContent;
    btn.textContent = "Copiada!";
    setTimeout(() => { btn.textContent = prev; }, 1600);
  });
}

function syncTopbarOffset() {
  const topbar = document.querySelector(".topbar");
  if (!topbar) return;
  const height = Math.ceil(topbar.getBoundingClientRect().height);
  if (height > 0) {
    document.documentElement.style.setProperty("--topbar-height", `${height}px`);
  }
}

function applyBrowserTopClearance() {
  const ua = navigator.userAgent || "";
  const isSafariMac = /Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Firefox/i.test(ua);
  document.documentElement.classList.toggle("is-safari-macos", isSafariMac);
}

function observeTopbarOffset() {
  applyBrowserTopClearance();
  syncTopbarOffset();
  const topbar = document.querySelector(".topbar");
  if (!topbar) return;
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(syncTopbarOffset);
    ro.observe(topbar);
  }
  window.addEventListener("resize", syncTopbarOffset, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncTopbarOffset).catch(() => {});
  }
}

async function init() {
  observeTopbarOffset();
  applyFeatureFlagsUi();
  syncAiModeUi();
  wireEvents();
  await Promise.all([loadMeta(), loadMediaAssets(), loadVoiceProfileBadge()]);
  syncTopbarOffset();
  loadRadar();
}

init();


function getRadarDeps() {
  return {
    state,
    getDynamicTopicContext,
    openLightbox,
    buildDynamicMediaPanel,
    buildLiveCaptionEditorCard,
    isOverlayFit,
    isContainFit,
    resolveImgFocalStyle,
    resolveOverlayBadgeClass,
    buildLiveEditorialHeader,
    buildLiveEditorialFooter,
  };
}
