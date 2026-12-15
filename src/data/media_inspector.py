from __future__ import annotations

import io
import ipaddress
import re
import socket
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urljoin, urlparse

import requests
from PIL import Image


_USER_AGENT = "RendaSimplesStudio/1.0 (https://rendasimples.com.br; contato@rendasimples.com.br)"
_MAX_REMOTE_IMAGE_BYTES = 10 * 1024 * 1024


LOGO_RE = re.compile(
    r"(?:\blogo\b|_logo\b|[-_]logo\b|\.svg\b|\bsimbolo\b|\bescudo\b|\bemblema\b|\bmarca\b|\blogotipo\b)",
    re.IGNORECASE,
)
SCREENSHOT_RE = re.compile(
    r"(?:\bscreenshot\b|\bcaptura\b|\bprint\b|\btweet\b|\btela\b|\bnoticia\b|\bmateria\b|\bdocumento\b|x\.com|twitter)",
    re.IGNORECASE,
)
CHART_RE = re.compile(
    r"(?:\bchart\b|\bgr[aá]fico\b|\bcota[cç][aã]o\b|\bcandlestick\b|\btradingview\b|\bcurva\b|\branking\b)",
    re.IGNORECASE,
)
PORTRAIT_RE = re.compile(
    r"(?:\bretrato\b|\bportrait\b|\bheadshot\b|\bfoto_de\b|\bceo\b|\bfundador\b|\bbilh?onario\b)",
    re.IGNORECASE,
)


def detect_alpha_transparency(img: Image.Image) -> bool:
    """Returns True only when the image actually contains semi-transparent/transparent pixels."""
    if img.mode == "P" and "transparency" in img.info:
        rgba = img.convert("RGBA")
        alpha_min, _ = rgba.getchannel("A").getextrema()
        return alpha_min < 245
    if img.mode in ("RGBA", "LA", "PA"):
        alpha_min, _ = img.getchannel("A").getextrema()
        return alpha_min < 245
    return False


def infer_media_type_hint(
    label: Optional[str] = None,
    url: Optional[str] = None,
    current_type: Optional[str] = None,
    has_alpha: Optional[bool] = None,
    orientation: Optional[str] = None,
) -> str:
    """Infers semantic media_type while respecting deliberate non-generic overrides."""
    combined = f"{label or ''} {url or ''}".strip()
    explicit = (current_type or "").strip().lower()

    if explicit in {"logo", "screenshot", "chart", "portrait"}:
        return explicit

    if LOGO_RE.search(combined):
        return "logo"
    if has_alpha is True and not SCREENSHOT_RE.search(combined) and not CHART_RE.search(combined):
        return "logo"
    if SCREENSHOT_RE.search(combined):
        return "screenshot"
    if CHART_RE.search(combined):
        return "chart"
    if PORTRAIT_RE.search(combined):
        return "portrait"
    if orientation == "portrait" and explicit in {"", "photo"}:
        return "portrait"
    return "photo"


def _build_geometry_result(
    width: int,
    height: int,
    has_alpha: bool,
    original_url: Optional[str] = None,
    label: Optional[str] = None,
    current_type: Optional[str] = None,
) -> dict[str, Any]:
    aspect_ratio = round(width / height, 3) if width > 0 and height > 0 else 1.0
    if width > 0 and height > 0:
        if aspect_ratio < 0.85:
            orientation = "portrait"
        elif aspect_ratio > 1.18:
            orientation = "wide"
        else:
            orientation = "square"
    else:
        orientation = "square"

    resolved_type = infer_media_type_hint(
        label=label,
        url=original_url,
        current_type=current_type,
        has_alpha=has_alpha,
        orientation=orientation,
    )
    return {
        "width": width or None,
        "height": height or None,
        "aspect_ratio": aspect_ratio if width and height else None,
        "orientation": orientation,
        "has_alpha": has_alpha,
        "media_type": resolved_type,
    }


def inspect_image_bytes(
    raw_bytes: bytes,
    original_url: Optional[str] = None,
    label: Optional[str] = None,
    current_type: Optional[str] = None,
) -> dict[str, Any]:
    """Measures pixel dimensions, aspect ratio, orientation and alpha transparency from image bytes."""
    width = 0
    height = 0
    has_alpha = False
    if raw_bytes:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as im:
                width, height = im.size
                has_alpha = detect_alpha_transparency(im)
        except Exception:  # noqa: BLE001
            pass
    return _build_geometry_result(
        width=width,
        height=height,
        has_alpha=has_alpha,
        original_url=original_url,
        label=label,
        current_type=current_type,
    )


def inspect_media_file(
    path: Path | str,
    original_url: Optional[str] = None,
    label: Optional[str] = None,
    current_type: Optional[str] = None,
) -> dict[str, Any]:
    """Measures pixel dimensions, aspect ratio, orientation and alpha transparency via Pillow."""
    p = Path(path)
    width = 0
    height = 0
    has_alpha = False

    if p.exists() and p.is_file():
        try:
            with Image.open(p) as im:
                width, height = im.size
                has_alpha = detect_alpha_transparency(im)
        except Exception:  # noqa: BLE001
            pass

    return _build_geometry_result(
        width=width,
        height=height,
        has_alpha=has_alpha,
        original_url=original_url,
        label=label,
        current_type=current_type,
    )


def _is_safe_public_url(url: str) -> bool:
    """Blocks non-HTTP(S), localhost, loopback, link-local (metadata), and private IP targets."""
    try:
        parsed = urlparse(url)
    except Exception:  # noqa: BLE001
        return False
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.strip().lower()
    if host == "localhost" or host.endswith(".localhost"):
        return False
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError:
        return False
    if not infos:
        return False
    for info in infos:
        addr = info[4][0]
        try:
            ip = ipaddress.ip_address(addr.split("%")[0])
        except ValueError:
            return False
        target = getattr(ip, "ipv4_mapped", None) or ip
        if not target.is_global:
            return False
    return True


def fetch_remote_image_bytes(
    url: str,
    timeout_s: float = 10.0,
    max_bytes: int = _MAX_REMOTE_IMAGE_BYTES,
) -> Optional[tuple[bytes, str]]:
    """Downloads a remote image safely with SSRF checks, validated redirects, and a byte cap."""
    current = (url or "").strip()
    if not current:
        return None
    try:
        for _ in range(4):
            if not _is_safe_public_url(current):
                return None
            with requests.get(
                current,
                headers={"User-Agent": _USER_AGENT},
                timeout=timeout_s,
                stream=True,
                allow_redirects=False,
            ) as resp:
                if resp.status_code in (301, 302, 303, 307, 308):
                    location = resp.headers.get("location")
                    if not location:
                        return None
                    current = urljoin(current, location)
                    continue
                if resp.status_code != 200:
                    return None
                ctype = resp.headers.get("content-type", "").split(";")[0].strip().lower()
                if ctype.startswith("text/"):
                    return None
                cl_raw = resp.headers.get("content-length")
                if cl_raw and cl_raw.isdigit() and int(cl_raw) > max_bytes:
                    return None
                buf = bytearray()
                for chunk in resp.iter_content(chunk_size=65536):
                    if not chunk:
                        continue
                    buf.extend(chunk)
                    if len(buf) > max_bytes:
                        return None
                return (bytes(buf), ctype) if buf else None
    except Exception:  # noqa: BLE001
        return None
    return None


def inspect_remote_media_url(
    url: str,
    label: Optional[str] = None,
    current_type: Optional[str] = None,
    timeout_s: float = 5.0,
) -> Optional[dict[str, Any]]:
    """Safely fetches a remote image and extracts geometry without raising on network/rate-limit errors."""
    fetched = fetch_remote_image_bytes(url, timeout_s=timeout_s)
    if fetched is None:
        return None
    raw_bytes, _ = fetched
    meta = inspect_image_bytes(
        raw_bytes,
        original_url=url,
        label=label,
        current_type=current_type,
    )
    if not meta.get("width") or not meta.get("height"):
        return None
    return meta
