from __future__ import annotations

import base64
import json
import os
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Annotated, Any, Literal, Optional

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, BeforeValidator, Field, ValidationError, model_validator

from src.brand.playbook_store import load_carousel_models, load_visual_system
from src.brand.seed_references import (
    ensure_default_carousel_references,
    ensure_default_reels_references,
    sync_legacy_seeded_references,
)
from src.data.bcb_client import BcbApiError, fetch_focus_expectations, fetch_live_rates, simulate_allocation
from src.data.media_finder import suggest_media_for_brief
from src.data.media_inspector import (
    infer_media_type_hint,
    inspect_media_file,
    inspect_remote_media_url,
    is_blocked_media_url,
)
from src.data.news_radar import fetch_article_excerpt, fetch_recent_economic_headlines
from src.db.database import CooldownError, DEFAULT_DB_PATH, PipelineDatabase, WorkflowGateError
from src.editor.voice_engine import (
    DEFAULT_VOICE_SAMPLE_TEXT,
    VoiceApiRateLimitError,
    create_gemini_designed_voice,
    generate_reels_audio_and_alignment,
    get_or_create_voice_preview,
    has_cached_voice_sample,
    list_curated_gemini_ptbr_voices,
    load_voice_profile,
    save_voice_profile,
)
from src.web.api_monitor import (
    clear_api_alerts,
    get_health_snapshot,
    record_api_error,
    record_api_ok,
)
from src.script.phonetic_normalizer import load_pronunciation_glossary, save_pronunciation_glossary
from src.render.motion_qa import audit_and_autofix_reels_payload
from src.render.remotion_runner import EXPORTS_DIR, MEDIA_DIR, make_export_dir, render_carousel, render_radar, render_reels
from src.script.ai_orchestrator import OrchestratedAIClient
from src.script.brief_enricher import enrich_brief, refine_brief_proposal
from src.script.deepseek_client import DeepSeekClient
from src.script.gemini_client import GeminiClient
from src.script.schemas import CarouselDeck, MediaType, RadarPost, ReelsScript, discover_bgm_tracks, normalize_reel_preset
from src.script.topic_context import TOPIC_CATEGORY_LABELS, classify_topic, infer_simulation_from_topic
from src.script.writers import generate_deliverable_draft, refine_deliverable_with_ai, regenerate_single_item
from src.web.media_scoping import (
    _collect_brief_attached_urls,
    filter_media_assets_for_brief,
    list_export_files,
)


load_dotenv(override=True)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
WEB_DIR = PROJECT_ROOT / "web"
ASSETS_DIR = PROJECT_ROOT / "assets"
CONFIG_DIR = PROJECT_ROOT / "config"


def _is_reels_enabled() -> bool:
    return os.getenv("STUDIO_ENABLE_REELS", "false").strip().lower() in {"1", "true", "yes", "on"}


def _normalize_ai_provider(value: Any) -> Optional[str]:
    if value is None:
        return None
    raw = str(value).strip().lower()
    if not raw:
        return None
    if raw == "claude":
        return "auto"
    return raw


AiProvider = Annotated[
    Literal["auto", "orchestra", "mock", "gemini", "deepseek"],
    BeforeValidator(_normalize_ai_provider),
]


class _AiProviderRequest(BaseModel):
    @model_validator(mode="before")
    @classmethod
    def _coerce_legacy_provider(cls, data: Any) -> Any:
        if isinstance(data, dict) and data.get("ai_provider") is None and "provider" in data:
            return {**data, "ai_provider": data.get("provider")}
        return data


class CreateBriefRequest(_AiProviderRequest):
    topic: str = Field(min_length=3, max_length=500)
    amount: Optional[float] = Field(default=None, gt=0)
    monthly: float = Field(default=0.0, ge=0)
    months: Optional[int] = Field(default=None, ge=1, le=360)
    force: bool = False
    use_deepseek: bool = False
    ai_provider: Optional[AiProvider] = None


def _attach_brief_theme(brief: dict[str, Any]) -> dict[str, Any]:
    category = classify_topic(brief["topic"])
    brief["theme_category"] = category
    brief["theme_label"] = TOPIC_CATEGORY_LABELS.get(category, "Economia & Mercados")
    return brief


class ApproveBriefRequest(BaseModel):
    angle: int = Field(ge=1, le=3)
    notes: Optional[str] = None


class CreateDeliverableRequest(_AiProviderRequest):
    brief_id: int
    format: Literal["carrossel", "radar", "reels"]
    use_deepseek: bool = False
    ai_provider: Optional[AiProvider] = None
    visual_style: Optional[str] = None
    caption_style: Optional[str] = None
    direction_mode: Optional[str] = None
    reel_preset: Optional[str] = None


class UpdateDeliverableRequest(BaseModel):
    payload: dict[str, Any]


class EditItemRequest(_AiProviderRequest):
    index: int = Field(ge=1)
    instruction: str = Field(min_length=2, max_length=500)
    use_deepseek: bool = False
    ai_provider: Optional[AiProvider] = None


class RenderDeliverableRequest(BaseModel):
    tts_provider: Optional[Literal["gemini", "edge"]] = None
    voice_id: Optional[str] = None
    bgm_track: Optional[str] = None
    show_safe_zone: bool = False
    force_regenerate_audio: bool = False


class VoicePreviewRequest(BaseModel):
    tts_provider: Optional[Literal["gemini", "edge"]] = None
    voice_id: Optional[str] = None
    model: Optional[str] = None
    style: Optional[str] = None
    force_regenerate: bool = False
    sample_text: str = Field(
        default=DEFAULT_VOICE_SAMPLE_TEXT,
        min_length=4,
        max_length=500,
    )


class VoiceProfileUpdateRequest(BaseModel):
    provider: Literal["gemini", "edge"] = "gemini"
    model: str = "gemini-3.8-flash-tts"
    voice_id: str = ""
    voice_label: Optional[str] = None
    style: str = ""


class VoiceDesignRequest(BaseModel):
    display_name: str = Field(min_length=2, max_length=80)
    gender: Literal["male", "female", "neutral"] = "male"
    prompt_description: str = Field(min_length=10, max_length=600)


class PronunciationGlossaryRequest(BaseModel):
    multilingual_overrides: dict[str, str] = Field(default_factory=dict)
    pt_br_acronyms: dict[str, str] = Field(default_factory=dict)
    english_terms_phonetic_pt: dict[str, str] = Field(default_factory=dict)


MediaUploadChoice = Literal["auto", "photo", "portrait", "logo", "screenshot", "chart"]


class UploadMediaRequest(BaseModel):
    filename: str = "upload.png"
    data_url: str = Field(min_length=20)
    label: Optional[str] = None
    media_type: MediaUploadChoice = "auto"
    description: Optional[str] = None
    brief_id: Optional[int] = None


class SaveMediaAssetRequest(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=4, max_length=1000)
    source: str = "url"
    media_type: MediaUploadChoice = "auto"
    description: Optional[str] = None
    brief_id: Optional[int] = None


class UpdateMediaAssetRequest(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=120)
    media_type: Optional[MediaType] = None
    description: Optional[str] = Field(default=None, max_length=240)
    brief_id: Optional[int] = None


class SaveReferenceRequest(BaseModel):
    deliverable_id: Optional[int] = None
    title: Optional[str] = Field(default=None, max_length=140)
    format: Optional[Literal["carrossel", "radar", "reels"]] = None
    theme_category: Optional[str] = Field(default=None, max_length=60)
    is_positive: bool = True
    editorial_notes: Optional[str] = Field(default=None, max_length=500)
    payload: Optional[dict[str, Any]] = None


def _build_generation_brief_context(
    db: PipelineDatabase,
    brief: dict[str, Any],
    fmt: Literal["carrossel", "radar", "reels"],
) -> dict[str, Any]:
    theme_cat = classify_topic(brief["topic"])
    all_assets = db.list_media_assets(limit=80)
    existing_deliverables = db.list_deliverables(brief_id=brief["id"])
    scoped_assets = filter_media_assets_for_brief(all_assets, brief, existing_deliverables)
    return {
        **brief,
        "available_media_assets": [
            {
                "label": a["label"],
                "url": a["url"],
                "source": a["source"],
                "media_type": a.get("media_type", "photo"),
                "description": a.get("description"),
                "brief_id": a.get("brief_id"),
                "width": a.get("width"),
                "height": a.get("height"),
                "aspect_ratio": a.get("aspect_ratio"),
                "orientation": a.get("orientation"),
                "has_alpha": a.get("has_alpha"),
            }
            for a in scoped_assets
        ],
        "editorial_references": db.select_few_shot_references(
            fmt=fmt,
            theme_category=theme_cat,
        ),
    }


class RefineInstructionRequest(_AiProviderRequest):
    instruction: str = Field(min_length=3, max_length=600)
    use_deepseek: bool = False
    ai_provider: Optional[AiProvider] = None


def _resolve_ai_client(
    ai_provider: Optional[AiProvider],
    use_deepseek: bool,
    db: PipelineDatabase,
) -> tuple[Any, bool]:
    raw = str(ai_provider).strip().lower() if ai_provider else ""
    if raw == "claude":
        raw = "auto"
    chosen = raw or ("deepseek" if use_deepseek else "mock")
    if chosen in ("auto", "orchestra"):
        orch = OrchestratedAIClient(db=db)
        return (orch, False) if orch.is_configured() else (DeepSeekClient(db=db), True)
    if chosen == "gemini":
        return GeminiClient(db=db), False
    if chosen == "deepseek":
        return DeepSeekClient(db=db), False
    return DeepSeekClient(db=db), True


def _validate_deliverable_payload(fmt: str, payload: dict[str, Any]) -> dict[str, Any]:
    if fmt == "carrossel":
        return CarouselDeck.model_validate(payload).model_dump()
    if fmt == "radar":
        return RadarPost.model_validate(payload).model_dump()
    if fmt == "reels":
        return ReelsScript.model_validate(payload).model_dump()
    raise ValueError(f"Formato inválido: {fmt}")


def _list_export_files(export_dir_str: Optional[str]) -> dict[str, Any]:
    return list_export_files(export_dir_str, EXPORTS_DIR)


def create_app(db_path: Path | str | None = None) -> FastAPI:
    app = FastAPI(title="Renda Simples Studio API", version="1.0.0")
    resolved_db_path = Path(db_path) if db_path is not None else DEFAULT_DB_PATH

    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    WEB_DIR.mkdir(parents=True, exist_ok=True)

    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")
    app.mount("/exports", StaticFiles(directory=str(EXPORTS_DIR)), name="exports")
    app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")
    if WEB_DIR.exists():
        app.mount("/static", StaticFiles(directory=str(WEB_DIR)), name="static")

    @app.middleware("http")
    async def no_cache_ui_assets(request, call_next):  # type: ignore[no-untyped-def]
        response = await call_next(request)
        if (
            request.url.path == "/"
            or request.url.path.startswith("/static/")
            or request.url.path.startswith("/exports/")
        ):
            response.headers["Cache-Control"] = "no-store"
        return response

    radar_lock = threading.Lock()
    radar_cache: dict[str, Any] = {"ts": 0.0, "data": None, "rates_ts": 0.0, "rates_obj": None}
    render_lock = threading.Lock()
    # shortcut: unbounded in-memory dict, cap or persist to SQLite if multi-user/long-lived
    render_jobs: dict[int, dict[str, Any]] = {}
    db_instance = PipelineDatabase(db_path=resolved_db_path)

    def _get_db() -> PipelineDatabase:
        return db_instance

    def _get_live_rates_cached(refresh: bool = False) -> Any:
        now = time.time()
        with radar_lock:
            if not refresh and radar_cache["rates_obj"] is not None and (now - radar_cache["rates_ts"] < 600):
                return radar_cache["rates_obj"]
        rates = fetch_live_rates()
        with radar_lock:
            radar_cache["rates_ts"] = time.time()
            radar_cache["rates_obj"] = rates
        return rates

    if db_path is None:
        workspace_db = _get_db()
        workspace_db.recalibrate_legacy_media_types()
        workspace_db.backfill_media_geometry(media_dir=MEDIA_DIR, fetch_remote=True)
        sync_legacy_seeded_references(workspace_db)
        ensure_default_carousel_references(workspace_db)
        ensure_default_reels_references(workspace_db)
    else:
        test_db = _get_db()
        test_db.backfill_media_geometry(media_dir=MEDIA_DIR, fetch_remote=False)

    def _serialize_deliverable(deliv: dict[str, Any]) -> dict[str, Any]:
        with render_lock:
            job = dict(render_jobs.get(deliv["id"], {"state": "idle", "error": None}))
        if deliv["status"] == "RENDERED" and job["state"] == "idle":
            job["state"] = "done"
        db = _get_db()
        qa_report = None
        if deliv["format"] == "reels" and isinstance(deliv.get("payload"), dict):
            _, qa_report = audit_and_autofix_reels_payload(deliv["payload"])
        return {
            "id": deliv["id"],
            "brief_id": deliv["brief_id"],
            "format": deliv["format"],
            "status": deliv["status"],
            "voice_provider": deliv.get("voice_provider"),
            "export_dir": deliv.get("export_dir"),
            "created_at": deliv["created_at"],
            "updated_at": deliv["updated_at"],
            "payload": deliv["payload"],
            "render_job": job,
            "exports": _list_export_files(deliv.get("export_dir")),
            "cost_summary": db.get_deliverable_cost_summary(
                brief_id=deliv["brief_id"],
                deliverable_id=deliv["id"],
            ),
            "qa_report": qa_report,
        }

    def _run_render_task(
        deliverable_id: int,
        tts_provider: Optional[str],
        voice_id: Optional[str],
        bgm_track: Optional[str],
        show_safe_zone: bool,
        force_regenerate_audio: bool = False,
    ) -> None:
        with render_lock:
            render_jobs[deliverable_id] = {"state": "rendering", "stage": "Preparando renderização...", "error": None}
        try:
            db = _get_db()
            deliv = db.assert_ready_to_render(deliverable_id)
            brief = db.get_brief(deliv["brief_id"])
            fmt = deliv["format"]

            if fmt == "carrossel":
                with render_lock:
                    render_jobs[deliverable_id] = {"state": "rendering", "stage": "Renderizando lâminas PNG no Remotion...", "error": None}
                out_dir = render_carousel(deliv, topic=brief["topic"])
            elif fmt == "radar":
                with render_lock:
                    render_jobs[deliverable_id] = {"state": "rendering", "stage": "Renderizando Post Radar PNG no Remotion...", "error": None}
                out_dir = render_radar(deliv, topic=brief["topic"])
            elif fmt == "reels":
                if bgm_track:
                    deliv["payload"]["bgm_track"] = bgm_track
                profile = load_voice_profile()
                resolved_provider = tts_provider or profile["provider"]
                resolved_voice_id = voice_id if voice_id is not None else profile["voice_id"]
                script_obj = ReelsScript.model_validate(deliv["payload"])
                out_dir = make_export_dir(brief["topic"], "reels", deliv["id"])
                with render_lock:
                    render_jobs[deliverable_id] = {
                        "state": "rendering",
                        "stage": f"Gerando narração ({resolved_provider})...",
                        "error": None,
                    }
                audio_path, alignment = generate_reels_audio_and_alignment(
                    script=script_obj,
                    out_dir=out_dir,
                    provider=resolved_provider,
                    voice_id=resolved_voice_id,
                    db=db,
                    brief_id=brief["id"],
                    deliverable_id=deliv["id"],
                    force_regenerate=force_regenerate_audio,
                )
                db.save_reels_audio_alignment(
                    deliverable_id=deliv["id"],
                    voice_provider=resolved_provider,
                    audio_path=str(audio_path),
                    aligned_words=alignment,
                )
                cache_hit = bool(alignment.get("audio_cache_hit"))
                cache_note = " • áudio reaproveitado do cache ($0)" if cache_hit else ""
                with render_lock:
                    render_jobs[deliverable_id] = {
                        "state": "rendering",
                        "stage": f"Renderizando vídeo 9:16 (60fps) no seu Mac: 0%{cache_note}...",
                        "error": None,
                    }

                def _on_render_progress(pct: int) -> None:
                    with render_lock:
                        render_jobs[deliverable_id] = {
                            "state": "rendering",
                            "stage": f"Renderizando vídeo 9:16 (60fps) no seu Mac: {pct}%{cache_note}...",
                            "error": None,
                        }

                render_reels(
                    deliverable=deliv,
                    topic=brief["topic"],
                    audio_path=audio_path,
                    alignment=alignment,
                    out_dir=out_dir,
                    show_safe_zone=show_safe_zone,
                    on_progress=_on_render_progress,
                )
            else:
                raise ValueError(f"Formato inválido: {fmt}")

            record_api_ok("remotion")
            db.mark_deliverable_rendered(deliv["id"], str(out_dir))
            with render_lock:
                render_jobs[deliverable_id] = {"state": "done", "stage": "Concluído", "error": None}
        except Exception as exc:  # noqa: BLE001
            if not isinstance(exc, VoiceApiRateLimitError):
                record_api_error("remotion", exc)
            with render_lock:
                render_jobs[deliverable_id] = {"state": "error", "stage": "Erro", "error": str(exc)}

    @app.get("/")
    def index() -> FileResponse:
        index_path = WEB_DIR / "index.html"
        if not index_path.exists():
            raise HTTPException(status_code=404, detail="Interface web não encontrada.")
        return FileResponse(index_path)

    @app.get("/api/meta")
    def get_meta() -> dict[str, Any]:
        db = _get_db()
        brand_data = json.loads((CONFIG_DIR / "brand.json").read_text(encoding="utf-8"))
        props_data = json.loads((ASSETS_DIR / "props" / "catalog.json").read_text(encoding="utf-8"))
        gemini_ok = GeminiClient().is_configured()
        deepseek_ok = DeepSeekClient().is_configured()
        orchestra_ok = gemini_ok or deepseek_ok
        return {
            "brand": brand_data["brand"],
            "palette": brand_data["palette"],
            "props": props_data["props"],
            "carousel_models": load_carousel_models(),
            "visual_system": load_visual_system(),
            "reels_bgm_tracks": discover_bgm_tracks(),
            "features": {"reels_enabled": _is_reels_enabled()},
            "costs": db.get_cost_summary(),
            "gemini_configured": gemini_ok,
            "deepseek_configured": deepseek_ok,
            "claude_configured": False,
            "orchestra_configured": orchestra_ok,
            "default_ai_provider": "orchestra" if orchestra_ok else "mock",
            "system_health": get_health_snapshot(db=db),
        }

    @app.get("/api/system/health")
    def get_system_health() -> dict[str, Any]:
        return get_health_snapshot(db=_get_db())

    @app.post("/api/system/health/clear")
    def clear_system_health() -> dict[str, Any]:
        clear_api_alerts()
        return get_health_snapshot(db=_get_db())

    @app.get("/api/radar")
    def get_radar(refresh: bool = Query(default=False)) -> dict[str, Any]:
        now = time.time()
        with radar_lock:
            if not refresh and radar_cache["data"] is not None and (now - radar_cache["ts"] < 600):
                return radar_cache["data"]
        try:
            rates = _get_live_rates_cached(refresh=refresh)
        except BcbApiError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        focus = fetch_focus_expectations()
        headlines = fetch_recent_economic_headlines(limit_per_feed=2)
        curated_topics: list[str] = []
        topics_path = CONFIG_DIR / "topics.json"
        if topics_path.exists():
            topics_cfg = json.loads(topics_path.read_text(encoding="utf-8"))
            for pillar in topics_cfg.get("pillars", []):
                if pillar.get("topics"):
                    curated_topics.append(pillar["topics"][0])

        suggestions: list[dict[str, str]] = [
            {"source": h.get("source", "Radar"), "title": h["title"]}
            for h in headlines[:2]
        ]
        for topic in curated_topics:
            if len(suggestions) >= 4:
                break
            if any(s["title"] == topic for s in suggestions):
                continue
            suggestions.append({"source": "Pauta editorial", "title": topic})

        payload = {
            "rates": rates.to_dict(),
            "focus": focus[:4],
            "headlines": headlines[:6],
            "suggestions": suggestions[:4],
        }
        with radar_lock:
            radar_cache["ts"] = now
            radar_cache["data"] = payload
        return payload

    @app.get("/api/briefs")
    def list_briefs(limit: int = Query(default=30, ge=1, le=100)) -> dict[str, Any]:
        db = _get_db()
        return {"briefs": db.list_briefs(limit=limit)}

    @app.get("/api/briefs/{brief_id}")
    def get_brief(brief_id: int) -> dict[str, Any]:
        db = _get_db()
        try:
            brief = _attach_brief_theme(db.get_brief(brief_id))
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        deliverables = [
            _serialize_deliverable(db.get_deliverable(d["id"]))
            for d in db.list_deliverables(brief_id=brief_id)
        ]
        return {"brief": brief, "deliverables": deliverables}

    @app.delete("/api/briefs/{brief_id}")
    def remove_brief(brief_id: int) -> dict[str, bool]:
        db = _get_db()
        db.delete_brief(brief_id)
        return {"ok": True}

    @app.post("/api/briefs")
    def create_brief(body: CreateBriefRequest) -> dict[str, Any]:
        db = _get_db()
        try:
            rates = _get_live_rates_cached(refresh=False)
        except BcbApiError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

        inferred_amount, inferred_months = infer_simulation_from_topic(body.topic)
        principal_amount = body.amount if body.amount is not None else inferred_amount
        months = body.months if body.months is not None else inferred_months

        math_snap = simulate_allocation(
            rates,
            principal=principal_amount,
            monthly=body.monthly,
            months=months,
        )
        news: Optional[list[dict[str, Any]]] = None
        now = time.time()
        with radar_lock:
            cached_data = radar_cache.get("data")
            if cached_data is not None and (now - radar_cache["ts"] < 600) and isinstance(cached_data.get("headlines"), list):
                news = [dict(h) for h in cached_data["headlines"]]
        if news is None:
            news = fetch_recent_economic_headlines(limit_per_feed=2)
        topic_lower = body.topic.strip().lower()
        for art in news:
            title_lower = (art.get("title") or "").lower()
            if title_lower and (title_lower in topic_lower or topic_lower in title_lower):
                excerpt = fetch_article_excerpt(art.get("link") or "")
                if excerpt:
                    art["excerpt"] = excerpt
                break
        llm_client, mock_llm = _resolve_ai_client(body.ai_provider, body.use_deepseek, db)

        try:
            proposal = enrich_brief(
                topic=body.topic.strip(),
                rates=rates,
                math_snapshot=math_snap,
                news_context=news,
                deepseek=llm_client,
                mock_llm=mock_llm,
            )
            cooldown_days = int(os.getenv("TOPIC_COOLDOWN_DAYS", "7"))
            brief_id = db.create_brief(
                topic=body.topic.strip(),
                principal_amount=principal_amount,
                months=months,
                bcb_snapshot=rates.to_dict(),
                math_snapshot=math_snap,
                proposal=proposal.model_dump(),
                news_context=news,
                cooldown_days=cooldown_days,
                force=body.force,
            )
        except CooldownError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        return {"brief": _attach_brief_theme(db.get_brief(brief_id)), "costs": db.get_cost_summary()}

    @app.post("/api/briefs/{brief_id}/approve")
    def approve_brief(brief_id: int, body: ApproveBriefRequest) -> dict[str, Any]:
        db = _get_db()
        try:
            brief = _attach_brief_theme(db.approve_brief(brief_id, angle=body.angle, notes=body.notes))
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"brief": brief}

    @app.post("/api/briefs/{brief_id}/refine")
    def refine_brief(brief_id: int, body: RefineInstructionRequest) -> dict[str, Any]:
        db = _get_db()
        llm_client, mock_llm = _resolve_ai_client(body.ai_provider, body.use_deepseek, db)
        if mock_llm:
            raise HTTPException(
                status_code=400,
                detail="Selecione Gemini ou DeepSeek no topo para refinar o planejamento com IA.",
            )
        try:
            brief = db.get_brief(brief_id)
            proposal = refine_brief_proposal(brief, body.instruction, deepseek=llm_client)
            updated = db.update_brief_proposal(brief_id, proposal.model_dump(), notes=body.instruction)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"brief": _attach_brief_theme(updated), "costs": db.get_cost_summary()}

    @app.post("/api/deliverables")
    def create_deliverable(body: CreateDeliverableRequest) -> dict[str, Any]:
        db = _get_db()
        llm_client, mock_llm = _resolve_ai_client(body.ai_provider, body.use_deepseek, db)
        try:
            brief = db.get_brief(body.brief_id)
            brief_ctx = _build_generation_brief_context(db, brief, body.format)
            resolved_reel_preset = body.reel_preset
            resolved_direction_mode = body.direction_mode
            if body.format == "reels" and (body.reel_preset or body.direction_mode):
                raw_preset = str(body.reel_preset or body.direction_mode or "").strip().lower()
                if raw_preset != "adaptive_director":
                    normalized_preset = normalize_reel_preset(raw_preset)
                    resolved_reel_preset = normalized_preset
                    resolved_direction_mode = normalized_preset
            draft_model = generate_deliverable_draft(
                brief=brief_ctx,
                fmt=body.format,
                deepseek=llm_client,
                mock_llm=mock_llm,
                visual_style=body.visual_style,
                caption_style=body.caption_style,
                direction_mode=resolved_direction_mode,
                reel_preset=resolved_reel_preset,
                db=db,
                media_dir=MEDIA_DIR,
            )
            deliv_id = db.create_deliverable(
                brief_id=brief["id"],
                fmt=body.format,
                payload=draft_model.model_dump(),
            )
            deliv = db.get_deliverable(deliv_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except WorkflowGateError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        return {"deliverable": _serialize_deliverable(deliv), "costs": db.get_cost_summary()}

    @app.get("/api/deliverables/{deliverable_id}")
    def get_deliverable(deliverable_id: int) -> dict[str, Any]:
        db = _get_db()
        try:
            deliv = db.get_deliverable(deliverable_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"deliverable": _serialize_deliverable(deliv)}

    @app.delete("/api/deliverables/{deliverable_id}")
    def remove_deliverable(deliverable_id: int) -> dict[str, bool]:
        db = _get_db()
        try:
            db.delete_deliverable(deliverable_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"ok": True}

    @app.patch("/api/deliverables/{deliverable_id}")
    def update_deliverable(deliverable_id: int, body: UpdateDeliverableRequest) -> dict[str, Any]:
        db = _get_db()
        try:
            current = db.get_deliverable(deliverable_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        try:
            validated = _validate_deliverable_payload(current["format"], body.payload)
        except ValidationError as exc:
            first_err = exc.errors()[0]
            loc = " -> ".join(str(x) for x in first_err.get("loc", []))
            msg = first_err.get("msg", "Dados inválidos")
            raise HTTPException(status_code=422, detail=f"{loc}: {msg}" if loc else msg) from exc

        updated = db.update_deliverable_payload(deliverable_id, validated)
        return {"deliverable": _serialize_deliverable(updated)}

    @app.post("/api/deliverables/{deliverable_id}/edit-item")
    def edit_item_with_ai(deliverable_id: int, body: EditItemRequest) -> dict[str, Any]:
        db = _get_db()
        llm_client, mock_llm = _resolve_ai_client(body.ai_provider, body.use_deepseek, db)
        if mock_llm:
            raise HTTPException(
                status_code=400,
                detail="Selecione Gemini ou DeepSeek no topo para pedir ajuste por IA, ou edite manualmente ($0).",
            )
        try:
            deliv = db.get_deliverable(deliverable_id)
            brief = db.get_brief(deliv["brief_id"])
            brief_ctx = _build_generation_brief_context(db, brief, deliv["format"])
            updated_payload = regenerate_single_item(
                brief=brief_ctx,
                deliverable=deliv,
                item_index=body.index,
                instruction=body.instruction,
                deepseek=llm_client,
            )
            updated = db.update_deliverable_payload(deliverable_id, updated_payload)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except (IndexError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        return {"deliverable": _serialize_deliverable(updated), "costs": db.get_cost_summary()}

    @app.post("/api/deliverables/{deliverable_id}/refine")
    def refine_deliverable(deliverable_id: int, body: RefineInstructionRequest) -> dict[str, Any]:
        db = _get_db()
        llm_client, mock_llm = _resolve_ai_client(body.ai_provider, body.use_deepseek, db)
        if mock_llm:
            raise HTTPException(
                status_code=400,
                detail="Selecione Gemini ou DeepSeek no topo para ajustar o roteiro completo com IA.",
            )
        try:
            deliv = db.get_deliverable(deliverable_id)
            brief = db.get_brief(deliv["brief_id"])
            brief_ctx = _build_generation_brief_context(db, brief, deliv["format"])
            updated_payload = refine_deliverable_with_ai(
                brief=brief_ctx,
                deliverable=deliv,
                instruction=body.instruction,
                deepseek=llm_client,
            )
            updated = db.update_deliverable_payload(deliverable_id, updated_payload)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"deliverable": _serialize_deliverable(updated), "costs": db.get_cost_summary()}

    @app.post("/api/deliverables/{deliverable_id}/render")
    def render_deliverable(
        deliverable_id: int,
        body: RenderDeliverableRequest,
        background_tasks: BackgroundTasks,
    ) -> dict[str, Any]:
        db = _get_db()
        try:
            db.approve_deliverable_script(deliverable_id)
            deliv = db.get_deliverable(deliverable_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        with render_lock:
            current_job = render_jobs.get(deliverable_id)
            if current_job and current_job.get("state") == "rendering":
                return {"deliverable": _serialize_deliverable(deliv)}
            render_jobs[deliverable_id] = {"state": "rendering", "error": None}

        background_tasks.add_task(
            _run_render_task,
            deliverable_id,
            body.tts_provider,
            body.voice_id,
            body.bgm_track,
            body.show_safe_zone,
            body.force_regenerate_audio,
        )
        return {"deliverable": _serialize_deliverable(deliv)}

    @app.get("/api/reels/bgm-tracks")
    def get_reels_bgm_tracks() -> dict[str, Any]:
        return {"tracks": discover_bgm_tracks()}

    @app.get("/api/reels/voices")
    def get_reels_voices(refresh: bool = Query(default=False)) -> dict[str, Any]:
        profile = load_voice_profile()
        gem_raw = list_curated_gemini_ptbr_voices(force_refresh=refresh)
        active_model = profile.get("model") or "gemini-3.8-flash-tts"
        active_style = profile.get("style")

        def _annotate_gemini(items: list[dict[str, str]]) -> list[dict[str, Any]]:
            out: list[dict[str, Any]] = []
            for item in items:
                vid = item["id"]
                eff_style = "" if vid.startswith("voice_") else active_style
                out.append(
                    {
                        **item,
                        "has_sample": has_cached_voice_sample(
                            "gemini",
                            vid,
                            sample_text=DEFAULT_VOICE_SAMPLE_TEXT,
                            model=active_model,
                            style=eff_style,
                        ),
                    }
                )
            return out

        edge_list = [
            {"id": "pt-BR-ThalitaMultilingualNeural", "display_name": "Thalita Multilingual (PT-BR + EN)", "gender": "female"},
            {"id": "en-US-AndrewMultilingualNeural", "display_name": "Andrew Multilingual (Masculina)", "gender": "male"},
            {"id": "pt-BR-AntonioNeural", "display_name": "Antonio (PT-BR Legado + Glossário)", "gender": "male"},
        ]
        edge_annotated = [
            {**v, "has_sample": has_cached_voice_sample("edge", v["id"], sample_text=DEFAULT_VOICE_SAMPLE_TEXT)}
            for v in edge_list
        ]

        return {
            "profile": profile,
            "default_sample_text": DEFAULT_VOICE_SAMPLE_TEXT,
            "gemini": {
                "ptbr_voices": _annotate_gemini(gem_raw.get("ptbr_voices", [])),
                "custom_voices": _annotate_gemini(gem_raw.get("custom_voices", [])),
                "classic_voices": _annotate_gemini(gem_raw.get("classic_voices", [])),
            },
            "edge": edge_annotated,
        }

    @app.put("/api/reels/voice-profile")
    def update_reels_voice_profile(body: VoiceProfileUpdateRequest) -> dict[str, Any]:
        try:
            saved = save_voice_profile(body.model_dump())
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"profile": saved}

    @app.post("/api/reels/voices/design")
    def design_reels_voice(body: VoiceDesignRequest) -> dict[str, Any]:
        try:
            created = create_gemini_designed_voice(
                display_name=body.display_name,
                gender=body.gender,
                prompt_description=body.prompt_description,
            )
        except VoiceApiRateLimitError as exc:
            raise HTTPException(status_code=429, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"voice": created}

    @app.post("/api/reels/voice-preview")
    def preview_reels_voice(body: VoicePreviewRequest) -> Response:
        try:
            mp3_path, from_cache = get_or_create_voice_preview(
                sample_text=body.sample_text,
                provider=body.tts_provider,
                voice_id=body.voice_id,
                model=body.model,
                style=body.style,
                force_regenerate=body.force_regenerate,
            )
        except VoiceApiRateLimitError as exc:
            raise HTTPException(status_code=429, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return Response(
            content=mp3_path.read_bytes(),
            media_type="audio/mpeg",
            headers={"X-Voice-Sample-Cache": "HIT" if from_cache else "MISS"},
        )

    @app.get("/api/pronunciation-glossary")
    def get_pronunciation_glossary() -> dict[str, Any]:
        return load_pronunciation_glossary()

    @app.put("/api/pronunciation-glossary")
    def update_pronunciation_glossary(body: PronunciationGlossaryRequest) -> dict[str, Any]:
        return save_pronunciation_glossary(body.model_dump())

    @app.get("/api/briefs/{brief_id}/media-suggestions")
    def get_brief_media_suggestions(brief_id: int, q: Optional[str] = Query(default=None)) -> dict[str, Any]:
        db = _get_db()
        try:
            brief = db.get_brief(brief_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        items = suggest_media_for_brief(
            topic=brief["topic"],
            news_context=brief.get("news_context") or [],
            extra_query=q,
        )
        return {"items": items}

    @app.get("/api/media/search")
    def search_public_media(q: str = Query(..., min_length=1)) -> dict[str, Any]:
        items = suggest_media_for_brief(topic=q, news_context=None, extra_query=q)
        return {"items": items}

    @app.get("/api/media")
    def list_media(brief_id: Optional[int] = Query(default=None)) -> dict[str, Any]:
        db = _get_db()
        return {"assets": db.list_media_assets(brief_id=brief_id)}

    @app.post("/api/media")
    def save_media_asset(body: SaveMediaAssetRequest) -> dict[str, Any]:
        if is_blocked_media_url(body.url, body.label, body.description or ""):
            raise HTTPException(
                status_code=400,
                detail="URL ou mídia de mapa/geolocalização bloqueada por política de privacidade.",
            )
        db = _get_db()
        current_type = None if body.media_type == "auto" else body.media_type
        meta: Optional[dict[str, Any]] = None
        if body.url.startswith("/media/"):
            local_file = MEDIA_DIR / Path(body.url).name
            if local_file.exists():
                inspected = inspect_media_file(
                    local_file,
                    original_url=body.url,
                    label=body.label,
                    current_type=current_type,
                )
                if inspected.get("width") and inspected.get("height"):
                    meta = inspected
        elif body.url.startswith(("http://", "https://")):
            meta = inspect_remote_media_url(
                body.url,
                label=body.label,
                current_type=current_type,
            )

        resolved_type = (
            (meta.get("media_type") if meta else None)
            or infer_media_type_hint(label=body.label, url=body.url, current_type="photo")
            if body.media_type == "auto"
            else body.media_type
        )
        asset = db.save_media_asset(
            label=body.label,
            url=body.url,
            source=body.source,
            media_type=resolved_type,
            description=body.description,
            brief_id=body.brief_id,
            width=meta.get("width") if meta else None,
            height=meta.get("height") if meta else None,
            aspect_ratio=meta.get("aspect_ratio") if meta else None,
            orientation=meta.get("orientation") if meta else None,
            has_alpha=meta.get("has_alpha") if meta else None,
        )
        return {"asset": asset}

    @app.patch("/api/media/{asset_id}")
    def patch_media_asset(asset_id: int, body: UpdateMediaAssetRequest) -> dict[str, Any]:
        db = _get_db()
        try:
            asset = db.update_media_asset(
                asset_id=asset_id,
                label=body.label,
                media_type=body.media_type,
                description=body.description,
                brief_id=body.brief_id,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"asset": asset}

    @app.delete("/api/media/{asset_id}")
    def remove_media_asset(asset_id: int) -> dict[str, bool]:
        db = _get_db()
        db.delete_media_asset(asset_id)
        return {"ok": True}

    @app.post("/api/media/upload")
    def upload_media(body: UploadMediaRequest) -> dict[str, Any]:
        m = re.match(r"^data:image/(png|jpeg|jpg|webp);base64,(.+)$", body.data_url, re.DOTALL)
        if not m:
            raise HTTPException(status_code=400, detail="Envie uma imagem PNG, JPG ou WEBP válida.")
        raw_ext = "jpg" if m.group(1) == "jpeg" else m.group(1)
        try:
            raw_bytes = base64.b64decode(m.group(2), validate=True)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=400, detail="Imagem inválida.") from exc
        if len(raw_bytes) > 8 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Imagem excede 8 MB.")
        MEDIA_DIR.mkdir(parents=True, exist_ok=True)
        fname = f"media_{uuid.uuid4().hex[:12]}.{raw_ext}"
        file_path = MEDIA_DIR / fname
        file_path.write_bytes(raw_bytes)
        url = f"/media/{fname}"
        label = (body.label or Path(body.filename).stem or "Imagem").strip()
        meta = inspect_media_file(
            file_path,
            original_url=body.filename,
            label=label,
            current_type=None if body.media_type == "auto" else body.media_type,
        )
        resolved_type = meta["media_type"] if body.media_type == "auto" else body.media_type
        asset = _get_db().save_media_asset(
            label=label,
            url=url,
            source="upload",
            media_type=resolved_type,
            description=body.description,
            brief_id=body.brief_id,
            width=meta.get("width"),
            height=meta.get("height"),
            aspect_ratio=meta.get("aspect_ratio"),
            orientation=meta.get("orientation"),
            has_alpha=meta.get("has_alpha"),
        )
        return {"url": url, "asset": asset}

    @app.get("/api/references")
    def list_editorial_references(
        format: Optional[Literal["carrossel", "radar", "reels"]] = Query(default=None),
        theme_category: Optional[str] = Query(default=None),
    ) -> dict[str, Any]:
        db = _get_db()
        return {"references": db.list_editorial_references(fmt=format, theme_category=theme_category)}

    @app.post("/api/references")
    def create_editorial_reference(body: SaveReferenceRequest) -> dict[str, Any]:
        db = _get_db()
        if body.deliverable_id is not None:
            try:
                deliv = db.get_deliverable(body.deliverable_id)
                brief = db.get_brief(deliv["brief_id"])
            except KeyError as exc:
                raise HTTPException(status_code=404, detail=str(exc)) from exc
            fmt = body.format or deliv["format"]
            title = body.title or brief["topic"]
            theme_cat = body.theme_category or classify_topic(brief["topic"])
            payload = body.payload or deliv["payload"]
            src_id = deliv["id"]
        else:
            if not body.format or not body.payload:
                raise HTTPException(
                    status_code=400,
                    detail="Informe deliverable_id ou forneça format e payload.",
                )
            fmt = body.format
            title = body.title or "Referência editorial"
            theme_cat = body.theme_category or "geral"
            payload = body.payload
            src_id = None

        ref = db.save_editorial_reference(
            title=title,
            fmt=fmt,
            payload=payload,
            theme_category=theme_cat,
            is_positive=body.is_positive,
            editorial_notes=body.editorial_notes,
            source_deliverable_id=src_id,
        )
        return {"reference": ref}

    @app.delete("/api/references/{ref_id}")
    def remove_editorial_reference(ref_id: int) -> dict[str, bool]:
        db = _get_db()
        db.delete_editorial_reference(ref_id)
        return {"ok": True}

    return app


app = create_app()
