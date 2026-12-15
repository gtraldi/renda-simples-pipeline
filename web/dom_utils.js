export const UNIFIED_STYLE_ALIASES = {
  editorial_fullbleed: "editorial_fullbleed",
  editorial_grifado: "editorial_grifado",
  editorial_split: "editorial_split",
  editorial_split_dark: "editorial_split_dark",
  social_thread: "social_thread",
  radar_breaking: "editorial_fullbleed",
  editorial_journal: "editorial_fullbleed",
  dark_cover_bold: "editorial_fullbleed",
  finclass_highlight: "editorial_grifado",
  editorial_clean: "editorial_split",
  split_compare: "editorial_split",
  radar_data: "editorial_split",
  radar_split: "editorial_split",
  radar_carbon: "editorial_split_dark",
  thread_minimal: "social_thread",
  radar_thread: "social_thread",
};

export function normalizeVisualStyleId(styleId) {
  const key = String(styleId || "").trim();
  if (!key || key === "auto") return "editorial_fullbleed";
  return UNIFIED_STYLE_ALIASES[key] || "editorial_fullbleed";
}

export function isDarkVisualStyle(styleId) {
  return normalizeVisualStyleId(styleId) !== "editorial_split";
}

export const LEGACY_LAYOUT_ALIASES = {
  hero_backdrop_with_badge: "hero_backdrop",
  split_portraits_with_badge: "split_columns",
  rounded_landscape_card: "framed_card",
  photo_and_chart_split: "split_wide",
  evidence_single: "media_single",
  evidence_pair: "media_pair",
  split_photo_and_quote: "split_card_text",
  portrait_quote_card: "quote_card",
  photo_below_text: "editorial_below",
};

export const $ = (id) => document.getElementById(id);

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === "className") {
      node.className = v;
    } else if (k === "dataset") {
      Object.assign(node.dataset, v);
    } else if (k.startsWith("on") && typeof v === "function") {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (typeof v === "boolean") {
      if (v) node.setAttribute(k, "");
    } else {
      node.setAttribute(k, String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

export function countWords(text) {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function formatBrl(value) {
  const num = Number(value || 0);
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatPct(value) {
  return `${Number(value || 0).toFixed(2).replace(".", ",")}%`;
}

const TRAILING_CONNECTORS_PT = new Set([
  "e", "ou", "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas",
  "com", "para", "por", "a", "o", "as", "os", "ao", "aos", "à", "às", "vs", "vs.",
]);

export function trimWords(text, maxWords, suffix = ".") {
  const words = (text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return (text || "").trim();
  const sliced = words.slice(0, maxWords);
  while (sliced.length > 2 && TRAILING_CONNECTORS_PT.has(sliced[sliced.length - 1].replace(/[,.;:]+$/, "").toLowerCase())) {
    sliced.pop();
  }
  const core = sliced.join(" ").replace(/[,.;:]+$/, "");
  return suffix ? `${core}${suffix}` : core;
}

export function clampNum(val, min, max, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function normalizeMediaLayoutId(layout) {
  const key = String(layout || "auto").trim();
  return LEGACY_LAYOUT_ALIASES[key] || key;
}

export function appendRichText(
  parent,
  text,
  { strongColor = null, highlightBg = null, highlightColor = null, highlightClassName = "ls-mark-hi" } = {},
) {
  const tokens = String(text || "").split(/(==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  for (let i = 0; i < tokens.length; i++) {
    const part = tokens[i];
    if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
      const nextPart = tokens[i + 1] || "";
      const tightRight = /^[.,:;!?)]/.test(nextPart);
      const styles = [];
      if (tightRight) styles.push("padding-inline-end: 0.14em;");
      if (highlightBg) styles.push(`background-color: ${highlightBg};`);
      if (highlightColor) styles.push(`color: ${highlightColor};`);
      parent.appendChild(
        el(
          "span",
          {
            className: highlightClassName,
            style: styles.length ? styles.join(" ") : null,
          },
          part.slice(2, -2),
        ),
      );
    } else if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const attrs = strongColor ? { style: `font-weight: 800; color: ${strongColor};` } : { style: "font-weight: 800;" };
      parent.appendChild(el("strong", attrs, part.slice(2, -2)));
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      parent.appendChild(el("em", { style: "font-style: italic; font-weight: 600; padding-right: 0.06em;" }, part.slice(1, -1)));
    } else if (part) {
      parent.appendChild(document.createTextNode(part));
    }
  }
}

export function wrapInputSelection(inputEl, prefix, suffix, onAfter) {
  const start = inputEl.selectionStart ?? inputEl.value.length;
  const end = inputEl.selectionEnd ?? inputEl.value.length;
  const val = inputEl.value || "";
  const selected = val.slice(start, end) || "destaque";
  inputEl.value = val.slice(0, start) + prefix + selected + suffix + val.slice(end);
  inputEl.focus();
  inputEl.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
  onAfter(inputEl.value);
}

export function buildRichFormatBar(inputEl, onAfter) {
  return el("div", { className: "rich-format-bar" }, [
    el("button", { type: "button", className: "rich-fmt-btn", onClick: () => wrapInputSelection(inputEl, "**", "**", onAfter) }, "**Negrito**"),
    el("button", { type: "button", className: "rich-fmt-btn", onClick: () => wrapInputSelection(inputEl, "==", "==", onAfter) }, "==Lima=="),
    el("button", { type: "button", className: "rich-fmt-btn", onClick: () => wrapInputSelection(inputEl, "*", "*", onAfter) }, "*Itálico*"),
  ]);
}
