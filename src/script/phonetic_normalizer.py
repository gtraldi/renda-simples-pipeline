from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parents[2]
GLOSSARY_PATH = PROJECT_ROOT / "config" / "pronunciation_glossary.json"


_UNITS = (
    "zero",
    "um",
    "dois",
    "três",
    "quatro",
    "cinco",
    "seis",
    "sete",
    "oito",
    "nove",
    "dez",
    "onze",
    "doze",
    "treze",
    "quatorze",
    "quinze",
    "dezesseis",
    "dezessete",
    "dezoito",
    "dezenove",
)

_TENS = (
    "",
    "",
    "vinte",
    "trinta",
    "quarenta",
    "cinquenta",
    "sessenta",
    "setenta",
    "oitenta",
    "noventa",
)

_HUNDREDS = (
    "",
    "cento",
    "duzentos",
    "trezentos",
    "quatrocentos",
    "quinhentos",
    "seiscentos",
    "setecentos",
    "oitocentos",
    "novecentos",
)


def _under_thousand_to_words(n: int) -> str:
    if n == 0:
        return "zero"
    if n == 100:
        return "cem"
    parts: list[str] = []
    h = n // 100
    rem = n % 100
    if h:
        parts.append(_HUNDREDS[h])
    if rem:
        if rem < 20:
            parts.append(_UNITS[rem])
        else:
            t = rem // 10
            u = rem % 10
            if u:
                parts.append(f"{_TENS[t]} e {_UNITS[u]}")
            else:
                parts.append(_TENS[t])
    return " e ".join(parts)


def int_to_pt_words(n: int) -> str:
    if n < 0:
        return f"menos {int_to_pt_words(-n)}"
    if n == 0:
        return "zero"
    if n < 1000:
        return _under_thousand_to_words(n)

    scales = (
        (1_000_000_000_000, "trilhão", "trilhões"),
        (1_000_000_000, "bilhão", "bilhões"),
        (1_000_000, "milhão", "milhões"),
    )
    chunks: list[str] = []
    rem = n
    for divisor, singular, plural in scales:
        qty = rem // divisor
        rem = rem % divisor
        if qty:
            label = singular if qty == 1 else plural
            chunks.append(f"{int_to_pt_words(qty)} {label}")

    thousands = rem // 1000
    units = rem % 1000
    if thousands:
        if thousands == 1:
            chunks.append("mil")
        else:
            chunks.append(f"{_under_thousand_to_words(thousands)} mil")
    if units:
        chunks.append(_under_thousand_to_words(units))

    if len(chunks) == 1:
        return chunks[0]
    if units and (units < 100 or units % 100 == 0):
        return f"{', '.join(chunks[:-1])} e {chunks[-1]}" if len(chunks) > 2 else f"{chunks[0]} e {chunks[1]}"
    if units == 0 and thousands == 0 and len(chunks) == 2:
        return f"{chunks[0]} e {chunks[1]}"
    return " ".join(chunks)


def _parse_pt_number(num_str: str) -> tuple[int, str]:
    cleaned = num_str.strip()
    if "," in cleaned:
        int_part, dec_part = cleaned.split(",", 1)
    elif "." in cleaned and len(cleaned.split(".")[-1]) <= 2 and cleaned.count(".") == 1:
        int_part, dec_part = cleaned.split(".", 1)
    else:
        int_part, dec_part = cleaned, ""

    int_digits = int(int_part.replace(".", "") or "0")
    return int_digits, dec_part


def currency_to_pt_words(raw_num: str) -> str:
    int_val, dec_str = _parse_pt_number(raw_num)
    if int_val >= 1_000_000 and int_val % 1_000_000 == 0:
        real_label = "de reais"
    else:
        real_label = "real" if int_val == 1 else "reais"
    base = f"{int_to_pt_words(int_val)} {real_label}"
    if dec_str and int(dec_str) > 0:
        cents = int(dec_str.ljust(2, "0")[:2])
        cent_label = "centavo" if cents == 1 else "centavos"
        return f"{base} e {int_to_pt_words(cents)} {cent_label}"
    return base


def _decimal_suffix_words(dec_str: str) -> str:
    trimmed = dec_str.rstrip("0")
    if not trimmed or int(trimmed) == 0:
        return ""
    if trimmed.startswith("0") and len(trimmed) > 1:
        return f"zero {int_to_pt_words(int(trimmed))}"
    return int_to_pt_words(int(trimmed))


def percent_to_pt_words(raw_num: str) -> str:
    int_val, dec_str = _parse_pt_number(raw_num)
    dec_words = _decimal_suffix_words(dec_str)
    if dec_words:
        return f"{int_to_pt_words(int_val)} vírgula {dec_words} por cento"
    return f"{int_to_pt_words(int_val)} por cento"


_ACRONYM_REPLACEMENTS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bIPCA\+", flags=re.IGNORECASE), "í pê cê á mais"),
    (re.compile(r"\bIPCA\b", flags=re.IGNORECASE), "í pê cê á"),
    (re.compile(r"\bCDBs\b", flags=re.IGNORECASE), "cê dê bês"),
    (re.compile(r"\bCDB\b", flags=re.IGNORECASE), "cê dê bê"),
    (re.compile(r"\bCDI\b", flags=re.IGNORECASE), "cê dê í"),
    (re.compile(r"\bLCIs\b", flags=re.IGNORECASE), "éle cê ís"),
    (re.compile(r"\bLCI\b", flags=re.IGNORECASE), "éle cê í"),
    (re.compile(r"\bLCAs\b", flags=re.IGNORECASE), "éle cê ás"),
    (re.compile(r"\bLCA\b", flags=re.IGNORECASE), "éle cê á"),
    (re.compile(r"\bFGC\b", flags=re.IGNORECASE), "éfe gê cê"),
    (re.compile(r"\bIOF\b", flags=re.IGNORECASE), "í ó éfe"),
    (re.compile(r"\bCVM\b", flags=re.IGNORECASE), "cê vê ême"),
    (re.compile(r"\bD\+0\b", flags=re.IGNORECASE), "dê mais zero"),
    (re.compile(r"\bD\+1\b", flags=re.IGNORECASE), "dê mais um"),
    (re.compile(r"\bD\+30\b", flags=re.IGNORECASE), "dê mais trinta"),
    (re.compile(r"\ba\.a\.", flags=re.IGNORECASE), "ao ano"),
    (re.compile(r"\ba\.m\.", flags=re.IGNORECASE), "ao mês"),
    (re.compile(r"\bIR\b"), "imposto de renda"),
]


def _scaled_currency_to_pt_words(raw_num: str, scale_word: str) -> str:
    int_val, dec_str = _parse_pt_number(raw_num)
    scale = scale_word.lower()
    dec_words = _decimal_suffix_words(dec_str)
    qty = f"{int_to_pt_words(int_val)} vírgula {dec_words}" if dec_words else int_to_pt_words(int_val)
    unit = "reais" if scale == "mil" else "de reais"
    return f"{qty} {scale} {unit}"


def load_pronunciation_glossary() -> dict[str, dict[str, str]]:
    """Loads editable PT-BR acronym, multilingual override, and English phonetic maps from config/pronunciation_glossary.json."""
    default_multilingual = {
        "IPCA+": "IPCA mais",
        "D+0": "D mais zero",
        "D+1": "D mais um",
        "D+30": "D mais trinta",
        "a.a.": "ao ano",
        "a.m.": "ao mês",
        "P/L": "P sobre L",
        "S&P 500": "S and P quinhentos",
        "IR": "imposto de renda",
    }
    default_acronyms = {
        "IPCA+": "í pê cê á mais",
        "IPCA": "í pê cê á",
        "CDBs": "cê dê bês",
        "CDB": "cê dê bê",
        "CDI": "cê dê í",
        "LCIs": "éle cê ís",
        "LCI": "éle cê í",
        "LCAs": "éle cê ás",
        "LCA": "éle cê á",
        "FGC": "éfe gê cê",
        "IOF": "í ó éfe",
        "CVM": "cê vê ême",
        "D+0": "dê mais zero",
        "D+1": "dê mais um",
        "D+30": "dê mais trinta",
        "a.a.": "ao ano",
        "a.m.": "ao mês",
        "IR": "imposto de renda",
    }
    if not GLOSSARY_PATH.exists():
        return {
            "multilingual_overrides": default_multilingual,
            "pt_br_acronyms": default_acronyms,
            "english_terms_phonetic_pt": {},
        }
    try:
        data: Any = json.loads(GLOSSARY_PATH.read_text(encoding="utf-8"))
        return {
            "multilingual_overrides": dict(data.get("multilingual_overrides") or default_multilingual),
            "pt_br_acronyms": dict(data.get("pt_br_acronyms") or default_acronyms),
            "english_terms_phonetic_pt": dict(data.get("english_terms_phonetic_pt") or {}),
        }
    except Exception:  # noqa: BLE001
        return {
            "multilingual_overrides": default_multilingual,
            "pt_br_acronyms": default_acronyms,
            "english_terms_phonetic_pt": {},
        }


def save_pronunciation_glossary(glossary: dict[str, dict[str, str]]) -> dict[str, dict[str, str]]:
    existing = load_pronunciation_glossary()
    raw_multi = glossary.get("multilingual_overrides")
    multi_src = existing["multilingual_overrides"] if raw_multi is None else raw_multi
    clean = {
        "multilingual_overrides": {
            str(k).strip(): str(v).strip()
            for k, v in (multi_src or {}).items()
            if str(k).strip() and str(v).strip()
        },
        "pt_br_acronyms": {
            str(k).strip(): str(v).strip()
            for k, v in (glossary.get("pt_br_acronyms") or {}).items()
            if str(k).strip() and str(v).strip()
        },
        "english_terms_phonetic_pt": {
            str(k).strip(): str(v).strip()
            for k, v in (glossary.get("english_terms_phonetic_pt") or {}).items()
            if str(k).strip() and str(v).strip()
        },
    }
    GLOSSARY_PATH.parent.mkdir(parents=True, exist_ok=True)
    GLOSSARY_PATH.write_text(json.dumps(clean, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return clean


def _apply_term_map(text: str, mapping: dict[str, str], case_sensitive_keys: set[str] | None = None) -> str:
    out = text
    # Longest keys first so multi-word names ("Jensen Huang") and "IPCA+" match before shorter tokens
    for key in sorted(mapping.keys(), key=len, reverse=True):
        replacement = mapping[key]
        flags = 0 if (case_sensitive_keys and key in case_sensitive_keys) else re.IGNORECASE
        # Use lookaround boundaries so symbols like "+", "." or "&" work reliably
        pattern = re.compile(rf"(?<!\w){re.escape(key)}(?!\w)", flags=flags)
        out = pattern.sub(replacement, out)
    return out


def normalize_spoken_text(text: str, multilingual_native: bool = True) -> str:
    """
    Deterministic PT-BR phonetic normalizer for TTS narration only.
    Never modifies on-screen display_text.

    When multilingual_native=True (Gemini 3.8 TTS, Edge Multilingual),
    natural English proper names and market terms are preserved for native code-switching.
    When multilingual_native=False (monolingual PT-BR voices), english_terms_phonetic_pt overrides apply.
    """
    out = text.strip()
    # Replace ellipsis to prevent rushed/slurred TTS pauses
    out = re.sub(r"\.{2,}|…", ", ", out)

    # Expand R$ values: R$ 250 mil, R$ 1,5 bilhão, R$ 5 bilhões, R$ 10.000,50
    out = re.sub(
        r"R\$\s*([\d\.]+(?:,\d{1,2})?)\s*(mil|milh(?:ão|ões)|bilh(?:ão|ões)|trilh(?:ão|ões))\b",
        lambda m: _scaled_currency_to_pt_words(m.group(1), m.group(2)),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"R\$\s*([\d\.]+(?:,\d{1,2})?)",
        lambda m: currency_to_pt_words(m.group(1)),
        out,
    )

    # Expand percentages before plain numbers
    out = re.sub(
        r"(\d+(?:[.,]\d+)?)\s*%",
        lambda m: percent_to_pt_words(m.group(1)),
        out,
    )

    glossary = load_pronunciation_glossary()
    if multilingual_native:
        out = _apply_term_map(
            out,
            glossary.get("multilingual_overrides", {}),
            case_sensitive_keys={"IR", "P/L"},
        )
    else:
        out = _apply_term_map(out, glossary.get("pt_br_acronyms", {}), case_sensitive_keys={"IR"})
        out = _apply_term_map(out, glossary.get("english_terms_phonetic_pt", {}))

    # Expand remaining standalone integers/decimals gently (e.g., "12 meses", "30 dias")
    out = re.sub(
        r"\b(\d{1,3}(?:\.\d{3})*|\d+)\b",
        lambda m: int_to_pt_words(int(m.group(1).replace(".", ""))),
        out,
    )

    # Collapse redundant spaces/commas
    out = re.sub(r"\s+,", ",", out)
    out = re.sub(r",\s*,+", ", ", out)
    out = re.sub(r"\s{2,}", " ", out)
    return out.strip()
