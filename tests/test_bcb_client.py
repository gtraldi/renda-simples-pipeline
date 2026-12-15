from __future__ import annotations

import pytest
import requests

from src.data.bcb_client import BcbApiError, BcbRates, fetch_live_rates, get_ir_rate, simulate_allocation


def test_regressive_ir_table() -> None:
    assert get_ir_rate(3) == 0.225
    assert get_ir_rate(6) == 0.225
    assert get_ir_rate(9) == 0.20
    assert get_ir_rate(12) == 0.175
    assert get_ir_rate(24) == 0.175
    assert get_ir_rate(36) == 0.15


def test_simulate_allocation_math() -> None:
    rates = BcbRates(
        selic_meta=14.75,
        cdi_annual=14.65,
        ipca_12m=4.80,
        ipca_month=0.45,
        poupanca_month=0.50,
        poupanca_annual_equiv=6.17,
        real_rate_cdi=9.40,
        reference_dates={"selic": "01/01/2026"},
        fetched_at="2026-01-01T00:00:00Z",
    )
    sim = simulate_allocation(rates, principal=10000.0, monthly=0.0, months=12)
    assert sim["total_invested"] == 10000.0
    assert sim["ir_rate_pct"] == 17.5
    assert sim["cdb"]["net_total"] > sim["poupanca"]["net_total"]
    assert sim["cdb_vs_poupanca_diff"] == round(sim["cdb"]["net_total"] - sim["poupanca"]["net_total"], 2)
    assert len(sim["timeline"]) == 13


def test_bcb_fails_explicitly_without_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    def _boom(*_args, **_kwargs):
        raise requests.ConnectionError("Sem rede")

    monkeypatch.setattr(requests, "get", _boom)
    with pytest.raises(BcbApiError):
        fetch_live_rates(timeout_s=0.2, retries=1)


def test_bcb_live_endpoint_integration() -> None:
    try:
        rates = fetch_live_rates(timeout_s=8.0, retries=2)
    except BcbApiError as exc:
        if any(code in str(exc) for code in ("503", "502", "504", "Timed out")):
            pytest.skip(f"API externa do Banco Central indisponível no momento: {exc}")
        raise
    assert rates.selic_meta > 0
    assert rates.cdi_annual > 0
    assert rates.ipca_12m > -5
    assert rates.poupanca_month > 0
    assert "selic" in rates.reference_dates
