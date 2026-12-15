from __future__ import annotations

import os
from typing import Any, Optional, Type, TypeVar

from pydantic import BaseModel

from src.db.database import PipelineDatabase
from src.script.claude_client import ClaudeClient
from src.script.deepseek_client import DeepSeekClient
from src.script.gemini_client import GeminiClient


T = TypeVar("T", bound=BaseModel)


class OrchestratedAIClient:
    """Routes each Studio operation to the highest quality/cost specialist AI with graceful fallback."""

    def __init__(
        self,
        db: Optional[PipelineDatabase] = None,
        gemini: Optional[GeminiClient] = None,
        deepseek: Optional[DeepSeekClient] = None,
        claude: Optional[ClaudeClient] = None,
    ) -> None:
        self.db = db
        self.gemini = gemini or GeminiClient(db=db)
        self.deepseek = deepseek or DeepSeekClient(db=db)
        self.claude = claude or ClaudeClient(db=db)
        self.last_provider_used: Optional[str] = None

    def is_configured(self) -> bool:
        return self.gemini.is_configured() or self.deepseek.is_configured() or self.claude.is_configured()

    def _ordered_clients_for_operation(self, operation: str) -> list[tuple[str, Any]]:
        op = (operation or "").strip().lower()
        prefer_gemini = os.getenv("PREFER_GEMINI_PRIMARY", "1").strip() != "0"
        prefer_deepseek_writer = os.getenv("PREFER_DEEPSEEK_WRITER", "1").strip() != "0"
        prefer_claude_reels = os.getenv("PREFER_CLAUDE_FOR_REELS", "1").strip() != "0"
        writer_ops = (
            "write_reels",
            "write_reels_hero",
            "refine_deliverable",
            "refine_reels",
            "refine_carousel",
            "refine_radar",
            "edit_reels_scene",
            "edit_carousel_slide",
            "write_carousel",
            "write_radar",
        )

        if op in ("enrich_brief", "brief_enricher", "refine_brief", "brief_refine", "qa_review_reels", "direct_reels_motion"):
            order = [("gemini", self.gemini), ("deepseek", self.deepseek), ("claude", self.claude)]
        elif op in ("write_reels", "write_reels_hero") and prefer_claude_reels and self.claude.is_configured():
            order = [("claude", self.claude), ("deepseek", self.deepseek), ("gemini", self.gemini)]
        elif op in writer_ops and prefer_deepseek_writer and self.deepseek.is_configured():
            # DeepSeek leads engaging narrative/copywriting (~$0.006/video); Gemini 3.8 Flash as immediate fallback.
            order = [("deepseek", self.deepseek), ("gemini", self.gemini), ("claude", self.claude)]
        elif prefer_gemini:
            order = [("gemini", self.gemini), ("deepseek", self.deepseek), ("claude", self.claude)]
        else:
            order = [("deepseek", self.deepseek), ("gemini", self.gemini), ("claude", self.claude)]

        return [(name, client) for name, client in order if client.is_configured()]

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
        candidates = self._ordered_clients_for_operation(operation)
        if not candidates:
            raise RuntimeError(
                "Nenhuma chave de IA configurada no .env (GEMINI_API_KEY, DEEPSEEK_API_KEY ou ANTHROPIC_API_KEY)."
            )

        gemini_writer_model = (os.getenv("GEMINI_WRITER_MODEL") or "").strip() or None
        last_exc: Optional[Exception] = None
        for provider_name, client in candidates:
            try:
                eff_model = model
                if (
                    eff_model is None
                    and provider_name == "gemini"
                    and gemini_writer_model
                    and operation in (
                        "write_reels",
                        "write_carousel",
                        "write_radar",
                        "refine_deliverable",
                        "refine_reels",
                        "refine_carousel",
                        "refine_radar",
                        "edit_reels_scene",
                        "edit_carousel_slide",
                    )
                ):
                    eff_model = gemini_writer_model
                result = client.chat_json(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    schema_model=schema_model,
                    model=eff_model,
                    temperature=temperature,
                    operation=operation,
                    brief_id=brief_id,
                    deliverable_id=deliverable_id,
                )
                self.last_provider_used = provider_name
                return result
            except Exception as exc:  # noqa: BLE001
                last_exc = exc
                continue

        raise RuntimeError(f"Todos os motores da Orquestra falharam para '{operation}': {last_exc}")
