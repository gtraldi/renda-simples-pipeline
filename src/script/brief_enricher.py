from __future__ import annotations

import json
import os
from typing import Any

from src.brand.playbook_store import build_brief_system_prompt
from src.data.bcb_client import BcbRates
from src.script.deepseek_client import DeepSeekClient
from src.script.schemas import BriefAngle, BriefProposal
from src.script.topic_context import TopicCategory, classify_topic


def enrich_brief(
    topic: str,
    rates: BcbRates,
    math_snapshot: dict[str, Any],
    news_context: list[dict[str, Any]],
    deepseek: DeepSeekClient,
    mock_llm: bool = False,
) -> BriefProposal:
    category = classify_topic(topic)
    if mock_llm:
        return _build_deterministic_mock_brief(topic, rates, math_snapshot, category)

    user_payload: dict[str, Any] = {
        "topic": topic,
        "topic_category": category,
        "recent_economic_headlines": news_context[:6],
    }
    if category == "renda_fixa_sim":
        user_payload["bcb_live_rates"] = rates.to_dict()
        user_payload["deterministic_simulation"] = {
            k: v for k, v in math_snapshot.items() if k != "timeline"
        }
    else:
        user_payload["bcb_reference_context"] = {
            "selic_meta": rates.selic_meta,
            "ipca_12m": rates.ipca_12m,
            "note": "Referência macro opcional; NÃO force Selic/Poupança/CDB se o tema for geopolítica, empresas, petróleo ou câmbio.",
        }

    model = os.getenv("DEEPSEEK_MODEL_BRIEF", "deepseek-chat")
    return deepseek.chat_json(
        system_prompt=build_brief_system_prompt(),
        user_prompt=(
            "Analise a pauta abaixo com foco estrito no assunto pedido e gere o Briefing Estratégico "
            "com 3 ângulos distintos para aprovação humana:\n\n"
            + json.dumps(user_payload, ensure_ascii=False, indent=2)
        ),
        schema_model=BriefProposal,
        model=model,
        temperature=0.35,
        operation="brief_enricher",
    )


def refine_brief_proposal(
    brief: dict[str, Any],
    instruction: str,
    deepseek: DeepSeekClient,
) -> BriefProposal:
    """Refines an existing BriefProposal using an explicit editorial instruction."""
    model = os.getenv("DEEPSEEK_MODEL_BRIEF", "deepseek-chat")
    payload = {
        "topic": brief["topic"],
        "topic_category": classify_topic(brief["topic"]),
        "current_proposal": brief["proposal"],
        "news_context": (brief.get("news_context") or [])[:4],
        "user_instruction": instruction,
        "rule": "Reescreva core_thesis, implicit_technical_concepts e os 3 ângulos incorporando diretamente user_instruction.",
    }
    return deepseek.chat_json(
        system_prompt=build_brief_system_prompt(),
        user_prompt=json.dumps(payload, ensure_ascii=False, indent=2),
        schema_model=BriefProposal,
        model=model,
        temperature=0.35,
        operation="brief_refine",
        brief_id=brief["id"],
    )


def _build_deterministic_mock_brief(
    topic: str,
    rates: BcbRates,
    math_snapshot: dict[str, Any],
    category: TopicCategory | None = None,
) -> BriefProposal:
    cat = category or classify_topic(topic)

    if cat == "renda_fixa_sim":
        inp = math_snapshot["inputs"]
        cdb = math_snapshot["cdb"]
        poup = math_snapshot["poupanca"]
        diff = math_snapshot["cdb_vs_poupanca_diff"]
        return BriefProposal(
            core_thesis=(
                f"Sobre '{topic}': com Selic em {rates.selic_meta:.2f}% a.a. e CDI em {rates.cdi_annual:.2f}% a.a., "
                f"uma simulação de R$ {inp['principal']:,.2f} por {inp['months']} meses entrega "
                f"R$ {cdb['net_total']:,.2f} líquidos no CDB 100% CDI contra R$ {poup['net_total']:,.2f} "
                f"na Poupança (diferença líquida de R$ {diff:,.2f})."
            ),
            implicit_technical_concepts=[
                "Tabela regressiva de Imposto de Renda sobre o rendimento",
                "Juro real líquido descontado o IPCA acumulado em 12 meses",
                "Garantia do FGC até R$ 250 mil por CPF e instituição",
                "Liquidez diária (D+0) para reserva de emergência",
            ],
            recommended_formats=["carrossel", "reels", "radar"],
            angles=[
                BriefAngle(
                    index=1,
                    title="Comparativo Prático no Extrato",
                    hook=f"O que acontece com R$ {inp['principal']:,.0f} em {inp['months']} meses na prática?",
                    thesis_focus="Comparar rendimento bruto, imposto e valor líquido final no bolso.",
                    recommended_primary_format="carrossel",
                ),
                BriefAngle(
                    index=2,
                    title="Poder de Compra e Juro Real",
                    hook=f"Quanto realmente sobra depois de descontar a inflação de {rates.ipca_12m:.2f}%?",
                    thesis_focus="Mostrar a diferença entre rentabilidade nominal e ganho real.",
                    recommended_primary_format="reels",
                ),
                BriefAngle(
                    index=3,
                    title="Leitura Factual dos Dados BCB",
                    hook=f"Selic em {rates.selic_meta:.2f}% a.a. mantém juro real do CDI em +{rates.real_rate_cdi:.2f}%.",
                    thesis_focus="Síntese direta com números oficiais para salvamento.",
                    recommended_primary_format="radar",
                ),
            ],
        )

    if cat == "geopolitica_e_energia":
        return BriefProposal(
            core_thesis=(
                f"Entender '{topic}' exige olhar a cadeia global: decisões geopolíticas, tarifas e choques de oferta "
                "em energia e fretes alteram o preço de insumos, a margem das empresas e o apetite global a risco."
            ),
            implicit_technical_concepts=[
                "Choque de oferta em commodities e preço do barril de petróleo",
                "Custo de frete marítimo e repasse na cadeia produtiva",
                "Fluxo global de capital (fuga para dólar e títulos americanos)",
                "Impacto em empresas importadoras vs. exportadoras",
            ],
            recommended_formats=["carrossel", "reels", "radar"],
            angles=[
                BriefAngle(
                    index=1,
                    title="Do Evento Global ao Seu Bolso",
                    hook=f"Por que '{topic}' mexe com preços, empresas e mercados no Brasil?",
                    thesis_focus="Explicar em 4 elos a transmissão entre decisão externa, energia/custos e economia local.",
                    recommended_primary_format="carrossel",
                ),
                BriefAngle(
                    index=2,
                    title="Quem Ganha e Quem Sofre Pressão",
                    hook="Em cenários de tensão externa e petróleo volátil, nem todo setor reage igual.",
                    thesis_focus="Separar setores pressionados por custos de empresas beneficiadas por receita externa.",
                    recommended_primary_format="reels",
                ),
                BriefAngle(
                    index=3,
                    title="Resumo Factual do Cenário",
                    hook=f"Radar: os 3 efeitos práticos para acompanhar em '{topic}'.",
                    thesis_focus="Leitura direta e neutra dos vetores macro e setoriais em jogo.",
                    recommended_primary_format="radar",
                ),
            ],
        )

    if cat == "empresas_e_mercados":
        return BriefProposal(
            core_thesis=(
                f"Ao analisar '{topic}', o mercado olha para geração de caixa, vantagens competitivas, múltiplos de valuation "
                "e capacidade de executar crescimento sem destruir retorno sobre o capital."
            ),
            implicit_technical_concepts=[
                "Receita recorrente, margens operacionais e geração de caixa",
                "Expectativa de mercado vs. resultado entregue (guidance)",
                "Alocação de capital, dívida e retorno ao acionista",
                "Concentração setorial e riscos de competição",
            ],
            recommended_formats=["carrossel", "reels", "radar"],
            angles=[
                BriefAngle(
                    index=1,
                    title="O Modelo de Negócio por Trás da Notícia",
                    hook=f"O que realmente explica o momento de '{topic}' além da manchete?",
                    thesis_focus="Abrir números-chave de margem, demanda e vantagem competitiva da empresa/setor.",
                    recommended_primary_format="carrossel",
                ),
                BriefAngle(
                    index=2,
                    title="Euforia de Manchete vs. Fundamento",
                    hook="Preço de tela no curto prazo costuma antecipar ou exagerar o que está no balanço.",
                    thesis_focus="Mostrar o contraste entre narrativa de curto prazo e execução de longo prazo.",
                    recommended_primary_format="reels",
                ),
                BriefAngle(
                    index=3,
                    title="Raio-X Factual para Acompanhar",
                    hook=f"Os pontos centrais em '{topic}' para observar nos próximos trimestres.",
                    thesis_focus="Resumo objetivo para leitura rápida sem recomendação de compra ou venda.",
                    recommended_primary_format="radar",
                ),
            ],
        )

    if cat == "cambio_e_macro":
        return BriefProposal(
            core_thesis=(
                f"Em '{topic}', o movimento do câmbio e das expectativas de atividade/fiscal reflete o equilíbrio entre "
                "entrada de dólares, risco percebido e custos repassados para bens importados e empresas."
            ),
            implicit_technical_concepts=[
                "Fluxo cambial comercial e financeiro",
                "Diferencial de juros externos (EUA) vs. internos",
                "Prêmio de risco fiscal e previsibilidade de contas públicas",
                "Repasse cambial em tecnologia, insumos, viagens e exportadoras",
            ],
            recommended_formats=["carrossel", "reels", "radar"],
            angles=[
                BriefAngle(
                    index=1,
                    title="O Que Move o Câmbio na Prática",
                    hook=f"'{topic}': quais forças empurram essa cotação e quem sente primeiro?",
                    thesis_focus="Explicar os 3 motores do câmbio (EUA, fluxo comercial e percepção fiscal) sem jargão.",
                    recommended_primary_format="carrossel",
                ),
                BriefAngle(
                    index=2,
                    title="Como Isso Afeta Consumo e Empresas",
                    hook="Câmbio mais alto muda custos de tecnologia, combustível e receita de quem exporta.",
                    thesis_focus="Traduzir a manchete macro para decisões práticas do dia a dia e diversificação.",
                    recommended_primary_format="reels",
                ),
                BriefAngle(
                    index=3,
                    title="Leitura Direta da Manchete",
                    hook=f"Radar Macro: entenda os fatores por trás de '{topic}'.",
                    thesis_focus="Card factual e neutro resumindo os gatilhos do movimento.",
                    recommended_primary_format="radar",
                ),
            ],
        )

    return BriefProposal(
        core_thesis=(
            f"Abordar '{topic}' com clareza adulta significa conectar os incentivos econômicos reais do assunto "
            "às decisões práticas de carreira, consumo, patrimônio e longo prazo."
        ),
        implicit_technical_concepts=[
            "Relação risco, retorno e horizonte de tempo",
            "Incentivos econômicos e custo de oportunidade",
            "Diversificação contra choques setoriais ou geográficos",
            "Planejamento e proteção patrimonial no longo prazo",
        ],
        recommended_formats=["carrossel", "reels", "radar"],
        angles=[
            BriefAngle(
                index=1,
                title="Guia Prático Passo a Passo",
                hook=f"O que você realmente precisa entender sobre '{topic}' sem complicação.",
                thesis_focus="Estruturar o tema do fundamento até a aplicação prática em passos claros.",
                recommended_primary_format="carrossel",
            ),
            BriefAngle(
                index=2,
                title="Mito Comum vs. Realidade dos Fatos",
                hook=f"O erro mais comum ao analisar '{topic}' — e como olhar pelos dados.",
                thesis_focus="Quebrar simplificações rasas com raciocínio econômico adulto.",
                recommended_primary_format="reels",
            ),
            BriefAngle(
                index=3,
                title="Síntese Factual do Assunto",
                hook=f"Radar: pontos essenciais sobre '{topic}' para salvar.",
                thesis_focus="Resumo direto com os principais pontos de atenção do tema.",
                recommended_primary_format="radar",
            ),
        ],
    )
