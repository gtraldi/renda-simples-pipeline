from __future__ import annotations

import json
import re
from typing import Type, TypeVar

from pydantic import BaseModel


T = TypeVar("T", bound=BaseModel)

_TRANSIENT_TOKENS = (
    "503",
    "service_unavailable",
    "unavailable",
    "high demand",
    "overloaded",
    "server_error",
    "429",
    "rate limit",
    "resource_exhausted",
    "timed out",
    "timeout",
    "502",
    "504",
    "connection",
)


def strip_json_fences(raw: str) -> str:
    text = raw.strip()
    m = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, re.DOTALL | re.IGNORECASE)
    return m.group(1).strip() if m else text


def is_transient_llm_error(exc: Exception) -> bool:
    err_str = str(exc).lower()
    return any(token in err_str for token in _TRANSIENT_TOKENS)


def build_schema_system_prompt(system_prompt: str, schema_model: Type[T]) -> str:
    # Keep deterministic JSON schema first inside the static system block so prefix/prompt caches hit.
    schema_hint = json.dumps(schema_model.model_json_schema(), ensure_ascii=False, sort_keys=True)
    return (
        "ESQUEMA JSON OBRIGATÓRIO (retorne APENAS um objeto JSON válido seguindo exatamente estas chaves e tipos):\n"
        f"{schema_hint}\n\n"
        f"{system_prompt}"
    )


def build_validation_retry_message(exc: Exception) -> str:
    return (
        f"O JSON retornado falhou na validação estrita:\n{exc}\n\n"
        "Corrija exatamente os campos apontados e retorne APENAS o JSON válido completo."
    )


def build_validation_fallback_message(user_prompt: str, exc: Exception) -> str:
    return (
        f"{user_prompt}\n\n"
        f"ATENÇÃO: Uma tentativa anterior falhou na validação estrita:\n{exc}\n\n"
        "Corrija exatamente os campos apontados e retorne APENAS o JSON válido completo."
    )
