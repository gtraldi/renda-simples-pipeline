from __future__ import annotations

import json
import os
import time
from typing import Any, Optional, Type, TypeVar

import requests
from pydantic import BaseModel, ValidationError

from src.db.database import PipelineDatabase
from src.web.api_monitor import record_api_error, record_api_ok
from src.script.llm_common import (
    build_schema_system_prompt,
    build_validation_fallback_message,
    build_validation_retry_message,
    is_transient_llm_error,
    strip_json_fences,
)


T = TypeVar("T", bound=BaseModel)


class DeepSeekConfigError(RuntimeError):
    """Raised when DEEPSEEK_API_KEY is missing."""


_strip_json_fences = strip_json_fences


class DeepSeekClient:
    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
        primary_model: Optional[str] = None,
        fallback_model: Optional[str] = None,
        db: Optional[PipelineDatabase] = None,
    ) -> None:
        self.api_key = (api_key or os.getenv("DEEPSEEK_API_KEY") or "").strip()
        self.base_url = (base_url or os.getenv("DEEPSEEK_BASE_URL") or "https://api.deepseek.com").rstrip("/")
        self.primary_model = (
            primary_model or os.getenv("DEEPSEEK_MODEL_WRITER") or os.getenv("DEEPSEEK_MODEL") or "deepseek-chat"
        ).strip()
        self.fallback_model = (
            fallback_model or os.getenv("DEEPSEEK_FALLBACK_MODEL") or "deepseek-chat"
        ).strip()
        self.db = db

    def is_configured(self) -> bool:
        return bool(self.api_key and not self.api_key.startswith("your_"))

    _is_transient_error = staticmethod(is_transient_llm_error)

    def _run_with_resilience(
        self,
        chosen_model: str,
        messages: list[dict[str, str]],
        temperature: float,
        fallback_messages: Optional[list[dict[str, str]]] = None,
    ) -> tuple[str, dict[str, Any], str]:
        current_model = chosen_model
        use_fallback_msgs = False
        max_transient_attempts = 4

        for retry_idx in range(max_transient_attempts):
            effective_messages = (fallback_messages or messages) if use_fallback_msgs else messages
            try:
                raw_content, usage = self._call_api(
                    model=current_model,
                    messages=effective_messages,
                    temperature=temperature,
                )
                return raw_content, usage, current_model
            except Exception as exc:  # noqa: BLE001
                if not self._is_transient_error(exc):
                    raise
                if current_model != self.fallback_model and self.fallback_model:
                    current_model = self.fallback_model
                    use_fallback_msgs = True
                    try:
                        raw_content, usage = self._call_api(
                            model=current_model,
                            messages=fallback_messages or messages,
                            temperature=temperature,
                        )
                        return raw_content, usage, current_model
                    except Exception as fb_exc:  # noqa: BLE001
                        if not self._is_transient_error(fb_exc) or retry_idx >= max_transient_attempts - 1:
                            raise
                elif retry_idx >= max_transient_attempts - 1:
                    raise
                time.sleep(min(8.0, 1.5 * (2**retry_idx)))

        raise RuntimeError("DeepSeek falhou após múltiplas tentativas transitórias.")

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
            raise DeepSeekConfigError(
                "DEEPSEEK_API_KEY não configurada no arquivo .env. "
                "Copie .env.example para .env e preencha sua chave."
            )

        chosen_model = self.primary_model
        if model and not model.startswith("gemini"):
            chosen_model = model

        full_system = build_schema_system_prompt(system_prompt, schema_model)

        base_messages: list[dict[str, str]] = [
            {"role": "system", "content": full_system},
            {"role": "user", "content": user_prompt},
        ]
        current_messages: list[dict[str, str]] = list(base_messages)
        fallback_messages: list[dict[str, str]] = list(base_messages)

        last_err: Optional[Exception] = None
        for attempt in range(1, 4):
            raw_content, usage, chosen_model = self._run_with_resilience(
                chosen_model=chosen_model,
                messages=current_messages,
                temperature=temperature,
                fallback_messages=fallback_messages,
            )
            if self.db is not None:
                in_tok = int(usage.get("prompt_tokens", 0))
                cache_hit = int(usage.get("prompt_cache_hit_tokens", 0) or 0)
                cache_miss = max(0, in_tok - cache_hit)
                out_tok = int(usage.get("completion_tokens", 0))
                est_usd = round(
                    (cache_hit / 1_000_000) * 0.07
                    + (cache_miss / 1_000_000) * 0.27
                    + (out_tok / 1_000_000) * 1.10,
                    6,
                )
                self.db.log_cost(
                    provider="deepseek",
                    operation=f"{operation}:attempt_{attempt}",
                    units=in_tok + out_tok,
                    estimated_usd=est_usd,
                    brief_id=brief_id,
                    deliverable_id=deliverable_id,
                )

            raw_text = strip_json_fences(raw_content or "")
            try:
                parsed = json.loads(raw_text)
                return schema_model.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError) as exc:
                last_err = exc
                if attempt == 3:
                    break
                current_messages = [
                    *base_messages,
                    {"role": "assistant", "content": raw_text},
                    {"role": "user", "content": build_validation_retry_message(exc)},
                ]
                fallback_messages = [
                    {"role": "system", "content": full_system},
                    {"role": "user", "content": build_validation_fallback_message(user_prompt, exc)},
                ]

        raise ValueError(f"DeepSeek não produziu JSON válido após revisão automática: {last_err}")

    def _call_api(
        self,
        model: str,
        messages: list[dict[str, str]],
        temperature: float,
    ) -> tuple[str, dict[str, Any]]:
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "response_format": {"type": "json_object"},
        }
        try:
            resp = requests.post(url, headers=headers, json=payload, timeout=90)
            resp.raise_for_status()
        except Exception as exc:  # noqa: BLE001
            status = getattr(getattr(exc, "response", None), "status_code", None)
            record_api_error("deepseek", exc, model=model, http_status=status)
            raise
        record_api_ok("deepseek", model=model)
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        usage = data.get("usage", {})
        return content, usage
