from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from src.data.bcb_client import BcbRates
import src.data.media_finder as media_finder
from src.data.media_inspector import fetch_remote_image_bytes, is_blocked_media_url
import src.web.api as web_api
from src.web.media_scoping import filter_media_assets_for_brief


def _sample_rates() -> BcbRates:
    return BcbRates(
        selic_meta=13.75,
        cdi_annual=13.65,
        ipca_12m=4.63,
        ipca_month=0.38,
        poupanca_month=0.67,
        poupanca_annual_equiv=8.34,
        real_rate_cdi=8.65,
        reference_dates={
            "selic": "16/12/2026",
            "cdi": "16/12/2026",
            "ipca12m": "11/2026",
            "poupancaMes": "12/2026",
        },
        fetched_at="2026-12-16T12:00:00+00:00",
    )


def test_map_and_geolocation_media_urls_blocked_fail_closed(monkeypatch) -> None:
    blocked_urls = [
        "https://maps.google.com/maps/api/staticmap?center=0,0",
        "https://www.google.com/maps/@-23.5,-46.6,12z",
        "https://lh5.googleusercontent.com/maps/vt?pb=!1m5",
        "https://tile.openstreetmap.org/10/1/2.png",
        "https://api.mapbox.com/styles/v1/mapbox/streets-v11/static/0,0,2/600x400",
        "https://maps.gstatic.com/tactile/omnibox/quantum_pin-1x.png",
    ]
    for url in blocked_urls:
        assert is_blocked_media_url(url) is True, f"Expected blocked URL: {url}"

    assert is_blocked_media_url("https://example.org/photo.jpg", title="United States - Google Maps") is True
    assert is_blocked_media_url("https://upload.wikimedia.org/wikipedia/commons/e/ea/Fed.jpg", title="Federal Reserve") is False

    # Redirect to Google Maps must be blocked before fetching body
    class _RedirectResp:
        status_code = 302
        headers = {"location": "https://maps.google.com/maps/vt?pb=!1m5"}

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    monkeypatch.setattr("src.data.media_inspector._is_safe_public_url", lambda _u: True)
    monkeypatch.setattr("src.data.media_inspector.requests.get", lambda *a, **k: _RedirectResp())
    assert fetch_remote_image_bytes("https://example.org/redirect") is None

    # suggest_media_for_brief must return [] fail-closed when Wikipedia/Commons return nothing
    monkeypatch.setattr(media_finder, "_fetch_wikipedia_thumbnail", lambda *a, **k: None)
    monkeypatch.setattr(media_finder, "_fetch_commons_thumbnail", lambda *a, **k: None)
    assert media_finder.suggest_media_for_brief("Como decisões de juros nos EUA mexem com o mercado") == []

    # _is_relevant_web_candidate rejects map candidates even if topic tokens match
    assert (
        media_finder._is_relevant_web_candidate(
            {
                "url": "https://maps.google.com/maps/staticmap?q=United+States",
                "title": "United States - Google Maps",
                "caption": "United States",
            },
            query="United States",
            topic="EUA juros",
        )
        is False
    )


def test_filter_media_assets_for_brief_enforces_strict_brief_id_isolation_and_blocks_maps() -> None:
    brief = {"id": 11, "topic": "Como decisões de juros nos EUA e tarifas mexem com o mercado global"}
    assets = [
        {"id": 22, "brief_id": 11, "label": "United States - Google Maps", "url": "/media/auto_4c25a44d612e.png"},
        {"id": 21, "brief_id": None, "label": "United States Federal Reserve global", "url": "/media/global_cached.jpg"},
        {"id": 19, "brief_id": 8, "label": "Jensen Huang Nvidia", "url": "/media/jensen.jpg"},
        {"id": 23, "brief_id": 11, "label": "Federal Reserve HQ", "url": "/media/fed_ok.jpg"},
    ]
    scoped = filter_media_assets_for_brief(assets, brief)
    assert [a["id"] for a in scoped] == [23]


def test_post_media_rejects_map_urls_with_400(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    app = web_api.create_app(db_path=tmp_path / "privacy_api.db")
    client = TestClient(app)

    r_bad = client.post(
        "/api/media",
        json={
            "label": "Mapa EUA",
            "url": "https://maps.google.com/maps/api/staticmap?center=0,0",
            "source": "url",
        },
    )
    assert r_bad.status_code == 400


def test_studio_enable_reels_feature_flag_and_backend_standby(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(web_api, "fetch_live_rates", _sample_rates)
    monkeypatch.setattr(web_api, "fetch_focus_expectations", lambda: [])
    monkeypatch.setattr(web_api, "fetch_recent_economic_headlines", lambda limit_per_feed=2: [])

    monkeypatch.delenv("STUDIO_ENABLE_REELS", raising=False)
    app = web_api.create_app(db_path=tmp_path / "flag_test.db")
    client = TestClient(app)

    meta_default = client.get("/api/meta").json()
    assert meta_default["features"] == {"reels_enabled": False}

    # Backend Reels endpoints stay functional in standby even when UI flag is false
    assert client.get("/api/reels/bgm-tracks").status_code == 200
    r_b = client.post("/api/briefs", json={"topic": "Selic hoje e reserva no CDI", "use_deepseek": False})
    bid = r_b.json()["brief"]["id"]
    client.post(f"/api/briefs/{bid}/approve", json={"angle": 1})
    r_reels = client.post("/api/deliverables", json={"brief_id": bid, "format": "reels", "use_deepseek": False})
    assert r_reels.status_code == 200

    monkeypatch.setenv("STUDIO_ENABLE_REELS", "true")
    meta_enabled = client.get("/api/meta").json()
    assert meta_enabled["features"] == {"reels_enabled": True}
