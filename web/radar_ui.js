import {
  $,
  buildRichFormatBar,
  countWords,
  el,
  formatPct,
  normalizeVisualStyleId,
  trimWords,
} from "./dom_utils.js";
import {
  buildRichHeroSampleCopy,
  renderUnifiedHeroLive,
} from "./hero_preview.js";

export function renderLiveRadarElement(payload, opts = {}) {
  const rawStyle = opts.visualStyle || payload.visual_style || "editorial_fullbleed";
  const style = normalizeVisualStyleId(rawStyle);
  const sigPos = opts.signaturePosition || payload.signature_position || "auto";
  const summaryLines = (payload.summary_lines || []).map((l) => String(l || "").trim()).filter(Boolean);

  const heroNode = renderUnifiedHeroLive({
    mode: "radar",
    visualStyle: style,
    signaturePosition: sigPos,
    kicker: payload.kicker || "RADAR",
    headline: payload.headline || "",
    bodyLines: summaryLines,
    heroNumber: payload.hero_number || null,
    heroLabel: payload.hero_label || null,
    sourceNote: payload.source_label || "",
    mediaImages: payload.media_images || [],
    comparisonItems: payload.comparison_items || [],
    newsClipping: payload.news_clipping || null,
    socialQuote: payload.social_quote || null,
  });

  return el("div", { className: "live-slide-viewport" }, heroNode);
}



export function buildRadarSamplePayload(styleObj, ctx) {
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
  const styleId = normalizeVisualStyleId(styleObj.id);
  const sampleCopy = buildRichHeroSampleCopy(styleId, ctx);

  return {
    visual_style: styleId,
    signature_position: "auto",
    media_layout: styleObj.default_media_layout || "auto",
    kicker: ctx.hasBrief ? `RADAR • ${ctx.themeLabel.toUpperCase()}` : "RADAR • MERCADOS",
    headline: sampleCopy.headline,
    hero_number: styleId === "editorial_split" ? (ctx.isBcb && ctx.rates ? formatPct(ctx.rates.selic_meta) : "+9,4%") : null,
    hero_label: styleId === "editorial_split" ? "Indicador de referência" : null,
    summary_lines: sampleCopy.bodyLines,
    comparison_items:
      styleId === "social_thread" && !photos.length
        ? [
            { label: "Referência", value: 14.6, display_value: "14,6%", accent: true },
            { label: "Inflação 12m", value: 4.8, display_value: "4,8%", accent: false },
            { label: "Meta", value: 3.0, display_value: "3,0%", accent: false },
          ]
        : [],
    media_images: mediaImages,
    source_label: "Fonte: Dados públicos de mercado",
    footer_tag: "RADAR • EDUCAÇÃO",
  };
}



export function renderRadarStyleGrid(container, selectedStyle, onSelect, includeAuto = false, deps = {}) {
  const { state, getDynamicTopicContext, openLightbox } = deps;
  const renderLiveRadar = (p, o) => renderLiveRadarElement(p, o, deps);
  container.replaceChildren();
  const styles = state.carouselModels.radar_styles || [];
  const ctx = getDynamicTopicContext();
  const activeStyleId = selectedStyle === "auto" ? "auto" : normalizeVisualStyleId(selectedStyle || (includeAuto ? "auto" : "editorial_fullbleed"));

  if (includeAuto) {
    const isSel = activeStyleId === "auto";
    container.appendChild(
      el(
        "button",
        {
          type: "button",
          className: `style-auto-banner ${isSel ? "is-selected" : ""}`,
          "aria-pressed": String(isSel),
          dataset: { styleId: "auto" },
          onClick: () => {
            onSelect("auto");
            renderRadarStyleGrid(container, "auto", onSelect, includeAuto, deps);
          },
        },
        [
          el("div", {}, [
            el("div", { className: "style-option-title" }, "Automático (IA escolhe o melhor dos 5 estilos)"),
            el("div", { className: "style-option-sub" }, `Adapta cores, tipografia e enquadramento para "${ctx.subject}".`),
          ]),
          el("span", { className: "style-auto-badge" }, isSel ? "Selecionado" : "Recomendado"),
        ],
      ),
    );
  }

  const lightboxGallery = styles.map((st) => {
    const sample = buildRadarSamplePayload(st, ctx);
    return {
      mode: "html",
      title: `${st.name} — ${ctx.subject}`,
      subtitle: st.reference_note || st.subtitle,
      render: () => renderLiveRadar(sample, { visualStyle: st.id, footerTag: sample.footer_tag }),
    };
  });

  styles.forEach((st, idx) => {
    const isSel = activeStyleId === st.id;
    const sample = buildRadarSamplePayload(st, ctx);
    const renderPreview = () => renderLiveRadar(sample, { visualStyle: st.id, footerTag: sample.footer_tag });
    const previewWrap = el("div", { className: "style-live-thumb-wrap" }, renderPreview());

    const selectBtn = el(
      "button",
      {
        type: "button",
        className: "style-card-select",
        "aria-pressed": isSel ? "true" : "false",
        "data-style-id": st.id,
        onClick: () => {
          onSelect(st.id);
          renderRadarStyleGrid(container, st.id, onSelect, includeAuto, deps);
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



export function renderRadarEditor(payload, deps = {}) {
  const { state, getDynamicTopicContext, openLightbox, buildDynamicMediaPanel, buildLiveCaptionEditorCard } = deps;
  const renderLiveRadar = (p, o) => renderLiveRadarElement(p, o, deps);
  const container = $("editor-container");
  container.replaceChildren();
  const ctx = getDynamicTopicContext();
  payload.visual_style = normalizeVisualStyleId(payload.visual_style || "editorial_fullbleed");
  if (!payload.signature_position) payload.signature_position = "auto";
  if (!payload.caption_style) payload.caption_style = "auto";
  if (!payload.media_layout) payload.media_layout = "auto";
  if (!Array.isArray(payload.comparison_items)) payload.comparison_items = [];
  if (!Array.isArray(payload.summary_lines)) {
    payload.summary_lines = [];
  }

  const previewSlot = el("div");
  const refreshRadarPreview = () => {
    previewSlot.replaceChildren(renderLiveRadar(payload, { footerTag: payload.footer_tag }));
  };
  refreshRadarPreview();

  const sigPosField = el("div", { className: "field" });
  const sigPosSel = el(
    "select",
    {
      onChange: (e) => {
        payload.signature_position = e.target.value;
        refreshRadarPreview();
      },
    },
    [
      el("option", { value: "auto" }, "Automático (padrão do estilo)"),
      el("option", { value: "top_right" }, "Topo direito"),
      el("option", { value: "bottom_right" }, "Canto inferior direito"),
      el("option", { value: "below_text" }, "Abaixo do texto"),
    ],
  );
  sigPosSel.value = payload.signature_position || "auto";
  sigPosField.appendChild(el("label", {}, "Posição da assinatura"));
  sigPosField.appendChild(sigPosSel);

  const syncSigPosVisibility = () => {
    const st = normalizeVisualStyleId(payload.visual_style);
    sigPosField.style.display = st === "editorial_fullbleed" || st === "editorial_grifado" ? "" : "none";
  };
  syncSigPosVisibility();

  const radarStyleBar = el("div", { className: "carousel-style-bar" });
  const radarGrid = el("div", { className: "carousel-style-grid" });
  renderRadarStyleGrid(
    radarGrid,
    payload.visual_style || "editorial_fullbleed",
    (val) => {
      payload.visual_style = val;
      syncSigPosVisibility();
      refreshRadarPreview();
    },
    false,
    deps,
  );

  const captionOptions = (state.carouselModels.caption_styles || []).length
    ? state.carouselModels.caption_styles
    : [
        { id: "auto", label: "Automático pelo modelo visual", description: "Combina voz recomendada ao estilo." },
        { id: "analitico_mercado", label: "Analítico de Mercado", description: "Abertura factual e causa/efeito." },
        { id: "didatico_direto", label: "Didático Conversacional", description: "Quebra de crença e leitura rápida." },
        { id: "patrimonial_dados", label: "Dados & Longo Prazo", description: "Foco em horizonte patrimonial." },
      ];
  const captionSel = el(
    "select",
    {
      onChange: (e) => {
        payload.caption_style = e.target.value;
      },
    },
    captionOptions.map((c) => el("option", { value: c.id }, c.label)),
  );
  captionSel.value = payload.caption_style || "auto";

  const footerTagInput = el("input", {
    type: "text",
    value: payload.footer_tag || "",
    placeholder: "Ex.: DADOS OFICIAIS BCB • RADAR",
    onInput: (e) => {
      payload.footer_tag = e.target.value.trim() || null;
      refreshRadarPreview();
    },
  });

  const radarStyleMeta = el("span", { className: "studio-collapse-meta" }, payload.visual_style || "editorial_fullbleed");
  const radarStyleDetails = el("details", { className: "studio-collapse" }, [
    el("summary", { className: "studio-collapse-summary" }, [
      el("span", { className: "studio-collapse-title" }, "Trocar estilo visual, assinatura ou modelo de legenda"),
      radarStyleMeta,
    ]),
    el("div", { className: "studio-collapse-body" }, [
      radarGrid,
      el("div", { className: "row-3", style: "margin-top: 0.5rem;" }, [
        el("div", { className: "field" }, [el("label", {}, "Estilo de legenda (Instagram)"), captionSel]),
        el("div", { className: "field" }, [el("label", {}, "Etiqueta de rodapé (footer_tag)"), footerTagInput]),
        sigPosField,
      ]),
    ]),
  ]);
  radarStyleBar.appendChild(radarStyleDetails);
  container.appendChild(radarStyleBar);

  const countCleanWords = (txt) => countWords(String(txt || "").replace(/(\*\*|==|\*)/g, ""));
  const summaryText = (payload.summary_lines || []).join("\n");
  const wcLabel = el(
    "span",
    { className: `word-counter ${countCleanWords(summaryText) > 45 ? "is-over" : ""}` },
    `${countCleanWords(summaryText)}/45 palavras`,
  );

  const previewDwellWrap = el(
    "div",
    {
      className: "preview-dwell-wrap is-clickable",
      title: "Clique para ampliar",
      onClick: () =>
        openLightbox(
          [
            {
              mode: "html",
              title: "Post Radar 4:5",
              subtitle: payload.headline || ctx.topic,
              render: () => renderLiveRadar(payload, { footerTag: payload.footer_tag }),
            },
          ],
          0,
        ),
    },
    previewSlot,
  );
  const zoomBtn = el(
    "button",
    {
      type: "button",
      className: "btn-secondary",
      style: "width: 100%; min-block-size: 36px; font-size: 0.8rem;",
      onClick: () =>
        openLightbox(
          [
            {
              mode: "html",
              title: "Post Radar 4:5",
              subtitle: payload.headline || ctx.topic,
              render: () => renderLiveRadar(payload, { footerTag: payload.footer_tag }),
            },
          ],
          0,
        ),
    },
    "Ampliar prévia do Radar",
  );
  const previewAside = el("div", { className: "slide-preview-aside" }, [previewDwellWrap, zoomBtn]);

  const headlineInput = el("input", {
    type: "text",
    value: payload.headline || "",
    onInput: (e) => {
      payload.headline = e.target.value;
      refreshRadarPreview();
    },
  });

  const summaryArea = el(
    "textarea",
    {
      rows: 3,
      onInput: (e) => {
        const lines = e.target.value
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 3);
        payload.summary_lines = lines;
        const wc = countCleanWords(payload.summary_lines.join(" "));
        wcLabel.textContent = `${wc}/45 palavras`;
        wcLabel.classList.toggle("is-over", wc > 45);
        refreshRadarPreview();
      },
    },
    summaryText,
  );

  const mediaLayoutOptions = (state.carouselModels.media_layouts || []).length
    ? state.carouselModels.media_layouts
    : [
        { id: "auto", label: "Automática (pelo estilo)" },
        { id: "hero_backdrop", label: "Fundo protagonista" },
        { id: "split_columns", label: "Colunas lado a lado (50/50)" },
        { id: "framed_card", label: "Moldura proporcional central" },
        { id: "split_wide", label: "Assimétrico 46% / 54%" },
        { id: "media_single", label: "Quadro único amplo" },
        { id: "media_pair", label: "Dupla de quadros lado a lado" },
        { id: "split_card_text", label: "Cartão 50/50 (mídia + destaque)" },
      ];
  const mediaLayoutSelect = el(
    "select",
    {
      onChange: (e) => {
        payload.media_layout = e.target.value;
        refreshRadarPreview();
      },
    },
    mediaLayoutOptions.map((m) => el("option", { value: m.id }, m.label)),
  );
  mediaLayoutSelect.value = payload.media_layout || "auto";

  const barsEditorWrap = el("div", { className: "radar-bars-editor" });
  const renderBarsEditor = () => {
    barsEditorWrap.replaceChildren();
    payload.comparison_items.forEach((bar, idx) => {
      const row = el("div", { className: "radar-bar-item-row" }, [
        el("input", {
          type: "text",
          placeholder: "Rótulo (ex.: CDI Anual)",
          value: bar.label || "",
          onInput: (e) => {
            bar.label = e.target.value;
            refreshRadarPreview();
          },
        }),
        el("input", {
          type: "number",
          step: "any",
          placeholder: "Valor",
          value: bar.value ?? 0,
          onInput: (e) => {
            bar.value = Number(e.target.value) || 0;
            refreshRadarPreview();
          },
        }),
        el("input", {
          type: "text",
          placeholder: "Texto (ex.: 14,65%)",
          value: bar.display_value || "",
          onInput: (e) => {
            bar.display_value = e.target.value;
            refreshRadarPreview();
          },
        }),
        el("label", { style: "display:flex;align-items:center;gap:0.3rem;font-size:0.75rem;white-space:nowrap;" }, [
          el("input", {
            type: "checkbox",
            checked: Boolean(bar.accent),
            onChange: (e) => {
              bar.accent = e.target.checked;
              refreshRadarPreview();
            },
          }),
          "Lima",
        ]),
        el(
          "button",
          {
            type: "button",
            className: "btn-secondary",
            style: "min-block-size:32px;padding:0.2rem 0.55rem;font-size:0.75rem;",
            onClick: () => {
              payload.comparison_items.splice(idx, 1);
              renderBarsEditor();
              refreshRadarPreview();
            },
          },
          "Remover",
        ),
      ]);
      barsEditorWrap.appendChild(row);
    });
    barsEditorWrap.appendChild(
      el(
        "button",
        {
          type: "button",
          className: "btn-secondary",
          style: "align-self:flex-start;min-block-size:34px;font-size:0.78rem;",
          onClick: () => {
            payload.comparison_items.push({ label: "Indicador", value: 10, display_value: "10%", accent: false });
            renderBarsEditor();
            refreshRadarPreview();
          },
        },
        "+ Adicionar barra comparativa",
      ),
    );
  };
  renderBarsEditor();

  const fieldsColumn = el("div", { className: "slide-fields-col" }, [
    el("div", { className: "row-2" }, [
      el("div", { className: "field" }, [
        el("label", {}, "Editoria / Kicker"),
        el("input", {
          type: "text",
          value: payload.kicker || "",
          onInput: (e) => {
            payload.kicker = e.target.value;
            refreshRadarPreview();
          },
        }),
      ]),
      el("div", { className: "field" }, [
        el("label", {}, "Composição da imagem"),
        mediaLayoutSelect,
      ]),
    ]),
    el("div", { className: "field" }, [
      el("label", {}, "Manchete"),
      headlineInput,
      buildRichFormatBar(headlineInput, (v) => {
        payload.headline = v;
        refreshRadarPreview();
      }),
    ]),
    el("div", { className: "row-2" }, [
      el("div", { className: "field" }, [
        el("label", {}, "Número destaque (opcional — vazio oculta)"),
        el("input", {
          type: "text",
          value: payload.hero_number || "",
          placeholder: "Ex.: +9,40% ou deixe em branco",
          onInput: (e) => {
            payload.hero_number = e.target.value.trim() || null;
            refreshRadarPreview();
          },
        }),
      ]),
      el("div", { className: "field" }, [
        el("label", {}, "Rótulo do número (opcional)"),
        el("input", {
          type: "text",
          value: payload.hero_label || "",
          placeholder: "Ex.: Juro real acima do IPCA",
          onInput: (e) => {
            payload.hero_label = e.target.value.trim() || null;
            refreshRadarPreview();
          },
        }),
      ]),
    ]),
    el("div", { className: "field" }, [
      el("label", {}, "Resumo (até 3 linhas, uma por linha)"),
      summaryArea,
      buildRichFormatBar(summaryArea, (v) => {
        const lines = v.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3);
        payload.summary_lines = lines;
        const wc = countCleanWords(payload.summary_lines.join(" "));
        wcLabel.textContent = `${wc}/45 palavras`;
        wcLabel.classList.toggle("is-over", wc > 45);
        refreshRadarPreview();
      }),
    ]),
    el("div", { className: "field" }, [
      el("label", {}, "Barras comparativas (opcional)"),
      barsEditorWrap,
    ]),
    buildDynamicMediaPanel(payload, "radar-main", refreshRadarPreview),
    el("div", { className: "field" }, [
      el("label", {}, "Fonte no rodapé"),
      el("input", {
        type: "text",
        value: payload.source_label || "",
        onInput: (e) => {
          payload.source_label = e.target.value;
          refreshRadarPreview();
        },
      }),
    ]),
  ]);

  container.appendChild(
    el("article", { className: "item-card" }, [
      el("div", { className: "item-card-head" }, [
        el("span", { className: "item-badge" }, "Post Radar (1 card factual 4:5)"),
        wcLabel,
      ]),
      el("div", { className: "slide-editor-split" }, [previewAside, fieldsColumn]),
    ]),
  );

  container.appendChild(buildLiveCaptionEditorCard(payload, ctx));
}


