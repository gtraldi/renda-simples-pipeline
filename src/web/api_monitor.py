from __future__ import annotations

import re
import threading
from datetime import datetime
from typing import Any, Optional

from src.db.database import PipelineDatabase


SERVICE_LABELS: dict[str, str] = {
    "gemini_text": "Roteiros (Gemini)",
    "gemini_tts": "Voz (Gemini)",
    "deepseek": "Roteiros (DeepSeek)",
    "claude": "Roteiros e Motion (Claude)",
    "remotion": "Geração de Vídeo",
}

_LOCK = threading.Lock()
_SERVICES: dict[str, dict[str, Any]] = {}
_RECENT_EVENTS: list[dict[str, Any]] = []
_MAX_EVENTS = 30


def _now_iso() -> str:
    return datetime.now().strftime("%H:%M:%S")


def _ensure_service(service: str) -> dict[str, Any]:
    if service not in _SERVICES:
        _SERVICES[service] = {
            "id": service,
            "label": SERVICE_LABELS.get(service, service),
            "status": "ok",
            "model": None,
            "ok_count": 0,
            "error_count": 0,
            "last_ok_at": None,
            "last_error_at": None,
            "last_error": None,
        }
    return _SERVICES[service]


def _format_retry_human(retry_in: Optional[str]) -> Optional[str]:
    if not retry_in:
        return None
    h = re.search(r"(\d+)h", retry_in)
    m = re.search(r"(\d+)m", retry_in)
    s = re.search(r"(\d+)s", retry_in)
    hours = int(h.group(1)) if h else 0
    mins = int(m.group(1)) if m else 0
    secs = int(s.group(1)) if s else 0
    if hours > 0 and mins > 0:
        return f"cerca de {hours}h{mins:02d}"
    if hours > 0:
        return f"cerca de {hours} hora{'s' if hours > 1 else ''}"
    if mins > 0:
        return f"cerca de {mins} minuto{'s' if mins > 1 else ''}"
    if secs > 0:
        return "alguns segundos"
    return None


def classify_api_error(
    service: str,
    raw_msg: Any,
    http_status: Optional[int] = None,
) -> dict[str, Any]:
    """Classifies upstream API errors into warm, non-technical PT-BR alerts."""
    text = str(raw_msg or "").strip()
    lower = text.lower()
    label = SERVICE_LABELS.get(service, service)

    retry_match = re.search(r"retry in\s+([0-9hms\.]+)", text, flags=re.IGNORECASE)
    retry_in = retry_match.group(1).rstrip(".") if retry_match else None
    retry_human = _format_retry_human(retry_in)

    is_rate_limit = (
        http_status == 429
        or "429" in lower
        or "too_many_requests" in lower
        or "resource_exhausted" in lower
        or "rate limit" in lower
        or "quota" in lower
    )
    if is_rate_limit:
        when_text = f"em {retry_human}" if retry_human else "em breve"
        if service == "gemini_tts":
            return {
                "code": "rate_limit",
                "http_status": 429,
                "retry_in": retry_in,
                "retry_human": retry_human,
                "title": "Limite diário da voz atingido por hoje",
                "summary": (
                    f"O plano gratuito da voz Gemini atingiu o limite diário e volta {when_text}. "
                    "Você pode continuar gerando seus vídeos agora usando a voz gratuita alternativa."
                ),
                "detail": text[:360],
            }
        return {
            "code": "rate_limit",
            "http_status": 429,
            "retry_in": retry_in,
            "retry_human": retry_human,
            "title": "Limite temporário na geração de roteiros",
            "summary": (
                f"Este motor de IA atingiu o limite por enquanto e volta {when_text}. "
                "Você pode aguardar um pouco ou trocar o Motor IA no topo da tela."
            ),
            "detail": text[:360],
        }

    is_auth = http_status in (401, 403) or "api key" in lower or "unauthorized" in lower or "permission_denied" in lower
    if is_auth:
        return {
            "code": "auth",
            "http_status": http_status or 401,
            "retry_in": None,
            "retry_human": None,
            "title": "Conexão não autorizada",
            "summary": f"Não foi possível conectar ao serviço de {label}. Confira a chave configurada no sistema.",
            "detail": text[:360],
        }

    is_timeout = "timeout" in lower or "timed out" in lower
    if is_timeout:
        if service == "remotion":
            return {
                "code": "timeout",
                "http_status": http_status,
                "retry_in": None,
                "retry_human": None,
                "title": "Renderização local demorou além do esperado",
                "summary": (
                    "O vídeo é renderizado localmente no seu computador (zero gasto extra de tokens, "
                    "e a narração já ficou salva em cache). Tente renderizar novamente."
                ),
                "detail": text[:360],
            }
        return {
            "code": "timeout",
            "http_status": http_status,
            "retry_in": None,
            "retry_human": None,
            "title": "O serviço demorou para responder",
            "summary": f"A conexão com {label} demorou mais do que o normal. Aguarde alguns segundos e tente novamente.",
            "detail": text[:360],
        }

    is_unavailable = http_status in (500, 502, 503, 504) or "overloaded" in lower or "unavailable" in lower
    if is_unavailable:
        return {
            "code": "unavailable",
            "http_status": http_status or 503,
            "retry_in": None,
            "retry_human": None,
            "title": "Serviço temporariamente instável",
            "summary": f"{label} está passando por uma instabilidade momentânea. Tente novamente em instantes.",
            "detail": text[:360],
        }

    return {
        "code": "error",
        "http_status": http_status,
        "retry_in": None,
        "retry_human": None,
        "title": "Não foi possível concluir a ação",
        "summary": f"Houve um problema ao usar {label}. Tente novamente em alguns instantes.",
        "detail": text[:360],
    }


def record_api_ok(service: str, model: Optional[str] = None) -> None:
    with _LOCK:
        st = _ensure_service(service)
        st["status"] = "ok"
        st["ok_count"] += 1
        st["last_ok_at"] = _now_iso()
        if model:
            st["model"] = model
        st["last_error"] = None


def record_api_error(
    service: str,
    exc_or_msg: Any,
    model: Optional[str] = None,
    http_status: Optional[int] = None,
) -> dict[str, Any]:
    info = classify_api_error(service, exc_or_msg, http_status=http_status)
    ts = _now_iso()
    with _LOCK:
        st = _ensure_service(service)
        st["status"] = "rate_limited" if info["code"] == "rate_limit" else "error"
        st["error_count"] += 1
        st["last_error_at"] = ts
        if model:
            st["model"] = model
        st["last_error"] = {**info, "at": ts, "model": model}
        _RECENT_EVENTS.insert(
            0,
            {
                "at": ts,
                "service": service,
                "label": st["label"],
                "model": model,
                **info,
            },
        )
        del _RECENT_EVENTS[_MAX_EVENTS:]
    return info


def clear_api_alerts() -> None:
    with _LOCK:
        for st in _SERVICES.values():
            st["status"] = "ok"
            st["last_error"] = None


def _count_gemini_tts_today(db: Optional[PipelineDatabase]) -> int:
    if db is None:
        return 0
    try:
        with db._connect() as conn:  # noqa: SLF001
            row = conn.execute(
                """
                SELECT COUNT(*) AS cnt
                FROM api_costs
                WHERE operation = 'gemini_3_8_tts'
                  AND date(created_at) = date('now', 'localtime')
                """
            ).fetchone()
            return int(row["cnt"] if row else 0)
    except Exception:  # noqa: BLE001
        return 0


def get_health_snapshot(db: Optional[PipelineDatabase] = None) -> dict[str, Any]:
    with _LOCK:
        services_list = [dict(_ensure_service(sid)) for sid in SERVICE_LABELS]
        active_alerts = [
            {
                "service": s["id"],
                "label": s["label"],
                "status": s["status"],
                **(s["last_error"] or {}),
            }
            for s in services_list
            if s["status"] != "ok" and s.get("last_error")
        ]
        if any(s["status"] == "rate_limited" for s in services_list):
            overall = "rate_limited"
        elif any(s["status"] == "error" for s in services_list):
            overall = "error"
        else:
            overall = "ok"
        events = list(_RECENT_EVENTS)

    return {
        "status": overall,
        "services": services_list,
        "active_alerts": active_alerts,
        "recent_events": events,
        "usage_today": {
            "gemini_tts_calls": _count_gemini_tts_today(db),
        },
    }
