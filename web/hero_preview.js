import {
  appendRichText,
  el,
  normalizeVisualStyleId,
  trimWords,
} from "./dom_utils.js";

const WORDMARK_LIGHT_URL = "/assets/brand/05-renda-simples-light-theme-transparente.png";
const WORDMARK_DARK_URL = "/assets/brand/06-renda-simples-dark-theme-transparente.png";
const R_SYMBOL_DARK_URL = "/assets/brand/02-r-simbolo-dark-theme-transparente.png";

function plainTextLength(text) {
  return String(text || "").replace(/(==|\*\*|\*)/g, "").trim().length;
}

function wrapFirstHighlightPhrase(text) {
  const s = String(text || "").trim();
  if (!s || /==[^=]+==/.test(s)) return s;
  const words = s.split(/\s+/);
  if (words.length < 5) return s;
  const start = Math.min(3, Math.floor(words.length / 3));
  const end = Math.min(words.length, start + 3);
  return [
    ...words.slice(0, start),
    `==${words.slice(start, end).join(" ")}==`,
    ...words.slice(end),
  ].join(" ");
}

export function buildRichHeroSampleCopy(styleId, ctx = {}) {
  const st = normalizeVisualStyleId(styleId);
  const rawTopic = String(ctx.topic || "").replace(/\s+/g, " ").trim();
  const topicWords = rawTopic ? rawTopic.split(/\s+/).length : 0;
  const subject = String(ctx.subject || rawTopic || "Mercado").trim();
  const angleTitle = String((ctx.selectedAngle && ctx.selectedAngle.title) || "").trim();
  const angleHook = String((ctx.selectedAngle && ctx.selectedAngle.hook) || "").trim();
  const concept0 = String((ctx.concepts && ctx.concepts[0]) || "geração de caixa e governança").trim();
  const coreThesis = String(
    ctx.coreThesis || `Entenda os fatores de caixa, risco e previsibilidade que realmente sustentam ${subject} além do ruído diário.`,
  ).trim();

  let headline;
  if (topicWords >= 8) {
    headline = rawTopic;
  } else if (ctx.hasBrief) {
    const focus = angleTitle || concept0;
    headline = `${subject} no centro do debate: ${focus.toLowerCase()} e previsibilidade definem o valor além da manchete`;
  } else if (st === "editorial_fullbleed") {
    headline = "Selic elevada e geração de caixa definem quem ganha fôlego no mercado";
  } else if (st === "editorial_split") {
    headline = "Juros futuros ajustam expectativa de longo prazo e pressionam custo de capital";
  } else if (st === "social_thread") {
    headline = "Consistência operacional e geração de caixa superam oscilações de curto prazo";
  } else {
    headline = "Previsibilidade de resultados e geração de caixa pesam mais do que manchetes de um dia";
  }

  headline = trimWords(headline, 15, "");
  if (st === "editorial_grifado" || st === "editorial_split_dark" || st === "social_thread") {
    headline = wrapFirstHighlightPhrase(headline);
  }

  const rawBody =
    angleHook && angleHook.split(/\s+/).length >= 8
      ? angleHook
      : coreThesis;
  const bodyLine = trimWords(rawBody, 19);

  return {
    headline,
    bodyLine,
    bodyLines: bodyLine ? [bodyLine] : [],
  };
}

export function resolveSignaturePos(styleId, requestedPos = "auto") {
  const raw = String(requestedPos || "auto").trim();
  if (raw === "top_right" || raw === "bottom_right" || raw === "below_text") {
    return raw;
  }
  return styleId === "editorial_grifado" ? "top_right" : "bottom_right";
}

function splitHeroMedia(mediaImages = []) {
  const overlays = [];
  const primaries = [];
  for (const item of mediaImages || []) {
    if (!item || !item.url) continue;
    const isOverlay =
      item.fit_mode === "overlay_pill" ||
      item.fit_mode === "overlay_circle" ||
      item.fit_mode === "badge" ||
      (item.fit_mode !== "cover" && item.fit_mode !== "contain" && item.media_type === "logo");
    if (isOverlay && (primaries.length > 0 || (mediaImages || []).length > 1)) {
      overlays.push(item);
    } else {
      primaries.push(item);
    }
  }
  if (primaries.length === 0 && overlays.length > 0) {
    primaries.push(overlays.shift());
  }
  return { primaries, overlays };
}

function isContainMedia(item) {
  if (!item) return false;
  if (item.fit_mode === "contain" || item.fit_mode === "overlay_pill" || item.fit_mode === "overlay_circle" || item.fit_mode === "badge") {
    return true;
  }
  if (item.fit_mode === "cover") return false;
  return item.media_type === "logo" || item.media_type === "screenshot" || item.media_type === "chart";
}

function buildPhotoGrid(items = []) {
  if (!items || items.length === 0) {
    return el("div", { className: "uh-photo-fallback" });
  }
  const visible = items.slice(0, 3);
  const grid = el("div", {
    className: "uh-photo-grid",
    style: `grid-template-columns: repeat(${visible.length}, minmax(0, 1fr)); gap: ${visible.length > 1 ? "0.3cqw" : "0"};`,
  });
  for (const item of visible) {
    const fx = typeof item.focal_x === "number" ? item.focal_x : 50;
    const fy = typeof item.focal_y === "number" ? item.focal_y : item.media_type === "portrait" ? 18 : 50;
    const zoom = typeof item.zoom === "number" && item.zoom > 1 ? item.zoom : 1;
    const fit = isContainMedia(item) ? "contain" : "cover";
    const imgStyle = [
      `object-fit: ${fit}`,
      `object-position: ${fx}% ${fy}%`,
      zoom > 1 ? `transform: scale(${zoom}); transform-origin: ${fx}% ${fy}%` : "",
    ].filter(Boolean).join("; ");
    grid.appendChild(
      el("div", { className: "uh-photo-cell" }, [
        el("img", { src: item.url, alt: item.caption || "", style: imgStyle }),
      ]),
    );
  }
  return grid;
}

function buildOverlayChip(item, posStyle) {
  if (!item || !item.url) return null;
  const isWide = item.fit_mode === "overlay_pill" || (typeof item.aspect_ratio === "number" && item.aspect_ratio >= 1.35);
  return el(
    "div",
    {
      className: `uh-overlay-chip ${isWide ? "is-pill" : "is-circle"}`,
      style: posStyle,
    },
    [el("img", { src: item.url, alt: item.caption || "" })],
  );
}

export function buildBrandSignature({ darkSurface = true, onPhoto = false, showHandle = false, align = "left" } = {}) {
  const cls = ["uh-brand-sig", onPhoto ? "is-on-photo" : "", `align-${align}`].filter(Boolean).join(" ");
  const children = [
    el("img", {
      className: "uh-brand-sig-img",
      src: darkSurface ? WORDMARK_DARK_URL : WORDMARK_LIGHT_URL,
      alt: "Renda Simples",
    }),
  ];
  if (showHandle) {
    children.push(
      el(
        "span",
        {
          className: `uh-brand-sig-handle ${darkSurface ? "is-dark" : "is-light"}`,
        },
        "@rendasimplesbrasil",
      ),
    );
  }
  return el("div", { className: cls }, children);
}

export function buildBrandProfileLockup({ darkSurface = true, size = "md", pageLabel = null } = {}) {
  const verifiedSvg = document.createElementNS
    ? (() => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("class", "uh-verified-badge");
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("cx", "12");
        c.setAttribute("cy", "12");
        c.setAttribute("r", "10.5");
        c.setAttribute("fill", "#B6F23C");
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", "M7.8 12.2l2.8 2.8 5.8-5.8");
        p.setAttribute("stroke", "#070D17");
        p.setAttribute("stroke-width", "2.4");
        p.setAttribute("stroke-linecap", "round");
        p.setAttribute("stroke-linejoin", "round");
        p.setAttribute("fill", "none");
        svg.appendChild(c);
        svg.appendChild(p);
        return svg;
      })()
    : el("span", { className: "uh-verified-dot" }, "✓");

  const left = el("div", { className: "uh-profile-left" }, [
    el("div", { className: "uh-profile-avatar" }, [
      el("img", { src: R_SYMBOL_DARK_URL, alt: "@rendasimplesbrasil" }),
    ]),
    el("div", { className: "uh-profile-meta" }, [
      el("div", { className: "uh-profile-name-row" }, [
        el("span", { className: "uh-profile-name" }, "Renda Simples"),
        verifiedSvg,
      ]),
      el("span", { className: "uh-profile-handle" }, "@rendasimplesbrasil"),
    ]),
  ]);

  const children = [left];
  if (pageLabel) {
    children.push(el("span", { className: "uh-profile-page" }, pageLabel));
  }
  return el(
    "div",
    { className: `uh-profile-lockup size-${size} ${darkSurface ? "is-dark" : "is-light"}` },
    children,
  );
}

export function buildBrandSeamDivider() {
  return el("div", { className: "uh-seam-divider" }, [
    el("div", { className: "uh-seam-line" }),
    el("div", { className: "uh-seam-avatar" }, [
      el("img", { src: R_SYMBOL_DARK_URL, alt: "Renda Simples" }),
    ]),
    el("div", { className: "uh-seam-line" }),
  ]);
}

function buildThreadChartCard(items = [], title = null, sourceNote = null) {
  const visible = (items || []).slice(0, 8);
  const maxPos = Math.max(0, ...visible.map((i) => (Number(i.value || 0) > 0 ? Number(i.value || 0) : 0)));
  const maxNeg = Math.max(0, ...visible.map((i) => (Number(i.value || 0) < 0 ? Math.abs(Number(i.value || 0)) : 0)));
  const hasNegative = maxNeg > 0;
  const totalSpan = Math.max(1e-6, maxPos + maxNeg);
  const posRatio = hasNegative ? Math.min(0.82, Math.max(0.28, maxPos / totalSpan)) : 1;
  const negRatio = 1 - posRatio;

  const posRow = el("div", { className: "uh-chart-zone is-pos", style: `flex: ${posRatio};` });
  for (const item of visible) {
    const val = Number(item.value || 0);
    const isPos = val >= 0;
    const pct = isPos && maxPos > 0 ? Math.max(10, Math.round((val / maxPos) * 100)) : 0;
    const barColor = item.accent ? "#B6F23C" : "#3B82F6";
    const valColor = item.accent ? "#B6F23C" : "#FFFFFF";
    const col = el("div", { className: "uh-chart-col is-pos" });
    if (isPos) {
      col.appendChild(el("span", { className: "uh-chart-val", style: `color: ${valColor};` }, item.display_value || String(val)));
      col.appendChild(el("div", { className: "uh-chart-bar is-pos", style: `height: ${pct}%; background: ${barColor};` }));
    }
    posRow.appendChild(col);
  }

  const zones = [posRow];
  if (hasNegative) {
    const negRow = el("div", { className: "uh-chart-zone is-neg", style: `flex: ${negRatio};` });
    for (const item of visible) {
      const val = Number(item.value || 0);
      const isNeg = val < 0;
      const pct = isNeg && maxNeg > 0 ? Math.max(14, Math.round((Math.abs(val) / maxNeg) * 100)) : 0;
      const col = el("div", { className: "uh-chart-col is-neg" });
      if (isNeg) {
        col.appendChild(el("div", { className: "uh-chart-bar is-neg", style: `height: ${pct}%; background: #FB7185;` }));
        col.appendChild(el("span", { className: "uh-chart-val", style: "color: #FB7185;" }, item.display_value || String(val)));
      }
      negRow.appendChild(col);
    }
    zones.push(negRow);
  }

  const labelsRow = el(
    "div",
    { className: "uh-chart-labels" },
    visible.map((item) => el("span", { className: "uh-chart-lbl" }, item.label || "")),
  );

  return el("div", { className: "uh-chart-card" }, [
    title ? el("div", { className: "uh-chart-title" }, title) : null,
    el("div", { className: "uh-chart-plot" }, [...zones, labelsRow]),
    sourceNote ? el("div", { className: "uh-chart-source" }, sourceNote) : null,
  ]);
}

export function renderUnifiedHeroLive({
  mode = "radar",
  visualStyle = "editorial_fullbleed",
  signaturePosition = "auto",
  kicker = "",
  headline = "",
  bodyLines = [],
  heroNumber = null,
  heroLabel = null,
  swipeHint = null,
  sourceNote = null,
  mediaImages = [],
  comparisonItems = [],
  newsClipping = null,
  socialQuote = null,
} = {}) {
  const style = normalizeVisualStyleId(visualStyle);
  const sigPos = resolveSignaturePos(style, signaturePosition);
  const { primaries, overlays } = splitHeroMedia(mediaImages);
  const cleanBody = (bodyLines || []).map((l) => String(l || "").trim()).filter(Boolean);
  const cleanHint = String(swipeHint || "").replace(/\s*(?:->|→)+\s*$/g, "").trim();
  const cleanSourceNote = String(sourceNote || "")
    .replace(/\s*[•·\-]?\s*@rendasimplesbrasil\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // 1. EDITORIAL FULLBLEED
  if (style === "editorial_fullbleed") {
    const root = el("div", { className: "uh-canvas uh-fullbleed" }, [
      el("div", { className: "uh-bg-media" }, [buildPhotoGrid(primaries)]),
      el("div", { className: "uh-scrim-fullbleed" }),
    ]);

    if (overlays.length > 0) {
      const pos = sigPos === "top_right" ? "top: 4.5cqw; left: 5.8cqw;" : "top: 4.5cqw; right: 5.8cqw;";
      root.appendChild(buildOverlayChip(overlays[0], pos));
    }

    if (sigPos === "top_right") {
      root.appendChild(
        el("div", { className: "uh-sig-corner is-top-right" }, [
          buildBrandSignature({ darkSurface: true, onPhoto: true, showHandle: false, align: "right" }),
        ]),
      );
    }

    const content = el("div", { className: "uh-fullbleed-content" });
    if (heroNumber || kicker) {
      content.appendChild(
        el("div", { className: "uh-tag-row" }, [
          heroNumber ? el("span", { className: "uh-hero-pill" }, heroNumber) : null,
          kicker ? el("span", { className: "uh-kicker-lime" }, kicker) : null,
        ]),
      );
    }

    const hLen = plainTextLength(headline);
    const hClass = hLen < 48 ? "uh-headline is-xl" : hLen > 85 ? "uh-headline is-compact" : "uh-headline";
    const h1 = el("h1", { className: hClass });
    appendRichText(h1, headline, { strongColor: "#B6F23C" });
    content.appendChild(h1);

    if (cleanBody.length > 0) {
      const bodyWrap = el("div", { className: "uh-body-rail" });
      for (const line of cleanBody.slice(0, 2)) {
        const p = el("p", { className: "uh-body-line" });
        appendRichText(p, line, { strongColor: "#B6F23C" });
        bodyWrap.appendChild(p);
      }
      content.appendChild(bodyWrap);
    }

    const footer = el("div", { className: "uh-hero-footer" });
    if (sigPos === "below_text") {
      footer.appendChild(buildBrandSignature({ darkSurface: true, onPhoto: true, showHandle: false, align: "left" }));
    } else if (mode === "carousel_cover" && cleanHint) {
      footer.appendChild(el("span", { className: "uh-swipe-cue" }, `${cleanHint} →`));
    } else if (cleanSourceNote) {
      footer.appendChild(el("span", { className: "uh-source-muted" }, cleanSourceNote));
    } else {
      footer.appendChild(el("span"));
    }

    if (sigPos === "bottom_right") {
      footer.appendChild(buildBrandSignature({ darkSurface: true, onPhoto: true, showHandle: false, align: "right" }));
    } else if (sigPos === "below_text" && mode === "carousel_cover" && cleanHint) {
      footer.appendChild(el("span", { className: "uh-swipe-cue" }, `${cleanHint} →`));
    }
    content.appendChild(footer);
    root.appendChild(content);
    return root;
  }

  // 2. EDITORIAL GRIFADO
  if (style === "editorial_grifado") {
    const root = el("div", { className: "uh-canvas uh-grifado" }, [
      el("div", { className: "uh-bg-media" }, [buildPhotoGrid(primaries)]),
      el("div", { className: "uh-scrim-grifado" }),
    ]);

    if (overlays.length > 0) {
      root.appendChild(buildOverlayChip(overlays[0], "top: 4.5cqw; left: 5.8cqw;"));
    }

    if (sigPos === "top_right") {
      root.appendChild(
        el("div", { className: "uh-sig-corner is-top-right" }, [
          buildBrandSignature({ darkSurface: true, onPhoto: true, showHandle: false, align: "right" }),
        ]),
      );
    }

    const content = el("div", { className: "uh-fullbleed-content" });
    const badgeLabel = heroNumber || kicker;
    if (badgeLabel) {
      content.appendChild(el("span", { className: "uh-grifado-tag" }, badgeLabel));
    }

    const hLen = plainTextLength(headline);
    const h1 = el("h1", {
      className: `uh-grifado-headline ${hLen < 48 ? "is-xl" : hLen > 85 ? "is-compact" : ""}`,
    });
    const grifSpan = el("span", { className: "uh-grifado-span" });
    appendRichText(grifSpan, headline, {
      strongColor: "#070D17",
      highlightBg: "#B6F23C",
      highlightColor: "#070D17",
    });
    h1.appendChild(grifSpan);
    content.appendChild(h1);

    if (cleanBody.length > 0) {
      const bodyWrap = el("div", { className: "uh-grifado-body" });
      for (const line of cleanBody.slice(0, 2)) {
        const p = el("p", { className: "uh-body-line is-white" });
        appendRichText(p, line, { strongColor: "#B6F23C" });
        bodyWrap.appendChild(p);
      }
      content.appendChild(bodyWrap);
    }

    const footer = el("div", { className: "uh-hero-footer" });
    if (sigPos === "below_text") {
      footer.appendChild(buildBrandSignature({ darkSurface: true, onPhoto: true, showHandle: false, align: "left" }));
    } else if (mode === "carousel_cover" && cleanHint) {
      footer.appendChild(el("span", { className: "uh-swipe-cue" }, `${cleanHint} →`));
    } else {
      footer.appendChild(el("span"));
    }

    if (sigPos === "bottom_right") {
      footer.appendChild(buildBrandSignature({ darkSurface: true, onPhoto: true, showHandle: false, align: "right" }));
    } else if (sigPos === "below_text" && mode === "carousel_cover" && cleanHint) {
      footer.appendChild(el("span", { className: "uh-swipe-cue" }, `${cleanHint} →`));
    }
    content.appendChild(footer);
    root.appendChild(content);
    return root;
  }

  // 3. EDITORIAL SPLIT (65% photo + light #F6F5F1 block)
  if (style === "editorial_split") {
    const hLen = plainTextLength(headline);
    const photoPct = cleanBody.length === 0 && hLen < 75 ? 65 : 58;
    const photoZone = el("div", { className: "uh-split-photo", style: `height: ${photoPct}%;` }, [buildPhotoGrid(primaries)]);
    if (overlays.length > 0) {
      photoZone.appendChild(buildOverlayChip(overlays[0], "bottom: 2.2cqw; right: 3.2cqw;"));
    }

    const topMeta = el("div", { className: "uh-split-meta" }, [
      el("div", { className: "uh-tag-row" }, [
        kicker ? el("span", { className: "uh-split-kicker" }, kicker) : null,
        heroNumber ? el("span", { className: "uh-hero-pill" }, heroNumber) : null,
      ]),
      buildBrandSignature({ darkSurface: false, onPhoto: false, showHandle: false, align: "right" }),
    ]);

    const splitSizeClass = hLen <= 55 ? "is-xl" : hLen > 85 ? "is-compact" : "";
    const h1 = el("h1", {
      className: `uh-split-headline ${splitSizeClass}`,
    });
    appendRichText(h1, headline, { strongColor: "#0B1F3A" });

    const bodyNodes = cleanBody.slice(0, 2).map((line) => {
      const p = el("p", { className: "uh-split-body" });
      appendRichText(p, line, { strongColor: "#0B1F3A" });
      return p;
    });

    const hasSplitFooter = Boolean(cleanSourceNote || (mode === "carousel_cover" && cleanHint));
    const footer = hasSplitFooter
      ? el("div", { className: "uh-split-footer" }, [
          cleanSourceNote ? el("span", { className: "uh-source-muted is-light" }, cleanSourceNote) : el("span"),
          mode === "carousel_cover" && cleanHint
            ? el("span", { className: "uh-swipe-cue is-navy" }, `${cleanHint} →`)
            : null,
        ])
      : null;

    return el("div", { className: "uh-canvas uh-split" }, [
      photoZone,
      el("div", { className: "uh-split-panel" }, [
        el("div", { className: "uh-split-text" }, [topMeta, h1, ...bodyNodes]),
        footer,
      ]),
    ]);
  }

  // 4. EDITORIAL SPLIT DARK (60% fading photo + seam divider + #070D17 block)
  if (style === "editorial_split_dark") {
    const bodyShown = cleanBody.slice(0, 2);
    const hLen = plainTextLength(headline);
    const bLen = plainTextLength(bodyShown.join(" "));
    const totalChars = hLen + bLen;
    const photoPct = totalChars < 80 ? 62 : totalChars <= 145 ? 54 : 48;

    const photoZone = el("div", { className: "uh-split-dark-photo", style: `height: ${photoPct}%;` }, [
      buildPhotoGrid(primaries),
      el("div", { className: "uh-split-dark-fade" }),
    ]);
    if (overlays.length > 0) {
      photoZone.appendChild(buildOverlayChip(overlays[0], "bottom: 3cqw; right: 4cqw;"));
    }

    let sizeClass = "";
    if (hLen <= 45) sizeClass = bodyShown.length === 0 ? "is-xl" : "is-lg";
    else if (hLen <= 80) sizeClass = bodyShown.length === 0 ? "is-lg" : "";
    else if (hLen <= 120) sizeClass = "is-md";
    else sizeClass = "is-compact";

    const h1 = el("h1", {
      className: `uh-split-dark-headline ${sizeClass}`,
    });
    appendRichText(h1, headline, { strongColor: "#B6F23C" });

    const bodyNodes = bodyShown.map((line) => {
      const p = el("p", { className: "uh-split-dark-body" });
      appendRichText(p, line, { strongColor: "#B6F23C" });
      return p;
    });

    const bottomNode =
      mode === "carousel_cover"
        ? el("div", { className: "uh-split-dark-footer" }, [
            el("span", { className: "uh-split-dark-pill" }, (cleanHint || "ENTENDA").toUpperCase()),
            cleanSourceNote ? el("span", { className: "uh-split-dark-handle" }, cleanSourceNote) : null,
          ])
        : buildBrandSignature({ darkSurface: true, onPhoto: false, showHandle: false, align: "center" });

    return el("div", { className: "uh-canvas uh-split-dark" }, [
      photoZone,
      buildBrandSeamDivider(),
      el("div", { className: "uh-split-dark-panel" }, [
        el("div", { className: "uh-split-dark-text" }, [
          kicker && totalChars < 145 ? el("span", { className: "uh-split-dark-kicker" }, kicker) : null,
          h1,
          ...bodyNodes,
        ]),
        bottomNode,
      ]),
    ]);
  }

  // 5. SOCIAL THREAD (Full-canvas #070D17 edge-to-edge)
  const copyWrap = el("div", { className: "uh-social-copy" });
  const hasVisualCard =
    (comparisonItems && comparisonItems.length > 0) ||
    primaries.length > 0 ||
    Boolean(newsClipping || socialQuote);
  const h1 = el("h1", { className: `uh-social-headline ${!hasVisualCard ? "is-xl" : ""}` });
  appendRichText(h1, headline, { strongColor: "#B6F23C" });
  copyWrap.appendChild(h1);

  for (const line of cleanBody) {
    const p = el("p", { className: "uh-social-line" });
    appendRichText(p, line, { strongColor: "#B6F23C" });
    copyWrap.appendChild(p);
  }

  let mediaSlot = null;
  if (comparisonItems && comparisonItems.length > 0) {
    mediaSlot = buildThreadChartCard(comparisonItems, heroLabel || kicker, sourceNote);
  } else if (primaries.length > 0) {
    mediaSlot = el("div", { className: "uh-social-media" }, [
      buildPhotoGrid(primaries),
      overlays.length > 0 ? buildOverlayChip(overlays[0], "top: 1.8cqw; right: 1.8cqw;") : null,
    ]);
  } else if (newsClipping || socialQuote) {
    mediaSlot = el("div", { className: "uh-social-quote-card" }, [
      el("span", { className: "uh-kicker-lime" }, newsClipping ? newsClipping.outlet : socialQuote.author_name),
      el("p", { className: "uh-social-line" }, `“${newsClipping ? newsClipping.headline : socialQuote.translated_text || socialQuote.original_text}”`),
    ]);
  } else {
    const takeaway = el("p", { className: "uh-social-insight-text" });
    appendRichText(takeaway, heroLabel || cleanBody[0] || headline, {
      strongColor: "#B6F23C",
      highlightBg: "#B6F23C",
      highlightColor: "#070D17",
    });
    mediaSlot = el("div", { className: "uh-social-insight-card" }, [
      el("span", { className: "uh-kicker-lime" }, kicker || "LEITURA ESTRUTURAL"),
      el("div", { className: "uh-social-insight-center" }, [
        heroNumber ? el("span", { className: "uh-social-insight-num" }, heroNumber) : null,
        takeaway,
      ]),
      el("span", { className: "uh-chart-source" }, cleanSourceNote || "Análise factual • Dados públicos"),
    ]);
  }

  return el("div", { className: "uh-canvas uh-social" }, [
    buildBrandProfileLockup({ darkSurface: true, size: "lg" }),
    copyWrap,
    mediaSlot,
    mode === "carousel_cover" && cleanHint
      ? el("div", { className: "uh-social-footer" }, [
          el("span", { className: "uh-swipe-cue" }, `${cleanHint} →`),
        ])
      : null,
  ]);
}
