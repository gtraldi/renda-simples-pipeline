from __future__ import annotations

from collections import Counter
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

_BLOCKED_MAP_HOSTS = (
    "maps.google.com",
    "maps.google.com.br",
    "maps.googleapis.com",
    "maps.gstatic.com",
    "maps.app.goo.gl",
    "streetviewpixels-pa.googleapis.com",
    "openstreetmap.org",
    "mapbox.com",
    "virtualearth.net",
    "waze.com",
    "mapquest.com",
    "carto.com",
    "cartocdn.com",
    "arcgis.com",
    "here.com",
)

_BLOCKED_MAP_PATH_PATTERNS = (
    "/maps",
    "staticmap",
    "streetview",
    "maps/vt",
    "maps/api/staticmap",
    "pb=!",
    "geocode",
)

_BLOCKED_MAP_TEXT_PATTERNS = (
    "google maps",
    "openstreetmap",
    "street view",
    "mapbox",
    "bing maps",
    "apple maps",
    "waze",
)


def is_blocked_media_url(url: str, title: str = "", caption: str = "") -> bool:
    """Blocks map/geolocation URLs and map labels under a fail-closed privacy policy."""
    raw_url = (url or "").strip()
    text_blob = f"{title or ''} {caption or ''}".lower()
    if any(pat in text_blob for pat in _BLOCKED_MAP_TEXT_PATTERNS):
        return True
    if not raw_url:
        return False
    lower_url = raw_url.lower()
    if any(pat in lower_url for pat in _BLOCKED_MAP_PATH_PATTERNS):
        return True
    try:
        host = (urlparse(raw_url).hostname or "").strip().lower()
    except Exception:  # noqa: BLE001
        return True
    if not host:
        return False
    if any(host == d or host.endswith(f".{d}") for d in _BLOCKED_MAP_HOSTS):
        return True
    if re.match(r"^(?:maps\.google\.|geo\d+\.ggpht\.com$)", host):
        return True
    return False


LOGO_RE = re.compile(
    r"(?:\blogo\b|_logo\b|[-_]logo\b|\.svg\b|\bsimbolo\b|\bescudo\b|\bemblema\b|\bmarca\b|\blogotipo\b)",
    re.IGNORECASE,
)
SCREENSHOT_RE = re.compile(
    r"(?:\bscreenshot\b|screen[_ -]?shot|\bcaptura\b|\bprint\b|\btweet\b|\btela\b|\bnot[ií]cia\b|\bmat[eé]ria\b|\bmanchete\b|\brecorte\b|\btabela\b|\bquadro\b|\bplanilha\b|\bcomunicado\b|\brelat[oó]rio\b|\bdocumento\b|\bheadline\b|\bclipping\b|\btable\b|\bpost\b|\bthread\b|x\.com|twitter)",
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


def _looks_like_text_screenshot(img: Image.Image) -> bool:
    """Heuristic for text/UI screenshots (flat dominant background + sharp horizontal contrast transitions)."""
    try:
        rgb = img.convert("RGB").resize((160, 160), Image.Resampling.BILINEAR)
        px = list(getattr(rgb, "get_flattened_data", rgb.getdata)())
    except Exception:  # noqa: BLE001
        return False
    if not px:
        return False
    bins = Counter((r // 16, g // 16, b // 16) for r, g, b in px)
    if len(bins) < 6:
        return False
    top2_ratio = sum(count for _, count in bins.most_common(2)) / len(px)
    if top2_ratio < 0.40:
        return False
    lum = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b in px]
    sharp = 0
    for y in range(160):
        row = y * 160
        for x in range(159):
            if abs(lum[row + x] - lum[row + x + 1]) > 70.0:
                sharp += 1
    sharp_ratio = sharp / (160 * 159)
    return sharp_ratio >= 0.022


def infer_media_type_hint(
    label: Optional[str] = None,
    url: Optional[str] = None,
    current_type: Optional[str] = None,
    has_alpha: Optional[bool] = None,
    orientation: Optional[str] = None,
    looks_like_screenshot: bool = False,
) -> str:
    """Infers semantic media_type while respecting deliberate non-generic overrides."""
    combined = f"{label or ''} {url or ''}".strip()
    explicit = (current_type or "").strip().lower()

    if explicit in {"logo", "screenshot", "chart"}:
        return explicit

    if LOGO_RE.search(combined):
        return "logo"
    if SCREENSHOT_RE.search(combined):
        return "screenshot"
    if CHART_RE.search(combined):
        return "chart"
    if explicit == "portrait":
        return "portrait"
    if has_alpha is True:
        return "logo"
    if looks_like_screenshot:
        return "screenshot"
    if PORTRAIT_RE.search(combined):
        return "portrait"
    if orientation == "portrait" and explicit in {"", "photo"}:
        return "portrait"
    return "photo"


def is_evidence_media_item(item: dict[str, Any]) -> bool:
    """Returns True for screenshots, text prints, charts, logos, or contain-framed assets."""
    if not isinstance(item, dict):
        return False
    mtype = str(item.get("media_type") or "").strip().lower()
    if mtype in {"screenshot", "chart", "logo", "headline_crop"}:
        return True
    if item.get("fit_mode") == "contain":
        return True
    inferred = infer_media_type_hint(
        label=item.get("caption") or item.get("label"),
        url=item.get("url"),
        current_type=mtype or None,
        has_alpha=item.get("has_alpha"),
        orientation=item.get("orientation"),
    )
    return inferred in {"screenshot", "chart", "logo"}


def _build_geometry_result(
    width: int,
    height: int,
    has_alpha: bool,
    original_url: Optional[str] = None,
    label: Optional[str] = None,
    current_type: Optional[str] = None,
    looks_like_screenshot: bool = False,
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
        looks_like_screenshot=looks_like_screenshot,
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
    looks_like_screenshot = False
    if raw_bytes:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as im:
                width, height = im.size
                has_alpha = detect_alpha_transparency(im)
                fmt = (im.format or "").upper()
                if fmt in {"PNG", "WEBP"} or (original_url or "").lower().endswith((".png", ".webp")):
                    looks_like_screenshot = _looks_like_text_screenshot(im)
        except Exception:  # noqa: BLE001
            pass
    return _build_geometry_result(
        width=width,
        height=height,
        has_alpha=has_alpha,
        original_url=original_url,
        label=label,
        current_type=current_type,
        looks_like_screenshot=looks_like_screenshot,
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
    looks_like_screenshot = False

    if p.exists() and p.is_file():
        try:
            with Image.open(p) as im:
                width, height = im.size
                has_alpha = detect_alpha_transparency(im)
                fmt = (im.format or "").upper()
                if fmt in {"PNG", "WEBP"} or p.suffix.lower() in {".png", ".webp"}:
                    looks_like_screenshot = _looks_like_text_screenshot(im)
        except Exception:  # noqa: BLE001
            pass

    return _build_geometry_result(
        width=width,
        height=height,
        has_alpha=has_alpha,
        original_url=original_url,
        label=label,
        current_type=current_type,
        looks_like_screenshot=looks_like_screenshot,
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
            if is_blocked_media_url(current) or not _is_safe_public_url(current):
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
    if is_blocked_media_url(url, label or ""):
        return None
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
