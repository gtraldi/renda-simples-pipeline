from __future__ import annotations

import json
import os
import time
from typing import Any, Optional, Type, TypeVar

import httpx2
from google import genai
from google.genai import types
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


class GeminiConfigError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing."""


_strip_json_fences = strip_json_fences


class GeminiClient:
    """Google GenAI Interactions API client compatible with DeepSeekClient.chat_json()."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        primary_model: Optional[str] = None,
        fallback_model: Optional[str] = None,
        db: Optional[PipelineDatabase] = None,
    ) -> None:
        self.api_key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
        self.primary_model = (primary_model or os.getenv("GEMINI_MODEL") or "gemini-3.8-flash").strip()
        self.fallback_model = (
            fallback_model or os.getenv("GEMINI_FALLBACK_MODEL") or "gemini-3.5-flash-lite"
        ).strip()
        self.db = db

    def is_configured(self) -> bool:
        return bool(self.api_key and not self.api_key.startswith("your_"))

    def _build_client(self) -> genai.Client:
        # Force IPv4 transport to avoid local IPv6 blackholes/timeouts on macOS networks.
        hc = httpx2.Client(
            transport=httpx2.HTTPTransport(local_address="0.0.0.0"),
            timeout=35.0,
        )
        return genai.Client(
            api_key=self.api_key,
            http_options=types.HttpOptions(httpx_client=hc),
        )

    def _run_interaction(
        self,
        client: genai.Client,
        model_name: str,
        user_input: str,
        system_instruction: str,
        temperature: float,
        previous_interaction_id: Optional[str] = None,
    ) -> Any:
        kwargs: dict[str, Any] = {
            "model": model_name,
            "input": user_input,
            "system_instruction": system_instruction,
            "generation_config": {"temperature": temperature},
            "response_format": {"type": "text", "mime_type": "application/json"},
        }
        if previous_interaction_id:
            kwargs["previous_interaction_id"] = previous_interaction_id
        return client.interactions.create(**kwargs)

    _is_transient_error = staticmethod(is_transient_llm_error)

    def _run_with_resilience(
        self,
        client: genai.Client,
        chosen_model: str,
        user_input: str,
        system_instruction: str,
        temperature: float,
        previous_interaction_id: Optional[str] = None,
        fallback_user_input: Optional[str] = None,
    ) -> tuple[Any, str]:
        current_model = chosen_model
        prev_id = previous_interaction_id
        max_transient_attempts = 4

        for retry_idx in range(max_transient_attempts):
            effective_input = user_input if prev_id is not None else (fallback_user_input or user_input)
            try:
                res = self._run_interaction(
                    client=client,
                    model_name=current_model,
                    user_input=effective_input,
                    system_instruction=system_instruction,
                    temperature=temperature,
                    previous_interaction_id=prev_id,
                )
                return res, current_model
            except Exception as exc:  # noqa: BLE001
                if not self._is_transient_error(exc):
                    raise
                if current_model != self.fallback_model and self.fallback_model:
                    current_model = self.fallback_model
                    prev_id = None
                    try:
                        res = self._run_interaction(
                            client=client,
                            model_name=current_model,
                            user_input=fallback_user_input or user_input,
                            system_instruction=system_instruction,
                            temperature=temperature,
                            previous_interaction_id=None,
                        )
                        return res, current_model
                    except Exception as fb_exc:  # noqa: BLE001
                        if not self._is_transient_error(fb_exc) or retry_idx >= max_transient_attempts - 1:
                            raise
                elif retry_idx >= max_transient_attempts - 1:
                    raise
                time.sleep(min(8.0, 1.5 * (2**retry_idx)))

        raise RuntimeError("Gemini falhou após múltiplas tentativas transitórias.")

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
            raise GeminiConfigError(
                "GEMINI_API_KEY não configurada no arquivo .env."
            )

        chosen_model = self.primary_model
        if model and not model.startswith("deepseek"):
            chosen_model = model

        full_system = build_schema_system_prompt(system_prompt, schema_model)

        client = self._build_client()
        prev_id: Optional[str] = None
        current_input = user_prompt
        fallback_input = user_prompt
        last_err: Optional[Exception] = None

        for attempt in range(1, 4):
            try:
                res, chosen_model = self._run_with_resilience(
                    client=client,
                    chosen_model=chosen_model,
                    user_input=current_input,
                    system_instruction=full_system,
                    temperature=temperature,
                    previous_interaction_id=prev_id,
                    fallback_user_input=fallback_input,
                )
            except Exception as exc:  # noqa: BLE001
                record_api_error("gemini_text", exc, model=chosen_model)
                raise
            record_api_ok("gemini_text", model=chosen_model)

            prev_id = getattr(res, "id", None)
            usage = getattr(res, "usage", None)
            total_tokens = int(getattr(usage, "total_tokens", 0) or 0) if usage else 0
            if self.db is not None:
                self.db.log_cost(
                    provider="gemini",
                    operation=f"{operation}:attempt_{attempt}",
                    units=total_tokens,
                    estimated_usd=0.0,
                    brief_id=brief_id,
                    deliverable_id=deliverable_id,
                )

            raw_text = strip_json_fences(res.output_text or "")
            try:
                parsed = json.loads(raw_text)
                return schema_model.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError) as exc:
                last_err = exc
                if attempt == 3:
                    break
                current_input = build_validation_retry_message(exc)
                fallback_input = build_validation_fallback_message(user_prompt, exc)

        raise ValueError(f"Gemini não produziu JSON válido após revisão automática: {last_err}")
