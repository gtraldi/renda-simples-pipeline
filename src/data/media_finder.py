from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import html
import json
import mimetypes
from pathlib import Path
import re
import shutil
import subprocess
from typing import Any, Optional
from urllib.parse import quote

import requests

from src.data.media_inspector import fetch_remote_image_bytes, inspect_media_file


_AGENT_REACH_BIN = Path("/Users/gtraldi/.local/bin/agent-reach")
_BAD_COMMONS_EXTS = (".pdf", ".djvu", ".tif", ".tiff", ".ogg", ".ogv", ".webm", ".mp4")


_USER_AGENT = "RendaSimplesStudio/1.0 (https://rendasimples.com.br; contato@rendasimples.com.br)"

# Common Portuguese stopwords / non-entity tokens we avoid querying on Wikipedia
_STOPWORDS = {
    "a", "o", "os", "as", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
    "por", "para", "com", "sem", "sobre", "entre", "após", "apos", "antes", "como", "que", "e", "ou",
    "alta", "baixa", "queda", "subida", "foco", "mercado", "mercados", "economia", "preço", "preco", "precos",
    "barril", "dólar", "dolar", "pib", "fiscal", "selic", "cdi", "cdb", "lci", "lca", "poupança", "poupanca",
    "hoje", "ontem", "amanhã", "amanha", "volta", "nomes", "peso", "tecnologia", "defendem", "opera",
    "prévia", "previa", "mantém", "mantem", "reduz", "sobe", "cai", "vai",
    "vale", "quando", "qual", "quais", "entenda", "saiba", "veja", "quanto", "porque", "onde", "quem",
    "brasil", "banco", "bancos", "dinheiro", "investir", "investimento", "investimentos", "renda",
    "fixa", "ação", "acao", "ações", "acoes", "lucro", "balanço", "balanco", "dividendo", "dividendos",
    "juros", "taxa", "taxas", "carteira", "análise", "analise", "impacto", "cenário", "cenario",
}


_KNOWN_ENTITY_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(?:banco do brasil|bbas3)\b", re.IGNORECASE), "Banco do Brasil"),
    (re.compile(r"\b(?:ita[úu](?:\s+unibanco)?|itub4|itub3)\b", re.IGNORECASE), "Itaú Unibanco"),
    (re.compile(r"\b(?:(?:banco\s+)?bradesco|bbdc4|bbdc3)\b", re.IGNORECASE), "Banco Bradesco"),
    (re.compile(r"\b(?:nubank|nu\s+holdings|roxo34)\b", re.IGNORECASE), "Nubank"),
    (re.compile(r"\b(?:btg(?:\s+pactual)?|bpac11)\b", re.IGNORECASE), "BTG Pactual"),
    (re.compile(r"\b(?:santander(?:\s+brasil)?|sanb11)\b", re.IGNORECASE), "Santander Brasil"),
    (re.compile(r"\b(?:banco central(?:\s+do\s+brasil)?|copom)\b", re.IGNORECASE), "Banco Central do Brasil"),
    (re.compile(r"\btesouro\s+direto\b", re.IGNORECASE), "Tesouro Direto"),
    (re.compile(r"\b(?:petrobras|petr4|petr3)\b", re.IGNORECASE), "Petrobras"),
    (re.compile(r"\b(?:vale3|vale5|vale\s+s\.?a\.?)\b", re.IGNORECASE), "Vale S.A."),
    (re.compile(r"\b(?:weg|wege3)\b", re.IGNORECASE), "WEG"),
    (re.compile(r"\b(?:ambev|abev3)\b", re.IGNORECASE), "Ambev"),
    (re.compile(r"\b(?:b3|ibovespa)\b", re.IGNORECASE), "B3"),
    (re.compile(r"\b(?:eua|estados unidos)\b", re.IGNORECASE), "United States"),
    (re.compile(r"\b(?:fed|fomc)\b", re.IGNORECASE), "Federal Reserve"),
    (re.compile(r"\bopep\b", re.IGNORECASE), "OPEC"),
    (re.compile(r"\bnvidia\b", re.IGNORECASE), "Nvidia"),
    (re.compile(r"\b(?:elon\s+musk|musk)\b", re.IGNORECASE), "Elon Musk"),
    (re.compile(r"\bapple\b", re.IGNORECASE), "Apple"),
    (re.compile(r"\bamazon\b", re.IGNORECASE), "Amazon"),
    (re.compile(r"\bgoogle\b", re.IGNORECASE), "Google"),
    (re.compile(r"\bmicrosoft\b", re.IGNORECASE), "Microsoft"),
    (re.compile(r"\bopenai\b", re.IGNORECASE), "OpenAI"),
    (re.compile(r"\bbitcoin\b", re.IGNORECASE), "Bitcoin"),
]


def extract_entity_queries(topic: str, max_queries: int = 4) -> list[str]:
    """Extracts candidate proper-noun phrases / entities from the topic for public image lookup."""
    queries: list[str] = []

    for pattern, canonical in _KNOWN_ENTITY_PATTERNS:
        if pattern.search(topic) and canonical not in queries:
            queries.append(canonical)

    # Match multi-word capitalized phrases (e.g. 'Jensen Huang', 'Banco do Brasil', 'Estados Unidos')
    for m in re.finditer(r"\b([A-ZÀ-Ý][a-zà-ÿ0-9]+(?:\s+(?:de|da|do|dos|das)?\s*[A-ZÀ-Ý][a-zà-ÿ0-9]+)*)\b", topic):
        phrase = m.group(1).strip()
        lower_phrase = phrase.lower()
        if lower_phrase in _STOPWORDS or len(phrase) < 3:
            continue
        # Avoid matching "Vale" in "Vale a pena" or "Vale investir"
        if lower_phrase == "vale":
            after = topic[m.end() :].lower().lstrip()
            if after.startswith(("a pena", "muito", "pouco", "cada", "investir")):
                continue
        # Strip leading stopword if sentence started with e.g. "Como Banco do Brasil"
        words = phrase.split()
        while len(words) > 1 and words[0].lower() in _STOPWORDS:
            words = words[1:]
        phrase = " ".join(words).strip()
        if not phrase or phrase.lower() in _STOPWORDS or len(phrase) < 3:
            continue
        canonical = _normalize_query_alias(phrase)
        if canonical not in queries:
            queries.append(canonical)

    return queries[:max_queries]


def _fetch_wikipedia_thumbnail(query: str, lang: str = "en", timeout_s: float = 4.5) -> dict[str, Any] | None:
    """Queries Wikipedia REST summary/search API for a clean public portrait/logo thumbnail."""
    headers = {"User-Agent": _USER_AGENT}
    search_url = (
        f"https://{lang}.wikipedia.org/w/api.php"
        f"?action=query&list=search&srsearch={quote(query)}&srlimit=1&format=json"
    )
    try:
        resp = requests.get(search_url, headers=headers, timeout=timeout_s)
        resp.raise_for_status()
        hits = resp.json().get("query", {}).get("search", [])
        if not hits:
            return None
        title = hits[0]["title"]
        sum_url = f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{quote(title)}"
        s_resp = requests.get(sum_url, headers=headers, timeout=timeout_s)
        if s_resp.status_code != 200:
            return None
        s_data = s_resp.json()
        thumb = (s_data.get("originalimage") or s_data.get("thumbnail") or {}).get("source")
        if not thumb:
            return None
        return {
            "url": thumb,
            "title": s_data.get("title") or title,
            "caption": s_data.get("title") or title,
            "source": f"Wikipedia ({lang.upper()})",
        }
    except Exception:  # noqa: BLE001
        return None


def _extract_og_image(article_url: str, timeout_s: float = 4.0) -> str | None:
    if not article_url or not article_url.startswith(("http://", "https://")):
        return None
    try:
        resp = requests.get(article_url, headers={"User-Agent": _USER_AGENT}, timeout=timeout_s)
        if resp.status_code != 200:
            return None
        text = resp.text[:40000]
        m = re.search(
            r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\']([^"\']+)["\']',
            text,
            re.IGNORECASE,
        )
        if not m:
            m = re.search(
                r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\']',
                text,
                re.IGNORECASE,
            )
        return html.unescape(m.group(1).strip()) if m else None
    except Exception:  # noqa: BLE001
        return None


def _normalize_query_alias(term: str) -> str:
    aliases = {
        "musk": "Elon Musk",
        "eua": "United States",
        "fed": "Federal Reserve",
        "bc": "Banco Central do Brasil",
        "bcb": "Banco Central do Brasil",
        "bb": "Banco do Brasil",
        "bbas3": "Banco do Brasil",
        "itau": "Itaú Unibanco",
        "itaú": "Itaú Unibanco",
        "itub4": "Itaú Unibanco",
        "bbdc4": "Banco Bradesco",
        "bradesco": "Banco Bradesco",
        "btg": "BTG Pactual",
        "bpac11": "BTG Pactual",
        "roxo34": "Nubank",
        "nubank": "Nubank",
        "sanb11": "Santander Brasil",
        "petr4": "Petrobras",
        "vale3": "Vale S.A.",
        "wege3": "WEG",
        "abev3": "Ambev",
    }
    return aliases.get(term.lower(), term)


def parse_media_queries(raw_query: str, max_queries: int = 5) -> list[tuple[str, bool]]:
    """Splits natural-language or comma-separated image queries into `(entity, prefer_logo)` pairs."""
    text = (raw_query or "").strip()
    if not text:
        return []

    chunks: list[str] = []
    for part in re.split(r"[,;\n|]+", text):
        subparts = re.split(
            r"\s+e\s+(?=(?:buscar|procurar|achar|quero|mostrar|logo|logotipo|marca|escudo|s[íi]mbolo|imagens?|fotos?|retrato|[A-ZÀ-Ý]))",
            part.strip(),
            flags=re.IGNORECASE,
        )
        chunks.extend(subparts)

    filler_re = re.compile(
        r"^(?:buscar|procurar|achar|quero|adicionar|colocar|mostrar|ver|"
        r"imagens|imagem|fotos|foto|retratos|retrato|"
        r"logotipos|logotipo|logos|logo|marcas|marca|escudos|escudo|s[íi]mbolos|s[íi]mbolo|"
        r"de|do|da|dos|das|e|a|o|as|os|um|uma)\b[\s:.-]*",
        re.IGNORECASE,
    )
    trailing_filler_re = re.compile(
        r"[\s:.-]+(?:logo|logotipo|imagem|imagens|foto|fotos|png|svg)$",
        re.IGNORECASE,
    )

    parsed: list[tuple[str, bool]] = []
    seen: set[tuple[str, bool]] = set()
    for raw_chunk in chunks:
        chunk = raw_chunk.strip(" .,;:\"'!?-")
        if not chunk:
            continue
        prefer_logo = bool(re.search(r"\b(?:logo|logotipo|marca|escudo|s[íi]mbolo)\b", chunk, re.IGNORECASE))

        cleaned = chunk
        for _ in range(6):
            next_cleaned = filler_re.sub("", cleaned).strip(" .,;:\"'!?-")
            if next_cleaned == cleaned:
                break
            cleaned = next_cleaned
        cleaned = trailing_filler_re.sub("", cleaned).strip(" .,;:\"'!?-")
        if not cleaned:
            continue

        cleaned = _normalize_query_alias(cleaned)
        key = (cleaned.lower(), prefer_logo)
        if key not in seen:
            seen.add(key)
            parsed.append((cleaned, prefer_logo))
        if len(parsed) >= max_queries:
            break

    return parsed


def _fetch_commons_thumbnail(
    query: str,
    prefer_logo: bool = False,
    timeout_s: float = 4.5,
) -> dict[str, Any] | None:
    """Queries Wikimedia Commons File namespace for logos or clean public photos."""
    headers = {"User-Agent": _USER_AGENT}
    search_terms = [f"{query} logo.svg", f"{query} logo"] if prefer_logo else [query]
    for term in search_terms:
        try:
            resp = requests.get(
                "https://commons.wikimedia.org/w/api.php",
                params={
                    "action": "query",
                    "generator": "search",
                    "gsrnamespace": 6,
                    "gsrsearch": term,
                    "gsrlimit": 6,
                    "prop": "imageinfo",
                    "iiprop": "url|mime|size",
                    "iiurlwidth": 1440,
                    "format": "json",
                },
                headers=headers,
                timeout=timeout_s,
            )
            resp.raise_for_status()
            pages = (resp.json().get("query") or {}).get("pages") or {}
            ordered = sorted(pages.values(), key=lambda p: p.get("index", 999))
            for page in ordered:
                info_list = page.get("imageinfo") or []
                if not info_list:
                    continue
                info = info_list[0]
                mime = (info.get("mime") or "").lower()
                if not mime.startswith("image/"):
                    continue
                raw_title = (page.get("title") or query).removeprefix("File:")
                if raw_title.lower().endswith(_BAD_COMMONS_EXTS):
                    continue
                if not prefer_logo:
                    w = int(info.get("width") or 0)
                    h = int(info.get("height") or 0)
                    if w and h and (w < 450 or h < 300):
                        continue
                thumb = info.get("thumburl") or info.get("url")
                if not thumb:
                    continue
                clean_title = re.sub(r"\.[a-z0-9]{2,5}$", "", raw_title, flags=re.IGNORECASE).replace("_", " ")
                return {
                    "url": thumb,
                    "title": f"Logo {query}" if prefer_logo else clean_title[:60],
                    "caption": query if prefer_logo else clean_title[:40],
                    "source": "Wikimedia Commons",
                }
        except Exception:  # noqa: BLE001
            continue
    return None


def _search_exa_articles_via_agent_reach(
    query: str,
    limit: int = 3,
    timeout_s: float = 4.5,
) -> list[dict[str, str]]:
    """Uses local agent-reach Exa semantic search to discover editorial news og:images cleanly."""
    bin_path = str(_AGENT_REACH_BIN) if _AGENT_REACH_BIN.is_file() else shutil.which("agent-reach")
    if not bin_path or not query.strip():
        return []
    try:
        proc = subprocess.run(
            [bin_path, "web", "search", query.strip(), "--limit", str(limit)],
            capture_output=True,
            text=True,
            timeout=timeout_s,
            check=False,
        )
        if proc.returncode != 0 or not proc.stdout.strip():
            return []
        data = json.loads(proc.stdout.strip().splitlines()[-1])
        if not data.get("ok"):
            return []
        hits: list[dict[str, str]] = []
        for item in (data.get("items") or [])[:limit]:
            url = str(item.get("url") or "").strip()
            if not url.startswith(("http://", "https://")) or url.endswith((".md", ".pdf")):
                continue
            og = _extract_og_image(url, timeout_s=3.0)
            if og and og.startswith(("http://", "https://")):
                title = str(item.get("title") or query)[:72]
                hits.append({"url": og, "title": title, "caption": title[:44], "source": "Web Editorial"})
                if len(hits) >= 2:
                    break
        return hits
    except Exception:  # noqa: BLE001
        return []


def suggest_media_for_brief(
    topic: str,
    news_context: list[dict[str, Any]] | None = None,
    extra_query: str | None = None,
) -> list[dict[str, str]]:
    """Suggests public thumbnails (Wikipedia/Wikimedia Commons + matching article og:image) for a story."""
    results: list[dict[str, str]] = []
    seen_urls: set[str] = set()

    if extra_query and extra_query.strip():
        query_specs = parse_media_queries(extra_query)
        if not query_specs:
            query_specs = [(q, False) for q in (extract_entity_queries(extra_query) or [extra_query.strip()])]
    else:
        query_specs = [(q, False) for q in extract_entity_queries(topic)]

    for q, prefer_logo in query_specs[:5]:
        if prefer_logo:
            hit = (
                _fetch_commons_thumbnail(q, prefer_logo=True)
                or _fetch_wikipedia_thumbnail(q, lang="en")
                or _fetch_wikipedia_thumbnail(q, lang="pt")
            )
        else:
            hit = (
                _fetch_wikipedia_thumbnail(q, lang="pt")
                or _fetch_wikipedia_thumbnail(q, lang="en")
                or _fetch_commons_thumbnail(q, prefer_logo=False)
            )
        if hit and hit["url"] not in seen_urls:
            seen_urls.add(hit["url"])
            results.append(hit)

    if not extra_query and news_context:
        topic_words = {w.lower() for w in re.findall(r"\w{4,}", topic)}
        for article in news_context[:5]:
            title = article.get("title") or ""
            link = article.get("link") or ""
            art_words = {w.lower() for w in re.findall(r"\w{4,}", title)}
            overlap = len(topic_words & art_words)
            if overlap >= 2 or title.lower() in topic.lower():
                og = _extract_og_image(link)
                if og and og not in seen_urls:
                    seen_urls.add(og)
                    results.append(
                        {
                            "url": og,
                            "title": title[:80],
                            "caption": article.get("source") or "Notícia",
                            "source": article.get("source") or "Notícia",
                        }
                    )
                break

    if not results and (extra_query or topic):
        for exa_hit in _search_exa_articles_via_agent_reach(extra_query or topic, limit=3):
            if exa_hit["url"] not in seen_urls:
                seen_urls.add(exa_hit["url"])
                results.append(exa_hit)

    return results


_ABSTRACT_QUERY_TERMS = {
    "risco", "gerenciamento", "governanca", "governança", "mercado", "mercados",
    "investimento", "investimentos", "investidor", "investidores", "valuation",
    "patrimonio", "patrimônio", "estrategia", "estratégia", "metodo", "método",
    "incerteza", "volatilidade", "sucessao", "sucessão", "lideranca", "liderança",
    "conclusao", "conclusão", "conceito", "mecanismo", "analise", "análise",
    "dinheiro", "lucro", "juros", "economia", "financeiro", "financas", "finanças",
    "risk", "management", "governance", "corporate", "market", "stock", "price",
    "change", "ceo", "leadership", "uncertainty", "strategy", "investment",
    "volatility", "intangible", "capital", "intellectual", "ecosystem", "method",
}

_JUNK_MEDIA_PATTERNS = (
    "iss_impact", "space_station", "orbital", "mcqueen", "pixar", "disney",
    "cartoon", "clipart", "caricature", "shutterstock", "istockphoto", "istock",
    "depositphotos", "vecteezy", "dreamstime", "123rf", "business-partners",
    "handshake", "generic", "icon_", "diagram_of", "wikimedia_logo", "flag_of",
    "blank_", "placeholder", "avatar_default",
)

_QUERY_STOPWORDS = {
    "para", "como", "sobre", "entre", "mais", "menos", "com", "sem", "dos", "das",
    "nos", "nas", "uma", "uns", "umas", "que", "por", "pelo", "pela", "from", "with",
    "does", "impact", "what", "when", "where", "how", "the", "and", "for", "into",
}


def _is_concrete_visual_query(query: str) -> bool:
    """Rejects purely abstract financial/business concept searches that yield generic stock or unrelated diagrams."""
    q = (query or "").strip()
    if len(q) < 3:
        return False
    tokens = [t.lower() for t in re.findall(r"[A-Za-zÀ-ÿ0-9]+", q) if len(t) >= 3]
    meaningful = [t for t in tokens if t not in _QUERY_STOPWORDS]
    if not meaningful:
        return False
    # Must contain at least one concrete non-abstract entity token (person, company, institution, product, ticker)
    concrete = [t for t in meaningful if t not in _ABSTRACT_QUERY_TERMS]
    return len(concrete) >= 1


def _is_relevant_web_candidate(candidate: dict[str, str], query: str, topic: str = "") -> bool:
    """Filters out junk stock illustrations, cartoons, and off-topic Wikipedia false friends."""
    url = (candidate.get("url") or "").lower()
    title = (candidate.get("title") or "").lower()
    caption = (candidate.get("caption") or "").lower()
    blob = f"{url} {title} {caption}"
    if any(pat in blob for pat in _JUNK_MEDIA_PATTERNS):
        return False

    q_tokens = {
        t.lower()
        for t in re.findall(r"[A-Za-zÀ-ÿ0-9]{4,}", f"{query} {topic}")
        if t.lower() not in _QUERY_STOPWORDS and t.lower() not in _ABSTRACT_QUERY_TERMS
    }
    if not q_tokens:
        return False
    cand_tokens = set(re.findall(r"[A-Za-zÀ-ÿ0-9]{4,}", blob))
    if q_tokens & cand_tokens:
        return True
    # Substring check for compound filenames (e.g. "jensenhuang.jpg" or "nvidia-hq.jpg")
    return any(tok in blob for tok in q_tokens if len(tok) >= 5)


def _find_single_web_candidate(query: str, used_urls: set[str], topic: str = "") -> dict[str, str] | None:
    if not _is_concrete_visual_query(query):
        return None
    specs = parse_media_queries(query) or [(query.strip(), False)]
    q, prefer_logo = specs[0]
    if not _is_concrete_visual_query(q):
        return None
    candidates: list[dict[str, str]] = []
    if prefer_logo:
        for fn in (
            lambda: _fetch_commons_thumbnail(q, prefer_logo=True),
            lambda: _fetch_wikipedia_thumbnail(q, lang="en"),
        ):
            hit = fn()
            if hit and hit["url"] not in used_urls and _is_relevant_web_candidate(hit, q, topic):
                candidates.append(hit)
                break
    else:
        for fn in (
            lambda: _fetch_wikipedia_thumbnail(q, lang="en"),
            lambda: _fetch_wikipedia_thumbnail(q, lang="pt"),
            lambda: _fetch_commons_thumbnail(q, prefer_logo=False),
        ):
            hit = fn()
            if hit and hit["url"] not in used_urls and _is_relevant_web_candidate(hit, q, topic):
                candidates.append(hit)
                break
        if not candidates:
            for exa_hit in _search_exa_articles_via_agent_reach(q, limit=3):
                if exa_hit["url"] not in used_urls and _is_relevant_web_candidate(exa_hit, q, topic):
                    candidates.append(exa_hit)
                    break
    return candidates[0] if candidates else None


def _download_and_stage_media(
    candidate: dict[str, str],
    media_dir: Path,
    db: Any = None,
    brief_id: Optional[int] = None,
) -> dict[str, Any] | None:
    url = candidate["url"]
    fetched = fetch_remote_image_bytes(url, timeout_s=5.0)
    if fetched is None:
        return None
    raw_bytes, ctype = fetched
    ext = (mimetypes.guess_extension(ctype) or Path(url.split("?")[0]).suffix or ".jpg").lower()
    if ext == ".jpe":
        ext = ".jpg"
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".svg"}:
        ext = ".jpg"
    digest = hashlib.sha1(url.encode("utf-8")).hexdigest()[:12]
    media_dir.mkdir(parents=True, exist_ok=True)
    fname = f"auto_{digest}{ext}"
    local_path = media_dir / fname
    if not local_path.exists():
        local_path.write_bytes(raw_bytes)

    local_url = f"/media/{fname}"
    label = candidate.get("title") or candidate.get("caption") or "Imagem editorial"
    meta = inspect_media_file(local_path, original_url=url, label=label)
    w = meta.get("width") or 0
    h = meta.get("height") or 0
    mtype = meta.get("media_type") or "photo"
    if mtype != "logo" and w and h and (w < 320 or h < 220):
        return None

    if db is not None:
        try:
            existing = {str(a.get("url")) for a in db.list_media_assets(brief_id=brief_id, limit=80)}
            if local_url not in existing:
                db.save_media_asset(
                    label=label[:100],
                    url=local_url,
                    source=candidate.get("source") or "Web",
                    media_type=mtype,
                    description=candidate.get("caption"),
                    brief_id=brief_id,
                    width=meta.get("width"),
                    height=meta.get("height"),
                    aspect_ratio=meta.get("aspect_ratio"),
                    orientation=meta.get("orientation"),
                    has_alpha=meta.get("has_alpha"),
                )
        except Exception:  # noqa: BLE001
            pass

    return {
        "url": local_url,
        "caption": candidate.get("caption") or label[:44],
        "media_type": mtype,
        "fit_mode": "overlay_pill" if mtype == "logo" else ("contain" if mtype == "chart" else "cover"),
        "width": meta.get("width"),
        "height": meta.get("height"),
        "aspect_ratio": meta.get("aspect_ratio"),
        "orientation": meta.get("orientation"),
        "has_alpha": meta.get("has_alpha"),
    }


def _bank_asset_to_media_item(asset: dict[str, Any], fallback_caption: str = "") -> dict[str, Any]:
    return {
        "url": str(asset["url"]),
        "caption": asset.get("label") or fallback_caption[:44],
        "media_type": asset.get("media_type") or "photo",
        "width": asset.get("width"),
        "height": asset.get("height"),
        "aspect_ratio": asset.get("aspect_ratio"),
        "orientation": asset.get("orientation"),
        "has_alpha": asset.get("has_alpha"),
    }


def auto_hydrate_reels_media(
    payload: dict[str, Any],
    brief: dict[str, Any],
    db: Any = None,
    media_dir: Optional[Path] = None,
    allow_network: bool = True,
) -> dict[str, Any]:
    """Autonomously hydrates Reels scenes with brief bank assets (including multi-image grouping) and strict web search."""
    from src.script.schemas import infer_reel_preset_from_scenes, normalize_reel_preset

    scenes = payload.get("scenes") or []
    if not scenes:
        return payload

    preset = normalize_reel_preset(
        payload.get("reel_preset") or payload.get("direction_mode"),
        fallback=infer_reel_preset_from_scenes(scenes),
    )
    # Motion explainer mode never fetches external web photos
    if preset == "motion_explainer":
        return payload

    resolved_media_dir = media_dir or (Path(__file__).resolve().parents[2] / "data" / "media")
    used_urls: set[str] = set()
    for sc in scenes:
        for img in sc.get("media_images") or []:
            if isinstance(img, dict) and img.get("url"):
                used_urls.add(str(img["url"]))

    bank_assets = [
        a for a in (brief.get("available_media_assets") or [])
        if isinstance(a, dict) and a.get("url") and str(a["url"]) not in used_urls
    ]

    # Pass 1: Group 2..4 matching brief assets onto scenes that mention multiple entities in their narration/headline
    last_idx = len(scenes) - 1
    for idx, sc in enumerate(scenes):
        if not isinstance(sc, dict) or idx == last_idx or sc.get("act_type") == "ClosingCTA":
            continue
        existing_imgs = [m for m in (sc.get("media_images") or []) if isinstance(m, dict) and m.get("url")]
        if len(existing_imgs) >= 2:
            if sc.get("visual_component") in ("MediaShowcase", "SplitMediaEditorial", "FullBleedEditorial", "CharacterInsight"):
                sc["visual_component"] = "MultiImageGrid"
                sc["act_type"] = "MultiImageGrid"
            continue
        scene_text = " ".join(
            [
                str(sc.get("headline") or ""),
                str(sc.get("sub_label") or ""),
                " ".join(str(seg.get("display_text") or "") for seg in (sc.get("spoken_segments") or []) if isinstance(seg, dict)),
            ]
        ).lower()
        matched_multi: list[dict[str, Any]] = []
        matched_entity_tokens: set[str] = set()
        for asset in bank_assets:
            u = str(asset["url"])
            if u in used_urls or asset.get("media_type") in ("logo", "screenshot", "chart"):
                continue
            label_words = [
                w for w in re.findall(r"[a-zà-ÿ0-9]{4,}", str(asset.get("label") or "").lower())
                if w not in _QUERY_STOPWORDS and w not in _ABSTRACT_QUERY_TERMS
            ]
            hit_tokens = [w for w in label_words if w in scene_text]
            # Only group into MultiImageGrid when each asset introduces a DISTINCT entity token (e.g. Elon + Tim + Garry)
            new_distinct = [w for w in hit_tokens if w not in matched_entity_tokens]
            if new_distinct:
                matched_entity_tokens.update(hit_tokens)
                matched_multi.append(asset)
        if len(existing_imgs) + len(matched_multi) >= 2 and sc.get("visual_component") in (
            "MediaShowcase",
            "SplitMediaEditorial",
            "FullBleedEditorial",
            "MultiImageGrid",
            "HeroThesisBoard",
            "CharacterInsight",
        ):
            combined = list(existing_imgs)
            for asset in matched_multi[: max(0, 4 - len(combined))]:
                u = str(asset["url"])
                used_urls.add(u)
                combined.append(_bank_asset_to_media_item(asset))
            sc["media_images"] = combined
            sc["visual_component"] = "MultiImageGrid"
            sc["act_type"] = "MultiImageGrid"

    # Pass 2: Match single brief assets by media_query or distribute remaining brief-uploaded non-logo assets
    topic = str(brief.get("topic") or "")
    pending_web: list[tuple[dict[str, Any], str]] = []
    for idx, sc in enumerate(scenes):
        if not isinstance(sc, dict) or sc.get("media_images") or idx == last_idx or sc.get("act_type") == "ClosingCTA":
            continue
        query = str(sc.get("media_query") or "").strip()
        if not query and idx == 0:
            entities = extract_entity_queries(topic)
            query = entities[0] if entities else ""

        q_words = {
            w.lower() for w in re.findall(r"[A-Za-zÀ-ÿ0-9]{4,}", query)
            if w.lower() not in _QUERY_STOPWORDS
        }
        matched_bank = None
        if q_words:
            for asset in bank_assets:
                u = str(asset["url"])
                if u in used_urls:
                    continue
                a_text = f"{asset.get('label', '')} {asset.get('description', '')}".lower()
                a_words = {w for w in re.findall(r"[a-zà-ÿ0-9]{4,}", a_text)}
                if len(q_words & a_words) >= 1:
                    matched_bank = asset
                    break
        if matched_bank is not None:
            u = str(matched_bank["url"])
            used_urls.add(u)
            sc["media_images"] = [_bank_asset_to_media_item(matched_bank, query)]
            continue

        if query and _is_concrete_visual_query(query):
            pending_web.append((sc, query))

    # Distribute leftover brief-specific user uploads (charts/screenshots/photos) to media-capable scenes before web search
    leftover_brief_assets = [
        a for a in bank_assets
        if str(a["url"]) not in used_urls
        and a.get("brief_id") == brief.get("id")
        and a.get("media_type") != "logo"
    ]
    for asset in leftover_brief_assets:
        target = next(
            (
                sc for idx, sc in enumerate(scenes)
                if isinstance(sc, dict)
                and idx < last_idx
                and sc.get("act_type") != "ClosingCTA"
                and not sc.get("media_images")
                and sc.get("visual_component") in ("MediaShowcase", "SplitMediaEditorial", "GuidedEvidenceTour", "FullBleedEditorial", "EvidenceSpotlight")
            ),
            None,
        )
        if target is None:
            break
        u = str(asset["url"])
        used_urls.add(u)
        target["media_images"] = [_bank_asset_to_media_item(asset)]
        pending_web = [(s, q) for s, q in pending_web if s is not target]

    if not allow_network or not pending_web:
        return payload

    def _hydrate_one(query: str) -> tuple[str, dict[str, Any] | None]:
        cand = _find_single_web_candidate(query, set(used_urls), topic=topic)
        if not cand:
            return "", None
        staged = _download_and_stage_media(
            cand,
            media_dir=resolved_media_dir,
            db=db,
            brief_id=brief.get("id"),
        )
        return cand["url"], staged

    with ThreadPoolExecutor(max_workers=4) as pool:
        future_map = {pool.submit(_hydrate_one, q): sc for sc, q in pending_web[:6]}
        try:
            for fut in as_completed(future_map, timeout=7.5):
                sc = future_map[fut]
                try:
                    remote_url, item = fut.result()
                except Exception:  # noqa: BLE001
                    continue
                if item and item["url"] not in used_urls:
                    used_urls.add(item["url"])
                    if remote_url:
                        used_urls.add(remote_url)
                    sc["media_images"] = [item]
        except Exception:  # noqa: BLE001
            pass

    return payload
