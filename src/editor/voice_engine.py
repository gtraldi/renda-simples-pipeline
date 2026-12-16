from __future__ import annotations

import asyncio
import base64
import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Optional

import edge_tts
import httpx2
from google import genai
from google.genai import types

from src.db.database import PipelineDatabase
from src.script.phonetic_normalizer import normalize_spoken_text
from src.script.schemas import ReelsScript
from src.web.api_monitor import record_api_error, record_api_ok


class VoiceApiRateLimitError(RuntimeError):
    """Raised immediately when upstream TTS API returns HTTP 429."""

    def __init__(self, message: str, retry_in: Optional[str] = None) -> None:
        super().__init__(message)
        self.http_status = 429
        self.retry_in = retry_in


PROJECT_ROOT = Path(__file__).resolve().parents[2]
VOICE_PROFILE_PATH = PROJECT_ROOT / "config" / "voice_profile.json"
VOICE_SAMPLES_DIR = PROJECT_ROOT / "data" / "voice_samples"
AUDIO_CACHE_DIR = PROJECT_ROOT / "data" / "audio_cache"
DEFAULT_VOICE_SAMPLE_TEXT = (
    "Por que a Selic, o IPCA+ e o CDI reagem quando o Federal Reserve revê o guidance "
    "em Wall Street e muda o valuation das Big Techs e do S&P 500?"
)
_GEMINI_VOICES_CACHE: dict[str, Any] = {"ts": 0.0, "data": None}
_GEMINI_VOICES_TTL_S = 600.0

GEMINI_TTS_STYLE_DEFAULT = (
    "Narrador editorial financeiro brasileiro com dicção clara, calma e bem articulada, ritmo natural e fácil de acompanhar, "
    "respeitando pausas naturais de respiração nas vírgulas e pontos finais, pronunciando termos em inglês com naturalidade."
)

CURATED_GEMINI_PTBR_IDS: tuple[tuple[str, str, str], ...] = (
    ("pt-br-advisor-10", "Authoritative Advisor 10", "male"),
    ("pt-br-advisor-2", "Authoritative Advisor 2", "male"),
    ("pt-br-advisor-4", "Authoritative Advisor 4", "male"),
    ("pt-br-advisor-1", "Authoritative Advisor 1", "female"),
    ("pt-br-advisor-3", "Authoritative Advisor 3", "female"),
    ("pt-br-podcaster-1", "Podcaster 1", "male"),
    ("pt-br-podcaster-3", "Podcaster 3", "male"),
    ("pt-br-podcaster-2", "Podcaster 2", "female"),
    ("pt-br-podcaster-4", "Podcaster 4", "female"),
    ("pt-br-storyteller-2", "Storyteller 2", "male"),
    ("pt-br-storyteller-5", "Storyteller 5", "male"),
    ("pt-br-storyteller-1", "Storyteller 1", "female"),
    ("pt-br-storyteller-3", "Storyteller 3", "female"),
    ("pt-br-training-1", "Training Voiceover 1", "male"),
    ("pt-br-training-2", "Training Voiceover 2", "female"),
    ("pt-br-tutor-2", "Tutor 2", "male"),
)

CLASSIC_GEMINI_VOICES: tuple[dict[str, str], ...] = (
    {"id": "Orus", "display_name": "Orus (Clássica sóbria)", "gender": "male", "language_code": "en-US", "type": "prebuilt"},
    {"id": "Charon", "display_name": "Charon (Clássica grave)", "gender": "male", "language_code": "en-US", "type": "prebuilt"},
    {"id": "Fenrir", "display_name": "Fenrir (Clássica firme)", "gender": "male", "language_code": "en-US", "type": "prebuilt"},
    {"id": "Kore", "display_name": "Kore (Clássica feminina)", "gender": "female", "language_code": "en-US", "type": "prebuilt"},
)


def load_voice_profile() -> dict[str, str]:
    """Loads the single studio default voice profile from config/voice_profile.json (with .env fallback)."""
    default_provider = (os.getenv("DEFAULT_TTS_PROVIDER") or "gemini").strip().lower()
    if default_provider not in ("gemini", "edge"):
        default_provider = "gemini"
    default_voice = (
        os.getenv("GEMINI_TTS_VOICE") or "pt-br-advisor-10"
        if default_provider == "gemini"
        else os.getenv("EDGE_TTS_VOICE") or "pt-BR-ThalitaMultilingualNeural"
    ).strip()
    fallback = {
        "provider": default_provider,
        "model": (os.getenv("GEMINI_TTS_MODEL") or "gemini-3.8-flash-tts").strip(),
        "voice_id": default_voice,
        "voice_label": default_voice or "Voz padrão",
        "style": (os.getenv("GEMINI_TTS_STYLE") or GEMINI_TTS_STYLE_DEFAULT).strip(),
    }
    if not VOICE_PROFILE_PATH.exists():
        return fallback
    try:
        data = json.loads(VOICE_PROFILE_PATH.read_text(encoding="utf-8"))
        provider = str(data.get("provider") or fallback["provider"]).strip().lower()
        if provider not in ("gemini", "edge"):
            provider = fallback["provider"]
        voice_id = str(data.get("voice_id") or fallback["voice_id"]).strip()
        return {
            "provider": provider,
            "model": str(data.get("model") or fallback["model"]).strip(),
            "voice_id": voice_id,
            "voice_label": str(data.get("voice_label") or voice_id or fallback["voice_label"]).strip(),
            "style": str(data.get("style") if data.get("style") is not None else fallback["style"]).strip(),
        }
    except Exception:  # noqa: BLE001
        return fallback


def save_voice_profile(profile: dict[str, Any]) -> dict[str, str]:
    provider = str(profile.get("provider") or "gemini").strip().lower()
    if provider not in ("gemini", "edge"):
        raise ValueError(f"Provedor TTS inválido: '{provider}'. Use 'gemini' ou 'edge'.")
    voice_id = str(profile.get("voice_id") or "").strip()
    if not voice_id:
        raise ValueError("voice_id é obrigatório para o perfil de voz.")
    clean = {
        "provider": provider,
        "model": str(profile.get("model") or "gemini-3.8-flash-tts").strip(),
        "voice_id": voice_id,
        "voice_label": str(profile.get("voice_label") or voice_id or "Voz padrão").strip(),
        "style": str(profile.get("style") if profile.get("style") is not None else GEMINI_TTS_STYLE_DEFAULT).strip(),
    }
    VOICE_PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
    VOICE_PROFILE_PATH.write_text(json.dumps(clean, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return clean


def list_curated_gemini_ptbr_voices(
    api_key: Optional[str] = None,
    force_refresh: bool = False,
) -> dict[str, list[dict[str, str]]]:
    """Queries Gemini /v1beta/voices (10 min cache) for curated native pt-BR and custom account voices."""
    now = time.monotonic()
    if not force_refresh and _GEMINI_VOICES_CACHE["data"] is not None and (now - _GEMINI_VOICES_CACHE["ts"]) < _GEMINI_VOICES_TTL_S:
        return _GEMINI_VOICES_CACHE["data"]

    fallback_ptbr = [
        {"id": vid, "display_name": label, "gender": gender, "language_code": "pt-BR", "type": "prebuilt"}
        for vid, label, gender in CURATED_GEMINI_PTBR_IDS
    ]
    key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not key or key.startswith("your_"):
        return {
            "ptbr_voices": fallback_ptbr,
            "custom_voices": [],
            "classic_voices": list(CLASSIC_GEMINI_VOICES),
        }

    all_by_id: dict[str, dict[str, Any]] = {}
    custom_voices: list[dict[str, str]] = []
    try:
        hc = httpx2.Client(transport=httpx2.HTTPTransport(local_address="0.0.0.0"), timeout=20.0)
        token: Optional[str] = None
        for _ in range(25):
            params: dict[str, Any] = {"pageSize": 200}
            if token:
                params["pageToken"] = token
            resp = hc.get(
                "https://generativelanguage.googleapis.com/v1beta/voices",
                headers={"x-goog-api-key": key},
                params=params,
            )
            if resp.status_code != 200:
                break
            data = resp.json()
            for v in data.get("voices", []):
                vid = str(v.get("id") or "").strip()
                if not vid:
                    continue
                all_by_id[vid] = v
                vtype = str(v.get("type") or "").lower()
                if vtype in ("prompted", "replicated", "remixed") or vid.startswith("voice_"):
                    custom_voices.append(
                        {
                            "id": vid,
                            "display_name": str(v.get("display_name") or vid),
                            "gender": str(v.get("gender") or "neutral"),
                            "language_code": str(v.get("language_code") or "pt-BR"),
                            "type": vtype or "prompted",
                        }
                    )
            token = data.get("next_page_token")
            if not token:
                break
    except Exception:  # noqa: BLE001
        return {
            "ptbr_voices": fallback_ptbr,
            "custom_voices": [],
            "classic_voices": list(CLASSIC_GEMINI_VOICES),
        }

    ptbr_voices: list[dict[str, str]] = []
    for vid, label, gender in CURATED_GEMINI_PTBR_IDS:
        item = all_by_id.get(vid)
        if item is not None:
            ptbr_voices.append(
                {
                    "id": vid,
                    "display_name": str(item.get("display_name") or label),
                    "gender": str(item.get("gender") or gender),
                    "language_code": str(item.get("language_code") or "pt-BR"),
                    "type": str(item.get("type") or "prebuilt"),
                }
            )
    if not ptbr_voices:
        ptbr_voices = fallback_ptbr

    result = {
        "ptbr_voices": ptbr_voices,
        "custom_voices": custom_voices,
        "classic_voices": list(CLASSIC_GEMINI_VOICES),
    }
    _GEMINI_VOICES_CACHE["ts"] = now
    _GEMINI_VOICES_CACHE["data"] = result
    return result


def create_gemini_designed_voice(
    display_name: str,
    gender: str,
    prompt_description: str,
    api_key: Optional[str] = None,
) -> dict[str, Any]:
    """Creates a persistent custom PT-BR voice via Gemini 3.8 Voice Design (POST /v1beta/voices)."""
    key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not key or key.startswith("your_"):
        raise RuntimeError("GEMINI_API_KEY não configurada no .env.")
    norm_gender = gender.strip().lower()
    if norm_gender not in ("male", "female", "neutral"):
        norm_gender = "male"

    hc = httpx2.Client(transport=httpx2.HTTPTransport(local_address="0.0.0.0"), timeout=60.0)
    resp = hc.post(
        "https://generativelanguage.googleapis.com/v1beta/voices",
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
        json={
            "store": True,
            "voice": {
                "model": os.getenv("GEMINI_TTS_MODEL", "gemini-3.8-flash-tts").strip(),
                "type": "prompted",
                "display_name": display_name.strip()[:80],
                "gender": norm_gender,
                "language_code": "pt-BR",
                "prompted": {"input": prompt_description.strip()},
            },
        },
    )
    if resp.status_code >= 400:
        info = record_api_error("gemini_tts", resp.text, model=os.getenv("GEMINI_TTS_MODEL", "gemini-3.8-flash-tts"), http_status=resp.status_code)
        if resp.status_code == 429:
            raise VoiceApiRateLimitError(info["summary"], retry_in=info.get("retry_in"))
        raise RuntimeError(info["summary"])
    record_api_ok("gemini_tts", model=os.getenv("GEMINI_TTS_MODEL", "gemini-3.8-flash-tts"))
    data = resp.json()
    _GEMINI_VOICES_CACHE["ts"] = 0.0
    _GEMINI_VOICES_CACHE["data"] = None
    sample = data.get("sample_audio") or {}
    return {
        "voice_id": str(data.get("id") or ""),
        "display_name": str(data.get("display_name") or display_name),
        "gender": str(data.get("gender") or norm_gender),
        "language_code": str(data.get("language_code") or "pt-BR"),
        "sample_audio_b64": sample.get("data") or "",
        "sample_mime_type": sample.get("mime_type") or "audio/wav",
    }


@dataclass
class SpokenWordTiming:
    word: str
    start_s: float
    end_s: float


@dataclass
class DisplayWordTiming:
    word: str
    start_s: float
    end_s: float
    scene_index: int


@dataclass
class SceneTiming:
    scene_index: int
    start_s: float
    end_s: float
    start_frame: int
    end_frame: int
    action_frame: int = 0
    segments: list[dict[str, Any]] = field(default_factory=list)


def _tokenize(text: str) -> list[str]:
    return re.findall(r"\S+", text.strip())


def _normalize_match_token(token: str) -> str:
    return re.sub(r"[^\wáéíóúâêôãõç]", "", token.lower())


def is_multilingual_edge_voice(voice_name: str) -> bool:
    return "multilingual" in (voice_name or "").lower()


def get_audio_duration_seconds(audio_path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    out = subprocess.check_output(cmd, text=True).strip()
    return float(out)


def _word_phonetic_weight(tok: str) -> float:
    base = max(2.0, float(len(re.sub(r"[^\wáéíóúâêôãõç]", "", tok, flags=re.IGNORECASE))))
    if re.search(r"[.!?]$", tok):
        base += 4.5
    elif re.search(r"[,;:]$", tok):
        base += 2.2
    return base


def _estimate_weighted_word_timings(text: str, duration_s: float) -> list[SpokenWordTiming]:
    """Deterministic punctuation- and character-weighted word timings fallback."""
    tokens = _tokenize(text)
    if not tokens:
        return []
    weights = [_word_phonetic_weight(tok) for tok in tokens]
    total_w = sum(weights) or 1.0
    cursor = 0.0
    out: list[SpokenWordTiming] = []
    for tok, w in zip(tokens, weights):
        span = (w / total_w) * max(0.5, duration_s)
        out.append(SpokenWordTiming(word=tok, start_s=round(cursor, 4), end_s=round(cursor + span, 4)))
        cursor += span
    return out


def detect_acoustic_pauses(
    audio_path: Optional[Path],
    total_duration_s: float,
) -> tuple[float, float, list[tuple[float, float]]]:
    """Detects real acoustic speech boundaries & inter-sentence pauses via ffmpeg silencedetect (<0.1s local)."""
    if not audio_path or not audio_path.is_file() or audio_path.stat().st_size < 4096:
        return 0.0, total_duration_s, []
    try:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-i",
                str(audio_path),
                "-af",
                "silencedetect=noise=-36dB:d=0.13",
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        stderr = proc.stderr or ""
    except Exception:  # noqa: BLE001
        return 0.0, total_duration_s, []

    pauses: list[tuple[float, float]] = []
    cur_start: Optional[float] = None
    for line in stderr.splitlines():
        m_start = re.search(r"silence_start:\s*([0-9.]+)", line)
        if m_start:
            cur_start = float(m_start.group(1))
            continue
        m_end = re.search(r"silence_end:\s*([0-9.]+)", line)
        if m_end and cur_start is not None:
            end_v = float(m_end.group(1))
            if end_v > cur_start:
                pauses.append((cur_start, end_v))
            cur_start = None

    speech_start = 0.0
    speech_end = total_duration_s
    internal: list[tuple[float, float]] = []
    for ps, pe in pauses:
        if ps < 0.12 and pe < 1.5:
            speech_start = max(speech_start, pe)
        elif pe >= total_duration_s - 0.15 and ps > total_duration_s - 2.0:
            speech_end = min(speech_end, ps)
        else:
            internal.append((ps, pe))
    if speech_end <= speech_start + 0.4:
        return 0.0, total_duration_s, []
    return round(speech_start, 4), round(speech_end, 4), internal


def _build_gemini_client(api_key: Optional[str] = None, timeout_s: float = 90.0) -> genai.Client:
    key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not key or key.startswith("your_"):
        raise RuntimeError("GEMINI_API_KEY não configurada no .env.")
    # Force IPv4 transport to avoid local IPv6 blackholes/timeouts on macOS networks.
    hc = httpx2.Client(
        transport=httpx2.HTTPTransport(local_address="0.0.0.0"),
        timeout=timeout_s,
    )
    return genai.Client(
        api_key=key,
        http_options=types.HttpOptions(api_version="v1beta", httpx_client=hc),
    )


def _extract_transcribed_word_timings(interaction: Any) -> list[SpokenWordTiming]:
    """Parses word-level timestamps from gemini-3.5-transcribe output if available."""
    raw_text = getattr(interaction, "output_text", None) or ""
    if not raw_text:
        return []
    try:
        parsed = json.loads(raw_text)
    except Exception:  # noqa: BLE001
        return []

    items = parsed if isinstance(parsed, list) else parsed.get("words") or parsed.get("segments") or []
    out: list[SpokenWordTiming] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        if isinstance(item.get("words"), list):
            for w in item["words"]:
                if isinstance(w, dict) and w.get("word") is not None:
                    st = float(w.get("start", w.get("start_s", 0.0)))
                    en = float(w.get("end", w.get("end_s", st + 0.1)))
                    out.append(SpokenWordTiming(str(w["word"]).strip(), round(st, 4), round(max(st + 0.04, en), 4)))
        elif item.get("word") is not None or item.get("text") is not None:
            word = str(item.get("word") or item.get("text") or "").strip()
            if not word:
                continue
            st = float(item.get("start", item.get("start_s", 0.0)))
            en = float(item.get("end", item.get("end_s", st + 0.1)))
            out.append(SpokenWordTiming(word, round(st, 4), round(max(st + 0.04, en), 4)))
    return out


def _extract_audio_block_from_rest(data: dict[str, Any]) -> tuple[str, str]:
    """Extracts the last audio block (base64 data, mime_type) from Interactions REST JSON."""
    last_data = ""
    last_mime = "audio/wav"
    for step in data.get("steps") or []:
        if not isinstance(step, dict):
            continue
        for part in step.get("content") or []:
            if isinstance(part, dict) and part.get("type") == "audio" and part.get("data"):
                last_data = str(part["data"])
                last_mime = str(part.get("mime_type") or "audio/wav")
    return last_data, last_mime


def _extract_text_from_rest(data: dict[str, Any]) -> str:
    chunks: list[str] = []
    for step in data.get("steps") or []:
        if isinstance(step, dict) and step.get("type") == "model_output":
            for part in step.get("content") or []:
                if isinstance(part, dict) and part.get("type") == "text" and part.get("text"):
                    chunks.append(str(part["text"]))
    return "".join(chunks)


def _post_gemini_interaction_fast(
    payload: dict[str, Any],
    api_key: Optional[str] = None,
    timeout_s: float = 60.0,
) -> httpx2.Response:
    """Direct IPv4 REST call to /v1beta/interactions with zero hidden SDK retry loops."""
    key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not key or key.startswith("your_"):
        raise RuntimeError("GEMINI_API_KEY não configurada no .env.")
    hc = httpx2.Client(
        transport=httpx2.HTTPTransport(local_address="0.0.0.0"),
        timeout=timeout_s,
    )
    return hc.post(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
        json=payload,
    )


def _parse_offset_seconds(val: Any, fallback: float = 0.0) -> float:
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        s = val.strip().lower().rstrip("s")
        try:
            return float(s)
        except ValueError:
            return fallback
    return fallback


def _extract_word_info_annotations_from_rest(data: dict[str, Any]) -> list[SpokenWordTiming]:
    """Parses millisecond-accurate word_info annotations returned by gemini-transcribe-1."""
    out: list[SpokenWordTiming] = []
    for step in data.get("steps") or []:
        if not isinstance(step, dict):
            continue
        for part in step.get("content") or []:
            if not isinstance(part, dict):
                continue
            for ann in part.get("annotations") or []:
                if not isinstance(ann, dict) or ann.get("type") != "word_info":
                    continue
                word = str(ann.get("text") or "").strip()
                if not word:
                    continue
                st = _parse_offset_seconds(ann.get("start_offset"), 0.0)
                en = _parse_offset_seconds(ann.get("end_offset"), st + 0.08)
                out.append(SpokenWordTiming(word=word, start_s=round(st, 4), end_s=round(max(st + 0.04, en), 4)))
    return out


def transcribe_audio_word_timings(
    audio_path: Path,
    api_key: Optional[str] = None,
) -> list[SpokenWordTiming]:
    """Fail-fast millisecond word-level timestamp alignment via gemini-transcribe-1."""
    try:
        audio_bytes = audio_path.read_bytes()
        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        resp = _post_gemini_interaction_fast(
            {
                "model": os.getenv("GEMINI_TRANSCRIBE_MODEL", "gemini-transcribe-1"),
                "input": [
                    {
                        "type": "audio",
                        "data": b64_audio,
                        "mime_type": "audio/mp3",
                    }
                ],
                "generation_config": {
                    "transcription_config": {
                        "mode": {
                            "type": "verbatim",
                            "timestamp_granularities": ["word"],
                        }
                    }
                },
                "store": False,
            },
            api_key=api_key,
            timeout_s=30.0,
        )
        if resp.status_code != 200:
            return []
        payload = resp.json()
        ann_timings = _extract_word_info_annotations_from_rest(payload)
        if ann_timings:
            return ann_timings
        raw_text = _extract_text_from_rest(payload)
        if not raw_text:
            return []

        class _Stub:
            output_text = raw_text

        return _extract_transcribed_word_timings(_Stub())
    except Exception:  # noqa: BLE001
        return []


def _tighten_and_pace_audio(mp3_path: Path, pace: float = 1.00) -> float:
    """Preserves natural speech breathing at 1.00x; applies gentle atempo only when explicitly requested."""
    safe_pace = round(max(0.85, min(1.25, float(pace or 1.0))), 2)
    if not mp3_path.is_file() or mp3_path.stat().st_size < 1024:
        return 0.0
    # At 1.00x natural pace, keep the exact natural TTS cadence without cutting breathing pauses!
    if abs(safe_pace - 1.0) < 0.02:
        return get_audio_duration_seconds(mp3_path)
    filters = [f"atempo={safe_pace:.2f}"]
    tmp_out = mp3_path.with_suffix(".paced.mp3")
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(mp3_path),
                "-af",
                ",".join(filters),
                "-codec:a",
                "libmp3lame",
                "-qscale:a",
                "2",
                str(tmp_out),
            ],
            check=True,
            timeout=60,
        )
        if tmp_out.is_file() and tmp_out.stat().st_size > 1024:
            shutil.move(str(tmp_out), str(mp3_path))
    except Exception:  # noqa: BLE001
        tmp_out.unlink(missing_ok=True)
    return get_audio_duration_seconds(mp3_path)


def synthesize_gemini_tts(
    text: str,
    out_mp3: Path,
    voice: Optional[str] = None,
    model: Optional[str] = None,
    style: Optional[str] = None,
    api_key: Optional[str] = None,
    extract_timings: bool = True,
    pace: float = 1.00,
) -> list[SpokenWordTiming]:
    """Synthesizes natural PT-BR + English code-switching narration via Gemini 3.8 TTS (fail-fast on 429)."""
    profile = load_voice_profile()
    chosen_model = (model or profile.get("model") or os.getenv("GEMINI_TTS_MODEL") or "gemini-3.8-flash-tts").strip()
    chosen_voice = (voice or profile.get("voice_id") or os.getenv("GEMINI_TTS_VOICE") or "pt-br-advisor-10").strip()
    if style is not None:
        style_note = style.strip()
    elif chosen_voice.startswith("voice_"):
        style_note = ""
    else:
        style_note = (profile.get("style") or os.getenv("GEMINI_TTS_STYLE") or GEMINI_TTS_STYLE_DEFAULT).strip()

    content_part: dict[str, Any] = {"type": "text", "text": text}
    if style_note:
        content_part["annotations"] = [{"type": "speech_metadata", "style": style_note}]

    try:
        resp = _post_gemini_interaction_fast(
            {
                "model": chosen_model,
                "input": [{"type": "user_input", "content": [content_part]}],
                "generation_config": {"speech_config": [{"voice": chosen_voice}]},
                "response_format": {"type": "audio"},
                "store": False,
            },
            api_key=api_key,
            timeout_s=60.0,
        )
    except Exception as exc:  # noqa: BLE001
        info = record_api_error("gemini_tts", exc, model=chosen_model)
        raise RuntimeError(info["summary"]) from exc

    if resp.status_code == 429:
        info = record_api_error("gemini_tts", resp.text, model=chosen_model, http_status=429)
        raise VoiceApiRateLimitError(info["summary"], retry_in=info.get("retry_in"))
    if resp.status_code >= 400:
        info = record_api_error("gemini_tts", resp.text, model=chosen_model, http_status=resp.status_code)
        raise RuntimeError(info["summary"])

    audio_b64, mime = _extract_audio_block_from_rest(resp.json())
    if not audio_b64:
        info = record_api_error("gemini_tts", f"Gemini TTS ({chosen_model}) não retornou áudio.", model=chosen_model)
        raise RuntimeError(info["summary"])

    record_api_ok("gemini_tts", model=chosen_model)
    raw_bytes = base64.b64decode(audio_b64)
    mime = mime.lower()
    out_mp3.parent.mkdir(parents=True, exist_ok=True)

    if "mp3" in mime or "mpeg" in mime:
        out_mp3.write_bytes(raw_bytes)
    else:
        ext = ".wav" if "wav" in mime else ".bin"
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            tmp.write(raw_bytes)
            tmp_path = Path(tmp.name)
        try:
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp_path), "-codec:a", "libmp3lame", "-qscale:a", "2", str(out_mp3)],
                check=True,
                timeout=60,
            )
        finally:
            tmp_path.unlink(missing_ok=True)

    if pace and (abs(float(pace) - 1.0) >= 0.02 or extract_timings):
        _tighten_and_pace_audio(out_mp3, pace=pace)

    if not extract_timings:
        return []

    timings = transcribe_audio_word_timings(out_mp3, api_key=api_key)
    if timings:
        return timings
    duration_s = get_audio_duration_seconds(out_mp3)
    return _estimate_weighted_word_timings(text, duration_s)


async def _synthesize_edge_async(
    text: str,
    out_mp3: Path,
    voice: str,
    rate: str,
) -> list[SpokenWordTiming]:
    communicate = edge_tts.Communicate(
        text=text,
        voice=voice,
        rate=rate,
        boundary="WordBoundary",
    )
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    timings: list[SpokenWordTiming] = []
    with out_mp3.open("wb") as audio_file:
        async for chunk in communicate.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                audio_file.write(chunk["data"])
            elif ctype == "WordBoundary":
                start_s = float(chunk["offset"]) / 10_000_000.0
                dur_s = float(chunk["duration"]) / 10_000_000.0
                timings.append(
                    SpokenWordTiming(
                        word=str(chunk["text"]),
                        start_s=round(start_s, 4),
                        end_s=round(start_s + max(0.05, dur_s), 4),
                    )
                )
    return timings


def synthesize_edge_tts(
    text: str,
    out_mp3: Path,
    voice: Optional[str] = None,
    rate: Optional[str] = None,
) -> list[SpokenWordTiming]:
    chosen_voice = (voice or os.getenv("EDGE_TTS_VOICE") or "pt-BR-ThalitaMultilingualNeural").strip()
    chosen_rate = (rate or os.getenv("EDGE_TTS_RATE") or "+0%").strip()
    return asyncio.run(_synthesize_edge_async(text, out_mp3, chosen_voice, chosen_rate))


def _norm_align_tok(tok: str) -> str:
    s = re.sub(r"[^\w]", "", (tok or "").lower())
    return s


def _align_display_words_directly(
    flat_disp: list[tuple[int, int, str]],
    spoken_timings: list[SpokenWordTiming],
    total_audio_duration_s: float,
) -> list[DisplayWordTiming]:
    """Aligns display tokens directly to real acoustic word timestamps via SequenceMatcher."""
    norm_disp = [_norm_align_tok(t[2]) for t in flat_disp]
    norm_spok = [_norm_align_tok(st.word) for st in spoken_timings]
    matcher = difflib.SequenceMatcher(None, norm_disp, norm_spok, autojunk=False)
    anchors: list[Optional[tuple[float, float]]] = [None] * len(flat_disp)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                st = spoken_timings[j1 + k]
                anchors[i1 + k] = (st.start_s, st.end_s)
        elif tag == "replace" and (j2 - j1) > 0:
            span_start = spoken_timings[j1].start_s
            span_end = spoken_timings[j2 - 1].end_s
            weights = [_word_phonetic_weight(flat_disp[idx][2]) for idx in range(i1, i2)]
            wsum = sum(weights) or 1.0
            cur = span_start
            for offset, w in enumerate(weights):
                w_end = cur + (w / wsum) * max(0.08, span_end - span_start)
                anchors[i1 + offset] = (round(cur, 4), round(max(cur + 0.04, w_end), 4))
                cur = w_end

    # Interpolate any remaining unmatched display tokens smoothly between flanking anchors
    n = len(anchors)
    idx = 0
    while idx < n:
        if anchors[idx] is not None:
            idx += 1
            continue
        run_end = idx
        while run_end < n and anchors[run_end] is None:
            run_end += 1
        prev_t = anchors[idx - 1][1] if idx > 0 and anchors[idx - 1] is not None else 0.0
        next_t = (
            anchors[run_end][0]
            if run_end < n and anchors[run_end] is not None
            else max(prev_t + 0.25 * (run_end - idx), total_audio_duration_s)
        )
        span = max(0.08 * (run_end - idx), next_t - prev_t)
        weights = [_word_phonetic_weight(flat_disp[k][2]) for k in range(idx, run_end)]
        wsum = sum(weights) or 1.0
        cur = prev_t
        for offset, w in enumerate(weights):
            w_end = cur + (w / wsum) * span
            anchors[idx + offset] = (round(cur, 4), round(max(cur + 0.04, w_end), 4))
            cur = w_end
        idx = run_end

    out: list[DisplayWordTiming] = []
    for (scene_idx, _seg_idx, word), bounds in zip(flat_disp, anchors):
        st_s, en_s = bounds if bounds is not None else (0.0, 0.2)
        out.append(DisplayWordTiming(word=word, start_s=round(st_s, 4), end_s=round(max(st_s + 0.04, en_s), 4), scene_index=scene_idx))
    return out


def align_display_to_audio(
    script: ReelsScript,
    spoken_timings: list[SpokenWordTiming],
    total_audio_duration_s: float,
    fps: int = 60,
    tail_pad_s: float = 0.8,
    audio_path: Optional[Path] = None,
) -> dict[str, Any]:
    """
    Dual-Track alignment:
    - Uses exact word-level timestamps from gemini-transcribe-1 / Edge WordBoundary via SequenceMatcher
      whenever available, placing scene cuts right in the natural silence gap between spoken scenes.
    - Falls back to ffmpeg silencedetect pause snapping + phonetic weighting when offline/no timings.
    """
    segments_flat: list[tuple[int, int, list[str], list[str]]] = []
    flat_disp: list[tuple[int, int, str]] = []
    seg_weights: list[float] = []
    for scene in script.scenes:
        for seg_idx, seg in enumerate(scene.spoken_segments):
            disp_toks = _tokenize(seg.display_text)
            spok_toks = _tokenize(seg.spoken_text)
            if disp_toks:
                eff_spok = spok_toks or disp_toks
                segments_flat.append((scene.index, seg_idx, disp_toks, eff_spok))
                seg_weights.append(sum(_word_phonetic_weight(t) for t in eff_spok))
                for tok in disp_toks:
                    flat_disp.append((scene.index, seg_idx, tok))

    has_real_word_timings = bool(spoken_timings) and len(spoken_timings) >= max(3, int(len(flat_disp) * 0.45))
    use_acoustic_snap = False

    display_timings: list[DisplayWordTiming] = []
    segment_timings_by_scene: dict[int, list[dict[str, Any]]] = {}
    scene_boundary_end: dict[int, float] = {}

    if has_real_word_timings and flat_disp:
        display_timings = _align_display_words_directly(flat_disp, spoken_timings, total_audio_duration_s)
        cursor = 0
        for scene_idx, seg_idx, disp_toks, _ in segments_flat:
            seg_slice = display_timings[cursor : cursor + len(disp_toks)]
            cursor += len(disp_toks)
            if not seg_slice:
                continue
            seg_st = seg_slice[0].start_s
            seg_en = seg_slice[-1].end_s
            segment_timings_by_scene.setdefault(scene_idx, []).append(
                {
                    "segment_index": seg_idx,
                    "start_s": round(seg_st, 4),
                    "end_s": round(seg_en, 4),
                    "start_frame": int(round(seg_st * fps)),
                    "end_frame": int(round(seg_en * fps)),
                }
            )
            scene_boundary_end[scene_idx] = seg_en
        # Snap inter-scene boundaries into the natural acoustic silence midpoint between scenes
        scene_ids = [sc.index for sc in script.scenes]
        for pos in range(len(scene_ids) - 1):
            cur_id = scene_ids[pos]
            nxt_id = scene_ids[pos + 1]
            cur_words = [dw for dw in display_timings if dw.scene_index == cur_id]
            nxt_words = [dw for dw in display_timings if dw.scene_index == nxt_id]
            if cur_words and nxt_words and nxt_words[0].start_s > cur_words[-1].end_s:
                scene_boundary_end[cur_id] = round((cur_words[-1].end_s + nxt_words[0].start_s) * 0.5, 4)
    else:
        speech_start_s, speech_end_s, acoustic_pauses = detect_acoustic_pauses(audio_path, total_audio_duration_s)
        use_acoustic_snap = len(acoustic_pauses) >= max(1, len(segments_flat) // 3)

        if not spoken_timings:
            full_text = " ".join(" ".join(s[3]) for s in segments_flat)
            spoken_timings = _estimate_weighted_word_timings(full_text, total_audio_duration_s)

        n_actual = len(spoken_timings)
        total_weight = sum(seg_weights) or 1.0
        speech_span = max(0.5, speech_end_s - speech_start_s)

        seg_windows: list[tuple[float, float, float]] = []
        if use_acoustic_snap and len(segments_flat) > 1:
            cum_w = 0.0
            cur_start = speech_start_s
            used_pause_idx = -1
            for seg_pos in range(len(segments_flat)):
                cum_w += seg_weights[seg_pos]
                if seg_pos == len(segments_flat) - 1:
                    seg_windows.append((cur_start, speech_end_s, total_audio_duration_s))
                    break
                est_t = speech_start_s + (cum_w / total_weight) * speech_span
                best_idx = -1
                best_dist = 1.45
                for p_idx, (ps, pe) in enumerate(acoustic_pauses):
                    if p_idx <= used_pause_idx:
                        continue
                    mid = (ps + pe) * 0.5
                    if mid <= cur_start + 0.35:
                        continue
                    dist = abs(mid - est_t)
                    if dist < best_dist:
                        best_dist = dist
                        best_idx = p_idx
                if best_idx >= 0:
                    ps, pe = acoustic_pauses[best_idx]
                    used_pause_idx = best_idx
                    boundary = round((ps + pe) * 0.5, 4)
                    seg_windows.append((round(cur_start, 4), round(max(cur_start + 0.25, ps + 0.03), 4), boundary))
                    cur_start = pe
                else:
                    est_end = round(max(cur_start + 0.35, est_t), 4)
                    seg_windows.append((round(cur_start, 4), est_end, est_end))
                    cur_start = est_end
        else:
            cursor_w = 0.0
            for seg_pos, (_, _, disp_toks, _) in enumerate(segments_flat):
                start_ratio = cursor_w / total_weight
                cursor_w += seg_weights[seg_pos]
                end_ratio = cursor_w / total_weight
                i_start = min(n_actual - 1, int(round(start_ratio * n_actual)))
                i_end = min(n_actual - 1, max(i_start, int(round(end_ratio * n_actual)) - 1))
                if seg_pos == len(segments_flat) - 1:
                    i_end = n_actual - 1
                s_st = 0.0 if seg_pos == 0 else spoken_timings[i_start].start_s
                s_en = spoken_timings[i_end].end_s
                if s_en <= s_st:
                    s_en = s_st + 0.35 * len(disp_toks)
                seg_windows.append((round(s_st, 4), round(s_en, 4), round(s_en, 4)))

        for (scene_idx, seg_idx, disp_toks, _), (seg_start_s, seg_end_s, boundary_end_s) in zip(segments_flat, seg_windows):
            scene_boundary_end[scene_idx] = boundary_end_s
            segment_timings_by_scene.setdefault(scene_idx, []).append(
                {
                    "segment_index": seg_idx,
                    "start_s": round(seg_start_s, 4),
                    "end_s": round(boundary_end_s, 4),
                    "start_frame": int(round(seg_start_s * fps)),
                    "end_frame": int(round(boundary_end_s * fps)),
                }
            )
            span = max(0.2, seg_end_s - seg_start_s)
            tok_weights = [_word_phonetic_weight(tok) for tok in disp_toks]
            tw_sum = sum(tok_weights) or 1.0
            w_cursor = seg_start_s
            for d_tok, tw in zip(disp_toks, tok_weights):
                w_span = (tw / tw_sum) * span
                w_end = w_cursor + w_span
                display_timings.append(
                    DisplayWordTiming(
                        word=d_tok,
                        start_s=round(w_cursor, 4),
                        end_s=round(w_end, 4),
                        scene_index=scene_idx,
                    )
                )
                w_cursor = w_end

    total_duration_s = round(max(total_audio_duration_s, display_timings[-1].end_s) + tail_pad_s, 3)
    total_frames = int(round(total_duration_s * fps))

    scene_ranges: list[SceneTiming] = []
    prev_end_s = 0.0
    prev_end_frame = 0
    num_scenes = len(script.scenes)

    for idx, scene in enumerate(script.scenes):
        scene_words = [dw for dw in display_timings if dw.scene_index == scene.index]
        start_s = prev_end_s
        if idx == num_scenes - 1:
            end_s = total_duration_s
            end_frame = total_frames
        else:
            raw_end = scene_boundary_end.get(scene.index) or (
                scene_words[-1].end_s if scene_words else (start_s + total_duration_s / num_scenes)
            )
            end_s = round(max(start_s + 0.5, raw_end), 4)
            end_frame = min(total_frames - (num_scenes - 1 - idx), int(round(end_s * fps)))

        start_frame = prev_end_frame
        dur_frames = max(1, end_frame - start_frame)
        min_action = max(0, int(round(dur_frames * 0.35)))
        max_action = max(min_action, int(round(dur_frames * 0.60)))
        late_cutoff = int(round(dur_frames * 0.65))
        action_frame = max(min_action, min(max_action, int(round(dur_frames * 0.45))))
        raw_action = getattr(scene, "action_word", None)
        target_tok = _normalize_match_token(raw_action) if raw_action else ""
        if target_tok and len(scene_words) >= 3:
            eligible_words = scene_words[:-2]
            matched_dw = next(
                (dw for dw in eligible_words if _normalize_match_token(dw.word) == target_tok),
                None,
            )
            if matched_dw is not None:
                raw_matched_frame = int(round((matched_dw.start_s - start_s) * fps))
                if raw_matched_frame > late_cutoff:
                    action_frame = max(min_action, min(max_action, int(round(dur_frames * 0.50))))
                else:
                    action_frame = max(min_action, min(max_action, raw_matched_frame))

        scene_ranges.append(
            SceneTiming(
                scene_index=scene.index,
                start_s=start_s,
                end_s=end_s,
                start_frame=start_frame,
                end_frame=end_frame,
                action_frame=action_frame,
                segments=segment_timings_by_scene.get(scene.index, []),
            )
        )
        prev_end_s = end_s
        prev_end_frame = end_frame

    return {
        "fps": fps,
        "total_duration_s": total_duration_s,
        "total_frames": total_frames,
        "scenes": [asdict(sr) for sr in scene_ranges],
        "display_words": [asdict(dw) for dw in display_timings],
        "spoken_words_count": len(spoken_timings),
        "acoustic_snap": use_acoustic_snap,
    }


def _provider_is_multilingual(provider: str, voice_id: Optional[str]) -> bool:
    if provider == "gemini":
        return True
    if provider == "edge":
        chosen_voice = (voice_id or os.getenv("EDGE_TTS_VOICE") or "pt-BR-ThalitaMultilingualNeural").strip()
        return is_multilingual_edge_voice(chosen_voice)
    return False


def _resolve_effective_sample_params(
    provider: Optional[str],
    voice_id: Optional[str],
    model: Optional[str],
    style: Optional[str],
) -> tuple[str, str, str, str]:
    profile = load_voice_profile()
    resolved_provider = (provider or profile["provider"]).strip().lower()
    if resolved_provider not in ("gemini", "edge"):
        raise ValueError(f"Provedor TTS inválido: '{resolved_provider}'. Use 'gemini' ou 'edge'.")
    default_vid = (
        profile["voice_id"]
        if resolved_provider == profile["provider"]
        else ("pt-br-advisor-10" if resolved_provider == "gemini" else (os.getenv("EDGE_TTS_VOICE") or "pt-BR-ThalitaMultilingualNeural"))
    )
    resolved_voice = (voice_id if voice_id is not None else default_vid).strip() or default_vid
    if resolved_provider == "gemini":
        eff_model = (model or profile.get("model") or os.getenv("GEMINI_TTS_MODEL") or "gemini-3.8-flash-tts").strip()
        if style is not None:
            eff_style = style.strip()
        elif resolved_voice.startswith("voice_"):
            eff_style = ""
        else:
            eff_style = (profile.get("style") or os.getenv("GEMINI_TTS_STYLE") or GEMINI_TTS_STYLE_DEFAULT).strip()
    else:
        eff_model = ""
        eff_style = ""
    return resolved_provider, resolved_voice, eff_model, eff_style


def get_cached_voice_sample_path(
    provider: str,
    voice_id: str,
    sample_text: str,
    model: Optional[str] = None,
    style: Optional[str] = None,
) -> Path:
    resolved_provider, resolved_voice, eff_model, eff_style = _resolve_effective_sample_params(
        provider, voice_id, model, style
    )
    key_raw = json.dumps(
        [resolved_provider, resolved_voice, eff_model, eff_style, sample_text.strip()],
        ensure_ascii=False,
    )
    digest = hashlib.sha256(key_raw.encode("utf-8")).hexdigest()[:12]
    safe_vid = re.sub(r"[^a-zA-Z0-9_-]+", "_", resolved_voice)[:42] or "voice"
    return VOICE_SAMPLES_DIR / f"{resolved_provider}__{safe_vid}__{digest}.mp3"


def has_cached_voice_sample(
    provider: str,
    voice_id: str,
    sample_text: str = DEFAULT_VOICE_SAMPLE_TEXT,
    model: Optional[str] = None,
    style: Optional[str] = None,
) -> bool:
    try:
        path = get_cached_voice_sample_path(provider, voice_id, sample_text, model=model, style=style)
        return path.is_file() and path.stat().st_size > 0
    except Exception:  # noqa: BLE001
        return False


def get_or_create_voice_preview(
    sample_text: str,
    provider: Optional[str] = None,
    voice_id: Optional[str] = None,
    model: Optional[str] = None,
    style: Optional[str] = None,
    force_regenerate: bool = False,
) -> tuple[Path, bool]:
    """Returns a persistent cached exemplar MP3 for (provider, voice_id, style, sample_text)."""
    resolved_provider, resolved_voice, eff_model, eff_style = _resolve_effective_sample_params(
        provider, voice_id, model, style
    )
    cache_path = get_cached_voice_sample_path(
        resolved_provider, resolved_voice, sample_text, model=eff_model, style=eff_style
    )
    if not force_regenerate and cache_path.is_file() and cache_path.stat().st_size > 0:
        return cache_path, True

    VOICE_SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    multilingual = _provider_is_multilingual(resolved_provider, resolved_voice)
    spoken = normalize_spoken_text(sample_text, multilingual_native=multilingual)

    with tempfile.NamedTemporaryFile(dir=str(VOICE_SAMPLES_DIR), suffix=".tmp.mp3", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        if resolved_provider == "gemini":
            synthesize_gemini_tts(
                spoken,
                tmp_path,
                voice=resolved_voice,
                model=eff_model,
                style=eff_style,
                extract_timings=False,
            )
        elif resolved_provider == "edge":
            synthesize_edge_tts(spoken, tmp_path, voice=resolved_voice)
        else:
            raise ValueError(f"Provedor TTS inválido: '{resolved_provider}'. Use 'gemini' ou 'edge'.")
        tmp_path.replace(cache_path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    return cache_path, False


def generate_voice_preview(
    sample_text: str,
    out_mp3: Path,
    provider: Optional[str] = None,
    voice_id: Optional[str] = None,
    model: Optional[str] = None,
    style: Optional[str] = None,
) -> Path:
    """Generates (or reuses cached) audio preview sample and writes to out_mp3."""
    cached, _ = get_or_create_voice_preview(
        sample_text=sample_text,
        provider=provider,
        voice_id=voice_id,
        model=model,
        style=style,
    )
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    if cached.resolve() != out_mp3.resolve():
        shutil.copy2(cached, out_mp3)
    return out_mp3


def _build_reels_audio_cache_key(
    provider: str,
    voice: str,
    model: str,
    style: str,
    rate: str,
    segment_matrix: list[list[Any]],
    pace: float = 1.00,
) -> str:
    payload = {
        "v": 5,
        "provider": provider,
        "voice": voice,
        "model": model,
        "style": style,
        "rate": rate,
        "pace": round(float(pace or 1.00), 2),
        "segments": segment_matrix,
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def generate_reels_audio_and_alignment(
    script: ReelsScript,
    out_dir: Path,
    provider: Optional[str] = None,
    voice_id: Optional[str] = None,
    db: Optional[PipelineDatabase] = None,
    brief_id: Optional[int] = None,
    deliverable_id: Optional[int] = None,
    force_regenerate: bool = False,
) -> tuple[Path, dict[str, Any]]:
    """
    Generates (or safely reuses via SHA-256 spoken-segment fingerprint) master_narration.mp3
    and ALWAYS recomputes Dual-Track 60fps alignment against the current ReelsScript.
    """
    profile = load_voice_profile()
    resolved_provider = (provider or profile["provider"]).strip().lower()
    resolved_voice = (voice_id if voice_id is not None else profile["voice_id"]).strip() or ""
    if resolved_provider == "edge" and not resolved_voice:
        resolved_voice = (os.getenv("EDGE_TTS_VOICE") or "pt-BR-ThalitaMultilingualNeural").strip()
    elif resolved_provider == "gemini" and not resolved_voice:
        resolved_voice = (os.getenv("GEMINI_TTS_VOICE") or "pt-br-advisor-10").strip()

    eff_model = (profile.get("model") or os.getenv("GEMINI_TTS_MODEL") or "gemini-3.8-flash-tts").strip() if resolved_provider == "gemini" else ""
    eff_style = "" if (resolved_provider != "gemini" or resolved_voice.startswith("voice_")) else (profile.get("style") or os.getenv("GEMINI_TTS_STYLE") or GEMINI_TTS_STYLE_DEFAULT).strip()
    eff_rate = (os.getenv("EDGE_TTS_RATE") or "+0%").strip() if resolved_provider == "edge" else ""
    eff_pace = round(max(0.85, min(1.25, float(getattr(script, "voice_pace", None) or os.getenv("REELS_VOICE_PACE") or 1.00))), 2)

    multilingual = _provider_is_multilingual(resolved_provider, resolved_voice)
    spoken_parts: list[str] = []
    segment_matrix: list[list[Any]] = []
    for scene in script.scenes:
        for seg_idx, seg in enumerate(scene.spoken_segments):
            norm = normalize_spoken_text(seg.spoken_text or seg.display_text, multilingual_native=multilingual)
            seg.spoken_text = norm
            segment_matrix.append([scene.index, seg_idx, norm])
            if norm:
                spoken_parts.append(norm)

    full_spoken = " ".join(spoken_parts).strip()
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp3 = out_dir / "master_narration.mp3"

    cache_key = _build_reels_audio_cache_key(
        provider=resolved_provider,
        voice=resolved_voice,
        model=eff_model,
        style=eff_style,
        rate=eff_rate,
        segment_matrix=segment_matrix,
        pace=eff_pace,
    )
    AUDIO_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cached_mp3 = AUDIO_CACHE_DIR / f"{resolved_provider}_{cache_key}.mp3"
    cached_meta = AUDIO_CACHE_DIR / f"{resolved_provider}_{cache_key}.json"

    spoken_timings: list[SpokenWordTiming] | None = None
    duration_s: float | None = None
    audio_cache_hit = False

    if not force_regenerate and cached_mp3.is_file() and cached_meta.is_file() and cached_mp3.stat().st_size > 1024:
        try:
            meta = json.loads(cached_meta.read_text(encoding="utf-8"))
            cached_dur = float(meta.get("duration_s") or 0.0)
            raw_timings = meta.get("spoken_timings") or []
            if cached_dur > 0.2 and isinstance(raw_timings, list) and len(raw_timings) > 0:
                actual_dur = get_audio_duration_seconds(cached_mp3)
                if abs(actual_dur - cached_dur) <= 0.08:
                    shutil.copy2(cached_mp3, out_mp3)
                    spoken_timings = [
                        SpokenWordTiming(
                            word=str(t["word"]),
                            start_s=float(t["start_s"]),
                            end_s=float(t["end_s"]),
                        )
                        for t in raw_timings
                    ]
                    duration_s = actual_dur
                    audio_cache_hit = True
        except Exception:  # noqa: BLE001
            spoken_timings = None
            duration_s = None
            audio_cache_hit = False

    if not audio_cache_hit:
        if resolved_provider == "gemini":
            spoken_timings = synthesize_gemini_tts(
                full_spoken,
                out_mp3,
                voice=resolved_voice or None,
                model=eff_model or None,
                style=eff_style,
                pace=eff_pace,
            )
            if db is not None:
                char_count = len(full_spoken)
                db.log_cost(
                    provider="gemini",
                    operation="gemini_3_8_tts",
                    units=char_count,
                    estimated_usd=round((char_count / 1000.0) * 0.015, 5),
                    brief_id=brief_id,
                    deliverable_id=deliverable_id,
                )
        elif resolved_provider == "edge":
            spoken_timings = synthesize_edge_tts(full_spoken, out_mp3, voice=resolved_voice or None)
            if abs(eff_pace - 1.0) >= 0.02 and out_mp3.is_file():
                old_dur = get_audio_duration_seconds(out_mp3)
                new_dur = _tighten_and_pace_audio(out_mp3, pace=eff_pace)
                if old_dur > 0.2 and new_dur > 0.2 and spoken_timings:
                    ratio = new_dur / old_dur
                    spoken_timings = [
                        SpokenWordTiming(
                            word=t.word,
                            start_s=round(t.start_s * ratio, 4),
                            end_s=round(max(t.start_s * ratio + 0.04, t.end_s * ratio), 4),
                        )
                        for t in spoken_timings
                    ]
        else:
            raise ValueError(f"Provedor TTS inválido: '{resolved_provider}'. Use 'gemini' ou 'edge'.")

        duration_s = get_audio_duration_seconds(out_mp3)
        try:
            if out_mp3.is_file() and out_mp3.stat().st_size > 1024 and spoken_timings:
                shutil.copy2(out_mp3, cached_mp3)
                cached_meta.write_text(
                    json.dumps(
                        {
                            "cache_key": cache_key,
                            "provider": resolved_provider,
                            "voice": resolved_voice,
                            "duration_s": duration_s,
                            "spoken_timings": [asdict(t) for t in spoken_timings],
                        },
                        ensure_ascii=False,
                    ),
                    encoding="utf-8",
                )
        except Exception:  # noqa: BLE001
            pass

    # ALWAYS recompute fresh 60fps alignment with real acoustic pause snapping against master_narration.mp3
    alignment = align_display_to_audio(
        script,
        spoken_timings or [],
        total_audio_duration_s=duration_s or get_audio_duration_seconds(out_mp3),
        fps=60,
        audio_path=out_mp3,
    )
    alignment["audio_cache_hit"] = audio_cache_hit
    alignment["audio_cache_key"] = cache_key
    return out_mp3, alignment
