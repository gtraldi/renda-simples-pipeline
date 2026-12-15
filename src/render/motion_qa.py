from __future__ import annotations

import copy
import re
from typing import Any


WORDS_PER_SECOND = 2.30
MIN_RECOMMENDED_SECONDS = 40.0
MAX_RECOMMENDED_SECONDS = 150.0

_CAMERA_ROTATION = ("push_in", "pan_right", "pull_out", "focus_tour", "pan_down", "zoom_through")
_SPARSE_COMPONENTS = {"CharacterInsight", "CoinStack", "SplitMediaEditorial", "HeroThesisBoard", "MediaShowcase"}
_STATIC_WITHOUT_MEDIA = {
    "MediaShowcase",
    "SplitMediaEditorial",
    "GuidedEvidenceTour",
    "CharacterInsight",
    "CoinStack",
    "HeroThesisBoard",
}
_MOTION_ROTATION = ("AnimatedNodeNetwork", "AnimatedVersusDuel", "MechanismFlow", "SpotlightLadder", "KineticBeat")
_STOPWORDS = {
    "a", "o", "as", "os", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
    "para", "por", "com", "sem", "que", "uma", "um", "mas", "mais", "como", "isso", "esse",
    "essa", "seu", "sua", "seus", "suas", "sao", "são", "nao", "não", "voce", "você", "sobre",
}


def _pick_trigger_word(text: str) -> str | None:
    tokens = re.findall(r"[A-Za-zÀ-ÿ0-9%$.,+-]+", text or "")
    for tok in tokens:
        clean = tok.strip(".,;:!?()[]\"'").lower()
        if len(clean) >= 4 and clean not in _STOPWORDS:
            return tok.strip(".,;:!?()[]\"'")
    return tokens[0].strip(".,;:!?()[]\"'") if tokens else None


def _condense_beat_text(text: str, max_words: int = 11) -> str:
    words = re.findall(r"\S+", (text or "").strip())
    if len(words) <= max_words:
        return " ".join(words)
    return " ".join(words[:max_words]).rstrip(",;:") + "."


def _build_fallback_beats(scene: dict[str, Any]) -> list[dict[str, Any]]:
    segs = [s for s in (scene.get("spoken_segments") or []) if isinstance(s, dict) and s.get("display_text")]
    beats: list[dict[str, Any]] = []
    for idx, seg in enumerate(segs[:3]):
        disp = str(seg.get("display_text", "")).strip()
        if not disp:
            continue
        beats.append(
            {
                "text": _condense_beat_text(disp),
                "trigger_word": _pick_trigger_word(disp),
                "accent_value": scene.get("highlight_value") if idx == 0 else None,
            }
        )
    if not beats and scene.get("sub_label"):
        beats.append(
            {
                "text": str(scene["sub_label"]).strip(),
                "trigger_word": _pick_trigger_word(str(scene["sub_label"])),
                "accent_value": scene.get("highlight_value"),
            }
        )
    return beats


_SAFE_SVG_PATH_RE = re.compile(r"^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$")


def sanitize_svg_path_d(d: str | None) -> str | None:
    """Allows strictly valid SVG path command geometry (zero scripts/styles/attributes)."""
    if not d:
        return None
    cleaned = re.sub(r"\s+", " ", str(d).strip())[:600]
    if len(cleaned) < 4 or not _SAFE_SVG_PATH_RE.match(cleaned):
        return None
    if not cleaned[0] in ("M", "m"):
        return None
    return cleaned


def _build_default_generative_canvas(scene: dict[str, Any], beats: list[dict[str, Any]]) -> dict[str, Any]:
    imgs = [m for m in (scene.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
    src_beats = beats or _build_fallback_beats(scene)
    nodes: list[dict[str, Any]] = []
    connectors: list[dict[str, Any]] = []
    if imgs:
        nodes.append(
            {
                "id": "n1",
                "kind": "photo",
                "x": 28.0,
                "y": 46.0,
                "w": 36.0,
                "title": str(imgs[0].get("caption") or scene.get("tag") or "Evidência")[:28],
                "media_index": 0,
                "accent_role": "neutral",
                "motion": "spring_pop",
            }
        )
        nodes.append(
            {
                "id": "n2",
                "kind": "metric",
                "x": 72.0,
                "y": 30.0,
                "w": 38.0,
                "title": str(scene.get("sub_label") or "Destaque")[:28],
                "value": str(scene.get("highlight_value") or "Em foco")[:24],
                "glyph": "trend_up",
                "accent_role": "lime_focus",
                "motion": "slide_right",
            }
        )
        nodes.append(
            {
                "id": "n3",
                "kind": "card",
                "x": 72.0,
                "y": 72.0,
                "w": 38.0,
                "title": _condense_beat_text(str((src_beats[0] if src_beats else {}).get("text") or scene.get("headline") or ""), 7),
                "glyph": "target",
                "accent_role": "neutral",
                "motion": "slide_up",
            }
        )
        connectors = [
            {"from_id": "n1", "to_id": "n2", "curve": "bezier", "style": "pulse", "accent_role": "lime_focus"},
            {"from_id": "n2", "to_id": "n3", "curve": "straight", "style": "dashed", "accent_role": "neutral"},
        ]
    else:
        nodes.append(
            {
                "id": "n1",
                "kind": "glyph",
                "x": 25.0,
                "y": 32.0,
                "w": 30.0,
                "title": str(scene.get("highlight_value") or scene.get("tag") or "Fator")[:24],
                "glyph": "spark",
                "accent_role": "lime_focus",
                "motion": "draw_stroke",
            }
        )
        for i, b in enumerate(src_beats[:2], start=2):
            nodes.append(
                {
                    "id": f"n{i}",
                    "kind": "card",
                    "x": 72.0 if i == 2 else 50.0,
                    "y": 32.0 if i == 2 else 74.0,
                    "w": 42.0 if i == 2 else 66.0,
                    "title": _condense_beat_text(str(b.get("text") or ""), 8),
                    "badge": str(b.get("accent_value") or f"0{i - 1}"),
                    "accent_role": "lime_focus" if i == 3 else "neutral",
                    "motion": "slide_up",
                    "trigger_word": b.get("trigger_word"),
                }
            )
            connectors.append(
                {
                    "from_id": f"n{i - 1}",
                    "to_id": f"n{i}",
                    "curve": "bezier",
                    "style": "pulse",
                    "accent_role": "lime_focus",
                    "trigger_word": b.get("trigger_word"),
                }
            )
    return {
        "metaphor": str(scene.get("sub_label") or "Diagrama editorial conectado")[:60],
        "backdrop_shapes": [{"kind": "radar_rings", "accent_role": "neutral"}],
        "nodes": nodes,
        "connectors": connectors,
    }


_VALID_SCENE_LAYOUTS = (
    "radial_gauge",
    "balance_scale",
    "concentric_ripple",
    "vertical_pillars",
    "funnel_flow",
    "connected_canvas",
)


def _pick_alternate_scene_layout(canvas: dict[str, Any], prev_layout: str | None) -> str:
    nodes = [n for n in (canvas.get("nodes") or []) if isinstance(n, dict)]
    has_pct = any(
        str(n.get("kind") or "") in ("gauge", "metric")
        or "%" in str(n.get("value") or "")
        or n.get("gauge_pct") is not None
        for n in nodes
    )
    has_balance = any(str(n.get("kind") or "") == "balance" for n in nodes) or len(nodes) == 2

    candidates: list[str] = []
    if has_pct:
        candidates.append("radial_gauge")
    if has_balance:
        candidates.append("balance_scale")
    if len(nodes) >= 3:
        candidates.append("concentric_ripple")
    candidates.extend(["vertical_pillars", "funnel_flow", "radial_gauge", "balance_scale", "concentric_ripple", "connected_canvas"])

    for cand in candidates:
        if cand != prev_layout:
            return cand
    return "radial_gauge"


def _extract_scene_last_word(scene: dict[str, Any]) -> str:
    segs = scene.get("spoken_segments") or []
    txt = " ".join(
        str(s.get("spoken_text") or s.get("display_text") or "")
        for s in segs
        if isinstance(s, dict)
    )
    tokens = re.findall(r"[A-Za-zÀ-ÿ0-9%$.,+-]+", txt)
    return tokens[-1].strip(".,;:!?()[]\"'").lower() if tokens else ""


def sanitize_and_layout_motion_canvas(canvas: dict[str, Any], scene: dict[str, Any]) -> dict[str, Any]:
    """Enforces 80/15/5 brand token rules, safe SVG geometry, and deterministic anti-collision spacing."""
    out = copy.deepcopy(canvas) if isinstance(canvas, dict) else {}
    raw_layout = str(out.get("scene_layout") or "connected_canvas").strip().lower()
    scene_layout = raw_layout if raw_layout in _VALID_SCENE_LAYOUTS else "connected_canvas"
    raw_nodes = [n for n in (out.get("nodes") or []) if isinstance(n, dict)][:6]
    imgs_count = len([m for m in (scene.get("media_images") or []) if isinstance(m, dict) and m.get("url")])
    last_word = _extract_scene_last_word(scene)

    nodes: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    lime_count = 0
    for idx, n in enumerate(raw_nodes, start=1):
        nid = str(n.get("id") or f"n{idx}").strip() or f"n{idx}"
        if nid in seen_ids:
            nid = f"n{idx}"
        seen_ids.add(nid)
        w = max(22.0, min(82.0, float(n.get("w") or 38.0)))
        if len(raw_nodes) >= 3 and scene_layout == "connected_canvas":
            w = max(24.0, min(44.0, w))
        half_w = w / 2.0
        min_x = max(14.0, half_w + 2.0)
        max_x = min(86.0, 100.0 - half_w - 2.0)
        x = max(min_x, min(max_x, float(n.get("x") if n.get("x") is not None else 50.0)))
        y = max(15.0, min(85.0, float(n.get("y") if n.get("y") is not None else 50.0)))

        role = str(n.get("accent_role") or "neutral").strip().lower()
        if role not in ("neutral", "lime_focus", "danger_rose", "paper_contrast"):
            role = "neutral"
        if role == "lime_focus":
            lime_count += 1
            if lime_count > 2:
                role = "neutral"

        kind = str(n.get("kind") or "card").strip().lower()
        if kind == "photo" and imgs_count == 0:
            kind = "card"
        media_idx = n.get("media_index")
        if kind == "photo":
            try:
                mi = int(media_idx or 0)
            except (TypeError, ValueError):
                mi = 0
            media_idx = max(0, min(imgs_count - 1, mi))

        tw = n.get("trigger_word")
        if idx == 1:
            # Frame-0 visual anchor: first node ALWAYS appears immediately (never blank canvas)
            tw = None
        elif isinstance(tw, str) and last_word:
            tw_clean = tw.strip(".,;:!?()[]\"'").lower()
            if tw_clean == last_word:
                tw = None

        node_clean = dict(n)
        node_clean.update(
            {
                "id": nid,
                "kind": kind,
                "x": round(x, 1),
                "y": round(y, 1),
                "w": round(w, 1),
                "accent_role": role,
                "media_index": media_idx if kind == "photo" else None,
                "svg_path": sanitize_svg_path_d(n.get("svg_path")),
                "trigger_word": tw,
            }
        )
        nodes.append(node_clean)

    # Deterministic 4-pass bounding-box repulsion so two generative nodes NEVER collide
    for _ in range(4):
        for i in range(len(nodes)):
            for j in range(i + 1, len(nodes)):
                a, b = nodes[i], nodes[j]
                req_dx = (a["w"] + b["w"]) * 0.54 + 6.0
                req_dy = 34.0
                dx = b["x"] - a["x"]
                dy = b["y"] - a["y"]
                if abs(dx) < req_dx and abs(dy) < req_dy:
                    if abs(dy) <= abs(dx) and req_dy - abs(dy) <= req_dx - abs(dx):
                        push_y = (req_dy - abs(dy)) * 0.55 + 1.0
                        sign = 1.0 if dy >= 0 else -1.0
                        a["y"] = max(15.0, min(85.0, a["y"] - sign * push_y))
                        b["y"] = max(15.0, min(85.0, b["y"] + sign * push_y))
                    else:
                        push_x = (req_dx - abs(dx)) * 0.52 + 1.0
                        sign = 1.0 if dx >= 0 else -1.0
                        a_half, b_half = a["w"] / 2.0 + 2.0, b["w"] / 2.0 + 2.0
                        a["x"] = max(max(14.0, a_half), min(min(86.0, 100.0 - a_half), a["x"] - sign * push_x))
                        b["x"] = max(max(14.0, b_half), min(min(86.0, 100.0 - b_half), b["x"] + sign * push_x))

    for n in nodes:
        n["x"] = round(n["x"], 1)
        n["y"] = round(n["y"], 1)

    nodes_by_id = {n["id"]: n for n in nodes}
    clean_conns = []
    for c in (out.get("connectors") or [])[:6]:
        if not isinstance(c, dict):
            continue
        fid, tid = str(c.get("from_id") or ""), str(c.get("to_id") or "")
        if fid in nodes_by_id and tid in nodes_by_id and fid != tid:
            cc = dict(c)
            if cc.get("label"):
                a, b = nodes_by_id[fid], nodes_by_id[tid]
                gap_x = max(0.0, abs(b["x"] - a["x"]) - (a["w"] + b["w"]) * 0.5)
                gap_y = max(0.0, abs(b["y"] - a["y"]) - 22.0)
                clear_gap = (gap_x ** 2 + gap_y ** 2) ** 0.5
                if clear_gap < 26.0:
                    cc["label"] = None
            clean_conns.append(cc)

    clean_shapes = []
    for sh in (out.get("backdrop_shapes") or [])[:3]:
        if not isinstance(sh, dict):
            continue
        sc = dict(sh)
        if sc.get("kind") == "custom_svg_path":
            safe_d = sanitize_svg_path_d(sc.get("path_d"))
            if not safe_d:
                continue
            sc["path_d"] = safe_d
        clean_shapes.append(sc)

    return {
        "scene_layout": scene_layout,
        "metaphor": str(out.get("metaphor") or "").strip()[:80] or None,
        "backdrop_shapes": clean_shapes,
        "nodes": nodes,
        "connectors": clean_conns,
    }


def _split_kinetic_lines(headline: str) -> list[str]:
    clean = re.sub(r"==|\*\*", "", (headline or "").strip())
    words = clean.split()
    if len(words) <= 4:
        return [clean] if clean else ["Destaque"]
    mid = max(2, len(words) // 2)
    return [" ".join(words[:mid]), " ".join(words[mid:])]


def _hydrate_vector_visual_data(comp: str, scene: dict[str, Any], beats: list[dict[str, Any]]) -> dict[str, Any]:
    vd = dict(scene.get("visual_data") or {})
    if comp == "KineticBeat":
        if not vd.get("lines"):
            vd["lines"] = _split_kinetic_lines(str(scene.get("headline") or ""))
        if not vd.get("theme"):
            vd["theme"] = "lime" if scene.get("surface_theme") == "lime" else "dark"
    elif comp == "AnimatedNodeNetwork":
        if not vd.get("center_label"):
            vd["center_label"] = str(scene.get("highlight_value") or scene.get("sub_label") or scene.get("tag") or "NÚCLEO")[:26]
        if not vd.get("nodes"):
            src = beats or _build_fallback_beats(scene)
            vd["nodes"] = [
                {
                    "title": _condense_beat_text(str(b.get("text") or ""), 4),
                    "detail": _condense_beat_text(str(b.get("text") or ""), 9),
                    "badge": str(b.get("accent_value") or f"0{i + 1}"),
                }
                for i, b in enumerate(src[:4])
            ]
    elif comp == "AnimatedVersusDuel":
        if not (vd.get("left_label") and vd.get("right_label")):
            vd.setdefault("left_label", str(vd.get("nominal_label") or "Fator Base"))
            vd.setdefault("left_value", str(vd.get("nominal_value") or "Menor peso"))
            vd.setdefault("left_share", 28)
            vd.setdefault("right_label", str(vd.get("real_label") or "Fator Decisivo"))
            vd.setdefault("right_value", str(vd.get("real_value") or scene.get("highlight_value") or "Alto impacto"))
            vd.setdefault("right_share", 72)
            vd.setdefault("verdict", str(scene.get("sub_label") or "O mercado precifica o que move resultado"))
    elif comp == "MechanismFlow":
        if not vd.get("nodes"):
            src = beats or _build_fallback_beats(scene)
            vd["nodes"] = [
                {
                    "title": f"Etapa 0{i + 1}",
                    "detail": _condense_beat_text(str(b.get("text") or ""), 10),
                    "badge": f"0{i + 1}",
                }
                for i, b in enumerate(src[:3])
            ]
    return vd


def _enforce_exponential_curve_honesty(scene: dict[str, Any]) -> bool:
    """Ensures illustrative ProgressiveLineChart curves labeled exponential actually accelerate upward."""
    vd = scene.get("visual_data")
    if not isinstance(vd, dict):
        return False
    pts = vd.get("points")
    if not isinstance(pts, list) or len(pts) < 3:
        return False
    text_blob = " ".join(
        [
            str(scene.get("headline") or ""),
            str(scene.get("sub_label") or ""),
            str(scene.get("highlight_value") or ""),
            str(vd.get("title") or ""),
            str(vd.get("end_label") or ""),
            " ".join(str(s.get("display_text") or "") for s in (scene.get("spoken_segments") or []) if isinstance(s, dict)),
        ]
    ).lower()
    if "exponencial" not in text_blob and "acelera" not in text_blob:
        return False
    vals = []
    for p in pts:
        if not isinstance(p, dict) or not isinstance(p.get("value"), (int, float)):
            return False
        vals.append(float(p["value"]))
    deltas = [vals[i + 1] - vals[i] for i in range(len(vals) - 1)]
    is_accelerating = all(d > 0 for d in deltas) and all(deltas[i + 1] > deltas[i] * 1.15 for i in range(len(deltas) - 1))
    if is_accelerating:
        return False
    start_v = max(10.0, vals[0])
    end_v = max(start_v * 3.0, vals[-1])
    n = len(pts)
    for i, p in enumerate(pts):
        t = i / max(1, n - 1)
        shaped = start_v + (end_v - start_v) * ((2.6 ** (t * 2.2) - 1.0) / (2.6 ** 2.2 - 1.0))
        p["value"] = round(shaped, 1)
    return True


def _strip_invented_100pct_timeline(scene: dict[str, Any], beats: list[dict[str, Any]]) -> bool:
    """Replaces arbitrary 0%->100% TimelineCounter when 100% is absent from speech."""
    if scene.get("visual_component") != "TimelineCounter":
        return False
    vd = scene.get("visual_data") or {}
    if not (vd.get("suffix") == "%" and float(vd.get("end_value") or 0) == 100.0):
        return False
    spoken = " ".join(
        str(s.get("display_text") or "") for s in (scene.get("spoken_segments") or []) if isinstance(s, dict)
    ).lower()
    if "100%" in spoken or "cem por cento" in spoken:
        return False
    scene["visual_component"] = "MechanismFlow"
    scene["visual_data"] = _hydrate_vector_visual_data("MechanismFlow", scene, beats)
    return True


def audit_and_autofix_reels_payload(payload: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Deterministic Pre-Flight Anti-Slideshow QA Gate for Reels.
    - Routes 2..4 attached images to MultiImageGrid so every photo appears.
    - Eliminates static empty cards when a scene has no media, enforcing mode-specific choreography.
    - Guarantees zero blank-space sparse scenes and enforces camera/component variety.
    - Checks flexible editorial duration guardrails (40s to 150s / 2m30s).
    """
    fixed = copy.deepcopy(payload)
    scenes = fixed.get("scenes") or []
    direction_mode = str(fixed.get("direction_mode") or "explainer_editorial").strip().lower()
    warnings: list[str] = []

    total_words = 0
    scenes_with_media = 0
    total_sub_beats = 0
    auto_fixes = 0
    prev_cam_moves: list[str] = []
    prev_comp: str | None = None
    prev_scene_layout: str | None = None

    for idx, scene in enumerate(scenes):
        if not isinstance(scene, dict):
            continue
        scene["prop_id"] = None

        segs = scene.get("spoken_segments") or []
        scene_words = sum(
            len(re.findall(r"\S+", str(s.get("spoken_text") or s.get("display_text") or "")))
            for s in segs
            if isinstance(s, dict)
        )
        total_words += scene_words

        imgs = [m for m in (scene.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
        if len(imgs) >= 2:
            scenes_with_media += 1
            if scene.get("visual_component") in ("MediaShowcase", "SplitMediaEditorial", "CharacterInsight", "HeroThesisBoard"):
                scene["visual_component"] = "MultiImageGrid"
                auto_fixes += 1
        elif len(imgs) == 1:
            scenes_with_media += 1
            first_img = imgs[0]
            ar = first_img.get("aspect_ratio")
            mtype = str(first_img.get("media_type") or "").lower()
            if scene.get("visual_component") == "MultiImageGrid":
                if (
                    mtype in ("screenshot", "chart", "logo")
                    or first_img.get("fit_mode") == "contain"
                    or (isinstance(ar, (int, float)) and ar < 1.15)
                ):
                    scene["visual_component"] = "GuidedEvidenceTour"
                else:
                    scene["visual_component"] = "SplitMediaEditorial"
                auto_fixes += 1
            elif (
                isinstance(ar, (int, float))
                and ar >= 1.15
                and mtype not in ("screenshot", "chart", "logo")
                and scene.get("visual_component") in ("MediaShowcase", "CharacterInsight", "CoinStack")
            ):
                scene["visual_component"] = "SplitMediaEditorial"
                auto_fixes += 1

        comp = str(scene.get("visual_component") or "HeroThesisBoard")
        beats = [b for b in (scene.get("visual_beats") or []) if isinstance(b, dict) and b.get("text")]
        if not beats and (comp in _SPARSE_COMPONENTS or len(segs) >= 2):
            beats = _build_fallback_beats(scene)
            if beats:
                scene["visual_beats"] = beats
                auto_fixes += 1
        total_sub_beats += len(beats)

        if comp == "ProgressiveLineChart" and _enforce_exponential_curve_honesty(scene):
            auto_fixes += 1
        if _strip_invented_100pct_timeline(scene, beats):
            comp = str(scene.get("visual_component"))
            auto_fixes += 1

        # Sanitize & enforce anti-collision + 80/15/5 brand token rules on GenerativeMotion scenes
        if comp == "GenerativeMotion":
            raw_canvas = scene.get("motion_canvas")
            if not isinstance(raw_canvas, dict) or not raw_canvas.get("nodes"):
                raw_canvas = _build_default_generative_canvas(scene, beats)
                auto_fixes += 1
            cleaned_canvas = sanitize_and_layout_motion_canvas(raw_canvas, scene)
            if prev_scene_layout is not None and cleaned_canvas.get("scene_layout") == prev_scene_layout:
                cleaned_canvas["scene_layout"] = _pick_alternate_scene_layout(cleaned_canvas, prev_scene_layout)
                auto_fixes += 1
            scene["motion_canvas"] = cleaned_canvas
            prev_scene_layout = cleaned_canvas.get("scene_layout")
        elif isinstance(scene.get("motion_canvas"), dict) and scene["motion_canvas"].get("nodes"):
            scene["motion_canvas"] = sanitize_and_layout_motion_canvas(scene["motion_canvas"], scene)

        # Upgrade static / image-less scenes into real motion choreography based on direction_mode
        if not imgs:
            if direction_mode == "kinetic_punch" and comp in (_STATIC_WITHOUT_MEDIA | {"RateMagnifier"}):
                new_comp = "AnimatedVersusDuel" if comp == "RateMagnifier" else "KineticBeat"
                if new_comp == prev_comp:
                    new_comp = "AnimatedVersusDuel" if new_comp == "KineticBeat" else "KineticBeat"
                scene["visual_component"] = new_comp
                if new_comp == "KineticBeat" and scene.get("surface_theme") in (None, "", "auto"):
                    scene["surface_theme"] = "lime" if idx % 2 == 1 else "dark"
                scene["visual_data"] = _hydrate_vector_visual_data(new_comp, scene, beats)
                comp = new_comp
                auto_fixes += 1
            elif comp == "RateMagnifier" and direction_mode == "motion_graphics":
                scene["visual_component"] = "AnimatedVersusDuel"
                scene["visual_data"] = _hydrate_vector_visual_data("AnimatedVersusDuel", scene, beats)
                comp = "AnimatedVersusDuel"
                auto_fixes += 1
            elif comp in _STATIC_WITHOUT_MEDIA:
                # Pick a lively vector visual instead of a dead empty box
                if idx == 0 or idx == len(scenes) - 1:
                    cand = "KineticBeat"
                else:
                    cand = _MOTION_ROTATION[idx % len(_MOTION_ROTATION)]
                if cand == prev_comp:
                    cand = _MOTION_ROTATION[(idx + 1) % len(_MOTION_ROTATION)]
                scene["visual_component"] = cand
                scene["visual_data"] = _hydrate_vector_visual_data(cand, scene, beats)
                comp = cand
                auto_fixes += 1

        prev_comp = comp

        cam = str(scene.get("camera_move") or "push_in").strip()
        if cam not in _CAMERA_ROTATION:
            cam = _CAMERA_ROTATION[idx % len(_CAMERA_ROTATION)]
        if len(prev_cam_moves) >= 2 and prev_cam_moves[-1] == cam and prev_cam_moves[-2] == cam:
            next_idx = (idx + 1) % len(_CAMERA_ROTATION)
            alt = _CAMERA_ROTATION[next_idx]
            if alt == cam:
                alt = _CAMERA_ROTATION[(next_idx + 1) % len(_CAMERA_ROTATION)]
            cam = alt
            auto_fixes += 1
        scene["camera_move"] = cam
        prev_cam_moves.append(cam)

    estimated_duration_s = round(total_words / WORDS_PER_SECOND, 1) if total_words else 0.0
    if estimated_duration_s < MIN_RECOMMENDED_SECONDS:
        duration_status = "too_short"
        warnings.append(
            f"Duração estimada curta ({estimated_duration_s:.0f}s). Recomendado entre 40s e 2m30s para desenvolver o tema com profundidade."
        )
    elif estimated_duration_s > MAX_RECOMMENDED_SECONDS:
        duration_status = "too_long"
        warnings.append(
            f"Duração estimada longa ({estimated_duration_s:.0f}s). Acima de 2m30s pode perder retenção em Reels."
        )
    else:
        duration_status = "ok"

    n_scenes = max(1, len(scenes))
    media_coverage_pct = round((scenes_with_media / n_scenes) * 100)
    if media_coverage_pct < 25 and direction_mode not in ("kinetic_punch", "motion_graphics"):
        warnings.append("Poucas cenas com mídia real; clique em 'Buscar imagem web' nas cenas-chave para enriquecer o visual.")

    report = {
        "estimated_duration_s": estimated_duration_s,
        "word_count": total_words,
        "scene_count": len(scenes),
        "duration_status": duration_status,
        "media_coverage_pct": media_coverage_pct,
        "sub_beats_total": total_sub_beats,
        "auto_fixes": auto_fixes,
        "warnings": warnings,
        "passed": duration_status == "ok",
    }
    return fixed, report
