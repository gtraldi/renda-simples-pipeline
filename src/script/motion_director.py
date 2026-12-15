from __future__ import annotations

import json
from typing import Any, Optional

from pydantic import BaseModel, Field

from src.render.motion_qa import sanitize_and_layout_motion_canvas
from src.script.schemas import MotionCanvasSpec


class SceneMotionPatch(BaseModel):
    index: int
    use_generative: bool = True
    motion_canvas: Optional[MotionCanvasSpec] = None


class MotionDirectionBatch(BaseModel):
    scenes: list[SceneMotionPatch] = Field(default_factory=list)


_DIRECTOR_SYSTEM_PROMPT = """Você é o Diretor de Arte de Motion Graphics do perfil editorial financeiro @rendasimplesbrasil.
Sua missão é dar LIBERDADE GENERATIVA de metáforas visuais, diagramas vetoriais, balanças, funis, velocímetros e fotos conectadas por setas SVG — SEMPRE respeitando o DNA Abstrato da Marca:

DNA ABSTRATO TRAVADO (OBRIGATÓRIO):
1. REGRA CROMÁTICA 80 / 15 / 5 (somente papéis semânticos — nunca invente cores):
   - `neutral`: estrutura base (Carbono #070D17 / Papel #F6F5F1 / Cartão #0E1726).
   - `lime_focus`: Verde-Lima #B6F23C reservado EXCLUSIVAMENTE para o máximo de 1 ou 2 elementos que representam o clímax/foco ativo da frase.
   - `danger_rose`: usado apenas para perdas, descontos, impostos ou risco negativo.
   - `paper_contrast`: destaque de contraste claro/escuro.
2. ESTÉTICA EDITORIAL FINANCEIRA ARQUITETÔNICA (Bloomberg / Finclass / Vox):
   - Composições limpas, geométricas, de alto impacto e legibilidade imediata em 9:16.
   - Use de 2 a 4 nós por cena (`nodes`, máximo 5) bem espaçados nas coordenadas normalizadas `x: 20..80`, `y: 18..82`, `w: 28..74` para ZERO sobreposição.
3. VARIEDADE OBRIGATÓRIA DE REPRESENTAÇÕES VISUAIS (`scene_layout` — NUNCA repita o mesmo layout nem `connected_canvas` em cenas seguidas!):
   - Escolha `scene_layout` conforme o conceito da cena:
     * `radial_gauge`: Anel SVG circular gigante animado (`gauge_pct: 0..100`) com métrica central + 1 ou 2 cards laterais (ideal para percentuais, participação, risco, adesão).
     * `balance_scale`: Balança mecânica vetorial completa com pivô, haste inclinável e 2 pratos suspensos por cabos (ideal para dilemas, prós vs contras, risco vs retorno).
     * `concentric_ripple`: Núcleo central pulsante com ondas de choque concêntricas + 2 a 3 satélites nos cantos (ideal para efeito dominó, reação em cadeia, impacto no mercado).
     * `vertical_pillars`: 2 a 4 colunas verticais crescendo da linha de base com valores vivos no topo (ideal para evolução, ranking, comparação de múltiplos fatores).
     * `funnel_flow`: Funil vetorial central com até 3 etapas empilhadas e setas curtas para baixo (ideal para filtros, impostos, processo passo a passo).
     * `connected_canvas`: Mapa conectado por setas SVG — use NO MÁXIMO 1 vez a cada 2 cenas e principalmente quando houver `kind='photo'` (`media_index: 0`) conectado a dados!
4. SINCRONIA, CLAREZA COGNITIVA E HONESTIDADE MATEMÁTICA (100% AGNÓSTICO DE TEMA):
   - O primeiro nó (`nodes[0]`) DEVE ter `trigger_word: null` para entrar instantaneamente no frame 0 da cena.
   - NUNCA coloque `trigger_word` nas 2 últimas palavras de `spoken_text`.
   - NUNCA invente percentuais (`85%`, `100%`) que não estejam presentes no tema/fala; se não houver percentual factual, NÃO use `radial_gauge` — prefira `balance_scale`, `concentric_ripple`, `funnel_flow` ou `connected_canvas`.
   - Em `vertical_pillars`, todas as colunas devem usar a MESMA unidade/grandeza (nunca misture número adimensional, moeda e texto no mesmo gráfico).
   - Use substantivos literais e diretos do tema falado (máx. 4–6 palavras por nó) para complementar a fala sem competir com a legenda.
   - Use `backdrop_shapes` (`radar_rings`, `funnel`, `split_zone`, `grid_cross` ou `custom_svg_path`), `nodes.kind` (`photo`, `gauge`, `balance`, `metric`, `glyph`, `card`, `pill`) e `connectors` com `trigger_word` exata da fala.

Retorne APENAS JSON compatível com MotionDirectionBatch para as cenas selecionadas."""


_PRESERVE_COMPONENTS = {"MultiImageGrid", "GuidedEvidenceTour", "ProgressiveLineChart", "KineticBeat"}


def direct_generative_reels_scenes(
    payload: dict[str, Any],
    brief: dict[str, Any],
    llm_client: Any,
    allow_ai: bool = True,
) -> dict[str, Any]:
    """
    2nd-Pass Generative Motion Art Director (Gemini 3.8 Flash in Orchestra).
    Designs bespoke, brand-tokenized MotionCanvasSpec scenes for conceptual & single-photo chapters,
    with safe graceful fallback if the client is a stub/offline or fails.
    """
    if not allow_ai or llm_client is None or not hasattr(llm_client, "chat_json"):
        return payload

    scenes = payload.get("scenes") or []
    if not scenes:
        return payload

    direction_mode = str(payload.get("direction_mode") or "explainer_editorial").strip().lower()
    if direction_mode == "kinetic_punch":
        return payload

    candidates: list[dict[str, Any]] = []
    for idx, sc in enumerate(scenes):
        if not isinstance(sc, dict):
            continue
        imgs = [m for m in (sc.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
        comp = str(sc.get("visual_component") or "")
        # Never overwrite 2..4 portrait triptychs, full-readability print tours, or line charts
        if len(imgs) >= 2 or comp in _PRESERVE_COMPONENTS:
            continue
        # In motion_graphics, direct up to 65% of scenes; in explainer_editorial, up to 50% (including 1-photo connected scenes)
        max_targets = max(2, round(len(scenes) * (0.65 if direction_mode == "motion_graphics" else 0.50)))
        if len(candidates) >= max_targets:
            break
        # Keep variety: skip every other scene in hybrid mode if already rich SVG component
        if direction_mode != "motion_graphics" and comp in ("MechanismFlow", "TimelineCounter") and idx % 2 == 1:
            continue
        candidates.append(
            {
                "index": sc.get("index", idx + 1),
                "tag": sc.get("tag"),
                "headline": sc.get("headline"),
                "highlight_value": sc.get("highlight_value"),
                "sub_label": sc.get("sub_label"),
                "has_single_photo": len(imgs) == 1,
                "photo_caption": imgs[0].get("caption") if imgs else None,
                "spoken_text": " ".join(
                    str(seg.get("display_text") or "")
                    for seg in (sc.get("spoken_segments") or [])
                    if isinstance(seg, dict)
                ),
            }
        )

    if not candidates:
        return payload

    user_msg = json.dumps(
        {
            "topic": brief.get("topic") or payload.get("topic"),
            "direction_mode": direction_mode,
            "visual_style": payload.get("visual_style"),
            "target_scenes": candidates,
            "instruction": (
                "Crie composições `motion_canvas` únicas e variadas para cada cena em `target_scenes`. "
                "OBRIGATÓRIO: alterne `scene_layout` entre `radial_gauge`, `balance_scale`, `concentric_ripple`, "
                "`vertical_pillars`, `funnel_flow` e `connected_canvas` — NUNCA repita o mesmo `scene_layout` em cenas seguidas! "
                "Deixe `nodes[0].trigger_word = null` (entrada imediata) e não use as 2 últimas palavras da fala como `trigger_word`. "
                "Quando `has_single_photo` for true, inclua um nó `kind='photo', media_index=0` conectado a medidores/cards SVG."
            ),
        },
        ensure_ascii=False,
        indent=2,
    )

    try:
        batch = llm_client.chat_json(
            system_prompt=_DIRECTOR_SYSTEM_PROMPT,
            user_prompt=user_msg,
            schema_model=MotionDirectionBatch,
            temperature=0.55,
            operation="direct_reels_motion",
            brief_id=brief.get("id"),
        )
        if not isinstance(batch, MotionDirectionBatch):
            return payload
    except Exception:  # noqa: BLE001
        return payload

    patches_by_idx = {
        p.index: p.motion_canvas.model_dump()
        for p in batch.scenes
        if p.use_generative and p.motion_canvas and len(p.motion_canvas.nodes) >= 2
    }
    if not patches_by_idx:
        return payload

    for sc in scenes:
        if not isinstance(sc, dict):
            continue
        sc_idx = sc.get("index")
        if sc_idx in patches_by_idx:
            sc["visual_component"] = "GenerativeMotion"
            sc["motion_canvas"] = sanitize_and_layout_motion_canvas(patches_by_idx[sc_idx], sc)

    return payload
