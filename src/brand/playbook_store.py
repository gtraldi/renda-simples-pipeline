from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Literal

from src.script.schemas import discover_bgm_tracks, normalize_reel_preset


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CONFIG_DIR = PROJECT_ROOT / "config"
PLAYBOOK_PATH = CONFIG_DIR / "editorial_playbook.md"
VISUAL_SYSTEM_PATH = CONFIG_DIR / "visual_system.json"
CAROUSEL_MODELS_PATH = CONFIG_DIR / "carousel_models.json"
BRAND_PATH = CONFIG_DIR / "brand.json"
PROPS_CATALOG_PATH = PROJECT_ROOT / "assets" / "props" / "catalog.json"

WriterFormat = Literal["carrossel", "radar", "reels"]


def load_playbook_text() -> str:
    """Reads the live editorial playbook Markdown from config/editorial_playbook.md."""
    if not PLAYBOOK_PATH.exists():
        return ""
    return PLAYBOOK_PATH.read_text(encoding="utf-8").strip()


def _extract_playbook_sections(raw_md: str) -> dict[str, str]:
    """Splits Markdown by `## [section]` markers so prompts stay focused per format."""
    sections: dict[str, list[str]] = {}
    current_key = "preamble"
    sections[current_key] = []

    for line in raw_md.splitlines():
        m = re.match(r"^##\s+\[([a-z0-9_]+)\]\s*$", line.strip(), re.IGNORECASE)
        if m:
            current_key = m.group(1).lower()
            sections.setdefault(current_key, [])
            continue
        sections[current_key].append(line)

    return {k: "\n".join(v).strip() for k, v in sections.items() if "\n".join(v).strip()}


def load_visual_system() -> dict[str, Any]:
    if not VISUAL_SYSTEM_PATH.exists():
        return {}
    return json.loads(VISUAL_SYSTEM_PATH.read_text(encoding="utf-8"))


def load_carousel_models() -> dict[str, Any]:
    if not CAROUSEL_MODELS_PATH.exists():
        return {"carousel_styles": [], "media_layouts": [], "caption_styles": []}
    return json.loads(CAROUSEL_MODELS_PATH.read_text(encoding="utf-8"))


def load_brand_config() -> dict[str, Any]:
    if not BRAND_PATH.exists():
        return {}
    return json.loads(BRAND_PATH.read_text(encoding="utf-8"))


def load_props_catalog() -> list[dict[str, str]]:
    if not PROPS_CATALOG_PATH.exists():
        return []
    data = json.loads(PROPS_CATALOG_PATH.read_text(encoding="utf-8"))
    return [
        {"id": item["id"], "category": item["category"], "description": item["description"]}
        for item in data.get("props", [])
    ]


def build_brief_system_prompt() -> str:
    """Composes the Brief strategist system prompt from live Markdown guidelines + JSON contract."""
    sections = _extract_playbook_sections(load_playbook_text())
    global_block = sections.get("global", "")
    brief_block = sections.get("brief", "")
    brand = load_brand_config().get("brand", {})

    parts = [
        f"Você é o Estrategista-Chefe de Conteúdo do {brand.get('handle', '@rendasimplesbrasil')} ({brand.get('name', 'Renda Simples')}).",
        global_block,
        brief_block,
        (
            "CONTRATO JSON OBRIGATÓRIO (BriefProposal):\n"
            "Retorne APENAS um JSON válido com estas chaves exatas:\n"
            "{\n"
            '  "core_thesis": "string (1 a 2 frases objetivas resumindo o impacto econômico real)",\n'
            '  "implicit_technical_concepts": ["string (2 a 6 conceitos-chave ligados DIRETAMENTE ao tema)"],\n'
            '  "recommended_formats": ["carrossel", "reels", "radar"],\n'
            '  "angles": [\n'
            '    {"index": 1, "title": "string", "hook": "string", "thesis_focus": "string", "recommended_primary_format": "carrossel"},\n'
            '    {"index": 2, "title": "string", "hook": "string", "thesis_focus": "string", "recommended_primary_format": "reels"},\n'
            '    {"index": 3, "title": "string", "hook": "string", "thesis_focus": "string", "recommended_primary_format": "radar"}\n'
            "  ]\n"
            "}"
        ),
    ]
    return "\n\n".join(p for p in parts if p)


def _format_few_shot_block(editorial_refs: list[dict[str, Any]]) -> str:
    if not editorial_refs:
        return ""
    lines = [
        "REFERÊNCIAS EDITORIAIS REAIS DO CANAL (aprenda o ritmo, estrutura e escolha visual — NÃO copie texto literalmente):"
    ]
    for idx, ref in enumerate(editorial_refs, start=1):
        polarity = "EXEMPLO A SEGUIR" if ref.get("is_positive", True) else "ANTIPADRÃO (EVITAR)"
        note = ref.get("editorial_notes") or "Sem nota adicional."
        lines.append(
            f"### Referência {idx} [{polarity}] — {ref.get('title', 'Sem título')} (editoria: {ref.get('theme_category', 'geral')})\n"
            f"Nota editorial: {note}\n"
            f"Payload de exemplo:\n{json.dumps(ref.get('payload'), ensure_ascii=False)}"
        )
    return "\n\n".join(lines)


def build_writer_system_prompt(
    fmt: WriterFormat,
    editorial_refs: list[dict[str, Any]] | None = None,
    preferred_visual_style: str | None = None,
    preferred_caption_style: str | None = None,
    preferred_direction_mode: str | None = None,
) -> str:
    """Composes format-specific writer instructions from live Playbook + Visual System + Few-Shot Refs."""
    sections = _extract_playbook_sections(load_playbook_text())
    visual_sys = load_visual_system()
    carousel_models = load_carousel_models()
    brand = load_brand_config().get("brand", {})

    global_block = sections.get("global", "")
    format_block = sections.get(fmt, "")

    if fmt == "carrossel":
        schema_target = "CarouselDeck"
        primary_styles = [
            s for s in carousel_models.get("carousel_styles", []) if s.get("primary", True)
        ]
        design_catalog = {
            "carousel_archetypes": visual_sys.get("carousel_archetypes", {}),
            "visual_styles": [
                {"id": s["id"], "name": s["name"], "subtitle": s["subtitle"], "default_caption_style": s.get("default_caption_style")}
                for s in primary_styles
            ],
            "media_layouts": [
                {"id": m["id"], "description": m["description"]}
                for m in carousel_models.get("media_layouts", [])
            ],
            "media_fit_modes": [
                {"id": f["id"], "short_hint": f["short_hint"]}
                for f in carousel_models.get("media_fit_modes", [])
            ],
            "caption_styles": [
                {"id": c["id"], "description": c["description"]}
                for c in carousel_models.get("caption_styles", [])
            ],
        }
    elif fmt == "radar":
        schema_target = "RadarPost"
        design_catalog = {
            "radar_styles": [
                {
                    "id": s["id"],
                    "name": s["name"],
                    "subtitle": s["subtitle"],
                    "default_caption_style": s.get("default_caption_style"),
                    "default_media_layout": s.get("default_media_layout"),
                }
                for s in carousel_models.get("radar_styles", [])
            ],
            "media_layouts": [
                {"id": m["id"], "description": m["description"]}
                for m in carousel_models.get("media_layouts", [])
            ],
            "media_fit_modes": [
                {"id": f["id"], "short_hint": f["short_hint"]}
                for f in carousel_models.get("media_fit_modes", [])
            ],
            "caption_styles": [
                {"id": c["id"], "description": c["description"]}
                for c in carousel_models.get("caption_styles", [])
            ],
        }
    else:
        schema_target = "ReelsScript"
        guidelines_path = Path(__file__).resolve().parents[2] / "config" / "reels_director_guidelines.md"
        if guidelines_path.is_file():
            format_block = format_block + "\n\n" + guidelines_path.read_text(encoding="utf-8").strip()
        design_catalog = {
            "reel_presets": ["editorial_news", "motion_explainer"],
            "caption_modes": ["progressive_clean", "highlighted_strip"],
            "transitions": ["contrast_flip", "camera_pan", "push", "whip", "slide", "dissolve"],
            "surface_themes": ["auto", "dark", "paper", "lime"],
            "bgm_tracks": [t["id"] for t in discover_bgm_tracks()],
            "sfx_cues": ["whoosh", "pop", "tick", "none"],
            "reels_acts": {
                "FullBleedEditorial": "Foto sangrada com Ken Burns + manchete curta + stamp/marca-texto na action_word",
                "EvidenceSpotlight": "Print, notícia ou citação com pan & zoom direto para o trecho falado na action_word",
                "MultiImageGrid": "Destaque sincronizado para 2 a 4 pessoas, empresas ou ativos citados na fala",
                "KineticContrast": "Tipografia em tela cheia (Carbono/Papel/Lima) com premissa falsa riscada revelando a tese na action_word",
                "DominoChain": "3 a 4 blocos com substantivos reais do tema que tombam em cascata na action_word",
                "StressFracture": "Pilar/estrutura central sustentando carga do tema com fissura animada na action_word",
                "BreakingDataChart": "Curva ou barras com matemática honesta e mesma unidade; ponto de inflexão na action_word",
                "TerminalRiskPanel": "Painel financeiro tabular-nums com linhas sequenciais (escala qualitativa quando não houver % factual)",
                "ClosingCTA": "Ato obrigatório da última cena: pergunta curta de engajamento + CTA para seguir @rendasimplesbrasil",
            },
        }

    parts = [
        f"Você é o Diretor de Redação e Visual do {brand.get('handle', '@rendasimplesbrasil')} no formato '{fmt}'.",
        global_block,
        format_block,
        "CATÁLOGO DO DESIGN SYSTEM DISPONÍVEL:\n" + json.dumps(design_catalog, ensure_ascii=False, indent=2),
    ]
    if fmt in ("carrossel", "radar", "reels") and (preferred_visual_style or preferred_caption_style or preferred_direction_mode):
        pref_notes = []
        if preferred_visual_style and preferred_visual_style != "auto":
            pref_notes.append(f"Use obrigatoriamente `visual_style: \"{preferred_visual_style}\"` no topo do JSON.")
        if fmt == "reels" and preferred_direction_mode and preferred_direction_mode != "auto":
            resolved_preset = normalize_reel_preset(preferred_direction_mode)
            pref_notes.append(
                f"Use obrigatoriamente `reel_preset: \"{resolved_preset}\"` (e `direction_mode: \"{resolved_preset}\"`) "
                "no topo do JSON, escolhendo atos condizentes com esse preset."
            )
        if fmt != "reels" and preferred_caption_style and preferred_caption_style != "auto":
            pref_notes.append(f"Use obrigatoriamente `caption_style: \"{preferred_caption_style}\"` e redija `instagram_caption` seguindo esse estilo.")
        if pref_notes:
            parts.append("PREFERÊNCIAS ESCOLHIDAS PELO USUÁRIO:\n" + "\n".join(pref_notes))
    if editorial_refs:
        parts.append(_format_few_shot_block(editorial_refs))
    if fmt == "carrossel":
        parts.append(
            f"INSTRUÇÃO FINAL DE GUARDRAIL: Retorne APENAS JSON compatível estritamente com {schema_target}. "
            "Na Capa (`cover_hook`), escreva manchete jornalística concreta de 10 a 18 palavras (proibido título curto/vago de 3–6 palavras) "
            "e preencha `body_text` com 12–22 palavras sempre que a manchete tiver menos de 14 palavras. "
            "Mantenha `prop_id: null` em todas as lâminas do carrossel, nunca use `->` em `swipe_hook`, "
            "não invente barras numéricas para atributos qualitativos e inclua obrigatoriamente o Aviso Legal CVM Res. 20/2021 na legenda."
        )
    elif fmt == "radar":
        parts.append(
            f"INSTRUÇÃO FINAL DE GUARDRAIL: Retorne APENAS JSON compatível estritamente com {schema_target}. "
            "Escreva `headline` concreta de 10 a 18 palavras (proibido título vago de 3–6 palavras) e inclua 1–2 linhas em `summary_lines` "
            "(12–22 palavras) sempre que `headline` tiver menos de 14 palavras para evitar espaços vazios. "
            "Mantenha sempre `prop_id: null`, use `hero_number: null` quando não houver métrica numérica real, "
            "respeite o máximo de 45 palavras em `summary_lines` e inclua obrigatoriamente o Aviso Legal CVM Res. 20/2021 na legenda."
        )
    else:
        parts.append(
            f"INSTRUÇÃO FINAL DE GUARDRAIL: Retorne APENAS JSON compatível estritamente com {schema_target}. "
            "Use `reel_preset` (`\"editorial_news\"` ou `\"motion_explainer\"`) 100% agnóstico de tema. "
            "CADÊNCIA OBRIGATÓRIA PARA TTS: média de 6 a 12 palavras por frase, com contraste retórico curto "
            "(proibido parágrafo expositivo longo estilo artigo lido); duração padrão entre 40s e 65s (máx. 90s). "
            "MICRO-BEATS: nenhuma cena pode passar de 3.5s sem mudança visual; declare `action_word` (nunca nas 2 últimas palavras) "
            "e `sfx_cue` (`whoosh`, `pop`, `tick`, `none`) com `act_type` e `act_payload` do catálogo fechado (zero coordenadas x/y/w). "
            "PROIBIDO repetir o mesmo `act_type` em cenas seguidas. "
            "ÚLTIMA CENA OBRIGATÓRIA: `act_type: \"ClosingCTA\"` em 2 batidas faladas (pergunta curta de engajamento + CTA para seguir @rendasimplesbrasil). "
            "PROIBIDO inventar percentuais (ex.: 85%, 100%) ou misturar unidades incompatíveis; mantenha `prop_id: null` em TODAS as cenas "
            "e inclua o Aviso Legal CVM Res. 20/2021 na legenda."
        )
    return "\n\n".join(p for p in parts if p)
