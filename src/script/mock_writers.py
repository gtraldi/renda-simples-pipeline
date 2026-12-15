from __future__ import annotations

import re
from typing import Any, Optional

from src.script.schemas import (
    CarouselDeck,
    CarouselSlide,
    ChartBarItem,
    RadarPost,
    ReceiptRow,
    ReelsScene,
    ReelsScript,
    SpokenSegment,
    StepItem,
)
from src.script.topic_context import TOPIC_CATEGORY_LABELS, classify_topic


def _selected_angle_dict(brief: dict[str, Any]) -> dict[str, Any]:
    angle_idx = brief.get("selected_angle") or 1
    angles = brief["proposal"].get("angles", [])
    for ang in angles:
        if ang.get("index") == angle_idx:
            return ang
    return angles[0] if angles else {}


def _brl(val: float) -> str:
    return f"R$ {val:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _pct(val: float) -> str:
    return f"{val:.2f}%".replace(".", ",")


def _pct_trim(val: float) -> str:
    return f"{val:g}%".replace(".", ",")


def _brl_int(val: float) -> str:
    return f"R$ {val:,.0f}".replace(",", ".")


def _mock_carousel(
    brief: dict[str, Any],
    visual_style: Optional[str] = None,
    caption_style: Optional[str] = None,
) -> CarouselDeck:
    category = classify_topic(brief["topic"])
    if category != "renda_fixa_sim":
        return _mock_general_carousel(brief, category, visual_style=visual_style, caption_style=caption_style)

    rates = brief["bcb_snapshot"]
    sim = brief["math_snapshot"]
    inp = sim["inputs"]
    cdb = sim["cdb"]
    lci = sim["lci"]
    poup = sim["poupanca"]
    diff = sim["cdb_vs_poupanca_diff"]
    infl_base = sim["inflation_baseline_total"]
    refs = rates.get("reference_dates", {})
    selic_ref = refs.get("selic", "atual")
    cdi_ref = refs.get("cdi", "atual")
    ipca_ref = refs.get("ipca12m", "atual")
    poup_ref = refs.get("poupancaMes", "atual")

    selic_s = _pct(rates["selic_meta"])
    cdi_s = _pct(rates["cdi_annual"])
    ipca_s = _pct(rates["ipca_12m"])
    poup_s = _pct(rates["poupanca_annual_equiv"])
    real_s = _pct(rates["real_rate_cdi"])
    ir_s = _pct_trim(sim["ir_rate_pct"])

    slides = [
        CarouselSlide(
            index=1,
            archetype="cover_hook",
            kicker=f"SELIC MANTIDA EM {selic_s} • IMPACTO NO DIA A DIA",
            headline=f"A Selic seguiu em {selic_s} ao ano. O que muda na sua vida?",
            body_text="A decisão do Banco Central afeta o custo das compras parceladas, dos financiamentos, do supermercado e do dinheiro guardado.",
            highlight_metric=f"{selic_s} a.a.",
            highlight_label="Taxa básica oficial mantida pelo Banco Central",
            prop_id=None,
            steps=[
                StepItem(number="01", title="CRÉDITO", detail="Parcelar e financiar segue mais caro."),
                StepItem(number="02", title="PREÇOS", detail=f"Ajuda a segurar a inflação ({ipca_s})."),
                StepItem(number="03", title="RESERVA", detail=f"Dinheiro guardado rende {cdi_s} no CDI."),
            ],
            swipe_hook="Entenda o impacto real",
            source_note=f"Fonte: Banco Central do Brasil (SGS 432 Selic Meta ref. {selic_ref}; SGS 4389 CDI ref. {cdi_ref}; SGS 13522 IPCA ref. {ipca_ref}).",
        ),
        CarouselSlide(
            index=2,
            archetype="context_alert",
            kicker="01 • ECONOMIA NO DIA A DIA",
            headline="Por que o Banco Central mantém a Selic nesse patamar?",
            body_text=f"Com a inflação acumulada em {ipca_s} em 12 meses (IPCA), o juro alto serve para conter o ritmo de aumento dos preços.",
            highlight_metric=ipca_s,
            highlight_label="Inflação oficial acumulada em 12 meses (IPCA)",
            prop_id=None,
            steps=[
                StepItem(number="01", title="CRÉDITO E PARCELAMENTOS MAIS CAROS", detail="Quando empréstimos e financiamentos ficam mais caros, as pessoas e empresas compram menos a prazo."),
                StepItem(number="02", title="MENOS PRESSÃO NOS PREÇOS DO MERCADO", detail="Com o consumo mais moderado, fica mais difícil para o comércio repassar aumentos constantes nos preços."),
                StepItem(number="03", title="RETORNO MAIOR PARA QUEM GUARDA", detail=f"Quem consegue poupar recebe juros próximos de {cdi_s} ao ano (CDI) em aplicações seguras de renda fixa."),
            ],
            info_note="A Selic alta encarece o crédito para quem precisa financiar, mas protege o poder de compra do salário e remunera melhor quem poupa.",
            swipe_hook="Reflexo nas contas da casa",
            source_note=f"Fonte: Banco Central do Brasil / Copom (SGS 432 ref. {selic_ref}) e IBGE (SGS 13522 IPCA 12m ref. {ipca_ref}).",
        ),
        CarouselSlide(
            index=3,
            archetype="step_by_step",
            kicker="02 • NO ORÇAMENTO DA CASA",
            headline="3 efeitos diretos da Selic alta nas contas do mês",
            body_text="Antes mesmo de investir, a manutenção dos juros muda decisões simples do orçamento familiar:",
            prop_id=None,
            steps=[
                StepItem(number="01", title="CARTÃO DE CRÉDITO E PARCELAMENTOS", detail="Juros de atraso na fatura, cheque especial e crediário seguem muito altos e pesam rápido no orçamento."),
                StepItem(number="02", title="FINANCIAMENTO DE CARRO E IMÓVEL", detail="As parcelas de financiamentos longos continuam elevadas; vale sempre conferir o Custo Efetivo Total (CET) do contrato."),
                StepItem(number="03", title="COMPRAS À VISTA COM DESCONTO", detail="Juntar o valor antes de comprar evita pagar os juros embutidos nas parcelas e ainda faz o dinheiro render no período."),
            ],
            info_note="Se uma compra parcelada oferecer entre 5% e 10% de desconto no pagamento à vista, usar sua reserva costuma gerar mais economia do que parcelar.",
            swipe_hook="Dinheiro parado na conta",
            source_note=f"Fonte: Banco Central do Brasil (SGS 432 Selic {selic_s} ref. {selic_ref}; SGS 4389 CDI {cdi_s} ref. {cdi_ref}).",
        ),
        CarouselSlide(
            index=4,
            archetype="myth_vs_truth",
            kicker="03 • PODER DE COMPRA",
            headline="O que acontece quando o dinheiro fica parado na conta",
            body_text="Com preços subindo e juros altos, deixar o dinheiro parado na conta corrente reduz o que ele compra.",
            prop_id=None,
            myth_text="Dinheiro parado na conta corrente não perde valor porque o número do saldo continua igual.",
            truth_text=f"Com a inflação (IPCA) em {ipca_s} em 12 meses, hoje você precisa de {_brl(infl_base)} só para comprar o mesmo que {_brl(inp['principal'])} compravam há um ano.",
            info_note="Até o dinheiro separado para pagar as contas do mês pode ficar em um CDB com resgate diário (D+0), rendendo nos dias úteis até a data do pagamento.",
            swipe_hook="Compare onde rende mais",
            source_note=f"Fonte: IBGE / BCB SGS 13522 (IPCA 12m {ipca_s} ref. {ipca_ref}) e SGS 195 (Poupança {poup_s} a.a. equiv.).",
        ),
        CarouselSlide(
            index=5,
            archetype="data_comparison",
            kicker=f"04 • SIMULAÇÃO EM {inp['months']} MESES",
            headline=f"Para quem guarda: quanto rendem {_brl_int(inp['principal'])} em {inp['months']} meses",
            body_text="Valores líquidos reais calculados com as taxas oficiais de hoje, já descontando o Imposto de Renda:",
            prop_id=None,
            chart_items=[
                ChartBarItem(
                    label="LCI 90% do CDI (isenta de IR — tem carência)",
                    value=lci["net_total"],
                    display_value=_brl(lci["net_total"]),
                    accent=True,
                ),
                ChartBarItem(
                    label=f"CDB 100% do CDI (resgate diário, já sem IR de {ir_s})",
                    value=cdb["net_total"],
                    display_value=_brl(cdb["net_total"]),
                    accent=True,
                ),
                ChartBarItem(
                    label=f"Poupança Tradicional ({poup_s} ao ano)",
                    value=poup["net_total"],
                    display_value=_brl(poup["net_total"]),
                    accent=False,
                ),
            ],
            info_note=f"Para empatar com a inflação ({ipca_s}), {_brl_int(inp['principal'])} precisariam virar {_brl(infl_base)}. O CDB supera a inflação com folga e entrega {_brl(diff)} líquidos a mais que a Poupança.",
            swipe_hook="Como funciona o imposto",
            source_note=f"Fonte: BCB SGS 4389 (CDI {cdi_s} ref. {cdi_ref}), SGS 195 (Poupança ref. {poup_ref}), SGS 13522 e Lei 11.033/2004.",
        ),
        CarouselSlide(
            index=6,
            archetype="receipt_breakdown",
            kicker="05 • COMO FUNCIONA O IMPOSTO",
            headline="Por que o Imposto de Renda do CDB não precisa assustar",
            body_text="O desconto é feito automaticamente pelo banco e cobra apenas uma parte do lucro, nunca do valor guardado:",
            prop_id=None,
            receipt_rows=[
                ReceiptRow(label="Valor que você guardou", value=_brl(inp["principal"])),
                ReceiptRow(label=f"Lucro bruto em {inp['months']} meses ({cdi_s} ao ano)", value=f"+{_brl(cdb['gross_profit'])}"),
                ReceiptRow(label=f"Imposto de Renda só sobre o lucro ({ir_s})", value=f"-{_brl(cdb['ir_paid'])}", is_deduction=True),
                ReceiptRow(label="Valor líquido livre na sua conta", value=_brl(cdb["net_total"]), is_total=True),
            ],
            info_note="Pela tabela regressiva, quanto mais tempo o dinheiro fica investido, menor o imposto sobre o lucro: 22,5% (até 6 meses), 20% (até 1 ano), 17,5% (1 a 2 anos) e 15% (acima de 2 anos).",
            swipe_hook="Como organizar na prática",
            source_note=f"Fonte: Receita Federal (Lei nº 11.033/2004 — alíquota de {ir_s} para o prazo) e BCB SGS 4389 (ref. {cdi_ref}).",
        ),
        CarouselSlide(
            index=7,
            archetype="step_by_step",
            kicker="06 • PASSO A PASSO SIMPLES",
            headline="Como organizar seu dinheiro hoje em 3 passos",
            body_text="Unindo o cuidado com as contas da casa e a proteção da reserva, esta é a sequência mais segura:",
            prop_id=None,
            steps=[
                StepItem(number="01", title="QUITAR DÍVIDAS CARAS PRIMEIRO", detail="Nenhuma aplicação segura rende mais do que os juros cobrados no cartão de crédito ou no cheque especial."),
                StepItem(number="02", title="RESERVA NO CDB 100% DO CDI COM RESGATE DIÁRIO", detail="Permite sacar no mesmo dia em qualquer imprevisto e tem garantia do FGC até R$ 250 mil por CPF e banco, igual à Poupança."),
                StepItem(number="03", title="LCI OU LCA PARA O QUE NÃO VAI USAR LOGO", detail="Não têm desconto de Imposto de Renda, mas exigem um prazo mínimo sem resgate; funcionam bem para planos de médio prazo."),
            ],
            info_note="O dinheiro para emergências precisa estar sempre disponível para saque imediato (liquidez D+0). Só use aplicações com prazo fechado depois de montar sua reserva.",
            swipe_hook="Resumo final",
            source_note="Fonte: Regulamento do FGC (Resolução CMN nº 4.966/2021), Lei nº 11.033/2004 e BCB SGS 4389.",
        ),
        CarouselSlide(
            index=8,
            archetype="closing_cta",
            kicker="RENDA SIMPLES • EDUCAÇÃO FINANCEIRA",
            headline="Juro alto pede cuidado ao parcelar e atenção onde você guarda",
            body_text="Salve este guia para consultar antes de financiar uma compra ou escolher onde guardar sua reserva.",
            highlight_metric=f"+{real_s} a.a.",
            highlight_label="Ganho real bruto do CDI acima da inflação hoje",
            prop_id=None,
            info_note=f"Com a Selic em {selic_s} ao ano, evitar parcelamentos com juros, negociar descontos à vista e tirar a reserva da Poupança para um CDB diário fazem diferença real no fim do ano.",
            source_note=f"Fontes: BCB SGS 432 ({selic_ref}), 4389 ({cdi_ref}), 13522 ({ipca_ref}), 195 ({poup_ref}), FGC e Lei 11.033/2004.",
        ),
    ]

    caption = (
        f"A Selic continuou em {selic_s} ao ano — e essa decisão do Banco Central mexe diretamente com o orçamento da casa, das compras parceladas ao dinheiro guardado.\n\n"
        "No dia a dia, o juro alto encarece empréstimos, financiamentos de carro ou imóvel e o rotativo do cartão de crédito. "
        f"Ao mesmo tempo, ajuda a conter o ritmo dos preços no supermercado e nos serviços (inflação IPCA de {ipca_s} em 12 meses).\n\n"
        f"Já para quem consegue guardar, deixar {_brl(inp['principal'])} parados na conta corrente ou na Poupança ({poup_s} ao ano) reduz o ganho real. "
        f"Veja quanto o mesmo valor rende em {inp['months']} meses com as taxas oficiais de hoje:\n"
        f"• LCI 90% do CDI (isenta de IR, com carência): {_brl(lci['net_total'])} (+{_brl(lci['net_profit'])})\n"
        f"• CDB 100% do CDI (resgate diário, já líquido de IR de {ir_s}): {_brl(cdb['net_total'])} (+{_brl(cdb['net_profit'])})\n"
        f"• Poupança Tradicional: {_brl(poup['net_total'])} (+{_brl(poup['net_profit'])})\n\n"
        f"Mesmo após o desconto do Imposto de Renda sobre o lucro, o CDB simples entrega {_brl(diff)} líquidos a mais que a Poupança no ano, "
        "mantendo resgate imediato e a garantia do FGC até R$ 250 mil por CPF e instituição (teto global de R$ 1 milhão a cada 4 anos).\n\n"
        "Salve este guia para consultar antes de parcelar uma compra ou escolher onde deixar sua reserva.\n\n"
        "Fontes Oficiais dos Dados:\n"
        f"• Taxa Selic Meta ({selic_s} a.a.): Banco Central do Brasil — SGS Série 432 (ref. {selic_ref})\n"
        f"• CDI Anualizado ({cdi_s} a.a.): Banco Central do Brasil — SGS Série 4389 (ref. {cdi_ref})\n"
        f"• Poupança ({poup_s} a.a. equiv.): Banco Central do Brasil — SGS Série 195 (ref. {poup_ref})\n"
        f"• Inflação IPCA 12 meses ({ipca_s}): IBGE / Banco Central — SGS Série 13522 (ref. {ipca_ref})\n"
        "• Tabela Regressiva de IR e isenção de LCI/LCA: Receita Federal — Lei nº 11.033/2004\n"
        "• Garantia ordinária do FGC: Regulamento do FGC / Resolução CMN nº 4.966/2021"
    )
    return CarouselDeck(
        topic=brief["topic"],
        visual_style=visual_style if visual_style and visual_style != "auto" else "editorial_fullbleed",
        caption_style=caption_style if caption_style and caption_style != "auto" else "analitico_mercado",
        footer_tag="DADOS OFICIAIS BCB • EDUCAÇÃO",
        slides=slides,
        instagram_caption=caption,
    )


def _mock_radar(
    brief: dict[str, Any],
    visual_style: Optional[str] = None,
    caption_style: Optional[str] = None,
) -> RadarPost:
    category = classify_topic(brief["topic"])
    if category != "renda_fixa_sim":
        return _mock_general_radar(
            brief,
            category,
            visual_style=visual_style,
            caption_style=caption_style,
        )

    rates = brief["bcb_snapshot"]
    sim = brief["math_snapshot"]
    resolved_visual = visual_style if visual_style and visual_style != "auto" else "editorial_fullbleed"
    resolved_caption = caption_style if caption_style and caption_style != "auto" else "patrimonial_dados"
    headline = (
        f"Selic em =={_pct(rates['selic_meta'])}== mantém juro real positivo na renda fixa"
        if resolved_visual in ("editorial_grifado", "editorial_split_dark", "social_thread", "radar_carbon")
        else f"Selic em {_pct(rates['selic_meta'])} mantém juro real positivo na renda fixa"
    )
    return RadarPost(
        visual_style=resolved_visual,
        caption_style=resolved_caption,
        media_layout="auto",
        footer_tag="DADOS OFICIAIS BCB • RADAR",
        kicker="RADAR ECONÔMICO • BANCO CENTRAL",
        headline=headline,
        hero_number=f"+{_pct(rates['real_rate_cdi'])}",
        hero_label="Juro real do CDI acima do IPCA 12m",
        summary_lines=[
            f"Com **CDI em {_pct(rates['cdi_annual'])} a.a.** e IPCA em {_pct(rates['ipca_12m'])}, CDB 100% CDI supera a Poupança.",
            f"Em {sim['inputs']['months']} meses, a diferença líquida chega a **{_brl(sim['cdb_vs_poupanca_diff'])}** para {_brl(sim['inputs']['principal'])}.",
        ],
        comparison_items=[
            ChartBarItem(label="CDI Anualizado", value=rates["cdi_annual"], display_value=_pct(rates["cdi_annual"]), accent=True),
            ChartBarItem(label="Poupança (equiv. ano)", value=rates["poupanca_annual_equiv"], display_value=_pct(rates["poupanca_annual_equiv"]), accent=False),
            ChartBarItem(label="IPCA 12 meses", value=rates["ipca_12m"], display_value=_pct(rates["ipca_12m"]), accent=False),
        ],
        source_label=f"Fonte: Banco Central (SGS {rates['reference_dates']['selic']})",
        prop_id=None,
        instagram_caption=(
            f"📌 Radar Econômico: Taxa Selic oficial em {_pct(rates['selic_meta'])} a.a. e CDI em {_pct(rates['cdi_annual'])} a.a.\n\n"
            f"Na prática, o ganho real bruto do CDI descontada a inflação ({_pct(rates['ipca_12m'])}) está em +{_pct(rates['real_rate_cdi'])} ao ano."
        ),
    )


def _mock_reels(
    brief: dict[str, Any],
    visual_style: Optional[str] = None,
    direction_mode: Optional[str] = None,
) -> ReelsScript:
    resolved_style = visual_style if visual_style and visual_style != "auto" else "editorial_grifado"
    resolved_dir = direction_mode if direction_mode and direction_mode != "auto" else "explainer_editorial"
    resolved_caption_mode = "highlighted_strip" if resolved_dir == "radar_news" else "progressive_clean"

    category = classify_topic(brief["topic"])
    if category != "renda_fixa_sim":
        return _mock_general_reels(
            brief,
            category,
            visual_style=resolved_style,
            direction_mode=resolved_dir,
            caption_mode=resolved_caption_mode,
        )

    rates = brief["bcb_snapshot"]
    sim = brief["math_snapshot"]
    inp = sim["inputs"]
    cdb = sim["cdb"]
    poup = sim["poupanca"]
    diff = sim["cdb_vs_poupanca_diff"]

    scenes = [
        ReelsScene(
            index=1,
            tag="GANCHO",
            headline=f"{_brl(inp['principal'])} na ==Poupança== hoje?",
            highlight_value=_brl(inp["principal"]),
            sub_label=f"Em {inp['months']} meses com a Selic em {_pct(rates['selic_meta'])}",
            visual_component="KineticBeat",
            prop_id=None,
            transition="contrast_flip",
            sfx="pop",
            visual_data={
                "theme": "lime" if resolved_dir == "kinetic_punch" else "dark",
                "lines": [
                    f"{_brl(inp['principal'])} PARADOS",
                    "NA POUPANÇA",
                    f"DEIXAM {_brl(diff)} NA MESA.",
                ],
                "footnote": f"Simulação em {inp['months']} meses • Dados BCB",
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=f"Se você deixar {_brl(inp['principal'])} na Poupança hoje,",
                    spoken_text=f"Se você deixar {_brl(inp['principal'])} na Poupança hoje,",
                ),
                SpokenSegment(
                    display_text="olhe o quanto de dinheiro fica na mesa.",
                    spoken_text="olhe o quanto de dinheiro fica na mesa.",
                ),
            ],
        ),
        ReelsScene(
            index=2,
            tag="A CURVA",
            headline="A diferença cresce mês a mês",
            highlight_value=_pct(rates["cdi_annual"]),
            sub_label="Evolução do saldo líquido vs. Poupança",
            visual_component="ProgressiveLineChart",
            prop_id=None,
            transition="camera_pan",
            sfx="whoosh",
            visual_data={
                "title": f"EVOLUÇÃO EM {inp['months']} MESES",
                "unit": "R$",
                "points": [
                    {"label": "M0", "value": round(inp["principal"], 2)},
                    {"label": f"M{max(1, inp['months'] // 3)}", "value": round(inp["principal"] + cdb["net_profit"] * 0.31, 2)},
                    {"label": f"M{max(2, (inp['months'] * 2) // 3)}", "value": round(inp["principal"] + cdb["net_profit"] * 0.64, 2)},
                    {"label": f"M{inp['months']}", "value": round(cdb["net_total"], 2)},
                ],
                "secondary_points": [
                    {"label": "M0", "value": round(inp["principal"], 2)},
                    {"label": f"M{max(1, inp['months'] // 3)}", "value": round(inp["principal"] + poup["net_profit"] * 0.32, 2)},
                    {"label": f"M{max(2, (inp['months'] * 2) // 3)}", "value": round(inp["principal"] + poup["net_profit"] * 0.65, 2)},
                    {"label": f"M{inp['months']}", "value": round(poup["net_total"], 2)},
                ],
                "threshold": {"value": round(poup["net_total"], 2), "label": f"Poupança {_brl(poup['net_total'])}"},
                "end_label": _brl(cdb["net_total"]),
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=f"Com a Selic em {_pct(rates['selic_meta'])} e o IPCA em {_pct(rates['ipca_12m'])},",
                    spoken_text=f"Com a Selic em {_pct(rates['selic_meta'])} e o IPCA em {_pct(rates['ipca_12m'])},",
                ),
                SpokenSegment(
                    display_text="o juro composto abre distância todos os meses.",
                    spoken_text="o juro composto abre distância todos os meses.",
                ),
            ],
        ),
        ReelsScene(
            index=3,
            tag="ESCADA DE RISCO",
            headline="Onde fica cada opção de liquidez",
            highlight_value="Mesma segurança",
            sub_label="Comparação objetiva de risco e retorno",
            visual_component="SpotlightLadder",
            prop_id=None,
            transition="camera_pan",
            sfx="tick",
            visual_data={
                "title": "ESCADA DE LIQUIDEZ DIÁRIA",
                "axis_left": "RISCO ↑",
                "axis_right": "RETORNO ↑",
                "items": [
                    {"title": "Poupança Tradicional", "detail": "Aniversário mensal, perde para o CDI", "badge": _pct(rates["poupanca_annual_equiv"])},
                    {"title": "CDB 100% CDI D+0", "detail": "Rendimento diário + cobertura FGC", "badge": _pct(rates["cdi_annual"])},
                    {"title": "Tesouro Selic", "detail": "Risco soberano + liquidez diária", "badge": _pct(rates["selic_meta"])},
                ],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=f"No CDB a 100% do CDI, mesmo pagando {_pct_trim(sim['ir_rate_pct'])} de IR sobre o lucro,",
                    spoken_text=f"No CDB a 100% do CDI, mesmo pagando {_pct_trim(sim['ir_rate_pct'])} de IR sobre o lucro,",
                ),
                SpokenSegment(
                    display_text=f"seu saldo líquido chega a {_brl(cdb['net_total'])}.",
                    spoken_text=f"seu saldo líquido chega a {_brl(cdb['net_total'])}.",
                ),
            ],
        ),
        ReelsScene(
            index=4,
            tag="NO BOLSO",
            headline="O ganho líquido acumulado no período",
            highlight_value=f"+{_brl(diff)}",
            sub_label="Vantagem líquida no CDB",
            visual_component="TimelineCounter",
            prop_id=None,
            transition="dissolve",
            sfx="tick",
            visual_data={
                "title": "SALDO LÍQUIDO NO CDB 100% CDI",
                "start_value": round(inp["principal"], 2),
                "end_value": round(cdb["net_total"], 2),
                "prefix": "R$ ",
                "suffix": "",
                "milestones": [
                    {"label": "Início", "value": _brl(inp["principal"])},
                    {"label": "Lucro bruto", "value": f"+{_brl(cdb['gross_profit'])}"},
                    {"label": "IR retido", "value": f"-{_brl(cdb['ir_paid'])}"},
                    {"label": "Líquido", "value": _brl(cdb["net_total"])},
                ],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=f"São {_brl(diff)} a mais em {inp['months']} meses",
                    spoken_text=f"São {_brl(diff)} a mais em {inp['months']} meses",
                ),
                SpokenSegment(
                    display_text="mantendo liquidez diária D+0 e cobertura do FGC.",
                    spoken_text="mantendo liquidez diária D+0 e cobertura do FGC.",
                ),
            ],
        ),
        ReelsScene(
            index=5,
            tag="MECANISMO",
            headline="Por que a Poupança ==trava== com juros altos",
            highlight_value=f"+{_brl(diff)}",
            sub_label="Engrenagem oficial da caderneta vs. CDB",
            visual_component="MechanismFlow",
            prop_id=None,
            transition="camera_pan",
            camera_move="pan_right",
            surface_theme="paper",
            sfx="whoosh",
            visual_data={
                "title": "COMO A REGRA AFETA SEU RETORNO",
                "nodes": [
                    {"title": "01. Selic acima de 8,5%", "detail": "Ativa o teto fixo da Poupança", "badge": "Regra"},
                    {"title": "02. Poupança estaciona", "detail": "Paga 0,5% ao mês + TR sem acompanhar o CDI", "badge": _brl(poup["net_total"])},
                    {"title": "03. CDB acompanha a Selic", "detail": "Rendimento diário entrega ganho líquido maior", "badge": _brl(cdb["net_total"])},
                ],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text="Sempre que a Selic supera oito e meio por cento, a Poupança trava no teto legal,",
                    spoken_text="Sempre que a Selic supera oito e meio por cento, a Poupança trava no teto legal,",
                ),
                SpokenSegment(
                    display_text="enquanto o CDB acompanha a taxa básica todos os dias úteis.",
                    spoken_text="enquanto o CDB acompanha a taxa básica todos os dias úteis.",
                ),
            ],
        ),
        ReelsScene(
            index=6,
            tag="FECHAMENTO",
            headline="Método vence ==inércia== na renda fixa",
            highlight_value=f"+{_brl(diff)}",
            sub_label="Salve para consultar antes de investir",
            visual_component="HeroThesisBoard",
            prop_id=None,
            transition="dissolve",
            camera_move="pull_out",
            surface_theme="dark",
            sfx="pop",
            visual_data={
                "badge": "RENDA SIMPLES • DADOS BCB",
                "metric": f"+{_brl(diff)}",
                "caption": "Compare sempre o rendimento líquido com a mesma segurança.",
            },
            visual_beats=[
                {"text": "Mesma garantia do FGC com liquidez diária D+0.", "trigger_word": "calma", "accent_value": "D+0"},
                {"text": "Salve este vídeo para revisar sua reserva de emergência.", "trigger_word": "Salve"},
            ],
            spoken_segments=[
                SpokenSegment(
                    display_text="Salve este vídeo e siga o Renda Simples para decidir com calma e dados reais.",
                    spoken_text="Salve este vídeo e siga o Renda Simples para decidir com calma e dados reais.",
                ),
            ],
        ),
    ]

    return ReelsScript(
        topic=brief["topic"],
        direction_mode=resolved_dir,
        visual_style=resolved_style,
        caption_mode=resolved_caption_mode,
        scenes=scenes,
        instagram_caption=(
            f"📌 Comparativo real de {_brl(inp['principal'])} em {inp['months']} meses com a Selic em {_pct(rates['selic_meta'])} a.a.\n\n"
            f"• CDB 100% CDI Líquido: {_brl(cdb['net_total'])}\n"
            f"• Poupança: {_brl(poup['net_total'])}\n"
            f"• Diferença: +{_brl(diff)}"
        ),
    )


_TRAILING_CONNECTORS = {
    "e", "ou", "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas",
    "com", "para", "por", "a", "o", "as", "os", "ao", "aos", "à", "às", "vs", "vs.",
}


def _trim_words(text: str, max_words: int) -> str:
    words = text.strip().split()
    if len(words) <= max_words:
        return text.strip()
    sliced = words[:max_words]
    while len(sliced) > 2 and sliced[-1].rstrip(",.;:").lower() in _TRAILING_CONNECTORS:
        sliced.pop()
    return " ".join(sliced).rstrip(",.;:") + "."


def _pick_domain_prop(topic: str, category: str) -> str:
    lower = topic.lower()
    if any(w in lower for w in ("petróleo", "petroleo", "barril", "brent", "opep", "petrobras")):
        return "prop_oil_barrel"
    if any(w in lower for w in ("nvidia", "chip", "semicondutor", "tecnologia", "big tech", "inteligência artificial", "openai")) or re.search(r"\bia\b", lower):
        return "prop_tech_chip"
    if any(w in lower for w in ("dólar", "dolar", "câmbio", "cambio", "euro")):
        return "prop_dollar_bill"
    if any(w in lower for w in ("banco", "bbas3", "itaú", "itau", "bradesco", "nubank", "btg", "santander", "dividendo", "dividendos", "lucro", "balanço", "balanco")):
        return "prop_coins_stack"
    if category == "geopolitica_e_energia":
        return "prop_globe_macro"
    return "prop_magnifier"


def _matching_news_clipping(brief: dict[str, Any]) -> dict[str, Any] | None:
    topic = brief["topic"]
    topic_lower = topic.lower()
    for art in brief.get("news_context") or []:
        title = (art.get("title") or "").strip()
        if title and (title.lower() == topic_lower or title.lower() in topic_lower or topic_lower in title.lower()):
            return {
                "outlet": art.get("source") or "Radar Econômico",
                "headline": title,
                "date_label": (art.get("published_at") or "")[:16] or None,
                "highlight_phrase": None,
            }
    return None


def _category_step_titles(topic: str, category: str) -> tuple[str, str, str]:
    lower = topic.lower()
    if category == "empresas_e_mercados":
        if any(w in lower for w in ("banco", "bbas3", "itaú", "itau", "bradesco", "nubank", "btg", "santander", "crédito", "credito")):
            return ("MARGEM & CRÉDITO", "RETORNO (ROE)", "RISCO SETORIAL")
        return ("RECEITA & CAIXA", "EFICIÊNCIA", "EXPECTATIVA")
    if category == "geopolitica_e_energia":
        return ("CHOQUE EXTERNO", "CUSTOS & FRETE", "PREÇO LOCAL")
    if category == "cambio_e_macro":
        return ("FLUXO EXTERNO", "RISCO FISCAL", "REPASSE LOCAL")
    return ("DIAGNÓSTICO", "HORIZONTE", "EXECUÇÃO")


def _build_general_caption(
    topic: str,
    core_thesis: str,
    concepts: list[str],
    caption_style: str,
) -> str:
    bullets = "\n".join(f"• {c}" for c in concepts[:3])
    if caption_style == "didatico_direto":
        return (
            f"{topic}: o que realmente pesa além da manchete do dia?\n\n"
            f"{core_thesis}\n\n"
            f"Pontos práticos para observar ao analisar esse tema:\n{bullets}\n\n"
            "Salve este guia para consultar depois e compartilhe com quem acompanha economia sem ruído.\n\n"
            "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
        )
    if caption_style == "patrimonial_dados":
        return (
            f"{topic} mostra por que método e horizonte vencem decisões tomadas no calor do noticiário.\n\n"
            f"{core_thesis}\n\n"
            f"Fatores estruturais para acompanhar com calma:\n{bullets}\n\n"
            "Qual desses pontos pesa mais na sua leitura de longo prazo? Comente abaixo.\n\n"
            "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
        )
    return (
        f"{topic}\n\n"
        f"{core_thesis}\n\n"
        f"Pontos centrais para observar:\n{bullets}\n\n"
        "Salve este carrossel para consultar depois e comente qual fator mais pesa na sua análise.\n\n"
        "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
    )


def _expand_short_headline(topic: str, concept: str, visual_style: str) -> str:
    clean_topic = re.sub(r"\s+", " ", topic or "").strip()
    words = clean_topic.split()
    base = (
        clean_topic
        if len(words) >= 8
        else _trim_words(
            f"{clean_topic} no centro do mercado: {(concept or 'geração de caixa e governança').lower()} definem o valor além da manchete",
            15,
        )
    )
    if visual_style in ("editorial_grifado", "editorial_split_dark", "social_thread") and "==" not in base:
        b_words = base.split()
        if len(b_words) >= 6:
            start = min(3, len(b_words) // 3)
            end = min(len(b_words), start + 3)
            return " ".join([*b_words[:start], f"=={' '.join(b_words[start:end])}==", *b_words[end:]])
    return base


def _mock_general_carousel(
    brief: dict[str, Any],
    category: str,
    visual_style: Optional[str] = None,
    caption_style: Optional[str] = None,
) -> CarouselDeck:
    topic = brief["topic"]
    angle = _selected_angle_dict(brief)
    angle_title = angle.get("title") or "Leitura Estratégica"
    angle_hook = _trim_words(
        angle.get("hook") or f"O que realmente importa por trás de {topic}.",
        22,
    )
    angle_focus = _trim_words(
        angle.get("thesis_focus") or f"Leitura objetiva sobre {topic} conectando dados e impacto real.",
        22,
    )
    core_thesis = brief["proposal"].get("core_thesis") or f"Entender {topic} exige separar ruído de curto prazo dos fundamentos."
    concepts = brief["proposal"].get("implicit_technical_concepts") or [
        "Cadeia de custos e margens",
        "Previsibilidade e risco percebido",
        "Impacto no horizonte de longo prazo",
    ]
    cat_label = TOPIC_CATEGORY_LABELS.get(category, "Economia & Mercados").upper()
    domain_prop = _pick_domain_prop(topic, category)
    bank_assets = brief.get("available_media_assets") or []

    portraits = [a for a in bank_assets if a.get("media_type") in ("portrait", "photo") and a.get("url")]
    logos = [a for a in bank_assets if a.get("media_type") == "logo" and a.get("url")]
    evidence = [a for a in bank_assets if a.get("media_type") in ("screenshot", "chart") and a.get("url")]

    def _asset_to_item(a: dict[str, Any], force_fit: Optional[str] = None) -> dict[str, Any]:
        item: dict[str, Any] = {
            "url": a["url"],
            "caption": a.get("label"),
            "media_type": a.get("media_type"),
        }
        if force_fit:
            item["fit_mode"] = force_fit
        for key in ("width", "height", "aspect_ratio", "orientation", "has_alpha"):
            if a.get(key) is not None:
                item[key] = a.get(key)
        return item

    cover_imgs = [_asset_to_item(a) for a in [*portraits[:2], *logos[:1]]]
    if not cover_imgs:
        cover_imgs = [_asset_to_item(a) for a in bank_assets[:2] if a.get("url")]
    cover_layout = (
        "split_columns"
        if len(portraits) >= 2
        else ("hero_backdrop" if cover_imgs else "auto")
    )

    slide3_imgs = [_asset_to_item(a, force_fit="contain") for a in evidence[:2]]
    slide3_layout = (
        "media_pair" if len(slide3_imgs) >= 2 else ("media_single" if slide3_imgs else "auto")
    )

    resolved_visual_style = visual_style if visual_style and visual_style != "auto" else "editorial_fullbleed"
    resolved_caption_style = caption_style if caption_style and caption_style != "auto" else "analitico_mercado"
    cover_headline = _expand_short_headline(topic, concepts[0] if concepts else angle_title, resolved_visual_style)
    cover_body = _trim_words(angle_hook if len(angle_hook.split()) >= 8 else core_thesis, 22)
    step_t1, step_t2, step_t3 = _category_step_titles(topic, category)
    is_bcb = bool(re.search(r"\b(bcb|banco central|selic|cdi|ipca|copom)\b", topic.lower()))
    neutral_source = "Fonte: Dados públicos do Banco Central e mercado" if is_bcb else "Fonte: Dados públicos de mercado e registros oficiais"

    slides = [
        CarouselSlide(
            index=1,
            archetype="cover_hook",
            kicker=f"{cat_label} • ANÁLISE DIRETA",
            headline=cover_headline,
            body_text=cover_body,
            highlight_metric=angle_title,
            highlight_label=f"Leitura educativa sobre {cat_label.lower()}",
            prop_id=None,
            media_layout=cover_layout,
            media_images=cover_imgs,
            swipe_hook="Entenda os motores",
            source_note=neutral_source,
        ),
        CarouselSlide(
            index=2,
            archetype="editorial_statement",
            kicker="01 • O CONTEXTO REAL",
            headline="O que está além da manchete",
            body_text=_trim_words(
                f"Em **{topic}**, o foco está em **caixa, risco e previsibilidade** acima do ruído diário.",
                22,
            ),
            prop_id=None,
            media_layout="auto",
            info_note=concepts[0] if concepts else None,
            swipe_hook="O que entrou em jogo",
            source_note=neutral_source,
        ),
        CarouselSlide(
            index=3,
            archetype="media_focus" if slide3_imgs else "editorial_statement",
            kicker="02 • OS SINAIS DO CENÁRIO",
            headline="O que os dados mostram primeiro",
            body_text=angle_focus,
            prop_id=None,
            media_layout=slide3_layout,
            media_images=slide3_imgs,
            swipe_hook="Cadeia de impacto",
            source_note=neutral_source,
        ),
        CarouselSlide(
            index=4,
            archetype="step_by_step",
            kicker="03 • COMO ISSO SE PROPAGA",
            headline="3 pontos para acompanhar na prática",
            body_text="Antes de tirar conclusões rápidas, observe como o movimento se divide em **três frentes**:",
            prop_id=None,
            media_layout="timeline_row",
            steps=[
                StepItem(number="01", title=step_t1, detail=_trim_words(concepts[0] if len(concepts) > 0 else "Estrutura operacional e custos.", 12)),
                StepItem(number="02", title=step_t2, detail=_trim_words(concepts[1] if len(concepts) > 1 else "Eficiência e consistência financeira.", 12)),
                StepItem(number="03", title=step_t3, detail=_trim_words(concepts[2] if len(concepts) > 2 else "Riscos e sensibilidade ao ciclo.", 12)),
            ],
            swipe_hook="O que observar",
            source_note=neutral_source,
        ),
        CarouselSlide(
            index=5,
            archetype="editorial_statement",
            kicker="04 • LEITURA ESTRATÉGICA",
            headline="Como separar barulho de tendência",
            body_text="Avalie **fundamentos consistentes ao longo dos trimestres** em vez de reagir a variações pontuais.",
            prop_id=None,
            info_note="Fator-chave para monitorar: " + (concepts[1] if len(concepts) > 1 else concepts[0]),
            swipe_hook="Conclusão prática",
            source_note="Conteúdo educativo de análise financeira",
        ),
        CarouselSlide(
            index=6,
            archetype="closing_cta",
            kicker="CONCLUSÃO • RENDA SIMPLES",
            headline="Informação clara evita decisões por impulso",
            body_text=_trim_words(f"Salve este guia sobre {topic} para revisar os fundamentos antes de decidir.", 22),
            prop_id=None,
            info_note=core_thesis,
            source_note="Conteúdo educativo • Dados públicos verificados",
        ),
    ]

    caption = _build_general_caption(topic, core_thesis, concepts, resolved_caption_style)
    return CarouselDeck(
        topic=topic,
        visual_style=resolved_visual_style,
        caption_style=resolved_caption_style,
        footer_tag=f"{cat_label} • EDUCAÇÃO",
        slides=slides,
        instagram_caption=caption,
    )


def _mock_general_radar(
    brief: dict[str, Any],
    category: str,
    visual_style: Optional[str] = None,
    caption_style: Optional[str] = None,
) -> RadarPost:
    topic = brief["topic"]
    angle = _selected_angle_dict(brief)
    cat_label = TOPIC_CATEGORY_LABELS.get(category, "Economia & Mercados").upper()
    concepts = brief["proposal"].get("implicit_technical_concepts") or []
    core_thesis = brief["proposal"].get("core_thesis") or f"Leitura objetiva sobre {topic}."
    bank_assets = brief.get("available_media_assets") or []
    radar_imgs = []
    for asset in bank_assets[:2]:
        if asset.get("url"):
            item: dict[str, Any] = {
                "url": asset["url"],
                "caption": asset.get("label"),
                "media_type": asset.get("media_type"),
            }
            for key in ("width", "height", "aspect_ratio", "orientation", "has_alpha"):
                if asset.get(key) is not None:
                    item[key] = asset.get(key)
            radar_imgs.append(item)

    has_photo = any(a.get("media_type") in ("portrait", "photo") for a in bank_assets)
    resolved_visual = (
        visual_style
        if visual_style and visual_style != "auto"
        else ("editorial_fullbleed" if has_photo else "social_thread")
    )
    resolved_caption = (
        caption_style
        if caption_style and caption_style != "auto"
        else ("analitico_mercado" if resolved_visual in ("editorial_fullbleed", "editorial_grifado") else "didatico_direto")
    )
    layout_by_style = {
        "editorial_fullbleed": "hero_backdrop",
        "editorial_grifado": "hero_backdrop",
        "editorial_split": "hero_backdrop",
        "editorial_split_dark": "hero_backdrop",
        "social_thread": "media_single",
    }

    return RadarPost(
        visual_style=resolved_visual,
        caption_style=resolved_caption,
        media_layout=layout_by_style.get(resolved_visual, "auto"),
        footer_tag=f"{cat_label} • RADAR",
        kicker=f"RADAR • {cat_label}",
        headline=_expand_short_headline(topic, concepts[0] if concepts else core_thesis, resolved_visual),
        hero_number=None,
        hero_label=None,
        summary_lines=[
            _trim_words(angle.get("thesis_focus") or core_thesis, 17),
            _trim_words(f"**Ponto-chave:** {concepts[0]}" if concepts else "Análise objetiva dos impactos para mercado e consumidor.", 15),
        ],
        comparison_items=[],
        source_label="Fonte: Dados públicos de mercado",
        prop_id=None,
        media_images=radar_imgs,
        instagram_caption=_build_general_caption(topic, core_thesis, concepts, resolved_caption),
    )


def _mock_general_reels(
    brief: dict[str, Any],
    category: str,
    visual_style: str = "editorial_grifado",
    direction_mode: str = "explainer_editorial",
    caption_mode: str = "progressive_clean",
) -> ReelsScript:
    topic = brief["topic"]
    angle = _selected_angle_dict(brief)
    concepts = brief["proposal"].get("implicit_technical_concepts") or [
        "Estrutura de receitas e custos",
        "Previsibilidade e risco percebido",
        "Impacto no longo prazo",
    ]
    cat_label = TOPIC_CATEGORY_LABELS.get(category, "Economia & Mercados")
    bank_assets = brief.get("available_media_assets") or []
    lead_media = (
        [{"url": a["url"], "caption": a.get("label"), "media_type": a.get("media_type")} for a in bank_assets[:2] if a.get("url")]
    )

    scenes = [
        ReelsScene(
            index=1,
            tag="GANCHO",
            headline=topic[:72],
            highlight_value=angle.get("title") or cat_label,
            sub_label="O que está por trás da manchete",
            visual_component="MediaShowcase" if lead_media else "KineticBeat",
            prop_id=None,
            media_images=lead_media,
            transition="contrast_flip",
            sfx="pop",
            visual_data={
                "theme": "lime" if direction_mode == "kinetic_punch" else "dark",
                "lines": [cat_label.upper(), _trim_words(topic, 6).upper()],
                "footnote": angle.get("hook") or "Leitura direta sem ruído",
                "quote": angle.get("hook") or topic[:68],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=topic,
                    spoken_text=topic,
                ),
            ],
        ),
        ReelsScene(
            index=2,
            tag="A CURVA",
            headline="O movimento nos números",
            highlight_value=_trim_words(concepts[0], 5),
            sub_label="Tendência de médio prazo",
            visual_component="ProgressiveLineChart",
            prop_id=None,
            transition="camera_pan",
            sfx="whoosh",
            visual_data={
                "title": f"RITMO • {cat_label.upper()}",
                "unit": "%",
                "points": [
                    {"label": "T1", "value": 18},
                    {"label": "T2", "value": 27},
                    {"label": "T3", "value": 42},
                    {"label": "T4", "value": 64},
                ],
                "threshold": {"value": 35, "label": "Média histórica"},
                "end_label": "64%",
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=angle.get("hook") or "Muita gente olha só para a manchete,",
                    spoken_text=angle.get("hook") or "Muita gente olha só para a manchete,",
                ),
                SpokenSegment(
                    display_text="mas o impacto real aparece nos fundamentos e no bolso.",
                    spoken_text="mas o impacto real aparece nos fundamentos e no bolso.",
                ),
            ],
        ),
        ReelsScene(
            index=3,
            tag="VETORES",
            headline="Os pontos-chave para acompanhar",
            highlight_value=f"{min(3, len(concepts))} pilares",
            sub_label="Leitura sem ruído",
            visual_component="SpotlightLadder",
            prop_id=None,
            transition="camera_pan",
            sfx="tick",
            visual_data={
                "title": "CAMADAS DA ANÁLISE",
                "axis_left": "IMPACTO ↑",
                "axis_right": "HORIZONTE ↑",
                "items": [
                    {"title": f"0{i + 1}. {_trim_words(c, 5)}", "detail": "Fator acompanhado pelo mercado", "badge": f"Pilar {i + 1}"}
                    for i, c in enumerate(concepts[:3])
                ],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text=brief["proposal"].get("core_thesis", "Olhe para os fundamentos."),
                    spoken_text=brief["proposal"].get("core_thesis", "Olhe para os fundamentos."),
                ),
            ],
        ),
        ReelsScene(
            index=4,
            tag="NA PRÁTICA",
            headline="Curto prazo vs. longo prazo",
            highlight_value="Horizonte",
            sub_label="Decisão adulta vence pressa",
            visual_component="TimelineCounter",
            prop_id=None,
            transition="dissolve",
            sfx="whoosh",
            visual_data={
                "title": "HORIZONTE DE DECISÃO",
                "start_value": 1,
                "end_value": 12,
                "prefix": "",
                "suffix": " meses",
                "milestones": [
                    {"label": "Dia 1", "value": "Ruído"},
                    {"label": "Mês 3", "value": "Ajuste"},
                    {"label": "Mês 6", "value": "Tendência"},
                    {"label": "Mês 12", "value": "Fundamento"},
                ],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text="Antes de tomar qualquer decisão no susto,",
                    spoken_text="Antes de tomar qualquer decisão no susto,",
                ),
                SpokenSegment(
                    display_text="separe o barulho de um dia da tendência real.",
                    spoken_text="separe o barulho de um dia da tendência real.",
                ),
            ],
        ),
        ReelsScene(
            index=5,
            tag="COMPARATIVO",
            headline="O que realmente pesa na decisão",
            highlight_value="Fundamentos",
            sub_label="Sinal vs. ruído",
            visual_component="AnimatedVersusDuel" if direction_mode == "motion_graphics" else "ComparisonScale",
            prop_id=None,
            transition="camera_pan",
            sfx="tick",
            visual_data={
                "left_label": "Ruído de curto prazo",
                "left_value": "25%",
                "left_share": 25,
                "right_label": "Fundamento & Caixa",
                "right_value": "75%",
                "right_share": 75,
                "verdict": "Fundamentos definem o retorno no longo prazo",
                "items": [
                    {"label": "Fundamento & Caixa", "value": 85, "display_value": "Alto peso", "accent": True},
                    {"label": "Ruído de curto prazo", "value": 25, "display_value": "Baixo peso", "accent": False},
                ],
            },
            spoken_segments=[
                SpokenSegment(
                    display_text="Quem analisa dados estruturais evita decisões precipitadas.",
                    spoken_text="Quem analisa dados estruturais evita decisões precipitadas.",
                ),
            ],
        ),
        ReelsScene(
            index=6,
            tag="FECHAMENTO",
            headline="Siga o @rendasimplesbrasil",
            highlight_value="@rendasimplesbrasil",
            sub_label="Salve para consultar depois",
            visual_component="CharacterInsight",
            prop_id=None,
            transition="dissolve",
            sfx="pop",
            visual_data={
                "badge": f"RENDA SIMPLES • {cat_label.upper()}",
                "quote": "Entenda o mecanismo antes de decidir.",
            },
            spoken_segments=[
                SpokenSegment(
                    display_text="Salve este vídeo para acompanhar os próximos passos com clareza.",
                    spoken_text="Salve este vídeo para acompanhar os próximos passos com clareza.",
                ),
            ],
        ),
    ]

    return ReelsScript(
        topic=topic,
        direction_mode=direction_mode,
        visual_style=visual_style,
        caption_mode=caption_mode,
        scenes=scenes,
        instagram_caption=(
            f"📌 {topic}\n\n"
            f"{brief['proposal'].get('core_thesis', '')}"
        ),
    )
