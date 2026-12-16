from __future__ import annotations

import json
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from src.script.schemas import (
    ACT_LAYOUT_VARIANTS,
    ACT_SPEC_BY_TYPE,
    SfxCue,
    infer_reel_preset_from_scenes,
    normalize_reel_preset,
    sanitize_action_word,
)


DirectedActType = Literal[
    "KineticContrast",
    "DominoChain",
    "StressFracture",
    "BreakingDataChart",
    "TerminalRiskPanel",
]

_MEDIA_ACTS = frozenset(
    {
        "FullBleedEditorial",
        "EvidenceSpotlight",
        "MultiImageGrid",
        "SplitMediaEditorial",
        "MediaShowcase",
        "GuidedEvidenceTour",
    }
)


class SceneActDirection(BaseModel):
    index: int
    act_type: DirectedActType
    action_word: Optional[str] = None
    sfx_cue: SfxCue = "pop"
    surface_theme: Optional[Literal["dark", "paper", "lime"]] = None
    act_payload: dict[str, Any] = Field(default_factory=dict)


class ReelsDirectionBatch(BaseModel):
    scenes: list[SceneActDirection] = Field(default_factory=list)


_DIRECTOR_SYSTEM_PROMPT = """Você é o Diretor de Arte de Motion Editorial do perfil @rendasimplesbrasil.
Sua missão é selecionar atos tipados do catálogo fechado para cenas conceituais (sem mídia anexada), mantendo identidade Carbono (#070D17), Papel (#F6F5F1) e Lima (#B6F23C).

CATÁLOGO DE ATOS PERMITIDOS (nunca use coordenadas x/y/w nem diagramas livres):
- `KineticContrast`: tese em tela cheia com `false_premise` riscada e `true_premise` revelada na `action_word`; `layout_variant`: `strike_reveal` | `split_contrast` | `monumental_stat`.
- `DominoChain`: `blocks` (3 a 4 substantivos reais do tema) que tombam em cascata na `action_word` + `impact_label`; `layout_variant`: `tilting_row` | `vertical_cascade`.
- `StressFracture`: `load_label`, `pillar_label`, `fracture_risk` e `accent_tone` (`danger_rose` ou `lime`); `layout_variant`: `pillar_crack` | `scale_tilt`.
- `BreakingDataChart`: `chart_kind` (`line`|`bars`|`versus`), `layout_variant` (`vertical_bars`|`divergence_curve`|`split_duel`), `unit`, `points` (e opcional `secondary_points`), `inflection_label` — APENAS com números reais do brief/fala.
- `TerminalRiskPanel`: `panel_title`, `rows` (`[{label, status, severity}]` com escala qualitativa quando não houver % factual) e `intensity_label`.

REGRAS OBRIGATÓRIAS:
1. NUNCA repita o mesmo `act_type` em cenas consecutivas.
2. Alterne `layout_variant` e `surface_theme` (`dark`, `paper`, `lime`) para nunca repetir a mesma composição visual no mesmo vídeo.
3. NUNCA invente percentuais ou números ausentes do brief ou da fala.
4. Escolha `action_word` exata da fala (`spoken_text`), NUNCA nas 2 últimas palavras.
5. Defina `sfx_cue` coerente (`pop` para impacto/carimbo/fratura, `tick` para dados/painel, `whoosh` para fluxo).
Retorne APENAS JSON compatível com ReelsDirectionBatch."""


def scene_has_preserved_media(sc: dict[str, Any]) -> bool:
    """Returns True when a scene owns real media/evidence that must never be overwritten by box diagrams."""
    imgs = [m for m in (sc.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
    if imgs or sc.get("news_clipping") or sc.get("social_quote"):
        return True
    comp = str(sc.get("act_type") or sc.get("visual_component") or "").strip()
    if comp in _MEDIA_ACTS and str(sc.get("media_query") or "").strip():
        return True
    return False


def direct_reels_scenes(
    payload: dict[str, Any],
    brief: dict[str, Any],
    llm_client: Any,
    allow_ai: bool = True,
) -> dict[str, Any]:
    """
    2nd-Pass Typed Act Director.
    Enriches conceptual scenes with typed acts, action_word, and sfx_cue while strictly
    preserving attached media in `editorial_news` and keeping `ClosingCTA` intact.
    """
    if not allow_ai or llm_client is None or not hasattr(llm_client, "chat_json"):
        return payload

    scenes = payload.get("scenes") or []
    if len(scenes) < 2:
        return payload

    preset = normalize_reel_preset(
        payload.get("reel_preset") or payload.get("direction_mode"),
        fallback=infer_reel_preset_from_scenes(scenes),
    )

    last_idx = len(scenes) - 1
    candidates: list[dict[str, Any]] = []
    max_targets = 2 if preset == "editorial_news" else max(2, last_idx)

    for idx, sc in enumerate(scenes):
        if idx >= last_idx or not isinstance(sc, dict):
            continue
        if scene_has_preserved_media(sc):
            continue
        if str(sc.get("act_type") or sc.get("visual_component") or "") == "ClosingCTA":
            continue
        if len(candidates) >= max_targets:
            break
        spoken = " ".join(
            str(seg.get("display_text") or "")
            for seg in (sc.get("spoken_segments") or [])
            if isinstance(seg, dict)
        ).strip()
        candidates.append(
            {
                "index": sc.get("index", idx + 1),
                "tag": sc.get("tag"),
                "headline": sc.get("headline"),
                "highlight_value": sc.get("highlight_value"),
                "sub_label": sc.get("sub_label"),
                "current_act": sc.get("act_type") or sc.get("visual_component"),
                "spoken_text": spoken,
            }
        )

    if not candidates:
        return payload

    user_msg = json.dumps(
        {
            "topic": brief.get("topic") or payload.get("topic"),
            "reel_preset": preset,
            "visual_style": payload.get("visual_style"),
            "target_scenes": candidates,
        },
        ensure_ascii=False,
        indent=2,
    )

    try:
        batch = llm_client.chat_json(
            system_prompt=_DIRECTOR_SYSTEM_PROMPT,
            user_prompt=user_msg,
            schema_model=ReelsDirectionBatch,
            temperature=0.45,
            operation="direct_reels_motion",
            brief_id=brief.get("id"),
        )
        if not isinstance(batch, ReelsDirectionBatch):
            return payload
    except Exception:  # noqa: BLE001
        return payload

    patches_by_idx = {p.index: p for p in batch.scenes}
    if not patches_by_idx:
        return payload

    for idx, sc in enumerate(scenes):
        if idx >= last_idx or not isinstance(sc, dict):
            continue
        if scene_has_preserved_media(sc):
            continue
        patch = patches_by_idx.get(sc.get("index"))
        if patch is None:
            continue
        spec_cls = ACT_SPEC_BY_TYPE.get(patch.act_type)
        if spec_cls is None:
            continue
        try:
            validated_payload = spec_cls.model_validate(patch.act_payload or {}).model_dump()
        except Exception:  # noqa: BLE001
            validated_payload = spec_cls().model_dump()

        spoken = " ".join(
            str(seg.get("display_text") or "")
            for seg in (sc.get("spoken_segments") or [])
            if isinstance(seg, dict)
        ).strip()
        sc["act_type"] = patch.act_type
        sc["visual_component"] = patch.act_type
        sc["act_payload"] = validated_payload
        sc["action_word"] = sanitize_action_word(patch.action_word, spoken, fallback_pick=True)
        sc["sfx_cue"] = patch.sfx_cue
        sc["sfx"] = patch.sfx_cue
        if patch.surface_theme in ("dark", "paper", "lime"):
            sc["surface_theme"] = patch.surface_theme

    # Ensure distinct layout_variant per act_type and alternating surfaces across directed scenes
    used_variants: dict[str, set[str]] = {}
    prev_surface: Optional[str] = None
    for idx, sc in enumerate(scenes):
        if idx >= last_idx or not isinstance(sc, dict):
            continue
        act_t = str(sc.get("act_type") or sc.get("visual_component") or "")
        variants = ACT_LAYOUT_VARIANTS.get(act_t)
        ap = sc.get("act_payload")
        if variants and isinstance(ap, dict):
            seen = used_variants.setdefault(act_t, set())
            cur_v = ap.get("layout_variant") or variants[0]
            if cur_v in seen:
                cur_v = next((v for v in variants if v not in seen), cur_v)
                ap["layout_variant"] = cur_v
            seen.add(cur_v)
        if not scene_has_preserved_media(sc):
            surf = str(sc.get("surface_theme") or "dark")
            if surf == "auto":
                surf = "dark"
            if prev_surface is not None and surf == prev_surface:
                surf = "paper" if prev_surface == "dark" else "dark"
                sc["surface_theme"] = surf
            prev_surface = surf

    return payload
