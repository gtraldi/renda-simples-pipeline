from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Optional, Union

from src.brand.playbook_store import build_writer_system_prompt
from src.data.media_finder import auto_hydrate_reels_media
from src.render.motion_qa import audit_and_autofix_reels_payload
from src.script.deepseek_client import DeepSeekClient
from src.script.motion_director import direct_reels_scenes
from src.script.topic_context import TOPIC_CATEGORY_LABELS, classify_topic
from src.script.schemas import (
    CarouselDeck,
    CarouselSlide,
    ChartBarItem,
    RadarPost,
    ReceiptRow,
    ReelsScene,
    ReelsScript,
    SpokenSegment,
    StepItem,
    normalize_reel_preset,
)


from src.script.mock_writers import (
    _mock_carousel,
    _mock_radar,
    _mock_reels,
    _selected_angle_dict,
    _trim_words,
)


def _collect_allowed_media_map(
    brief: dict[str, Any],
    payload: dict[str, Any] | None = None,
) -> dict[str, dict[str, Any]]:
    allowed: dict[str, dict[str, Any]] = {}
    for asset in brief.get("available_media_assets") or []:
        if isinstance(asset, dict) and asset.get("url"):
            u = str(asset["url"])
            allowed[u] = {
                "url": u,
                "media_type": asset.get("media_type"),
                "width": asset.get("width"),
                "height": asset.get("height"),
                "aspect_ratio": asset.get("aspect_ratio"),
                "orientation": asset.get("orientation"),
                "has_alpha": asset.get("has_alpha"),
            }
    if isinstance(payload, dict):
        containers: list[dict[str, Any]] = [payload]
        if isinstance(payload.get("slides"), list):
            containers.extend(s for s in payload["slides"] if isinstance(s, dict))
        if isinstance(payload.get("scenes"), list):
            containers.extend(s for s in payload["scenes"] if isinstance(s, dict))
        for item in containers:
            for img in item.get("media_images") or []:
                if isinstance(img, dict) and img.get("url"):
                    u = str(img["url"])
                    prev_meta = allowed.get(u, {"url": u})
                    for key in (
                        "media_type",
                        "fit_mode",
                        "focal_x",
                        "focal_y",
                        "zoom",
                        "width",
                        "height",
                        "aspect_ratio",
                        "orientation",
                        "has_alpha",
                    ):
                        if prev_meta.get(key) is None and img.get(key) is not None:
                            prev_meta[key] = img.get(key)
                    allowed[u] = prev_meta
    return allowed


def _clean_swipe_hook(value: Any) -> Any:
    if not isinstance(value, str):
        return value
    cleaned = re.sub(r"\s*(?:->|→)+\s*$", "", value.strip()).strip()
    return cleaned or None


def _build_reconciled_image(img: dict[str, Any], meta: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {
        "url": str(img["url"]),
        "caption": img.get("caption"),
        "media_type": img.get("media_type") or meta.get("media_type"),
        "fit_mode": img.get("fit_mode") or meta.get("fit_mode"),
    }
    for key in ("focal_x", "focal_y", "zoom"):
        val = img.get(key) if img.get(key) is not None else meta.get(key)
        if val is not None:
            out[key] = val
    for key in ("width", "height", "aspect_ratio", "orientation", "has_alpha"):
        val = img.get(key) if img.get(key) is not None else meta.get(key)
        if val is not None or key in img:
            out[key] = val
    return out


def _reconcile_item_media(
    new_item: dict[str, Any],
    prev_item: dict[str, Any] | None,
    allowed_map: dict[str, dict[str, Any]],
    force_no_props: bool = False,
) -> None:
    valid_new: list[dict[str, Any]] = []
    for img in new_item.get("media_images") or []:
        if isinstance(img, dict) and img.get("url"):
            u = str(img["url"])
            if u in allowed_map:
                valid_new.append(_build_reconciled_image(img, allowed_map[u]))
            elif u.startswith("/media/auto_"):
                valid_new.append(_build_reconciled_image(img, {}))

    if not valid_new and isinstance(prev_item, dict) and prev_item.get("media_images"):
        valid_new = [
            _build_reconciled_image(img, allowed_map.get(str(img["url"]), {}))
            for img in prev_item["media_images"]
            if isinstance(img, dict) and img.get("url")
        ]

    new_item["media_images"] = valid_new
    if force_no_props or valid_new:
        # Carousels stay purely editorial/photographic; Reels/Radar also drop props when real media exists
        new_item["prop_id"] = None
    if "swipe_hook" in new_item:
        new_item["swipe_hook"] = _clean_swipe_hook(new_item.get("swipe_hook"))


def _reconcile_deliverable_media(
    fmt: str,
    new_payload: dict[str, Any],
    brief: dict[str, Any],
    prev_payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    allowed_map = _collect_allowed_media_map(brief, prev_payload)
    if fmt == "carrossel":
        prev_slides = {s.get("index"): s for s in (prev_payload or {}).get("slides", []) if isinstance(s, dict)}
        for idx, slide in enumerate(new_payload.get("slides", []), start=1):
            if isinstance(slide, dict):
                _reconcile_item_media(
                    slide,
                    prev_slides.get(slide.get("index", idx)),
                    allowed_map,
                    force_no_props=True,
                )
    elif fmt == "reels":
        prev_scenes = {s.get("index"): s for s in (prev_payload or {}).get("scenes", []) if isinstance(s, dict)}
        for idx, scene in enumerate(new_payload.get("scenes", []), start=1):
            if isinstance(scene, dict):
                _reconcile_item_media(scene, prev_scenes.get(scene.get("index", idx)), allowed_map)
    elif fmt == "radar":
        _reconcile_item_media(new_payload, prev_payload, allowed_map, force_no_props=True)
    return new_payload


def generate_deliverable_draft(
    brief: dict[str, Any],
    fmt: str,
    deepseek: DeepSeekClient,
    mock_llm: bool = False,
    visual_style: Optional[str] = None,
    caption_style: Optional[str] = None,
    direction_mode: Optional[str] = None,
    reel_preset: Optional[str] = None,
    db: Any = None,
    media_dir: Optional[Path] = None,
) -> Union[CarouselDeck, RadarPost, ReelsScript]:
    requested_preset = reel_preset or direction_mode
    if mock_llm:
        if fmt == "carrossel":
            return _mock_carousel(brief, visual_style=visual_style, caption_style=caption_style)
        if fmt == "radar":
            return _mock_radar(brief, visual_style=visual_style, caption_style=caption_style)
        if fmt == "reels":
            script_obj = _mock_reels(brief, visual_style=visual_style, direction_mode=requested_preset)
            fixed_payload, _qa = audit_and_autofix_reels_payload(script_obj.model_dump(), brief=brief)
            return ReelsScript.model_validate(fixed_payload)
        raise ValueError(f"Formato desconhecido: {fmt}")

    category = classify_topic(brief["topic"])
    context_payload: dict[str, Any] = {
        "topic": brief["topic"],
        "topic_category": category,
        "selected_angle": _selected_angle_dict(brief),
        "approval_notes": brief.get("approval_notes"),
        "core_thesis": brief["proposal"].get("core_thesis"),
        "technical_concepts": brief["proposal"].get("implicit_technical_concepts", []),
        "news_context": (brief.get("news_context") or [])[:4],
        "available_media_assets": brief.get("available_media_assets") or [],
    }
    if category == "renda_fixa_sim":
        context_payload["bcb_rates"] = brief["bcb_snapshot"]
        context_payload["simulation"] = {
            k: v for k, v in brief["math_snapshot"].items() if k != "timeline"
        }
    user_msg = (
        f"Gere o roteiro completo no formato '{fmt}' para o Brief aprovado abaixo:\n\n"
        + json.dumps(context_payload, ensure_ascii=False, indent=2)
    )
    refs = brief.get("editorial_references") or []

    if fmt == "carrossel":
        draft = deepseek.chat_json(
            build_writer_system_prompt(
                "carrossel",
                editorial_refs=refs,
                preferred_visual_style=visual_style,
                preferred_caption_style=caption_style,
            ),
            user_msg,
            CarouselDeck,
            operation="write_carousel",
            brief_id=brief["id"],
        )
        dumped = _reconcile_deliverable_media("carrossel", draft.model_dump(), brief)
        if visual_style and visual_style != "auto":
            dumped["visual_style"] = visual_style
        if caption_style and caption_style != "auto":
            dumped["caption_style"] = caption_style
        if not dumped.get("footer_tag"):
            dumped["footer_tag"] = (
                "DADOS OFICIAIS BCB • EDUCAÇÃO"
                if category == "renda_fixa_sim"
                else f"{TOPIC_CATEGORY_LABELS.get(category, 'MERCADOS').upper()} • EDUCAÇÃO"
            )
        return CarouselDeck.model_validate(dumped)
    if fmt == "radar":
        draft = deepseek.chat_json(
            build_writer_system_prompt(
                "radar",
                editorial_refs=refs,
                preferred_visual_style=visual_style,
                preferred_caption_style=caption_style,
            ),
            user_msg,
            RadarPost,
            operation="write_radar",
            brief_id=brief["id"],
        )
        dumped = _reconcile_deliverable_media("radar", draft.model_dump(), brief)
        if visual_style and visual_style != "auto":
            dumped["visual_style"] = visual_style
        if caption_style and caption_style != "auto":
            dumped["caption_style"] = caption_style
        if not dumped.get("footer_tag"):
            dumped["footer_tag"] = (
                "DADOS OFICIAIS BCB • RADAR"
                if category == "renda_fixa_sim"
                else f"{TOPIC_CATEGORY_LABELS.get(category, 'MERCADOS').upper()} • RADAR"
            )
        return RadarPost.model_validate(dumped)
    if fmt == "reels":
        reels_user_msg = (
            user_msg
            + "\n\nREGRAS DE CADÊNCIA E CONTRATO REELS:\n"
            + "- Gere de 8 a 11 cenas curtas para vídeos de 40s a 65s (proibido molde fixo de 6 cenas longas).\n"
            + "- Duração alvo por cena de 3.5s a 6.5s (~8 a 15 palavras/cena; média de 6 a 12 palavras/frase); divida cenas > 6.5s em 2 atos ou declare >= 2 `visual_beats` + `action_word` fora das 2 últimas palavras.\n"
            + "- Em `editorial_news`: mantenha 60% a 75% das cenas com mídia real combinando `FullBleedEditorial`, `EvidenceSpotlight` e `MultiImageGrid`.\n"
            + "- Última cena obrigatória: `act_type: \"ClosingCTA\"` entre 4.0s e 5.5s (máx. 2 frases curtas: pergunta de engajamento + CTA direto para seguir @rendasimplesbrasil)."
        )
        draft = deepseek.chat_json(
            build_writer_system_prompt(
                "reels",
                editorial_refs=refs,
                preferred_visual_style=visual_style,
                preferred_direction_mode=requested_preset,
            ),
            reels_user_msg,
            ReelsScript,
            operation="write_reels",
            brief_id=brief["id"],
        )
        dumped = _reconcile_deliverable_media("reels", draft.model_dump(), brief)
        if visual_style and visual_style != "auto":
            dumped["visual_style"] = visual_style
        if requested_preset and requested_preset != "auto":
            resolved_preset = normalize_reel_preset(requested_preset)
            dumped["reel_preset"] = resolved_preset
            dumped["direction_mode"] = resolved_preset
            if str(requested_preset).strip().lower() == "radar_news":
                dumped["caption_mode"] = "highlighted_strip"
        dumped = auto_hydrate_reels_media(
            dumped,
            brief=brief,
            db=db,
            media_dir=media_dir,
            allow_network=not mock_llm,
        )
        dumped = direct_reels_scenes(
            dumped,
            brief=brief,
            llm_client=deepseek,
            allow_ai=not mock_llm,
        )
        dumped, _qa = audit_and_autofix_reels_payload(dumped, brief=brief)
        return ReelsScript.model_validate(dumped)
    raise ValueError(f"Formato desconhecido: {fmt}")


def regenerate_single_item(
    brief: dict[str, Any],
    deliverable: dict[str, Any],
    item_index: int,
    instruction: str,
    deepseek: DeepSeekClient,
    db: Any = None,
    media_dir: Optional[Path] = None,
) -> dict[str, Any]:
    """Regenerates a single slide (carrossel) or scene (reels) without touching others."""
    fmt = deliverable["format"]
    payload = dict(deliverable["payload"])
    allowed_map = _collect_allowed_media_map(brief, payload)
    refs = brief.get("editorial_references") or []

    if fmt == "carrossel":
        slides = list(payload["slides"])
        if item_index < 1 or item_index > len(slides):
            raise IndexError(f"Lâmina #{item_index} fora do intervalo 1..{len(slides)}.")
        target = slides[item_index - 1]
        user_msg = json.dumps(
            {
                "instruction": instruction,
                "target_slide": target,
                "topic": brief["topic"],
                "available_media_assets": brief.get("available_media_assets") or [],
                "rule": (
                    "Retorne APENAS o JSON de UMA CarouselSlide mantendo o mesmo index, "
                    "prop_id=null sempre, swipe_hook sem seta ASCII '->', "
                    "e preservando as imagens anexadas se fizer sentido."
                ),
            },
            ensure_ascii=False,
            indent=2,
        )
        updated_slide = deepseek.chat_json(
            build_writer_system_prompt(
                "carrossel",
                editorial_refs=refs[:1],
                preferred_visual_style=payload.get("visual_style"),
                preferred_caption_style=payload.get("caption_style"),
            ),
            user_msg,
            CarouselSlide,
            operation="edit_carousel_slide",
            brief_id=brief["id"],
            deliverable_id=deliverable["id"],
        ).model_dump()
        _reconcile_item_media(updated_slide, target, allowed_map, force_no_props=True)
        slides[item_index - 1] = updated_slide
        payload["slides"] = slides
        return CarouselDeck.model_validate(payload).model_dump()

    if fmt == "reels":
        scenes = list(payload["scenes"])
        if item_index < 1 or item_index > len(scenes):
            raise IndexError(f"Cena #{item_index} fora do intervalo 1..{len(scenes)}.")
        target = scenes[item_index - 1]
        user_msg = json.dumps(
            {
                "instruction": instruction,
                "target_scene": target,
                "topic": brief["topic"],
                "available_media_assets": brief.get("available_media_assets") or [],
                "rule": (
                    "Retorne APENAS o JSON de UMA ReelsScene com Dual-Track, prop_id=null se houver media_images, "
                    "preservando imagens anexadas."
                ),
            },
            ensure_ascii=False,
            indent=2,
        )
        updated_scene = deepseek.chat_json(
            build_writer_system_prompt("reels", editorial_refs=refs[:1]),
            user_msg,
            ReelsScene,
            operation="edit_reels_scene",
            brief_id=brief["id"],
            deliverable_id=deliverable["id"],
        ).model_dump()
        _reconcile_item_media(updated_scene, target, allowed_map)
        scenes[item_index - 1] = updated_scene
        payload["scenes"] = scenes
        payload = auto_hydrate_reels_media(payload, brief=brief, db=db, media_dir=media_dir, allow_network=True)
        payload, _qa = audit_and_autofix_reels_payload(payload, brief=brief)
        return ReelsScript.model_validate(payload).model_dump()

    raise ValueError("Edição por índice suportada apenas para 'carrossel' e 'reels'.")


def refine_deliverable_with_ai(
    brief: dict[str, Any],
    deliverable: dict[str, Any],
    instruction: str,
    deepseek: DeepSeekClient,
    db: Any = None,
    media_dir: Optional[Path] = None,
) -> dict[str, Any]:
    """Refines an entire deliverable (carrossel, radar, or reels) following user instructions."""
    fmt = deliverable["format"]
    prev_payload = deliverable["payload"]
    refs = brief.get("editorial_references") or []
    ctx: dict[str, Any] = {
        "instruction": instruction,
        "topic": brief["topic"],
        "selected_angle": _selected_angle_dict(brief),
        "news_context": (brief.get("news_context") or [])[:4],
        "available_media_assets": brief.get("available_media_assets") or [],
        "current_payload": prev_payload,
        "rule": (
            "Aplique 'instruction' mantendo aderência ao schema JSON, preservando todas as media_images anexadas pelo "
            "usuário e vinculando novas imagens de available_media_assets quando útil. "
            + (
                "Mantenha prop_id=null."
                if fmt in ("carrossel", "radar")
                else "Use prop_id=null onde houver fotos/prints; mantenha 8–11 cenas de 3.5s–6.5s e ClosingCTA entre 4.0s–5.5s."
            )
        ),
    }
    user_msg = json.dumps(ctx, ensure_ascii=False, indent=2)

    if fmt == "carrossel":
        out = deepseek.chat_json(
            build_writer_system_prompt(
                "carrossel",
                editorial_refs=refs,
                preferred_visual_style=prev_payload.get("visual_style"),
                preferred_caption_style=prev_payload.get("caption_style"),
            ),
            user_msg,
            CarouselDeck,
            operation="refine_carousel",
            brief_id=brief["id"],
            deliverable_id=deliverable["id"],
        ).model_dump()
        if not out.get("visual_style") and prev_payload.get("visual_style"):
            out["visual_style"] = prev_payload["visual_style"]
        if not out.get("footer_tag") and prev_payload.get("footer_tag"):
            out["footer_tag"] = prev_payload["footer_tag"]
        return _reconcile_deliverable_media("carrossel", out, brief, prev_payload)
    if fmt == "radar":
        out = deepseek.chat_json(
            build_writer_system_prompt(
                "radar",
                editorial_refs=refs,
                preferred_visual_style=prev_payload.get("visual_style"),
                preferred_caption_style=prev_payload.get("caption_style"),
            ),
            user_msg,
            RadarPost,
            operation="refine_radar",
            brief_id=brief["id"],
            deliverable_id=deliverable["id"],
        ).model_dump()
        if not out.get("visual_style") and prev_payload.get("visual_style"):
            out["visual_style"] = prev_payload["visual_style"]
        if not out.get("footer_tag") and prev_payload.get("footer_tag"):
            out["footer_tag"] = prev_payload["footer_tag"]
        return _reconcile_deliverable_media("radar", out, brief, prev_payload)
    if fmt == "reels":
        out = deepseek.chat_json(
            build_writer_system_prompt("reels", editorial_refs=refs),
            user_msg,
            ReelsScript,
            operation="refine_reels",
            brief_id=brief["id"],
            deliverable_id=deliverable["id"],
        ).model_dump()
        reconciled = _reconcile_deliverable_media("reels", out, brief, prev_payload)
        reconciled = auto_hydrate_reels_media(reconciled, brief=brief, db=db, media_dir=media_dir, allow_network=True)
        reconciled, _qa = audit_and_autofix_reels_payload(reconciled, brief=brief)
        return ReelsScript.model_validate(reconciled).model_dump()
    raise ValueError(f"Formato inválido: {fmt}")
