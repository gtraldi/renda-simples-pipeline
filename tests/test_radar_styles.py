from __future__ import annotations

from pathlib import Path

import pytest
from pydantic import ValidationError

from src.brand.playbook_store import build_writer_system_prompt, load_carousel_models
from src.script.schemas import RadarPost
from src.script.writers import generate_deliverable_draft
from src.script.deepseek_client import DeepSeekClient


PROJECT_ROOT = Path(__file__).resolve().parents[1]


def test_radar_styles_catalog_and_schema_support_all_five_unified_styles() -> None:
    models = load_carousel_models()
    radar_styles = models.get("radar_styles") or []
    carousel_styles = models.get("carousel_styles") or []
    ids = [s["id"] for s in radar_styles]
    assert ids == [
        "editorial_fullbleed",
        "editorial_grifado",
        "editorial_split",
        "editorial_split_dark",
        "social_thread",
    ]
    assert [s["id"] for s in carousel_styles] == ids

    for st in radar_styles:
        note = st.get("reference_note", "")
        assert "`" not in note
        assert "->" not in note
        assert "==" not in note
        assert "**" not in note

    for style_id in ids:
        post = RadarPost(
            visual_style=style_id,
            signature_position="top_right",
            headline=f"Manchete ==destaque== em {style_id}",
            hero_number=None,
            hero_label=None,
            summary_lines=[],
            prop_id="prop_magnifier",
            instagram_caption="Leitura direta de mercado.",
        )
        assert post.visual_style == style_id
        assert post.signature_position == "top_right"
        assert post.prop_id is None
        assert post.hero_number is None
        assert post.summary_lines == []

    for legacy_in, expected in [
        ("radar_breaking", "editorial_fullbleed"),
        ("editorial_journal", "editorial_fullbleed"),
        ("dark_cover_bold", "editorial_fullbleed"),
        ("finclass_highlight", "editorial_grifado"),
        ("editorial_clean", "editorial_split"),
        ("split_compare", "editorial_split"),
        ("radar_data", "editorial_split"),
        ("radar_split", "editorial_split"),
        ("radar_carbon", "editorial_split_dark"),
        ("thread_minimal", "social_thread"),
        ("radar_thread", "social_thread"),
    ]:
        coerced = RadarPost(
            visual_style=legacy_in,
            headline="Teste legado",
            summary_lines=[],
            instagram_caption="Legenda educativa.",
        )
        assert coerced.visual_style == expected


def test_radar_summary_allows_45_words_ignoring_rich_markers_and_rejects_over() -> None:
    words_45 = " ".join(["**palavra**" if i % 5 == 0 else "termo" for i in range(45)])
    ok = RadarPost(
        headline="Teste limite",
        summary_lines=[words_45],
        instagram_caption="Legenda educativa.",
    )
    assert len(ok.summary_lines) == 1

    words_46 = " ".join(["termo"] * 46)
    with pytest.raises(ValidationError):
        RadarPost(
            headline="Teste excesso",
            summary_lines=[words_46],
            instagram_caption="Legenda educativa.",
        )


def test_radar_legacy_payload_backward_compatibility() -> None:
    legacy = {
        "kicker": "RADAR ECONÔMICO",
        "headline": "Selic mantida em 14,75%",
        "hero_number": "14,75%",
        "hero_label": "Taxa básica",
        "summary_lines": ["Juro segue elevado."],
        "prop_id": "prop_vault",
        "instagram_caption": "Resumo oficial.",
    }
    parsed = RadarPost.model_validate(legacy)
    assert parsed.visual_style == "editorial_fullbleed"
    assert parsed.signature_position == "auto"
    assert parsed.media_layout == "auto"
    assert parsed.prop_id is None


def test_radar_prompt_and_mock_respect_preferences() -> None:
    prompt = build_writer_system_prompt(
        "radar",
        preferred_visual_style="editorial_grifado",
        preferred_caption_style="analitico_mercado",
    )
    assert "editorial_fullbleed" in prompt
    assert "editorial_grifado" in prompt
    assert "editorial_split_dark" in prompt
    assert 'visual_style: "editorial_grifado"' in prompt
    assert 'caption_style: "analitico_mercado"' in prompt
    assert "valid_prop_ids" not in prompt

    brief = {
        "id": 999,
        "topic": "Nvidia amplia receita com data centers",
        "selected_angle": 1,
        "proposal": {
            "core_thesis": "Demanda corporativa por infraestrutura de IA sustenta margens.",
            "implicit_technical_concepts": ["Margem operacional", "Capex de nuvem"],
            "angles": [
                {"index": 1, "title": "Infraestrutura de IA", "hook": "Receita acelera", "thesis_focus": "Demanda de nuvem sustenta margens."},
            ],
        },
        "available_media_assets": [
            {"url": "/media/jensen.jpg", "label": "Jensen Huang", "media_type": "portrait"},
        ],
    }
    draft = generate_deliverable_draft(
        brief=brief,
        fmt="radar",
        deepseek=DeepSeekClient(),
        mock_llm=True,
        visual_style="editorial_split_dark",
        caption_style="didatico_direto",
    )
    assert isinstance(draft, RadarPost)
    assert draft.visual_style == "editorial_split_dark"
    assert draft.caption_style == "didatico_direto"
    assert draft.prop_id is None


def test_no_0b1322_box_in_radar_or_ui() -> None:
    targets = [
        PROJECT_ROOT / "remotion/src/compositions/RadarPostComposition.tsx",
        PROJECT_ROOT / "remotion/src/components/DynamicVisuals.tsx",
        PROJECT_ROOT / "web/styles.css",
        *sorted((PROJECT_ROOT / "web").glob("*.js")),
    ]
    for path in targets:
        text = path.read_text(encoding="utf-8").lower()
        assert "#0b1322" not in text


def test_app_js_has_no_stale_radar_helper_names() -> None:
    all_js = "\n".join(p.read_text(encoding="utf-8") for p in sorted((PROJECT_ROOT / "web").glob("*.js")))
    for bad in ("getPreviewTopicContext", "buildLiveFooter(", "buildLiveThreadHeader(", "ls-main", "ls-callout", "is-serif", "useSerifItalic", "bindHoverZoom"):
        assert bad not in all_js
    assert 'className: "live-slide-viewport"' in all_js
    for cls in ("uh-fullbleed", "uh-grifado-span", "uh-split", "uh-split-dark", "uh-social", "tab-pill-close"):
        assert cls in all_js

    radar_comp = (PROJECT_ROOT / "remotion/src/compositions/RadarPostComposition.tsx").read_text(encoding="utf-8")
    unified_hero = (PROJECT_ROOT / "remotion/src/components/UnifiedHeroLayouts.tsx").read_text(encoding="utf-8")
    carousel_comp = (PROJECT_ROOT / "remotion/src/compositions/CarouselSlideComposition.tsx").read_text(encoding="utf-8")
    dyn_comp = (PROJECT_ROOT / "remotion/src/components/DynamicVisuals.tsx").read_text(encoding="utf-8")
    brand_shell = (PROJECT_ROOT / "remotion/src/components/BrandShell.tsx").read_text(encoding="utf-8")
    hero_preview = (PROJECT_ROOT / "web/hero_preview.js").read_text(encoding="utf-8")
    assert "FONT_MONO" not in radar_comp
    assert "FONT_MONO" not in unified_hero
    assert "FONT_SERIF" not in carousel_comp
    assert "useSerifItalic" not in carousel_comp
    assert "useSerifItalic" not in dyn_comp
    assert "02-r-simbolo-dark-theme-transparente.png" in brand_shell
    assert "02-r-simbolo-dark-theme-transparente.png" in hero_preview
    assert "showHandle" not in unified_hero
    assert "showHandle: true" not in hero_preview


def test_short_topic_generates_rich_headlines_and_copy() -> None:
    brief = {
        "id": 998,
        "topic": "Nvidia",
        "selected_angle": 1,
        "proposal": {
            "core_thesis": "Demanda por infraestrutura de inteligência artificial sustenta receitas e margens de longo prazo.",
            "implicit_technical_concepts": ["Geração de caixa e margem", "Capex de data centers"],
            "angles": [
                {
                    "index": 1,
                    "title": "Receita de data centers",
                    "hook": "Entenda como contratos de longo prazo definem o valor além da volatilidade diária",
                    "thesis_focus": "Demanda corporativa de IA sustenta expansão de receita e geração de caixa.",
                },
            ],
        },
        "available_media_assets": [
            {"url": "/media/jensen.jpg", "label": "Jensen Huang", "media_type": "portrait"},
        ],
    }

    radar_draft = generate_deliverable_draft(
        brief=brief,
        fmt="radar",
        deepseek=DeepSeekClient(),
        mock_llm=True,
        visual_style="editorial_split_dark",
    )
    assert len(radar_draft.headline.replace("==", "").split()) >= 9
    assert len(radar_draft.summary_lines) >= 1 and any(line.strip() for line in radar_draft.summary_lines)

    car_draft = generate_deliverable_draft(
        brief=brief,
        fmt="carrossel",
        deepseek=DeepSeekClient(),
        mock_llm=True,
        visual_style="editorial_split_dark",
    )
    cover = car_draft.slides[0]
    assert len(cover.headline.replace("==", "").split()) >= 9
    assert len(cover.body_text.strip()) >= 20


def test_delete_deliverable_endpoint_preserves_brief_and_siblings(tmp_path: Path, monkeypatch: Any) -> None:
    from fastapi.testclient import TestClient
    from src.data.bcb_client import BcbRates
    from src.web.api import create_app

    monkeypatch.setattr(
        "src.web.api.fetch_live_rates",
        lambda: BcbRates(
            selic_meta=13.75,
            cdi_annual=13.65,
            ipca_month=0.38,
            ipca_12m=4.63,
            poupanca_month=0.67,
            poupanca_annual_equiv=8.34,
            real_rate_cdi=8.62,
            fetched_at="2026-12-14T12:00:00Z",
            reference_dates={"selic": "14/12/2026"},
        ),
    )

    app = create_app(db_path=tmp_path / "delete_test.db")
    client = TestClient(app)

    brief_res = client.post("/api/briefs", json={"topic": "Impacto da Selic no CDI", "use_deepseek": False})
    assert brief_res.status_code == 200
    bid = brief_res.json()["brief"]["id"]
    assert client.post(f"/api/briefs/{bid}/approve", json={"angle": 1}).status_code == 200

    d1 = client.post("/api/deliverables", json={"brief_id": bid, "format": "radar", "use_deepseek": False}).json()["deliverable"]["id"]
    d2 = client.post("/api/deliverables", json={"brief_id": bid, "format": "carrossel", "use_deepseek": False}).json()["deliverable"]["id"]

    del_res = client.delete(f"/api/deliverables/{d1}")
    assert del_res.status_code == 200
    assert del_res.json() == {"ok": True}

    assert client.get(f"/api/deliverables/{d1}").status_code == 404
    assert client.delete(f"/api/deliverables/{d1}").status_code == 404

    brief_after = client.get(f"/api/briefs/{bid}").json()
    remaining_ids = [d["id"] for d in brief_after["deliverables"]]
    assert remaining_ids == [d2]


def test_radar_ui_module_renders_editor_and_style_grid_without_runtime_errors() -> None:
    import subprocess

    script = r"""
import { pathToFileURL } from "node:url";

function makeNode(tag, id = "") {
  const node = {
    tagName: String(tag).toUpperCase(),
    id,
    children: [],
    style: {},
    dataset: {},
    className: "",
    textContent: "",
    value: "",
    type: "",
    rows: 0,
    placeholder: "",
    title: "",
    hidden: false,
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    addEventListener() {},
    querySelector() {
      return null;
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren(...nodes) {
      this.children = [...nodes];
    },
  };
  return node;
}

const editorContainer = makeNode("div", "editor-container");
const gridContainer = makeNode("div", "radar-style-grid");

globalThis.CSS = { escape: (s) => String(s) };
globalThis.document = {
  createElement(tag) {
    return makeNode(tag);
  },
  createTextNode(text) {
    return { nodeType: 3, textContent: String(text) };
  },
  getElementById(id) {
    return id === "editor-container" ? editorContainer : makeNode("div", id);
  },
};

const modUrl = pathToFileURL(process.cwd() + "/web/radar_ui.js").href;
const heroUrl = pathToFileURL(process.cwd() + "/web/hero_preview.js").href;
const domUrl = pathToFileURL(process.cwd() + "/web/dom_utils.js").href;
const { buildRadarSamplePayload, renderRadarStyleGrid, renderRadarEditor } = await import(modUrl);
const { renderUnifiedHeroLive } = await import(heroUrl);
const { normalizeVisualStyleId } = await import(domUrl);

if (normalizeVisualStyleId("radar_breaking") !== "editorial_fullbleed") throw new Error("alias radar_breaking failed");
if (normalizeVisualStyleId("finclass_highlight") !== "editorial_grifado") throw new Error("alias finclass_highlight failed");
if (normalizeVisualStyleId("editorial_clean") !== "editorial_split") throw new Error("alias editorial_clean failed");
if (normalizeVisualStyleId("radar_carbon") !== "editorial_split_dark") throw new Error("alias radar_carbon failed");
if (normalizeVisualStyleId("thread_minimal") !== "social_thread") throw new Error("alias thread_minimal failed");

function collectNodeText(root) {
  if (!root) return "";
  if (typeof root === "string") return root;
  let out = String(root.textContent || "");
  if (Array.isArray(root.children)) {
    for (const c of root.children) out += " " + collectNodeText(c);
  }
  return out;
}

const unifiedStyles = [
  "editorial_fullbleed",
  "editorial_grifado",
  "editorial_split",
  "editorial_split_dark",
  "social_thread",
];
for (const st of unifiedStyles) {
  for (const mode of ["radar", "carousel_cover"]) {
    const node = renderUnifiedHeroLive({
      mode,
      visualStyle: st,
      signaturePosition: "auto",
      kicker: "MERCADOS",
      headline: "Selic em ==14,75%== muda a conta",
      bodyLines: [],
      sourceNote: "Fonte: @rendasimplesbrasil",
      mediaImages: [{ url: "/media/demo.jpg", media_type: "photo" }],
      swipeHint: "Entenda",
    });
    if (!node || !node.className.includes("uh-canvas")) {
      throw new Error(`renderUnifiedHeroLive failed for ${st} (${mode})`);
    }
    const hasHandle = collectNodeText(node).includes("@rendasimplesbrasil");
    if (st === "social_thread" && !hasHandle) {
      throw new Error(`Expected @rendasimplesbrasil on social_thread (${mode})`);
    }
    if (st !== "social_thread" && hasHandle) {
      throw new Error(`Unexpected @rendasimplesbrasil on ${st} (${mode})`);
    }
  }
}

function hasClass(root, cls) {
  if (!root || typeof root !== "object") return false;
  if (String(root.className || "").split(/\s+/).includes(cls)) return true;
  return Array.isArray(root.children) && root.children.some((c) => hasClass(c, cls));
}

const shortCtx = {
  hasBrief: true,
  topic: "Nvidia",
  subject: "Nvidia",
  themeLabel: "Empresas",
  concepts: ["Geração de caixa", "Governança corporativa"],
  coreThesis: "Infraestrutura de IA e consistência operacional explicam o valor além das oscilações diárias.",
  selectedAngle: { title: "Receita em data centers", hook: "Contratos estruturais sustentam margem e previsibilidade ao longo do ciclo." },
  briefAssets: [],
};
for (const st of unifiedStyles) {
  const sample = buildRadarSamplePayload({ id: st }, shortCtx);
  const wordCount = sample.headline.replace(/(==|\*\*|\*)/g, "").trim().split(/\s+/).length;
  if (wordCount < 9) {
    throw new Error(`Sparse sample headline for ${st}: ${sample.headline} (${wordCount} words)`);
  }
  if (!Array.isArray(sample.summary_lines) || sample.summary_lines.length === 0) {
    throw new Error(`Expected non-empty summary_lines for ${st}`);
  }
}

const socialNoMedia = renderUnifiedHeroLive({
  mode: "radar",
  visualStyle: "social_thread",
  kicker: "MERCADOS",
  headline: "Geração de caixa ==supera oscilação== de manchete no longo prazo",
  bodyLines: ["Consistência operacional define retorno sustentável ao investidor paciente."],
});
if (!hasClass(socialNoMedia, "uh-social-insight-card")) {
  throw new Error("Expected social_thread without media/chart to render uh-social-insight-card");
}

const deps = {
  state: {
    carouselModels: {
      radar_styles: [
        { id: "editorial_fullbleed", name: "Foto Cheia Limpa", subtitle: "Limpa" },
        { id: "editorial_grifado", name: "Foto Cheia Grifada", subtitle: "Grifada" },
        { id: "editorial_split", name: "Foto 65% + Bloco Editorial", subtitle: "Split" },
        { id: "editorial_split_dark", name: "Foto 60% + Bloco Carbono", subtitle: "Dark" },
        { id: "social_thread", name: "Post Social / Thread", subtitle: "Thread" },
      ],
      caption_styles: [],
    },
    mediaAssets: [],
  },
  getDynamicTopicContext: () => ({
    topic: "Selic em 13,75% a.a.",
    subject: "Selic",
    themeLabel: "Juros",
    headline: "Selic mantida em 13,75% ao ano",
    coreThesis: "Impacto direto na renda fixa.",
    footerTag: "RADAR • EDUCAÇÃO",
  }),
  openLightbox() {},
  buildDynamicMediaPanel: () => makeNode("div", "media-panel"),
  buildLiveCaptionEditorCard: () => makeNode("div", "caption-card"),
};

renderRadarStyleGrid(gridContainer, "editorial_fullbleed", () => {}, true, deps);
if (!gridContainer.children.length) {
  throw new Error("renderRadarStyleGrid produced no children");
}

const payload = {
  visual_style: "editorial_grifado",
  signature_position: "below_text",
  headline: "Mobilizacao global ==em foco==",
  summary_lines: [],
  source_label: "G1 Economia",
  footer_tag: "RADAR • EDUCAÇÃO",
  instagram_caption: "Legenda",
};

renderRadarEditor(payload, deps);
if (!editorContainer.children.length) {
  throw new Error("renderRadarEditor produced no children");
}
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=Path(__file__).resolve().parent.parent,
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, f"Node ESM smoke test failed:\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}"
