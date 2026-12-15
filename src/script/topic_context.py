from __future__ import annotations

import re
from typing import Literal


TopicCategory = Literal[
    "renda_fixa_sim",
    "geopolitica_e_energia",
    "cambio_e_macro",
    "empresas_e_mercados",
    "educacao_geral",
]

TOPIC_CATEGORY_LABELS: dict[TopicCategory, str] = {
    "renda_fixa_sim": "Renda Fixa & Comparativo",
    "geopolitica_e_energia": "Geopolítica, EUA & Energia",
    "cambio_e_macro": "Câmbio, PIB & Macroeconomia",
    "empresas_e_mercados": "Empresas, Ações & Mercados",
    "educacao_geral": "Finanças & Economia Aplicada",
}


def _has_any_term(lower_text: str, terms: tuple[str, ...]) -> bool:
    for term in terms:
        if " " in term:
            if term in lower_text:
                return True
        elif re.search(rf"\b{re.escape(term)}\b", lower_text):
            return True
    return False


def _mentions_vale_company(topic: str, lower: str) -> bool:
    if re.search(r"\b(?:vale3|vale5|vale s\.?a\.?|mineradora vale)\b", lower):
        return True
    # Match capitalized "Vale" only when it's not the Portuguese verb phrase "vale a pena / quanto vale / não vale"
    for m in re.finditer(r"\bVale\b", topic):
        before = topic[: m.start()].lower().rstrip()
        after = topic[m.end() :].lower().lstrip()
        if after.startswith(("a pena", "quanto", "muito", "pouco", "cada", "mais", "menos")):
            continue
        if before.endswith(("quanto", "não", "nao", "se", "que", "ainda", "realmente")):
            continue
        return True
    return False


def classify_topic(topic: str) -> TopicCategory:
    """Classifies the editorial domain so prompts and previews stay faithful to the subject."""
    lower = topic.lower()

    if _has_any_term(
        lower,
        (
            "geopolit",
            "geopolítica",
            "geopolitica",
            "guerra",
            "conflito",
            "oriente médio",
            "oriente medio",
            "petróleo",
            "petroleo",
            "barril",
            "brent",
            "wti",
            "opep",
            "estados unidos",
            "eua",
            "fed",
            "fomc",
            "trump",
            "tarifa",
            "tarifas",
            "china",
            "sanções",
            "sancoes",
        ),
    ):
        return "geopolitica_e_energia"

    if _has_any_term(
        lower,
        (
            "dólar",
            "dolar",
            "câmbio",
            "cambio",
            "euro",
            "pib",
            "fiscal",
            "arcabouço",
            "arcabouco",
            "balança",
            "balanca",
            "exporta",
            "importa",
        ),
    ):
        return "cambio_e_macro"

    has_b3_ticker = bool(re.search(r"\b[A-Z]{4}(?:3|4|5|6|11)\b", topic))
    if (
        has_b3_ticker
        or _mentions_vale_company(topic, lower)
        or _has_any_term(
            lower,
            (
                "empresa",
                "empresas",
                "ação",
                "ações",
                "acoes",
                "bolsa",
                "ibovespa",
                "b3",
                "banco do brasil",
                "itaú",
                "itau",
                "bradesco",
                "nubank",
                "nu holdings",
                "btg",
                "btg pactual",
                "santander",
                "banco inter",
                "banrisul",
                "bancos",
                "corretora",
                "nvidia",
                "petrobras",
                "weg",
                "ambev",
                "embraer",
                "sabesp",
                "eletrobras",
                "localiza",
                "suzano",
                "magazine luiza",
                "apple",
                "amazon",
                "google",
                "microsoft",
                "openai",
                "lucro",
                "balanço",
                "balanco",
                "dividendo",
                "dividendos",
                "fii",
                "fiis",
                "big tech",
                "startup",
                "inteligência artificial",
                "ia",
            ),
        )
    ):
        return "empresas_e_mercados"

    if _has_any_term(
        lower,
        (
            "cdb",
            "poupança",
            "poupanca",
            "selic",
            "cdi",
            "copom",
            "lci",
            "lca",
            "tesouro",
            "tesouro direto",
            "tesouro selic",
            "tesouro ipca",
            "tesouro prefixado",
            "iof",
            "fgc",
            "renda fixa",
            "reserva",
            "conta corrente",
            "ipca",
        ),
    ):
        return "renda_fixa_sim"

    return "educacao_geral"


def infer_simulation_from_topic(topic: str) -> tuple[float, int]:
    """Extracts investment principal/term when the topic actually describes a simulation.

    Avoids misreading exchange rates or unit prices (e.g. 'Dólar a R$ 5,72', 'barril a R$ 400')
    as a portfolio deposit amount.
    """
    amount = 10000.0
    months = 12
    category = classify_topic(topic)

    if category != "cambio_e_macro":
        m_brl = re.search(
            r"r\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d+)?)\s*(mil|k)?",
            topic,
            re.IGNORECASE,
        )
        if not m_brl:
            m_brl = re.search(r"\b(\d+(?:[.,]\d+)?)\s*(mil|k)\b", topic, re.IGNORECASE)
        if m_brl:
            prefix = topic[: m_brl.start()].lower()
            suffix = topic[m_brl.end() :].lower()
            is_unit_or_fx_price = bool(
                re.search(
                    r"(?:dólar|dolar|euro|barril|cotação|cotacao|ação|acao|papel|cota|preço|preco)\s*(?:está|esta|vai|chega|opera)?\s*(?:a|em|de|por)?\s*$",
                    prefix,
                )
                or re.search(r"^\s*(?:por\s+ação|por\s+cota|o\s+barril)", suffix)
            )
            if not is_unit_or_fx_price:
                raw_num = m_brl.group(1)
                if "." in raw_num and "," in raw_num:
                    num_str = raw_num.replace(".", "").replace(",", ".")
                elif "." in raw_num and re.fullmatch(r"\d{1,3}(?:\.\d{3})+", raw_num):
                    num_str = raw_num.replace(".", "")
                else:
                    num_str = raw_num.replace(",", ".")
                try:
                    parsed = float(num_str)
                    if m_brl.group(2):
                        parsed *= 1000.0
                    min_threshold = 50.0 if category == "renda_fixa_sim" else 100.0
                    if parsed >= min_threshold:
                        amount = parsed
                except ValueError:
                    pass

    m_years = re.search(r"\b(\d+)\s*anos?\b", topic, re.IGNORECASE)
    m_months = re.search(r"\b(\d+)\s*m(?:e|ê)s(?:es)?\b", topic, re.IGNORECASE)
    m_days = re.search(r"\b(\d+)\s*dias?\b", topic, re.IGNORECASE)
    if m_years:
        months = max(1, min(360, int(m_years.group(1)) * 12))
    elif m_months:
        months = max(1, min(360, int(m_months.group(1))))
    elif m_days:
        months = max(1, min(360, round(int(m_days.group(1)) / 30)))

    return amount, months
