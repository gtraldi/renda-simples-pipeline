from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

_MCP_CONFIG_CANDIDATES = (
    Path.home() / ".gemini" / "config" / "mcp_config.json",
    Path.home() / ".gemini" / "antigravity-cli" / "mcp_config.json",
)

# Credits per asset under stills-first -> image-to-video opt-in workflow
STILL_CREDITS_ESTIMATE = 0.25
CLIP_CREDITS_ESTIMATE = 2.0

_VISUAL_STYLE_SUFFIX = (
    "Vertical 9:16 editorial financial documentary B-roll, deep carbon #070D17 low-key lighting, "
    "subtle clean architectural depth of field, realistic lens motion, zero text, zero logos, zero watermarks."
)


def get_higgsfield_status() -> dict[str, Any]:
    """Reports Higgsfield MCP/API configuration status without spending credits or making network calls."""
    mcp_url = None
    for cfg_path in _MCP_CONFIG_CANDIDATES:
        if not cfg_path.is_file():
            continue
        try:
            data = json.loads(cfg_path.read_text(encoding="utf-8"))
            entry = (data.get("mcpServers") or {}).get("higgsfield")
            if isinstance(entry, dict) and entry.get("url"):
                mcp_url = str(entry["url"])
                break
        except Exception:  # noqa: BLE001
            continue

    api_key_set = bool((os.getenv("HIGGSFIELD_API_KEY") or "").strip())
    return {
        "configured": bool(mcp_url or api_key_set),
        "mcp_url": mcp_url,
        "api_key_configured": api_key_set,
        "mode": "opt_in_quote_before_spend",
        "auto_spend_enabled": False,
    }


def _scene_is_factual_evidence(scene: dict[str, Any]) -> bool:
    if scene.get("media_images") or scene.get("news_clipping") or scene.get("social_quote"):
        return True
    comp = str(scene.get("visual_component") or "")
    return comp in ("MultiImageGrid", "GuidedEvidenceTour", "NewsClipping", "SocialQuote", "ProgressiveLineChart")


def build_conceptual_broll_prompt(scene: dict[str, Any], topic: str = "") -> str:
    """Builds a topic-agnostic cinematic B-roll prompt for conceptual scenes without real-person synthesis."""
    headline = str(scene.get("headline") or "").strip()
    sub = str(scene.get("sub_label") or "").strip()
    tag = str(scene.get("tag") or "").strip()
    subject = headline or sub or topic or tag or "financial market analysis"
    return (
        f"Abstract editorial B-roll illustrating the concept '{subject[:90]}' "
        f"(context: '{topic[:70]}'), symbolic real-world environment with no identifiable real people. "
        f"{_VISUAL_STYLE_SUFFIX}"
    )


def estimate_broll_quote(
    scenes: list[dict[str, Any]],
    topic: str = "",
    max_clips: int = 3,
    stills_first: bool = True,
) -> dict[str, Any]:
    """
    Quote-Before-Spend planner: identifies conceptual scenes eligible for optional Higgsfield B-roll.
    Never spends credits automatically; returns exact credit estimate for explicit user approval.
    """
    candidates: list[dict[str, Any]] = []
    for sc in scenes or []:
        if not isinstance(sc, dict):
            continue
        if _scene_is_factual_evidence(sc):
            continue
        comp = str(sc.get("visual_component") or "")
        if comp == "KineticBeat":
            continue
        candidates.append(
            {
                "scene_index": int(sc.get("index") or (len(candidates) + 1)),
                "headline": str(sc.get("headline") or "")[:90],
                "prompt": build_conceptual_broll_prompt(sc, topic=topic),
                "estimated_credits": STILL_CREDITS_ESTIMATE if stills_first else CLIP_CREDITS_ESTIMATE,
            }
        )
        if len(candidates) >= max(1, max_clips):
            break

    total_credits = round(sum(c["estimated_credits"] for c in candidates), 2)
    status = get_higgsfield_status()
    return {
        "status": status,
        "approved_spend_required": True,
        "credits_spent": 0.0,
        "stills_first": stills_first,
        "eligible_scenes": candidates,
        "estimated_total_credits": total_credits,
        "note": (
            "Orçamento estimado em modo stills-first (0 créditos gastos até aprovação explícita). "
            "Cenas com pessoas reais, gráficos ou prints usam sempre evidência real."
        ),
    }
