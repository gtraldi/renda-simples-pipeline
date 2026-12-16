from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Optional

from src.data.media_finder import extract_entity_queries


_GENERIC_MATCH_WORDS = {
    "sobre", "como", "para", "entre", "antes", "depois", "quando", "porque", "onde",
    "brasil", "banco", "bancos", "mercado", "mercados", "economia", "financeiro", "financeira",
    "acoes", "ações", "investimento", "investimentos", "investir", "dinheiro", "renda", "valor",
    "cenario", "cenário", "analise", "análise", "impacto", "efeito", "dados", "hoje", "meses",
    "united", "states", "federal", "reserve", "central", "empresa", "empresas", "global",
    "juros", "taxa", "taxas", "preco", "preço", "precos", "preços", "risco", "riscos",
    "gestao", "gestão", "custo", "custos", "lucro", "lucros", "retorno", "volta", "nomes",
    "peso", "pratica", "prática", "simples", "guardar", "mudanca", "mudança", "poupanca", "poupança",
}


def _collect_brief_attached_urls(deliverables: list[dict[str, Any]]) -> set[str]:
    urls: set[str] = set()
    for d in deliverables:
        raw_payload = d.get("payload")
        if raw_payload is None and d.get("payload_json"):
            try:
                raw_payload = json.loads(d["payload_json"])
            except Exception:  # noqa: BLE001
                raw_payload = None
        if not isinstance(raw_payload, dict):
            continue
        containers: list[dict[str, Any]] = [raw_payload]
        if isinstance(raw_payload.get("slides"), list):
            containers.extend(s for s in raw_payload["slides"] if isinstance(s, dict))
        if isinstance(raw_payload.get("scenes"), list):
            containers.extend(s for s in raw_payload["scenes"] if isinstance(s, dict))
        for item in containers:
            for img in item.get("media_images") or []:
                if isinstance(img, dict) and img.get("url"):
                    urls.add(str(img["url"]))
    return urls


def filter_media_assets_for_brief(
    assets: list[dict[str, Any]],
    brief: dict[str, Any],
    existing_deliverables: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Returns only media assets scoped to this brief or explicitly matching its topic entities."""
    brief_id = brief.get("id")
    topic = str(brief.get("topic") or "")
    attached_urls = _collect_brief_attached_urls(existing_deliverables or [])

    entities = extract_entity_queries(topic, max_queries=6)
    entity_phrases = [e.lower() for e in entities if len(e) >= 3]
    entity_tokens = {
        tok.lower()
        for e in entities
        for tok in re.findall(r"[a-zà-ÿ0-9]+", e.lower())
        if len(tok) >= 4 and tok not in _GENERIC_MATCH_WORDS
    }
    topic_tokens = {
        tok.lower()
        for tok in re.findall(r"[a-zà-ÿ0-9]+", topic.lower())
        if len(tok) >= 5 and tok not in _GENERIC_MATCH_WORDS
    }
    match_tokens = entity_tokens | topic_tokens

    filtered: list[dict[str, Any]] = []
    for asset in assets:
        if not isinstance(asset, dict) or not asset.get("url"):
            continue
        asset_brief_id = asset.get("brief_id")
        if asset_brief_id is not None:
            if brief_id is not None and asset_brief_id == brief_id:
                filtered.append(asset)
            continue

        if str(asset["url"]) in attached_urls:
            filtered.append(asset)
            continue

        label = str(asset.get("label") or "")
        desc = str(asset.get("description") or "")
        url_tail = Path(str(asset.get("url") or "").split("?")[0]).stem
        if re.fullmatch(r"media_[a-f0-9]+", url_tail, re.IGNORECASE):
            url_tail = ""
        haystack = re.sub(
            r"\b(?:screenshot|captura|screen|shot|print|upload|image|img|logo)\b",
            " ",
            f"{label} {desc} {url_tail}".lower(),
        )
        haystack = re.sub(r"[_/.-]+", " ", haystack)

        phrase_hit = any(re.search(rf"\b{re.escape(p)}\b", haystack) for p in entity_phrases)
        token_hit = any(re.search(rf"\b{re.escape(t)}\b", haystack) for t in match_tokens)
        if phrase_hit or token_hit:
            filtered.append(asset)

    return filtered


def list_export_files(export_dir_str: Optional[str], exports_root: Path) -> dict[str, Any]:
    if not export_dir_str:
        return {"images": [], "videos": [], "caption_text": None, "files": []}
    export_dir = Path(export_dir_str)
    if not export_dir.exists():
        return {"images": [], "videos": [], "caption_text": None, "files": []}

    try:
        rel_base = export_dir.resolve().relative_to(exports_root.resolve())
    except ValueError:
        return {"images": [], "videos": [], "caption_text": None, "files": []}

    images: list[dict[str, str]] = []
    videos: list[dict[str, str]] = []
    files: list[dict[str, str]] = []
    caption_text: Optional[str] = None

    for item in sorted(export_dir.iterdir()):
        if not item.is_file():
            continue
        base_url = f"/exports/{rel_base.as_posix()}/{item.name}"
        ver_url = f"{base_url}?v={item.stat().st_mtime_ns}"
        files.append({"name": item.name, "url": base_url})
        suffix = item.suffix.lower()
        if suffix in {".png", ".jpg", ".jpeg", ".webp"}:
            images.append({"name": item.name, "url": ver_url})
        elif suffix in {".mp4", ".mov", ".webm"}:
            videos.append({"name": item.name, "url": ver_url})
        elif item.name == "caption.txt":
            caption_text = item.read_text(encoding="utf-8")

    is_reels_export = bool(videos) or export_dir.name == "reels"
    if is_reels_export:
        images = []

    return {
        "images": images,
        "videos": videos,
        "caption_text": caption_text,
        "files": files,
    }
