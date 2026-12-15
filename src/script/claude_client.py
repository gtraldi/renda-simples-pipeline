from __future__ import annotations

import json
import os
import time
from typing import Any, Optional, Type, TypeVar

import requests
from pydantic import BaseModel, ValidationError

from src.db.database import PipelineDatabase
from src.script.llm_common import (
    build_schema_system_prompt,
    build_validation_retry_message,
    is_transient_llm_error,
    strip_json_fences,
)
from src.web.api_monitor import record_api_error, record_api_ok


T = TypeVar("T", bound=BaseModel)


class ClaudeConfigError(RuntimeError):
    """Raised when ANTHROPIC_API_KEY is missing."""


class ClaudeClient:
    """Anthropic Messages API client with native ephemeral Prompt Caching, compatible with DeepSeekClient.chat_json()."""

    API_URL = "https://api.anthropic.com/v1/messages"
    ANTHROPIC_VERSION = "2023-06-01"

    def __init__(
        self,
        api_key: Optional[str] = None,
        primary_model: Optional[str] = None,
        fallback_model: Optional[str] = None,
        db: Optional[PipelineDatabase] = None,
    ) -> None:
        self.api_key = (api_key or os.getenv("ANTHROPIC_API_KEY") or "").strip()
        self.primary_model = (
            primary_model or os.getenv("ANTHROPIC_MODEL") or "claude-sonnet-4-5-20250929"
        ).strip()
        self.fallback_model = (
            fallback_model or os.getenv("ANTHROPIC_FALLBACK_MODEL") or "claude-sonnet-4-5-20250929"
        ).strip()
        self.db = db

    def is_configured(self) -> bool:
        return bool(self.api_key and not self.api_key.startswith("your_"))

    def _build_request_payload(
        self,
        model: str,
        full_system: str,
        messages: list[dict[str, str]],
        temperature: float,
        max_tokens: int = 8192,
    ) -> dict[str, Any]:
        return {
            "model": model,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "system": [
                {
                    "type": "text",
                    "text": full_system,
                    "cache_control": {"type": "ephemeral"},
                }
            ],
            "messages": messages,
        }

    def _call_api(
        self,
        model: str,
        full_system: str,
        messages: list[dict[str, str]],
        temperature: float,
    ) -> tuple[str, dict[str, Any]]:
        payload = self._build_request_payload(
            model=model,
            full_system=full_system,
            messages=messages,
            temperature=temperature,
        )
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": self.ANTHROPIC_VERSION,
            "content-type": "application/json",
        }
        resp = requests.post(self.API_URL, headers=headers, json=payload, timeout=90)
        if resp.status_code >= 400:
            record_api_error("claude", resp.text, model=model, http_status=resp.status_code)
            raise RuntimeError(f"Claude API HTTP {resp.status_code}: {resp.text[:320]}")
        data = resp.json()
        blocks = data.get("content") or []
        text_parts = [str(b.get("text", "")) for b in blocks if isinstance(b, dict) and b.get("type") == "text"]
        raw = "\n".join(text_parts).strip()
        usage = data.get("usage") or {}
        record_api_ok("claude", model=model)
        return raw, usage

    @staticmethod
    def _estimate_usd(usage: dict[str, Any], model: str) -> float:
        in_tok = int(usage.get("input_tokens", 0))
        cache_read = int(usage.get("cache_read_input_tokens", 0))
        cache_create = int(usage.get("cache_creation_input_tokens", 0))
        out_tok = int(usage.get("output_tokens", 0))
        is_opus = "opus" in model.lower()
        in_rate = 4.0 if is_opus else 2.0
        out_rate = 20.0 if is_opus else 10.0
        usd = (
            (in_tok / 1_000_000) * in_rate
            + (cache_read / 1_000_000) * (in_rate * 0.1)
            + (cache_create / 1_000_000) * (in_rate * 1.25)
            + (out_tok / 1_000_000) * out_rate
        )
        return round(usd, 6)

    def chat_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema_model: Type[T],
        model: Optional[str] = None,
        temperature: float = 0.4,
        operation: str = "chat_json",
        brief_id: Optional[int] = None,
        deliverable_id: Optional[int] = None,
    ) -> T:
        if not self.is_configured():
            raise ClaudeConfigError(
                "ANTHROPIC_API_KEY não configurada no arquivo .env. "
                "Adicione sua chave da Anthropic para usar o Claude no Studio."
            )

        chosen_model = self.primary_model
        if model and model.startswith("claude"):
            chosen_model = model

        full_system = build_schema_system_prompt(system_prompt, schema_model)
        messages: list[dict[str, str]] = [{"role": "user", "content": user_prompt}]
        last_err: Optional[Exception] = None

        for attempt in range(1, 4):
            raw_content = ""
            usage: dict[str, Any] = {}
            for retry_idx in range(3):
                try:
                    raw_content, usage = self._call_api(
                        model=chosen_model,
                        full_system=full_system,
                        messages=messages,
                        temperature=temperature,
                    )
                    break
                except Exception as exc:  # noqa: BLE001
                    if not is_transient_llm_error(exc) or retry_idx >= 2:
                        raise
                    time.sleep(min(6.0, 1.5 * (2**retry_idx)))

            if self.db is not None:
                total_units = (
                    int(usage.get("input_tokens", 0))
                    + int(usage.get("cache_read_input_tokens", 0))
                    + int(usage.get("output_tokens", 0))
                )
                self.db.log_cost(
                    provider="claude",
                    operation=f"{operation}:{chosen_model}",
                    units=total_units,
                    estimated_usd=self._estimate_usd(usage, chosen_model),
                    brief_id=brief_id,
                    deliverable_id=deliverable_id,
                )

            cleaned = strip_json_fences(raw_content)
            try:
                parsed = json.loads(cleaned)
                return schema_model.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError) as exc:
                last_err = exc
                if attempt == 3:
                    break
                messages.append({"role": "assistant", "content": raw_content})
                messages.append({"role": "user", "content": build_validation_retry_message(exc)})

        raise RuntimeError(f"Claude não retornou JSON válido após 3 tentativas: {last_err}")
