from __future__ import annotations

import html
import re
import xml.etree.ElementTree as ET
from typing import Any

import requests


ECONOMIC_FEEDS = [
    ("G1 Economia", "https://g1.globo.com/rss/g1/economia/"),
    ("InfoMoney Mercados", "https://www.infomoney.com.br/mercados/feed/"),
    ("Agencia Brasil Economia", "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml"),
]

_FINANCE_KEYWORDS = (
    "selic",
    "juros",
    "copom",
    "fed",
    "fomc",
    "eua",
    "estados unidos",
    "tarifa",
    "tarifas",
    "guerra",
    "geopolitica",
    "geopolítica",
    "petróleo",
    "petroleo",
    "barril",
    "brent",
    "opep",
    "commodities",
    "commodity",
    "cdi",
    "cdb",
    "ipca",
    "inflação",
    "inflacao",
    "poupança",
    "poupanca",
    "tesouro",
    "banco central",
    "focus",
    "renda fixa",
    "fgc",
    "iof",
    "dólar",
    "dolar",
    "câmbio",
    "cambio",
    "pib",
    "fiscal",
    "ibovespa",
    "b3",
    "bolsa de valores",
    "ações",
    "acoes",
    "empresa",
    "empresas",
    "lucro",
    "balanço",
    "balanco",
    "dividendo",
    "dividendos",
    "nvidia",
    "petrobras",
    "vale",
    "bancos",
    "economia",
    "econômico",
    "economico",
    "mercado",
    "mercados",
)


def _is_truncated_title(title: str) -> bool:
    # Some CMS feeds (e.g. Agencia Brasil) truncate titles at ~70 chars mid-token ("em 202").
    if re.search(r"\b(19|20)\d$", title):
        return True
    if title.endswith(("...", "…")) or len(title) == 70:
        return True
    return False


def _is_relevant_finance_headline(title: str) -> bool:
    lower = title.lower()
    if "bolsa família" in lower or "bolsa familia" in lower:
        return False
    for kw in _FINANCE_KEYWORDS:
        if " " in kw:
            if kw in lower:
                return True
        elif re.search(rf"\b{re.escape(kw)}\b", lower):
            return True
    return False


def fetch_recent_economic_headlines(limit_per_feed: int = 3, timeout_s: float = 6.0) -> list[dict[str, Any]]:
    """Lightweight RSS collector for Radar and timely educational hooks."""
    headlines: list[dict[str, Any]] = []
    headers = {"User-Agent": "RendaSimples-ContentPipeline/1.0"}

    for source_name, url in ECONOMIC_FEEDS:
        try:
            resp = requests.get(url, headers=headers, timeout=timeout_s)
            resp.raise_for_status()
            root = ET.fromstring(resp.content)
            items = root.findall(".//item")[: limit_per_feed * 3]
            collected_for_feed = 0
            for item in items:
                title = (item.findtext("title") or "").strip()
                pub_date = (item.findtext("pubDate") or "").strip()
                link = (item.findtext("link") or "").strip()
                raw_desc = (item.findtext("description") or "").strip()
                summary = re.sub(r"<[^>]+>", " ", raw_desc)
                summary = re.sub(r"\s+", " ", summary).strip()[:400]
                if not title or _is_truncated_title(title):
                    continue
                if not _is_relevant_finance_headline(title):
                    continue
                headlines.append(
                    {
                        "source": source_name,
                        "title": title,
                        "summary": summary,
                        "published_at": pub_date,
                        "link": link,
                    }
                )
                collected_for_feed += 1
                if collected_for_feed >= limit_per_feed:
                    break
        except Exception:  # noqa: BLE001
            continue

    return headlines


def fetch_article_excerpt(url: str, timeout_s: float = 6.0, max_chars: int = 1800) -> str:
    """Fetches a clean text excerpt from a news article URL so AI prompts get full context."""
    if not url or not url.startswith(("http://", "https://")):
        return ""
    try:
        resp = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=timeout_s)
        resp.raise_for_status()
        paras = re.findall(r"<p[^>]*>(.*?)</p>", resp.text, re.DOTALL)
        cleaned: list[str] = []
        for raw_p in paras:
            txt = re.sub(r"<[^>]+>", " ", raw_p)
            txt = re.sub(r"\s+", " ", html.unescape(txt)).strip()
            if len(txt) < 45 or "cdnConfig" in txt or "function(" in txt:
                continue
            cleaned.append(txt)
            if sum(len(c) for c in cleaned) >= max_chars:
                break
        return "\n".join(cleaned)[:max_chars]
    except Exception:  # noqa: BLE001
        return ""
