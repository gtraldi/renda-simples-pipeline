from __future__ import annotations

import copy
import re
from typing import Any

from src.data.media_inspector import is_evidence_media_item
from src.script.schemas import (
    ACT_LAYOUT_VARIANTS,
    ACT_SPEC_BY_TYPE,
    infer_reel_preset_from_scenes,
    load_brand_cta_tagline,
    normalize_reel_preset,
    pick_mid_action_word,
    resolve_act_type_for_scene,
    sanitize_action_word,
)


WORDS_PER_SECOND = 2.30
MIN_RECOMMENDED_SECONDS = 40.0
TARGET_MAX_SECONDS = 65.0
MAX_RECOMMENDED_SECONDS = 90.0
TARGET_SCENE_MIN_SECONDS = 3.5
TARGET_SCENE_MAX_SECONDS = 6.5
CLOSING_CTA_MIN_SECONDS = 4.0
CLOSING_CTA_MAX_SECONDS = 5.5
TARGET_MIN_SCENES = 8
TARGET_MAX_SCENES = 11

_CAMERA_ROTATION = ("push_in", "pan_right", "pull_out", "focus_tour", "pan_down", "zoom_through")
_CONCEPTUAL_ACT_ROTATION = ("KineticContrast", "DominoChain", "StressFracture", "TerminalRiskPanel")
_MEDIA_REQUIRED_ACTS = frozenset({"FullBleedEditorial", "EvidenceSpotlight", "MultiImageGrid"})
_DEFAULT_SFX_BY_ACT: dict[str, str] = {
    "FullBleedEditorial": "whoosh",
    "EvidenceSpotlight": "pop",
    "MultiImageGrid": "tick",
    "KineticContrast": "pop",
    "DominoChain": "pop",
    "StressFracture": "pop",
    "BreakingDataChart": "tick",
    "TerminalRiskPanel": "tick",
    "ClosingCTA": "pop",
}


_TRAILING_CONNECTORS: frozenset[str] = frozenset(
    {
        "e", "ou", "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas",
        "com", "para", "por", "a", "o", "as", "os", "ao", "aos", "à", "às", "vs", "vs.",
    }
)
_FILENAME_EXT_RE = re.compile(r"\.(?:jpe?g|png|webp|gif|svg|bmp|avif)\b", re.IGNORECASE)
_HEX_HASH_RE = re.compile(r"[a-f0-9]{8,}", re.IGNORECASE)
_GENERIC_CAPTION_RE = re.compile(
    r"^(?:screenshot|captura|screen\s*shot|img|image|photo|foto|print|upload|pasted|whatsapp|media|auto|gettyimages|item\s+\d+)\b",
    re.IGNORECASE,
)


def sanitize_media_caption(raw: str | None) -> str | None:
    """Drops filenames, slugs, hashes, and placeholder strings; keeps only clean human labels."""
    s = re.sub(r"\s+", " ", str(raw or "")).strip()
    if not s:
        return None
    if "_" in s or _FILENAME_EXT_RE.search(s):
        return None
    if " " not in s and "-" in s:
        return None
    if _HEX_HASH_RE.search(s) or _GENERIC_CAPTION_RE.search(s):
        return None
    if re.search(r"\btest\b", s, re.IGNORECASE):
        return None
    return s


def clean_short_label(text: str, max_words: int = 5) -> str:
    """Condenses a label cleanly on word boundaries, stripping parenthetical glosses and unclosed parens."""
    s = re.sub(r"\s+", " ", str(text or "")).strip()
    if not s:
        return ""
    without_parens = re.sub(r"\s*\([^)]*\)", "", s).strip()
    if len(re.findall(r"\S+", without_parens)) >= 2:
        s = without_parens
    s = re.sub(r"\s*\([^)]*$", "", s).strip()
    words = re.findall(r"\S+", s)
    if len(words) > max_words:
        words = words[:max_words]
        while len(words) > 2 and words[-1].rstrip(",.;:-").lower() in _TRAILING_CONNECTORS:
            words.pop()
    out = " ".join(words).rstrip(",;:-(").strip()
    return re.sub(r"\s*\([^)]*$", "", out).strip()


def _condense_text(text: str, max_words: int = 8) -> str:
    return clean_short_label(text, max_words=max_words)


def _scene_display_text(scene: dict[str, Any]) -> str:
    return " ".join(
        str(seg.get("display_text") or "")
        for seg in (scene.get("spoken_segments") or [])
        if isinstance(seg, dict)
    ).strip()


def _scene_word_count(scene: dict[str, Any]) -> int:
    segs = scene.get("spoken_segments") or []
    return sum(
        len(re.findall(r"\S+", str(s.get("spoken_text") or s.get("display_text") or "")))
        for s in segs
        if isinstance(s, dict)
    )


def _extract_factual_numbers_blob(payload: dict[str, Any], brief: dict[str, Any] | None) -> str:
    parts: list[str] = [str(payload.get("topic") or "")]
    for sc in payload.get("scenes") or []:
        if isinstance(sc, dict):
            parts.append(str(sc.get("headline") or ""))
            parts.append(_scene_display_text(sc))
    if isinstance(brief, dict):
        parts.append(str(brief.get("topic") or ""))
        for key in ("bcb_snapshot", "math_snapshot", "news_context", "proposal"):
            if brief.get(key) is not None:
                parts.append(str(brief.get(key)))
    return " ".join(parts).lower()


def _extract_pct_tokens(text: str) -> set[str]:
    return {m.replace(",", ".").strip() for m in re.findall(r"\d+(?:[.,]\d+)?\s*%", text or "")}


def _has_invented_pct(text: str, factual_blob: str, factual_pcts: set[str]) -> bool:
    for raw in re.findall(r"\d+(?:[.,]\d+)?\s*%", text or ""):
        norm = raw.replace(",", ".").strip()
        num_only = norm.rstrip("%").strip()
        if norm not in factual_pcts and num_only not in factual_blob:
            return True
    return False


def _enforce_exponential_curve_honesty(scene: dict[str, Any], act_payload: dict[str, Any]) -> bool:
    """Ensures illustrative BreakingDataChart curves labeled exponential actually accelerate upward."""
    vd = scene.get("visual_data") if isinstance(scene.get("visual_data"), dict) else {}
    pts = act_payload.get("points") if isinstance(act_payload.get("points"), list) else None
    if not pts or len(pts) < 3:
        pts = vd.get("points") if isinstance(vd.get("points"), list) else None
    if not pts or len(pts) < 3:
        return False
    text_blob = " ".join(
        [
            str(scene.get("headline") or ""),
            str(scene.get("sub_label") or ""),
            str(scene.get("highlight_value") or ""),
            str(vd.get("title") or ""),
            _scene_display_text(scene),
        ]
    ).lower()
    if "exponencial" not in text_blob and "acelera" not in text_blob:
        return False
    vals: list[float] = []
    for p in pts:
        if not isinstance(p, dict) or not isinstance(p.get("value"), (int, float)):
            return False
        vals.append(float(p["value"]))
    deltas = [vals[i + 1] - vals[i] for i in range(len(vals) - 1)]
    if all(d > 0 for d in deltas) and all(deltas[i + 1] > deltas[i] * 1.15 for i in range(len(deltas) - 1)):
        return False
    start_v = max(10.0, vals[0])
    end_v = max(start_v * 3.0, vals[-1])
    n = len(pts)
    for i, p in enumerate(pts):
        t = i / max(1, n - 1)
        shaped = start_v + (end_v - start_v) * ((2.6 ** (t * 2.2) - 1.0) / (2.6 ** 2.2 - 1.0))
        p["value"] = round(shaped, 1)
    return True


def _build_default_act_payload(act_type: str, scene: dict[str, Any]) -> dict[str, Any]:
    headline = str(scene.get("headline") or "").strip()
    sub_label = str(scene.get("sub_label") or "").strip()
    display = _scene_display_text(scene)
    vd = scene.get("visual_data") if isinstance(scene.get("visual_data"), dict) else {}
    imgs = [m for m in (scene.get("media_images") or []) if isinstance(m, dict) and m.get("url")]

    if act_type == "FullBleedEditorial":
        return {
            "stamp_text": _condense_text(str(scene.get("highlight_value") or ""), 2) or None,
            "highlight_mode": "stamp" if scene.get("highlight_value") else "highlighter",
            "focal_y": int(imgs[0].get("focal_y") or 20) if imgs else 20,
        }
    if act_type == "EvidenceSpotlight":
        clip = scene.get("news_clipping") if isinstance(scene.get("news_clipping"), dict) else {}
        raw_src = clip.get("outlet") or (imgs[0].get("caption") if imgs else None)
        return {
            "focus_region": "center",
            "highlight_phrase": clean_short_label(str(clip.get("highlight_phrase") or sub_label or headline), 7) or None,
            "source_label": sanitize_media_caption(raw_src),
        }
    if act_type == "MultiImageGrid":
        labels = [sanitize_media_caption(m.get("caption")) or "" for m in imgs[:4]]
        return {"entity_labels": labels}
    if act_type == "KineticContrast":
        lines = vd.get("lines") if isinstance(vd.get("lines"), list) else []
        true_p = " ".join(str(x) for x in lines[:2]).strip() or _condense_text(headline, 7) or "Tese central"
        return {
            "false_premise": _condense_text(sub_label, 6) or None,
            "true_premise": true_p,
            "strike_style": "danger_strike" if sub_label else "highlighter",
        }
    if act_type == "DominoChain":
        nodes = vd.get("nodes") if isinstance(vd.get("nodes"), list) else []
        blocks = [_condense_text(str(n.get("title") or ""), 4) for n in nodes[:4] if isinstance(n, dict) and n.get("title")]
        if not blocks:
            blocks = [_condense_text(headline, 3) or "Gatilho", "Efeito no custo", _condense_text(sub_label or display, 3) or "Impacto real"]
        return {
            "blocks": blocks[:4],
            "impact_label": _condense_text(str(scene.get("highlight_value") or sub_label), 4) or None,
        }
    if act_type == "StressFracture":
        return {
            "load_label": _condense_text(str(scene.get("highlight_value") or headline), 4) or "Pressão estrutural",
            "pillar_label": _condense_text(sub_label or "Base do modelo", 4),
            "fracture_risk": _condense_text(display, 6) or "Ponto de ruptura",
            "accent_tone": "danger_rose",
        }
    if act_type == "BreakingDataChart":
        pts = vd.get("points") if isinstance(vd.get("points"), list) else []
        if not pts and isinstance(vd.get("items"), list):
            pts = [
                {"label": str(it.get("label") or ""), "value": float(it.get("value") or 0), "display_value": it.get("display_value"), "accent": bool(it.get("accent"))}
                for it in vd["items"][:6]
                if isinstance(it, dict)
            ]
        return {
            "chart_kind": "versus" if vd.get("left_label") else ("bars" if vd.get("items") else "line"),
            "unit": str(vd.get("unit") or "%"),
            "points": pts[:8],
            "secondary_points": (vd.get("secondary_points") or [])[:8] if isinstance(vd.get("secondary_points"), list) else [],
            "inflection_label": _condense_text(str(vd.get("end_label") or scene.get("highlight_value") or ""), 4) or None,
        }
    if act_type == "TerminalRiskPanel":
        items = vd.get("items") if isinstance(vd.get("items"), list) else []
        rows = [
            {
                "label": _condense_text(str(it.get("title") or it.get("label") or ""), 5),
                "status": _condense_text(str(it.get("badge") or it.get("value") or "ATIVO"), 3),
                "severity": "lime" if i == 0 else "neutral",
            }
            for i, it in enumerate(items[:5])
            if isinstance(it, dict)
        ]
        if not rows:
            rows = [
                {"label": _condense_text(headline, 4) or "Fator principal", "status": "ALTO", "severity": "danger_rose"},
                {"label": _condense_text(sub_label or "Horizonte", 4), "status": "EM FOCO", "severity": "lime"},
            ]
        return {
            "panel_title": _condense_text(str(vd.get("title") or scene.get("tag") or "PAINEL DE RISCO"), 5).upper(),
            "rows": rows,
            "intensity_label": _condense_text(str(scene.get("highlight_value") or "MONITORAR"), 3),
        }
    return {
        "engagement_question": _condense_text(headline, 10) or "O que você acha desse movimento?",
        "cta_line": load_brand_cta_tagline(),
        "handle": "@rendasimplesbrasil",
    }


def _hydrate_act_and_legacy_visual_data(act_type: str, scene: dict[str, Any], raw_payload: Any) -> dict[str, Any]:
    defaults = _build_default_act_payload(act_type, scene)
    merged = dict(defaults)
    if isinstance(raw_payload, dict):
        for k, v in raw_payload.items():
            if v is not None and v != [] and v != "":
                merged[k] = v
    spec_cls = ACT_SPEC_BY_TYPE[act_type]
    validated = spec_cls.model_validate(merged).model_dump()

    vd = dict(scene.get("visual_data") or {})
    if act_type == "KineticContrast" and not vd.get("lines"):
        vd["lines"] = [validated.get("true_premise") or str(scene.get("headline") or "Destaque")]
        vd.setdefault("theme", "lime" if scene.get("surface_theme") == "lime" else "dark")
    elif act_type == "DominoChain" and not vd.get("nodes"):
        vd["nodes"] = [
            {"title": f"0{i + 1}. {b}", "detail": validated.get("impact_label") or b, "badge": f"0{i + 1}"}
            for i, b in enumerate((validated.get("blocks") or [])[:4])
        ]
    elif act_type == "BreakingDataChart":
        if validated.get("points") and not vd.get("points"):
            vd["points"] = validated["points"]
        if validated.get("secondary_points") and not vd.get("secondary_points"):
            vd["secondary_points"] = validated["secondary_points"]
    elif act_type == "TerminalRiskPanel" and not vd.get("items") and not vd.get("rows"):
        vd["title"] = validated.get("panel_title") or "PAINEL DE RISCO"
        vd["items"] = [
            {"title": r["label"], "detail": r["status"], "badge": r["status"]}
            for r in (validated.get("rows") or [])
        ]
    elif act_type == "ClosingCTA":
        vd.setdefault("badge", "RENDA SIMPLES")
        if validated.get("cta_line"):
            vd.setdefault("quote", validated.get("cta_line"))
    scene["visual_data"] = vd
    return validated


def _build_fallback_beats(scene: dict[str, Any]) -> list[dict[str, Any]]:
    segs = [s for s in (scene.get("spoken_segments") or []) if isinstance(s, dict) and s.get("display_text")]
    beats: list[dict[str, Any]] = []
    for idx, seg in enumerate(segs[:2]):
        disp = str(seg.get("display_text", "")).strip()
        if disp:
            beats.append(
                {
                    "text": _condense_text(disp, 10),
                    "trigger_word": pick_mid_action_word(disp),
                    "accent_value": scene.get("highlight_value") if idx == 0 else None,
                }
            )
    return beats


def _build_multi_sub_beats(scene: dict[str, Any]) -> list[dict[str, Any]]:
    """Ensures >= 2 synchronized sub-beats on longer scenes (> 6.5s), splitting a single segment if needed."""
    beats = _build_fallback_beats(scene)
    if len(beats) >= 2:
        return beats
    disp = _scene_display_text(scene)
    if not disp:
        return beats
    clauses = [c.strip() for c in re.split(r"[,;:—]+", disp) if len(c.strip().split()) >= 2]
    if len(clauses) < 2:
        words = disp.split()
        if len(words) < 4:
            return beats
        mid = len(words) // 2
        clauses = [" ".join(words[:mid]), " ".join(words[mid:])]
    return [
        {
            "text": _condense_text(clause, 10),
            "trigger_word": pick_mid_action_word(clause),
            "accent_value": scene.get("highlight_value") if idx == 0 else None,
        }
        for idx, clause in enumerate(clauses[:2])
    ]


def audit_and_autofix_reels_payload(
    payload: dict[str, Any],
    brief: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Deterministic Pre-Flight QA Gate for Reels (Phase 2).
    Enforces:
      1. Zero consecutive `act_type` repetition.
      2. `action_word` (never in last 2 words) / micro-beats on scenes > 3.5s.
      3. Mandatory `ClosingCTA` on the last scene (and never on earlier scenes).
      4. Numeric honesty (no invented percentages/values outside speech/brief).
      5. `reel_preset` rules (`editorial_news` strictly preserves attached media).
    """
    fixed = copy.deepcopy(payload)
    scenes = fixed.get("scenes") or []
    preset = normalize_reel_preset(
        fixed.get("reel_preset") or fixed.get("direction_mode"),
        fallback=infer_reel_preset_from_scenes(scenes),
    )
    fixed["reel_preset"] = preset
    fixed["direction_mode"] = preset

    factual_blob = _extract_factual_numbers_blob(fixed, brief)
    factual_pcts = _extract_pct_tokens(factual_blob)
    voice_pace = max(0.85, min(1.25, float(fixed.get("voice_pace") or 1.0)))

    warnings: list[str] = []
    total_words = 0
    scenes_with_media = 0
    total_sub_beats = 0
    auto_fixes = 0
    slow_scene_count = 0
    max_scene_duration_s = 0.0
    closing_cta_duration_s = 0.0
    prev_act: str | None = None
    prev_cam_moves: list[str] = []
    prev_surfaces: list[str] = []
    used_variants: dict[str, set[str]] = {}
    last_idx = len(scenes) - 1

    for idx, scene in enumerate(scenes):
        if not isinstance(scene, dict):
            continue
        scene["prop_id"] = None
        scene.pop("motion_canvas", None)

        if idx == last_idx:
            segs = scene.get("spoken_segments") or []
            if len(segs) > 2:
                scene["spoken_segments"] = [segs[0], segs[-1]]
                auto_fixes += 1

        scene_words = _scene_word_count(scene)
        total_words += scene_words
        est_scene_s = scene_words / (WORDS_PER_SECOND * voice_pace) if scene_words else 0.0
        max_scene_duration_s = max(max_scene_duration_s, round(est_scene_s, 1))
        if idx == last_idx:
            closing_cta_duration_s = round(est_scene_s, 1)
            if est_scene_s > CLOSING_CTA_MAX_SECONDS or est_scene_s < CLOSING_CTA_MIN_SECONDS:
                warnings.append(
                    f"ClosingCTA fora da faixa ideal ({est_scene_s:.1f}s); mantenha entre {CLOSING_CTA_MIN_SECONDS:.1f}s e {CLOSING_CTA_MAX_SECONDS:.1f}s."
                )
        elif est_scene_s > TARGET_SCENE_MAX_SECONDS:
            slow_scene_count += 1
            warnings.append(
                f"Cena {idx + 1} acima de {TARGET_SCENE_MAX_SECONDS:.1f}s ({est_scene_s:.1f}s); divida em 2 cenas de 3.5s–6.5s."
            )

        imgs = [m for m in (scene.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
        for img in imgs:
            clean_cap = sanitize_media_caption(img.get("caption"))
            if clean_cap != img.get("caption"):
                img["caption"] = clean_cap
                auto_fixes += 1
        has_editorial_evidence = bool(scene.get("news_clipping") or scene.get("social_quote"))
        if imgs or has_editorial_evidence:
            scenes_with_media += 1

        act_type = resolve_act_type_for_scene(scene)

        # Rule 3: ClosingCTA strictly on last scene
        if idx == last_idx:
            if act_type != "ClosingCTA":
                act_type = "ClosingCTA"
                auto_fixes += 1
        else:
            if act_type == "ClosingCTA":
                act_type = "KineticContrast"
                auto_fixes += 1

            # Rule 5: Media preservation in editorial_news & multi-image routing
            if len(imgs) >= 2:
                if act_type != "MultiImageGrid":
                    act_type = "MultiImageGrid"
                    auto_fixes += 1
            elif len(imgs) == 1:
                is_evidence = is_evidence_media_item(imgs[0])
                if is_evidence:
                    if act_type != "EvidenceSpotlight":
                        act_type = "EvidenceSpotlight"
                        auto_fixes += 1
                elif act_type == "MultiImageGrid" or (
                    preset == "editorial_news" and act_type not in ("FullBleedEditorial", "EvidenceSpotlight")
                ) or act_type in (_MEDIA_REQUIRED_ACTS | {"DominoChain", "StressFracture", "TerminalRiskPanel"}) - {"EvidenceSpotlight"}:
                    if act_type not in ("FullBleedEditorial", "EvidenceSpotlight"):
                        act_type = "FullBleedEditorial"
                        auto_fixes += 1
            elif not has_editorial_evidence and act_type in _MEDIA_REQUIRED_ACTS:
                # Zero empty media cards
                act_type = _CONCEPTUAL_ACT_ROTATION[idx % len(_CONCEPTUAL_ACT_ROTATION)]
                auto_fixes += 1

            # Rule 4: Numeric honesty on BreakingDataChart / TerminalRiskPanel
            raw_ap = scene.get("act_payload") if isinstance(scene.get("act_payload"), dict) else {}
            if act_type == "BreakingDataChart":
                vd = scene.get("visual_data") if isinstance(scene.get("visual_data"), dict) else {}
                is_100_counter = vd.get("suffix") == "%" and float(vd.get("end_value") or 0) == 100.0
                if is_100_counter and "100%" not in factual_blob and "cem por cento" not in factual_blob:
                    act_type = "DominoChain"
                    auto_fixes += 1
                else:
                    pts = raw_ap.get("points") or vd.get("points") or []
                    if not pts and not vd.get("items") and not vd.get("left_label") and not vd.get("nominal_label"):
                        act_type = "DominoChain"
                        auto_fixes += 1
                    elif str(raw_ap.get("unit") or vd.get("unit") or "") == "%":
                        point_strs = [str(p.get("display_value") or p.get("value") or "") + "%" for p in pts if isinstance(p, dict)]
                        if point_strs and any(_has_invented_pct(ps, factual_blob, factual_pcts) for ps in point_strs) and not brief:
                            # Keep chart only when brief/speech supports the percentages; otherwise strip invented %
                            for p in pts:
                                if isinstance(p, dict) and _has_invented_pct(f"{p.get('value')}%", factual_blob, factual_pcts):
                                    p["display_value"] = None
                            raw_ap["unit"] = "pts"
                            auto_fixes += 1

            # Rule 1: Never repeat the same act_type consecutively (except evidence-locked scenes, which vary focus_region)
            if prev_act is not None and act_type == prev_act:
                if len(imgs) == 1:
                    if is_evidence_media_item(imgs[0]):
                        act_type = "EvidenceSpotlight"
                        raw_ap = dict(scene.get("act_payload") or {})
                        cur_focus = raw_ap.get("focus_region") or "center"
                        next_focus = {"top": "bottom", "bottom": "center", "center": "top"}.get(cur_focus, "top")
                        raw_ap["focus_region"] = next_focus
                        scene["act_payload"] = raw_ap
                    else:
                        act_type = "EvidenceSpotlight" if prev_act == "FullBleedEditorial" else "FullBleedEditorial"
                elif len(imgs) == 0:
                    act_type = next(c for c in _CONCEPTUAL_ACT_ROTATION if c != prev_act)
                auto_fixes += 1

        prev_act = act_type
        scene["act_type"] = act_type
        scene["visual_component"] = act_type

        act_payload = _hydrate_act_and_legacy_visual_data(act_type, scene, scene.get("act_payload"))

        if act_type == "TerminalRiskPanel":
            changed_rows = False
            for row in act_payload.get("rows") or []:
                if isinstance(row, dict) and _has_invented_pct(str(row.get("status") or ""), factual_blob, factual_pcts):
                    row["status"] = "CRÍTICO" if row.get("severity") == "danger_rose" else "ALTO"
                    changed_rows = True
            if _has_invented_pct(str(act_payload.get("intensity_label") or ""), factual_blob, factual_pcts):
                act_payload["intensity_label"] = "ALTO"
                changed_rows = True
            if changed_rows:
                auto_fixes += 1

        if act_type == "BreakingDataChart" and _enforce_exponential_curve_honesty(scene, act_payload):
            if isinstance(scene.get("visual_data"), dict) and act_payload.get("points"):
                scene["visual_data"]["points"] = act_payload["points"]
            auto_fixes += 1

        # Deduplicate layout_variant across the video per act_type
        if act_type in ACT_LAYOUT_VARIANTS:
            variants = ACT_LAYOUT_VARIANTS[act_type]
            seen_v = used_variants.setdefault(act_type, set())
            cur_v = act_payload.get("layout_variant")
            if cur_v in seen_v:
                alt_v = next((v for v in variants if v not in seen_v), None)
                if alt_v is not None:
                    act_payload["layout_variant"] = alt_v
                    auto_fixes += 1
            if act_payload.get("layout_variant"):
                seen_v.add(str(act_payload["layout_variant"]))

        if act_type == "EvidenceSpotlight":
            clean_src = sanitize_media_caption(act_payload.get("source_label"))
            if clean_src != act_payload.get("source_label"):
                act_payload["source_label"] = clean_src
                auto_fixes += 1
            if act_payload.get("highlight_phrase"):
                act_payload["highlight_phrase"] = clean_short_label(str(act_payload["highlight_phrase"]), 7)
        elif act_type == "MultiImageGrid":
            raw_labels = act_payload.get("entity_labels") or []
            act_payload["entity_labels"] = [sanitize_media_caption(lbl) or "" for lbl in raw_labels[:4]]
        elif act_type == "DominoChain":
            act_payload["blocks"] = [
                clean_short_label(str(b), 4) for b in (act_payload.get("blocks") or [])[:4] if clean_short_label(str(b), 4)
            ]
        elif act_type == "StressFracture":
            for k, lim in (("load_label", 4), ("pillar_label", 4), ("fracture_risk", 6)):
                if act_payload.get(k):
                    act_payload[k] = clean_short_label(str(act_payload[k]), lim)
        elif act_type == "TerminalRiskPanel":
            for row in act_payload.get("rows") or []:
                if isinstance(row, dict) and row.get("label"):
                    row["label"] = clean_short_label(str(row["label"]), 5)

        scene["act_payload"] = act_payload

        # Alternate surface_theme across non-FullBleed, non-ClosingCTA scenes (never repeat consecutively)
        raw_surf = str(scene.get("surface_theme") or "auto").strip()
        if raw_surf in ("dark", "paper", "lime"):
            eff_surf = raw_surf
        elif isinstance(scene.get("visual_data"), dict) and scene["visual_data"].get("theme") == "lime":
            eff_surf = "lime"
        else:
            eff_surf = "paper" if fixed.get("visual_style") == "editorial_split" else "dark"

        if idx < last_idx and act_type != "FullBleedEditorial":
            if prev_surfaces and prev_surfaces[-1] == eff_surf:
                if act_type == "KineticContrast" and prev_surfaces[-1] == "dark":
                    alt_surf = "lime"
                else:
                    alt_surf = "paper" if eff_surf == "dark" else "dark"
                scene["surface_theme"] = alt_surf
                eff_surf = alt_surf
                auto_fixes += 1
            prev_surfaces.append(eff_surf)

        # Rule 2: Micro-beats and action_word outside the last 2 words
        display_text = _scene_display_text(scene)
        need_action = est_scene_s > 3.5 or act_type not in ("FullBleedEditorial",)
        cleaned_action = sanitize_action_word(
            scene.get("action_word"),
            display_text,
            fallback_pick=need_action,
        )
        if cleaned_action != scene.get("action_word"):
            auto_fixes += 1
        scene["action_word"] = cleaned_action

        beats = [b for b in (scene.get("visual_beats") or []) if isinstance(b, dict) and b.get("text")]
        if idx != last_idx and est_scene_s > TARGET_SCENE_MAX_SECONDS and len(beats) < 2:
            beats = _build_multi_sub_beats(scene)
            if beats:
                scene["visual_beats"] = beats
                auto_fixes += 1
        elif not beats and (est_scene_s > 3.5 or len(scene.get("spoken_segments") or []) >= 2):
            beats = _build_fallback_beats(scene)
            if beats:
                scene["visual_beats"] = beats
                auto_fixes += 1
        total_sub_beats += len(beats)

        cue = scene.get("sfx_cue") or scene.get("sfx") or _DEFAULT_SFX_BY_ACT.get(act_type, "whoosh")
        if cue not in ("whoosh", "pop", "tick", "none"):
            cue = _DEFAULT_SFX_BY_ACT.get(act_type, "whoosh")
        scene["sfx_cue"] = cue
        scene["sfx"] = cue

        cam = str(scene.get("camera_move") or "push_in").strip()
        if cam not in _CAMERA_ROTATION:
            cam = _CAMERA_ROTATION[idx % len(_CAMERA_ROTATION)]
        if len(prev_cam_moves) >= 2 and prev_cam_moves[-1] == cam and prev_cam_moves[-2] == cam:
            alt = _CAMERA_ROTATION[(idx + 1) % len(_CAMERA_ROTATION)]
            cam = _CAMERA_ROTATION[(idx + 2) % len(_CAMERA_ROTATION)] if alt == cam else alt
            auto_fixes += 1
        scene["camera_move"] = cam
        prev_cam_moves.append(cam)

    estimated_duration_s = round(total_words / (WORDS_PER_SECOND * voice_pace), 1) if total_words else 0.0
    if estimated_duration_s < MIN_RECOMMENDED_SECONDS:
        duration_status = "too_short"
        warnings.append(
            f"Duração estimada curta ({estimated_duration_s:.0f}s). Padrão alvo entre 40s e 65s (máx. 90s)."
        )
    elif estimated_duration_s > MAX_RECOMMENDED_SECONDS:
        duration_status = "too_long"
        warnings.append(
            f"Duração estimada longa ({estimated_duration_s:.0f}s). Acima de 90s reduz retenção em Reels."
        )
    else:
        duration_status = "ok"

    n_scenes = max(1, len(scenes))
    if MIN_RECOMMENDED_SECONDS <= estimated_duration_s <= TARGET_MAX_SECONDS and len(scenes) < TARGET_MIN_SCENES:
        warnings.append(
            f"Poucas cenas ({len(scenes)}) para {estimated_duration_s:.0f}s; use {TARGET_MIN_SCENES} a {TARGET_MAX_SCENES} cenas curtas (3.5s–6.5s)."
        )
    media_coverage_pct = round((scenes_with_media / n_scenes) * 100)
    if media_coverage_pct < 25 and preset == "editorial_news":
        warnings.append("Poucas cenas com mídia real no preset editorial_news; anexe fotos/prints para fortalecer o gancho.")

    has_closing_cta = bool(scenes and isinstance(scenes[-1], dict) and scenes[-1].get("act_type") == "ClosingCTA")

    report = {
        "reel_preset": preset,
        "estimated_duration_s": estimated_duration_s,
        "max_scene_duration_s": max_scene_duration_s,
        "closing_cta_duration_s": closing_cta_duration_s,
        "slow_scene_count": slow_scene_count,
        "word_count": total_words,
        "scene_count": len(scenes),
        "duration_status": duration_status,
        "media_coverage_pct": media_coverage_pct,
        "sub_beats_total": total_sub_beats,
        "has_closing_cta": has_closing_cta,
        "auto_fixes": auto_fixes,
        "warnings": warnings,
        "passed": duration_status == "ok" and has_closing_cta,
    }
    return fixed, report
