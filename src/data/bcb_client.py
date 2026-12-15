from __future__ import annotations

import time
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Optional

import requests


SGS_BASE = "https://api.bcb.gov.br/dados/serie/bcdata.sgs"
OLINDA_FOCUS_URL = (
    "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/"
    "ExpectativasMercadoAnuais?$filter=Indicador%20eq%20'Selic'%20or%20Indicador%20eq%20'IPCA'"
    "&$top=6&$orderby=Data%20desc&$format=json"
)

SERIES_IDS = {
    "selic": 432,
    "cdi": 4389,
    "ipca12m": 13522,
    "ipcaMes": 433,
    "poupancaMes": 195,
}


class BcbApiError(RuntimeError):
    """Raised when live BCB SGS rates cannot be retrieved. Never falls back to hardcoded rates."""


@dataclass
class BcbRates:
    selic_meta: float
    cdi_annual: float
    ipca_12m: float
    ipca_month: float
    poupanca_month: float
    poupanca_annual_equiv: float
    real_rate_cdi: float
    reference_dates: dict[str, str]
    fetched_at: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _fetch_sgs_latest(series_id: int, timeout_s: float = 8.0, retries: int = 3) -> tuple[float, str]:
    from datetime import timedelta

    url_latest = f"{SGS_BASE}.{series_id}/dados/ultimos/1?formato=json"
    today = datetime.now(timezone.utc).date()
    start_dt = (today - timedelta(days=90)).strftime("%d/%m/%Y")
    end_dt = today.strftime("%d/%m/%Y")
    url_range = f"{SGS_BASE}.{series_id}/dados?formato=json&dataInicial={start_dt}&dataFinal={end_dt}"

    headers = {
        "Accept": "application/json",
        "User-Agent": "RendaSimples-ContentPipeline/1.0",
    }
    last_error: Optional[Exception] = None
    for attempt in range(1, retries + 1):
        try:
            resp = requests.get(url_latest, headers=headers, timeout=timeout_s)
            if resp.status_code == 304 or not resp.text.strip():
                resp = requests.get(url_range, headers=headers, timeout=timeout_s)
            resp.raise_for_status()
            payload = resp.json()
            if not isinstance(payload, list) or not payload:
                raise BcbApiError(f"Série BCB {series_id} retornou payload vazio.")
            latest = payload[-1]
            raw_val = str(latest["valor"]).replace(",", ".")
            return float(raw_val), str(latest["data"])
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            if attempt < retries:
                time.sleep(0.8 * attempt)

    raise BcbApiError(
        f"Falha ao consultar série BCB SGS {series_id} após {retries} tentativas: {last_error}"
    )


def fetch_live_rates(timeout_s: float = 8.0, retries: int = 3) -> BcbRates:
    results: dict[str, tuple[float, str]] = {}
    for key, sid in SERIES_IDS.items():
        results[key] = _fetch_sgs_latest(sid, timeout_s=timeout_s, retries=retries)

    selic_val, selic_date = results["selic"]
    cdi_val, cdi_date = results["cdi"]
    ipca12_val, ipca12_date = results["ipca12m"]
    ipca_mes_val, ipca_mes_date = results["ipcaMes"]
    poup_mes_val, poup_date = results["poupancaMes"]

    poup_annual = round(((1.0 + poup_mes_val / 100.0) ** 12 - 1.0) * 100.0, 2)
    real_cdi = round((((1.0 + cdi_val / 100.0) / (1.0 + ipca12_val / 100.0)) - 1.0) * 100.0, 2)

    return BcbRates(
        selic_meta=round(selic_val, 2),
        cdi_annual=round(cdi_val, 2),
        ipca_12m=round(ipca12_val, 2),
        ipca_month=round(ipca_mes_val, 2),
        poupanca_month=round(poup_mes_val, 4),
        poupanca_annual_equiv=poup_annual,
        real_rate_cdi=real_cdi,
        reference_dates={
            "selic": selic_date,
            "cdi": cdi_date,
            "ipca12m": ipca12_date,
            "ipcaMes": ipca_mes_date,
            "poupancaMes": poup_date,
        },
        fetched_at=datetime.now(timezone.utc).isoformat(),
    )


def fetch_focus_expectations(timeout_s: float = 6.0) -> list[dict[str, Any]]:
    """Best-effort fetch of latest Focus Market Expectations (Selic / IPCA)."""
    try:
        resp = requests.get(
            OLINDA_FOCUS_URL,
            headers={"Accept": "application/json", "User-Agent": "RendaSimples-ContentPipeline/1.0"},
            timeout=timeout_s,
        )
        resp.raise_for_status()
        items = resp.json().get("value", [])
        return [
            {
                "indicador": it.get("Indicador"),
                "data": it.get("Data"),
                "ano_referencia": it.get("DataReferencia"),
                "mediana": it.get("Mediana"),
            }
            for it in items
        ]
    except Exception:  # noqa: BLE001
        return []


def get_ir_rate(months: int) -> float:
    """Brazilian fixed-income regressive income tax table based on holding period."""
    if months <= 0:
        raise ValueError("Prazo em meses deve ser maior que zero.")
    # 6m (~180d) -> 22.5%; 7-11m (181-360d) -> 20%; 12-24m (361-720d) -> 17.5%; >24m -> 15%
    if months <= 6:
        return 0.225
    if months < 12:
        return 0.20
    if months <= 24:
        return 0.175
    return 0.15


def _compound_monthly(
    principal: float,
    monthly: float,
    months: int,
    monthly_rate: float,
) -> tuple[float, float, list[float]]:
    balance = float(principal)
    invested = float(principal)
    series = [round(balance, 2)]
    for _ in range(months):
        balance = balance * (1.0 + monthly_rate) + monthly
        invested += monthly
        series.append(round(balance, 2))
    return balance, invested, series


def simulate_allocation(
    rates: BcbRates,
    principal: float = 10000.0,
    monthly: float = 0.0,
    months: int = 12,
    lci_pct_cdi: float = 90.0,
    cdb_pct_cdi: float = 100.0,
) -> dict[str, Any]:
    if principal < 0 or monthly < 0 or months <= 0:
        raise ValueError("Parâmetros inválidos para simulação financeira.")

    ir_rate = get_ir_rate(months)
    cdi_monthly = (1.0 + (rates.cdi_annual * (cdb_pct_cdi / 100.0)) / 100.0) ** (1.0 / 12.0) - 1.0
    lci_monthly = (1.0 + (rates.cdi_annual * (lci_pct_cdi / 100.0)) / 100.0) ** (1.0 / 12.0) - 1.0
    poup_monthly = rates.poupanca_month / 100.0
    ipca_monthly = (1.0 + rates.ipca_12m / 100.0) ** (1.0 / 12.0) - 1.0

    cdb_gross, invested, cdb_gross_series = _compound_monthly(principal, monthly, months, cdi_monthly)
    cdb_gross_profit = max(0.0, cdb_gross - invested)
    cdb_ir_paid = cdb_gross_profit * ir_rate
    cdb_net = cdb_gross - cdb_ir_paid
    cdb_net_profit = cdb_net - invested

    lci_net, _, lci_series = _compound_monthly(principal, monthly, months, lci_monthly)
    lci_net_profit = lci_net - invested

    poup_net, _, poup_series = _compound_monthly(principal, monthly, months, poup_monthly)
    poup_net_profit = poup_net - invested

    ipca_adjusted_principal, _, _ = _compound_monthly(principal, monthly, months, ipca_monthly)

    # Approximate net series per month applying IR rate to accrued gain at step t
    cdb_net_series = [round(cdb_gross_series[0], 2)]
    inv_running = float(principal)
    for t in range(1, months + 1):
        inv_running += monthly
        step_ir = get_ir_rate(t)
        gross_t = cdb_gross_series[t]
        gain_t = max(0.0, gross_t - inv_running)
        cdb_net_series.append(round(gross_t - gain_t * step_ir, 2))

    timeline = [
        {
            "month": m,
            "cdb_net": cdb_net_series[m],
            "lci_net": lci_series[m],
            "poupanca": poup_series[m],
        }
        for m in range(months + 1)
    ]

    equivalent_cdb_pct_for_lci = round(lci_pct_cdi / (1.0 - ir_rate), 1)

    cdb_net_r = round(cdb_net, 2)
    lci_net_r = round(lci_net, 2)
    poup_net_r = round(poup_net, 2)

    return {
        "inputs": {
            "principal": round(principal, 2),
            "monthly": round(monthly, 2),
            "months": months,
            "cdb_pct_cdi": cdb_pct_cdi,
            "lci_pct_cdi": lci_pct_cdi,
        },
        "total_invested": round(invested, 2),
        "ir_rate_pct": round(ir_rate * 100.0, 1),
        "cdb": {
            "gross_total": round(cdb_gross, 2),
            "gross_profit": round(cdb_gross_profit, 2),
            "ir_paid": round(cdb_ir_paid, 2),
            "net_total": cdb_net_r,
            "net_profit": round(cdb_net_profit, 2),
        },
        "lci": {
            "net_total": lci_net_r,
            "net_profit": round(lci_net_profit, 2),
            "equivalent_cdb_pct_cdi": equivalent_cdb_pct_for_lci,
        },
        "poupanca": {
            "net_total": poup_net_r,
            "net_profit": round(poup_net_profit, 2),
        },
        "inflation_baseline_total": round(ipca_adjusted_principal, 2),
        "cdb_vs_poupanca_diff": round(cdb_net_r - poup_net_r, 2),
        "lci_vs_cdb_diff": round(lci_net_r - cdb_net_r, 2),
        "timeline": timeline,
    }
