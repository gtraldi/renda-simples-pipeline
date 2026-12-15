from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from src.db.database import PipelineDatabase


DEFAULT_CAROUSEL_REFERENCES: list[dict] = [
    {
        "title": "Foto Cheia Grifada — Fundamentos Corporativos",
        "theme_category": "empresas_e_mercados",
        "is_positive": True,
        "editorial_notes": (
            "Modelo editorial_grifado (Foto Cheia Grifada): tarjas brancas de marca-texto no título, destaque ==trecho== em verde-lima, "
            "zero ícones 3D e legenda didática com abertura direta nos primeiros 125 caracteres."
        ),
        "payload": {
            "topic": "Como o mercado avalia lucro, caixa e previsibilidade nas empresas",
            "visual_style": "editorial_grifado",
            "caption_style": "didatico_direto",
            "footer_tag": "EMPRESAS & MERCADOS • EDUCAÇÃO",
            "slides": [
                {
                    "index": 1,
                    "archetype": "cover_hook",
                    "kicker": "FUNDAMENTOS & MERCADO",
                    "headline": "Lucro alto nem sempre significa ==caixa forte== no balanço",
                    "body_text": "Investidores institucionais olham margem recorrente, dívida e retorno sobre capital antes de qualquer manchete.",
                    "media_layout": "framed_card",
                    "swipe_hook": "Entenda os sinais",
                    "source_note": "Fonte: Demonstrações financeiras públicas",
                },
                {
                    "index": 2,
                    "archetype": "editorial_statement",
                    "kicker": "O QUE MUDA",
                    "headline": "O mercado precifica ==previsibilidade==",
                    "body_text": "Resultados pontuais geram euforia curta.\n\nConsistência na **geração de caixa** sustenta avaliação ao longo dos ciclos econômicos.",
                    "media_layout": "auto",
                    "swipe_hook": "Veja os pilares",
                },
                {
                    "index": 3,
                    "archetype": "media_focus",
                    "kicker": "NOS NÚMEROS",
                    "headline": "Margens e eficiência operacional em foco",
                    "body_text": "Comparar receita líquida, custo de captação e inadimplência mostra a saúde real do negócio.",
                    "media_layout": "split_wide",
                    "swipe_hook": "Cadeia de leitura",
                },
                {
                    "index": 4,
                    "archetype": "step_by_step",
                    "kicker": "ROTEIRO DE ANÁLISE",
                    "headline": "3 pilares para ler qualquer balanço trimestral",
                    "body_text": "Antes de reagir ao pregão do dia, observe três indicadores básicos.",
                    "media_layout": "timeline_row",
                    "steps": [
                        {"number": "01", "title": "Receita & Margem", "detail": "Crescimento real acima dos custos."},
                        {"number": "02", "title": "Alavancagem", "detail": "Peso dos juros sobre a dívida."},
                        {"number": "03", "title": "Retorno", "detail": "Eficiência sobre o patrimônio líquido."},
                    ],
                    "swipe_hook": "Ponto de atenção",
                },
                {
                    "index": 5,
                    "archetype": "editorial_statement",
                    "kicker": "CONCEITO CHAVE",
                    "headline": "Margem de segurança reduz surpresas",
                    "body_text": "**Diversificação** entre setores limita o impacto de oscilações específicas de uma única empresa na carteira.",
                    "media_layout": "auto",
                    "swipe_hook": "Conclusão prática",
                },
                {
                    "index": 6,
                    "archetype": "closing_cta",
                    "kicker": "VISÃO DE LONGO PRAZO",
                    "headline": "Fundamento vence manchete de um dia",
                    "body_text": "Salve este roteiro para consultar antes de ler o próximo balanço trimestral.",
                    "swipe_hook": None,
                    "source_note": "Conteúdo educativo @rendasimplesbrasil",
                },
            ],
            "instagram_caption": (
                "Lucro contábil positivo pode esconder pressão de caixa quando o custo financeiro sobe.\n\n"
                "Ao estudar uma empresa aberta na bolsa, analistas avaliam se o resultado vem da operação recorrente ou de efeitos pontuais.\n\n"
                "3 perguntas rápidas antes de interpretar um balanço:\n"
                "• A margem operacional melhorou frente ao mesmo trimestre do ano passado?\n"
                "• O endividamento líquido está confortável diante do fluxo de caixa?\n"
                "• O retorno ao acionista é sustentável sem comprometer reservas?\n\n"
                "Salve este guia para usar nos próximos resultados.\n\n"
                "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
            ),
        },
    },
    {
        "title": "Post Social / Thread — Narrativa Didática Mista",
        "theme_category": "educacao_geral",
        "is_positive": True,
        "editorial_notes": (
            "Modelo social_thread (Post Social / Thread): fundo carbono com perfil verificado, parágrafos curtos com **negrito**, "
            "alternância entre dupla de quadros legíveis e cartão 50/50 mídia + tese sem duplicar manchete."
        ),
        "payload": {
            "topic": "Como separar ruído de curto prazo e fundamento patrimonial",
            "visual_style": "social_thread",
            "caption_style": "didatico_direto",
            "footer_tag": "EDUCAÇÃO FINANCEIRA • LONGO PRAZO",
            "slides": [
                {
                    "index": 1,
                    "archetype": "cover_hook",
                    "kicker": "MÉTODO PATRIMONIAL",
                    "headline": "Por que decisões por impulso custam caro no longo prazo",
                    "body_text": "Entender prazo, liquidez e risco real evita trocar uma estratégia sólida por reação de manchete.",
                    "media_layout": "split_columns",
                    "swipe_hook": "Deslize para entender",
                },
                {
                    "index": 2,
                    "archetype": "editorial_statement",
                    "kicker": "CONTEXTO",
                    "headline": "O detalhe que muda sua carteira",
                    "body_text": "Enquanto o noticiário foca o dia seguinte, o patrimônio responde à **disciplina de aportes**.\n\nSem horizonte definido, qualquer oscilação assusta.",
                    "media_layout": "auto",
                    "swipe_hook": "Veja na prática",
                },
                {
                    "index": 3,
                    "archetype": "media_focus",
                    "kicker": "EVIDÊNCIA",
                    "headline": "O peso do tempo nos juros compostos",
                    "body_text": "Comparar janelas curtas e longas mostra como constância supera tentativas de adivinhar o melhor dia.",
                    "media_layout": "media_pair",
                    "swipe_hook": "Regra de ouro",
                },
                {
                    "index": 4,
                    "archetype": "quote_highlight",
                    "kicker": "PRINCÍPIO CENTRAL",
                    "headline": "Margem de segurança antes de retorno",
                    "body_text": "Reserva de liquidez bem dimensionada protege suas decisões nos momentos de maior volatilidade do mercado.",
                    "media_layout": "split_card_text",
                    "swipe_hook": "Como aplicar",
                    "source_note": "Análise editorial @rendasimplesbrasil",
                },
                {
                    "index": 5,
                    "archetype": "editorial_statement",
                    "kicker": "NA PRÁTICA",
                    "headline": "Separe caixa, metas médias e longo prazo",
                    "body_text": "**Cada objetivo** pede um prazo e um nível de risco compatível com a sua tranquilidade.",
                    "media_layout": "auto",
                    "swipe_hook": "Resumo final",
                },
                {
                    "index": 6,
                    "archetype": "closing_cta",
                    "kicker": "RENDA SIMPLES",
                    "headline": "Consistência supera manchetes",
                    "body_text": "Salve para revisar seus critérios de alocação e envie a quem busca clareza financeira.",
                    "swipe_hook": None,
                },
            ],
            "instagram_caption": (
                "Um bom plano financeiro perde eficiência quando muda a cada manchete da semana.\n\n"
                "No carrossel acima, organizamos os três filtros simples que separam ruído diário de construção patrimonial consistente.\n\n"
                "Qual critério pesa mais para você hoje ao definir onde alocar um novo aporte?\n\n"
                "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
            ),
        },
    },
    {
        "title": "Foto Cheia Limpa & Dados — Macro & Juros Futuros",
        "theme_category": "cambio_e_macro",
        "is_positive": True,
        "editorial_notes": (
            "Modelo editorial_fullbleed: capa full-bleed 1080x1350 limpa em Plus Jakarta Sans, lâmina quote_highlight sólida "
            "e barras apenas com métricas numéricas reais de duração."
        ),
        "payload": {
            "topic": "Juros futuros, câmbio e impacto nos investimentos",
            "visual_style": "editorial_fullbleed",
            "caption_style": "analitico_mercado",
            "footer_tag": "MACRO & MERCADOS • EDUCAÇÃO",
            "slides": [
                {
                    "index": 1,
                    "archetype": "cover_hook",
                    "kicker": "CENÁRIO & MERCADO",
                    "headline": "Juros futuros reagem antes mesmo da decisão oficial",
                    "body_text": "Expectativas fiscais e câmbio ajustam o custo de capital para empresas e famílias.",
                    "media_layout": "hero_backdrop",
                    "swipe_hook": "Entenda o mecanismo",
                },
                {
                    "index": 2,
                    "archetype": "quote_highlight",
                    "kicker": "PONTO CENTRAL",
                    "headline": "O papel das expectativas no preço do dinheiro",
                    "body_text": "O mercado não espera a próxima reunião: contratos futuros precificam hoje o risco fiscal e inflacionário dos próximos trimestres.",
                    "media_layout": "quote_card",
                    "swipe_hook": "Impacto no bolso",
                },
                {
                    "index": 3,
                    "archetype": "editorial_statement",
                    "kicker": "NO BOLSO",
                    "headline": "Como o juro longo afeta prazos e ativos",
                    "body_text": "**Títulos longos** sofrem marcação a mercado maior quando a incerteza aumenta.\n\nCurva mais inclinada pede atenção ao vencimento.",
                    "media_layout": "auto",
                    "swipe_hook": "Sensibilidade por prazo",
                },
                {
                    "index": 4,
                    "archetype": "data_comparison",
                    "kicker": "SENSIBILIDADE NUMÉRICA",
                    "headline": "Impacto estimado para +1 p.p. na taxa futura",
                    "body_text": "Pela duration, títulos prefixados mais longos oscilam mais no preço antes do vencimento.",
                    "chart_items": [
                        {"label": "Caixa / Curto Prazo (1 mês)", "value": 0.1, "display_value": "~0,1%", "accent": False},
                        {"label": "Prefixado Médio (3 anos)", "value": 2.6, "display_value": "~2,6%", "accent": False},
                        {"label": "Prefixado Longo (7 anos)", "value": 6.5, "display_value": "~6,5%", "accent": True},
                    ],
                    "swipe_hook": "Como se proteger",
                },
                {
                    "index": 5,
                    "archetype": "editorial_statement",
                    "kicker": "EQUILÍBRIO",
                    "headline": "Prazo da meta acima da aposta",
                    "body_text": "Casar o vencimento do investimento com o objetivo real protege contra oscilações pontuais na marcação a mercado.",
                    "media_layout": "auto",
                    "swipe_hook": "Conclusão",
                },
                {
                    "index": 6,
                    "archetype": "closing_cta",
                    "kicker": "EDUCAÇÃO FINANCEIRA",
                    "headline": "Decisão madura pede horizonte claro",
                    "body_text": "Salve este guia de leitura macroeconômica e acompanhe os dados públicos com método.",
                    "swipe_hook": None,
                    "source_note": "Fontes: Dados públicos de mercado e B3",
                },
            ],
            "instagram_caption": (
                "Por que as taxas futuras sobem mesmo antes de qualquer mudança oficial nos juros básicos?\n\n"
                "A resposta está nas expectativas fiscais, no câmbio e no prêmio de risco exigido para prazos longos.\n\n"
                "No carrossel acima, explicamos de forma neutra como essa dinâmica afeta empresas, crédito e renda fixa.\n\n"
                "Como você tem equilibrado os prazos da sua reserva e carteira este ano?\n\n"
                "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
            ),
        },
    },
]


_LEGACY_SEED_TITLES = {
    "Finclass Destaque — Card Emoldurado & Ritmo Direto",
    "Thread Pura Breno & Matias — Narrativa Dinâmica Mista",
    "InfoMoney Opinião & Jornalístico — Contraste + Citação Sólida",
    "Destaque Emoldurado & Ritmo Direto",
    "Thread Limpa — Narrativa Dinâmica Mista",
    "Divisão 50/50 & Opinião — Contraste + Citação Sólida",
    "Escuro Emoldurado — Fundamentos Corporativos",
    "Thread Limpa — Narrativa Didática Mista",
    "Divisão 50/50 & Citação — Macro & Juros Futuros",
    "Carbono & Contraste — Fundamentos Corporativos",
    "Thread Direta — Narrativa Didática Mista",
    "Capa Sangrada & Dados — Macro & Juros Futuros",
}


def ensure_default_carousel_references(db: "PipelineDatabase") -> int:
    """Seeds starter neutral carousel references once when `carrossel` refs are empty."""
    existing = db.list_editorial_references(fmt="carrossel", limit=1)
    if existing:
        return 0
    inserted = 0
    for item in DEFAULT_CAROUSEL_REFERENCES:
        db.save_editorial_reference(
            title=item["title"],
            fmt="carrossel",
            payload=item["payload"],
            theme_category=item["theme_category"],
            is_positive=item["is_positive"],
            editorial_notes=item["editorial_notes"],
        )
        inserted += 1
    return inserted


def sync_legacy_seeded_references(db: "PipelineDatabase") -> int:
    """Safely updates old default-seeded references (source_deliverable_id IS NULL) without touching user refs."""
    existing = db.list_editorial_references(fmt="carrossel", limit=40)
    legacy_system_refs = [
        r for r in existing
        if r.get("source_deliverable_id") is None
        and (
            r.get("title") in _LEGACY_SEED_TITLES
            or r.get("theme_category") in ("mercado_empresas", "geral", "macro_juros")
        )
    ]
    if not legacy_system_refs:
        return 0
    for old_ref in legacy_system_refs:
        db.delete_editorial_reference(old_ref["id"])
    # Re-seed clean neutral references if none of the updated ones exist yet
    remaining = db.list_editorial_references(fmt="carrossel", limit=40)
    existing_titles = {r.get("title") for r in remaining}
    updated = 0
    for item in DEFAULT_CAROUSEL_REFERENCES:
        if item["title"] not in existing_titles:
            db.save_editorial_reference(
                title=item["title"],
                fmt="carrossel",
                payload=item["payload"],
                theme_category=item["theme_category"],
                is_positive=item["is_positive"],
                editorial_notes=item["editorial_notes"],
            )
            updated += 1

    # Upgrade legacy short (< 8 scenes) system-seeded Reels references to Fluid Motion benchmarks
    existing_reels = db.list_editorial_references(fmt="reels", limit=20)
    legacy_reels = [
        r for r in existing_reels
        if r.get("source_deliverable_id") is None
        and len((r.get("payload") or {}).get("scenes") or []) < 8
    ]
    if legacy_reels:
        for old_r in legacy_reels:
            db.delete_editorial_reference(old_r["id"])
        rem_reels = {r.get("title") for r in db.list_editorial_references(fmt="reels", limit=20)}
        for item in DEFAULT_REELS_REFERENCES:
            if item["title"] not in rem_reels:
                db.save_editorial_reference(
                    title=item["title"],
                    fmt="reels",
                    payload=item["payload"],
                    theme_category=item["theme_category"],
                    is_positive=item["is_positive"],
                    editorial_notes=item["editorial_notes"],
                )
                updated += 1
    return updated


DEFAULT_REELS_REFERENCES: list[dict] = [
    {
        "title": "Reels Fluido Motion Editorial — Governança & Risco de Chave (10 cenas, ~68s)",
        "theme_category": "empresas_e_mercados",
        "is_positive": True,
        "editorial_notes": (
            "Referência oficial Fluido Motion (estilo editorial_grifado, 10 cenas ~68s): busca autônoma via media_query, "
            "sub-beats word-locked em visual_beats, fluxograma MechanismFlow, contraste de capítulos dark/paper, zero 3D e Dual-Track limpo."
        ),
        "payload": {
            "topic": "Por que o mercado reage à concentração de liderança em gigantes de tecnologia",
            "reel_preset": "editorial_news",
            "direction_mode": "editorial_news",
            "visual_style": "editorial_grifado",
            "bgm_track": "editorial_pulse",
            "scenes": [
                {
                    "index": 1,
                    "tag": "01 // GANCHO",
                    "headline": "Por que a troca de um CEO derruba ==bilhões== em minutos",
                    "highlight_value": "Risco de chave",
                    "sub_label": "Governança & Big Tech",
                    "visual_component": "SplitMediaEditorial",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "push_in",
                    "surface_theme": "dark",
                    "media_query": "Wall Street New York Stock Exchange trading floor",
                    "sfx": "pop",
                    "visual_data": {},
                    "visual_beats": [
                        {"text": "Um único executivo pode concentrar bilhões em expectativa futura.", "trigger_word": "bilhões", "accent_value": "Valuation"},
                        {"text": "O mercado reage antes mesmo de o balanço mudar.", "trigger_word": "mercado"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Por que a saída de um único executivo faz o mercado repensar bilhões em poucos minutos?", "spoken_text": "Por que a saída de um único executivo faz o mercado repensar bilhões em poucos minutos?"},
                        {"display_text": "Mesmo quando a fábrica continua rodando e o caixa segue cheio.", "spoken_text": "Mesmo quando a fábrica continua rodando e o caixa segue cheio."},
                    ],
                },
                {
                    "index": 2,
                    "tag": "02 // O FATO",
                    "headline": "Investidores precificam ==previsibilidade== operacional",
                    "highlight_value": "Fluxo futuro",
                    "sub_label": "O que realmente entra no preço da ação",
                    "visual_component": "SplitMediaEditorial",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "pan_right",
                    "surface_theme": "dark",
                    "media_query": "Semiconductor wafer cleanroom technology factory",
                    "sfx": "whoosh",
                    "visual_data": {},
                    "visual_beats": [
                        {"text": "A ação reflete lucros dos próximos 5 a 10 anos.", "trigger_word": "lucros", "accent_value": "5–10 anos"},
                        {"text": "Em semicondutores e IA, errar um ciclo custa liderança global.", "trigger_word": "ciclo"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Quando você compra uma ação de tecnologia, não compra só o lucro de ontem.", "spoken_text": "Quando você compra uma ação de tecnologia, não compra só o lucro de ontem."},
                        {"display_text": "Você paga pela capacidade de acertar o próximo ciclo tecnológico.", "spoken_text": "Você paga pela capacidade de acertar o próximo ciclo tecnológico."},
                    ],
                },
                {
                    "index": 3,
                    "tag": "03 // CONCEITO",
                    "headline": "O risco invisível fora do ==balanço==",
                    "highlight_value": "Key-Person Risk",
                    "sub_label": "Concentração estratégica em uma pessoa",
                    "visual_component": "HeroThesisBoard",
                    "prop_id": None,
                    "transition": "dissolve",
                    "camera_move": "pull_out",
                    "surface_theme": "paper",
                    "media_query": None,
                    "sfx": "tick",
                    "visual_data": {"badge": "CONCEITO INSTITUCIONAL", "metric": "Key-Person Risk", "caption": "Quando a tese da empresa depende da visão de um único líder"},
                    "visual_beats": [
                        {"text": "Não aparece na DRE, mas pesa direto no risco percebido.", "trigger_word": "risco"},
                        {"text": "Quanto mais visionário o fundador, maior a sensibilidade na transição.", "trigger_word": "transição"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Analistas institucionais chamam esse fenômeno de Key-Person Risk, ou risco de pessoa-chave.", "spoken_text": "Analistas institucionais chamam esse fenômeno de Key-Person Risk, ou risco de pessoa-chave."},
                        {"display_text": "Ele não aparece na tabela de receitas, mas muda imediatamente a percepção de risco na transição.", "spoken_text": "Ele não aparece na tabela de receitas, mas muda imediatamente a percepção de risco na transição."},
                    ],
                },
                {
                    "index": 4,
                    "tag": "04 // MECANISMO",
                    "headline": "Como a incerteza vira ==desconto== na tela",
                    "highlight_value": "Prêmio de risco",
                    "sub_label": "Cadeia de precificação em 3 passos",
                    "visual_component": "MechanismFlow",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "pan_down",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "whoosh",
                    "visual_data": {
                        "title": "DO RUÍDO AO PREÇO DA AÇÃO",
                        "nodes": [
                            {"title": "01. Ruído na liderança", "detail": "Dúvida sobre continuidade da estratégia de produto", "badge": "Gatilho"},
                            {"title": "02. Sobe o prêmio de risco", "detail": "Fundos exigem taxa de desconto maior no modelo", "badge": "Taxa ↑"},
                            {"title": "03. Compressão de múltiplos", "detail": "O preço cai antes mesmo de o lucro encolher", "badge": "Preço ↓"},
                        ],
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Na prática, a engrenagem funciona em três passos rápidos.", "spoken_text": "Na prática, a engrenagem funciona em três passos rápidos."},
                        {"display_text": "Primeiro surge a dúvida estratégica; depois os fundos sobem o prêmio de risco; por fim, o múltiplo comprime na tela.", "spoken_text": "Primeiro surge a dúvida estratégica; depois os fundos sobem o prêmio de risco; por fim, o múltiplo comprime na tela."},
                    ],
                },
                {
                    "index": 5,
                    "tag": "05 // CONTRASTE",
                    "headline": "Manchete do dia vs. ==visão institucional==",
                    "highlight_value": "Sucessão",
                    "sub_label": "Como grandes gestores leem o evento",
                    "visual_component": "RateMagnifier",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "push_in",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "pop",
                    "visual_data": {
                        "nominal_label": "Reação de curto prazo",
                        "nominal_value": "Pânico na manchete",
                        "real_label": "Leitura institucional",
                        "real_value": "Plano de sucessão",
                    },
                    "visual_beats": [
                        {"text": "Curto prazo reage ao susto; longo prazo audita a bancada executiva.", "trigger_word": "sucessão"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Enquanto o curto prazo reage ao susto da manchete,", "spoken_text": "Enquanto o curto prazo reage ao susto da manchete,"},
                        {"display_text": "gestores de longo prazo auditam se existe bancada técnica pronta para a sucessão.", "spoken_text": "gestores de longo prazo auditam se existe bancada técnica pronta para a sucessão."},
                    ],
                },
                {
                    "index": 6,
                    "tag": "06 // HISTÓRICO",
                    "headline": "Empresas fortes sobrevivem com ==cultura e processo==",
                    "highlight_value": "Instituição",
                    "sub_label": "Transições que fortaleceram gigantes globais",
                    "visual_component": "SplitMediaEditorial",
                    "prop_id": None,
                    "transition": "dissolve",
                    "camera_move": "focus_tour",
                    "surface_theme": "paper",
                    "media_query": "Silicon Valley technology corporate headquarters glass building",
                    "sfx": "whoosh",
                    "visual_data": {},
                    "visual_beats": [
                        {"text": "Cultura de engenharia documentada reduz dependência de um único nome.", "trigger_word": "cultura"},
                        {"text": "Transições planejadas costumam destravar nova fase de escala.", "trigger_word": "escala", "accent_value": "Longo prazo"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "A história mostra que gigantes realmente sólidos transformam visão individual em cultura de engenharia.", "spoken_text": "A história mostra que gigantes realmente sólidos transformam visão individual em cultura de engenharia."},
                        {"display_text": "Quando há processo claro, a transição bem conduzida abre espaço para uma nova fase de escala.", "spoken_text": "Quando há processo claro, a transição bem conduzida abre espaço para uma nova fase de escala."},
                    ],
                },
                {
                    "index": 7,
                    "tag": "07 // CHECKLIST",
                    "headline": "Os 3 filtros práticos de ==governança==",
                    "highlight_value": "3 filtros",
                    "sub_label": "Antes de alocar capital em qualquer líder",
                    "visual_component": "SpotlightLadder",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "pan_right",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "tick",
                    "visual_data": {
                        "title": "FILTROS DE GOVERNANÇA",
                        "axis_left": "PROTEÇÃO ↑",
                        "axis_right": "SOLIDEZ ↑",
                        "items": [
                            {"title": "01. Conselho independente", "detail": "Fiscalização real e freios contra decisões concentradas", "badge": "Base"},
                            {"title": "02. Bancada de sucessão", "detail": "Vice-presidentes fortes conduzindo produtos-chave", "badge": "Continuidade"},
                            {"title": "03. Tamanho de posição", "detail": "Diversificação impede que um ruído abale sua carteira", "badge": "Blindagem"},
                        ],
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Por isso, vale aplicar três filtros simples antes de investir.", "spoken_text": "Por isso, vale aplicar três filtros simples antes de investir."},
                        {"display_text": "Conselho independente, bancada real de sucessão e tamanho de posição bem calibrado na carteira.", "spoken_text": "Conselho independente, bancada real de sucessão e tamanho de posição bem calibrado na carteira."},
                    ],
                },
                {
                    "index": 8,
                    "tag": "08 // FECHAMENTO",
                    "headline": "Processo vence ==manchete== de um dia",
                    "highlight_value": "Método",
                    "sub_label": "Educação financeira com critério",
                    "act_type": "ClosingCTA",
                    "act_payload": {
                        "engagement_question": "Você olha mais para o líder ou para a governança?",
                        "cta_line": "Segue a Renda Simples para acompanhar o mercado sem ruído.",
                        "handle": "@rendasimplesbrasil",
                    },
                    "action_word": "governança",
                    "sfx_cue": "pop",
                    "visual_component": "ClosingCTA",
                    "prop_id": None,
                    "transition": "dissolve",
                    "camera_move": "pull_out",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "pop",
                    "visual_data": {
                        "badge": "RENDA SIMPLES • ANÁLISE",
                        "metric": "Método > Ruído",
                        "caption": "Salve este vídeo para revisar governança antes de reagir a notícias.",
                    },
                    "visual_beats": [
                        {"text": "Notícia move o preço hoje; governança sustenta o patrimônio em 10 anos.", "trigger_word": "governança"},
                        {"text": "Salve este resumo e acompanhe o mercado com método.", "trigger_word": "método"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Você olha mais para o líder ou para a governança?", "spoken_text": "Você olha mais para o líder ou para a governança?"},
                        {"display_text": "Segue a Renda Simples para acompanhar sem ruído.", "spoken_text": "Segue a Renda Simples para acompanhar sem ruído."},
                    ],
                },
            ],
            "instagram_caption": (
                "Quando uma empresa concentra decisões críticas em um único executivo, qualquer ruído vira volatilidade imediata no valuation.\n\n"
                "Salve este vídeo para consultar os 3 filtros práticos de governança.\n\n"
                "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em fatos e dados públicos verificados. Não constitui recomendação de investimento."
            ),
        },
    },
    {
        "title": "Reels Fluido Motion Renda Fixa — Poupança vs CDB 100% CDI (8 cenas, ~58s)",
        "theme_category": "renda_fixa_sim",
        "is_positive": True,
        "editorial_notes": (
            "Referência de Reels Fluido Motion estilo editorial_split_dark (8 cenas ~58s): gancho forte, curva progressiva SVG, "
            "fluxograma de liquidez e imposto, extrato linha a linha e fechamento cheio sem espaços vazios."
        ),
        "payload": {
            "topic": "Quanto R$ 10.000 rendem em 12 meses na Poupança vs CDB 100% CDI",
            "reel_preset": "motion_explainer",
            "direction_mode": "motion_explainer",
            "visual_style": "editorial_split_dark",
            "bgm_track": "calm_ambient",
            "scenes": [
                {
                    "index": 1,
                    "tag": "01 // GANCHO",
                    "headline": "R$ 10.000 parados na ==Poupança== custam caro em 1 ano",
                    "highlight_value": "R$ 10.000",
                    "sub_label": "Comparativo líquido 12 meses • BCB",
                    "visual_component": "HeroThesisBoard",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "push_in",
                    "surface_theme": "dark",
                    "media_query": "Banco Central do Brasil Brasilia building",
                    "sfx": "pop",
                    "visual_data": {"metric": "R$ 10.000", "caption": "Mesma segurança, resultados bem diferentes em 12 meses"},
                    "visual_beats": [
                        {"text": "A Poupança parece confortável, mas rende muito abaixo do CDI.", "trigger_word": "Poupança"},
                        {"text": "Vamos colocar os números reais do Banco Central na mesa.", "trigger_word": "números"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Deixar dez mil reais na Poupança parece seguro, mas custa dinheiro todos os meses.", "spoken_text": "Deixar dez mil reais na Poupança parece seguro, mas custa dinheiro todos os meses."},
                        {"display_text": "Olhe o que acontece quando colocamos os números oficiais do Banco Central lado a lado.", "spoken_text": "Olhe o que acontece quando colocamos os números oficiais do Banco Central lado a lado."},
                    ],
                },
                {
                    "index": 2,
                    "tag": "02 // A REGRA",
                    "headline": "Por que a Poupança ==trava== quando a Selic sobe",
                    "highlight_value": "TR + 0,5%",
                    "sub_label": "Regra oficial acima de 8,5% a.a.",
                    "visual_component": "MechanismFlow",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "pan_right",
                    "surface_theme": "paper",
                    "media_query": None,
                    "sfx": "whoosh",
                    "visual_data": {
                        "title": "O TETO DA POUPANÇA",
                        "nodes": [
                            {"title": "01. Selic acima de 8,5%", "detail": "Dispara o teto legal da caderneta de poupança", "badge": "Gatilho"},
                            {"title": "02. Rendimento travado", "detail": "Paga 0,5% ao mês + TR, sem acompanhar juros altos", "badge": "Teto"},
                            {"title": "03. Perda de eficiência", "detail": "CDB 100% CDI acompanha a Selic dia a dia", "badge": "Diferença"},
                        ],
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Sempre que a Selic passa de oito e meio por cento ao ano, a Poupança entra no teto de meio por cento ao mês mais TR.", "spoken_text": "Sempre que a Selic passa de oito e meio por cento ao ano, a Poupança entra no teto de meio por cento ao mês mais Tê Érre."},
                        {"display_text": "Enquanto isso, um CDB a 100% do CDI acompanha os juros de perto todos os dias úteis.", "spoken_text": "Enquanto isso, um CDB a cem por cento do CDI acompanha os juros de perto todos os dias úteis."},
                    ],
                },
                {
                    "index": 3,
                    "tag": "03 // A CURVA",
                    "headline": "O juro composto abre ==distância== mês a mês",
                    "highlight_value": "100% CDI",
                    "sub_label": "Evolução líquida em 12 meses",
                    "visual_component": "ProgressiveLineChart",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "push_in",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "tick",
                    "visual_data": {
                        "title": "EVOLUÇÃO LÍQUIDA EM 12 MESES",
                        "unit": "R$",
                        "points": [
                            {"label": "M0", "value": 10000},
                            {"label": "M4", "value": 10340},
                            {"label": "M8", "value": 10705},
                            {"label": "M12", "value": 11092},
                        ],
                        "secondary_points": [
                            {"label": "M0", "value": 10000},
                            {"label": "M4", "value": 10245},
                            {"label": "M8", "value": 10498},
                            {"label": "M12", "value": 10757},
                        ],
                        "threshold": {"value": 10757, "label": "Poupança R$ 10.757"},
                        "end_label": "R$ 11.092",
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Mesmo descontando o imposto de renda no resgate, a curva do CDB descola da Poupança mês após mês.", "spoken_text": "Mesmo descontando o imposto de renda no resgate, a curva do CDB descola da Poupança mês após mês."},
                    ],
                },
                {
                    "index": 4,
                    "tag": "04 // COMPARATIVO",
                    "headline": "A diferença real no ==rendimento líquido==",
                    "highlight_value": "10,92% a.a.",
                    "sub_label": "Já descontando o IR",
                    "visual_component": "ComparisonScale",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "pull_out",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "whoosh",
                    "visual_data": {
                        "items": [
                            {"label": "Poupança Tradicional", "value": 7.57, "display_value": "7,57% a.a.", "accent": False},
                            {"label": "CDB 100% CDI (líquido)", "value": 10.92, "display_value": "10,92% a.a.", "accent": True},
                        ]
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Na taxa líquida anual, o CDB entrega quase onze por cento, contra pouco mais de sete e meio da Poupança.", "spoken_text": "Na taxa líquida anual, o CDB entrega quase onze por cento, contra pouco mais de sete e meio da Poupança."},
                    ],
                },
                {
                    "index": 5,
                    "tag": "05 // EXTRATO",
                    "headline": "A conta linha por ==linha== no seu bolso",
                    "highlight_value": "+R$ 335",
                    "sub_label": "Simulação em 12 meses",
                    "visual_component": "ReceiptRollout",
                    "prop_id": None,
                    "transition": "dissolve",
                    "camera_move": "pan_down",
                    "surface_theme": "paper",
                    "media_query": None,
                    "sfx": "tick",
                    "visual_data": {
                        "title": "Resultado Líquido em 12 Meses",
                        "rows": [
                            {"label": "Aporte inicial", "value": "R$ 10.000"},
                            {"label": "Saldo na Poupança", "value": "R$ 10.757"},
                            {"label": "Saldo no CDB 100% CDI", "value": "R$ 11.092", "is_total": True},
                        ],
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "No fim de doze meses, são mais de trezentos e trinta reais extras sem correr risco na bolsa.", "spoken_text": "No fim de doze meses, são mais de trezentos e trinta reais extras sem correr risco na bolsa."},
                    ],
                },
                {
                    "index": 6,
                    "tag": "06 // SEGURANÇA",
                    "headline": "Liquidez diária ==D+0== e proteção do FGC",
                    "highlight_value": "FGC",
                    "sub_label": "Mesma garantia até R$ 250 mil",
                    "visual_component": "RateMagnifier",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "push_in",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "pop",
                    "visual_data": {
                        "nominal_label": "Resgate",
                        "nominal_value": "D+0",
                        "real_label": "Garantia FGC",
                        "real_value": "R$ 250 mil",
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "E o melhor: você mantém liquidez diária D+0 e a mesma cobertura do FGC até duzentos e cinquenta mil reais.", "spoken_text": "E o melhor: você mantém liquidez diária D mais zero e a mesma cobertura do FGC até duzentos e cinquenta mil reais."},
                    ],
                },
                {
                    "index": 7,
                    "tag": "07 // ESCADA",
                    "headline": "Onde encaixar na sua ==reserva==",
                    "highlight_value": "3 pilares",
                    "sub_label": "Critérios para não errar na escolha",
                    "visual_component": "SpotlightLadder",
                    "prop_id": None,
                    "transition": "camera_pan",
                    "camera_move": "pan_right",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "tick",
                    "visual_data": {
                        "title": "CHECKLIST DA RESERVA",
                        "items": [
                            {"title": "Liquidez imediata", "detail": "Prefira resgate no mesmo dia útil (D+0)", "badge": "Acesso"},
                            {"title": "Emissor sólido", "detail": "Banco com bom histórico e cobertura FGC", "badge": "Segurança"},
                            {"title": "Sem aniversário", "detail": "Rendimento diário evita perder juros ao sacar", "badge": "Eficiência"},
                        ],
                    },
                    "visual_beats": [],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Antes de aplicar, confira liquidez imediata, solidez do banco emissor e rendimento diário sem data de aniversário.", "spoken_text": "Antes de aplicar, confira liquidez imediata, solidez do banco emissor e rendimento diário sem data de aniversário."},
                    ],
                },
                {
                    "index": 8,
                    "tag": "08 // FECHAMENTO",
                    "headline": "Eficiência simples vence ==inércia==",
                    "highlight_value": "Reserva",
                    "sub_label": "Educação financeira prática",
                    "act_type": "ClosingCTA",
                    "act_payload": {
                        "engagement_question": "Sua reserva hoje rende 100% do CDI ou segue na Poupança?",
                        "cta_line": "Segue a Renda Simples para acompanhar o mercado sem ruído.",
                        "handle": "@rendasimplesbrasil",
                    },
                    "action_word": "reserva",
                    "sfx_cue": "pop",
                    "visual_component": "ClosingCTA",
                    "prop_id": None,
                    "transition": "dissolve",
                    "camera_move": "pull_out",
                    "surface_theme": "dark",
                    "media_query": None,
                    "sfx": "pop",
                    "visual_data": {
                        "badge": "RENDA SIMPLES • DADOS BCB",
                        "metric": "R$ 11.092",
                        "caption": "Salve este vídeo para revisar onde está a sua reserva de emergência.",
                    },
                    "visual_beats": [
                        {"text": "Pequenos ajustes na renda fixa se multiplicam ao longo dos anos.", "trigger_word": "reserva"},
                        {"text": "Salve e siga o Renda Simples para decisões com dados.", "trigger_word": "Renda"},
                    ],
                    "media_images": [],
                    "spoken_segments": [
                        {"display_text": "Sua reserva hoje rende 100% do CDI ou segue na Poupança?", "spoken_text": "Sua reserva hoje rende cem por cento do CDI ou segue na Poupança?"},
                        {"display_text": "Segue a Renda Simples para proteger sua carteira.", "spoken_text": "Segue a Renda Simples para proteger sua carteira."},
                    ],
                },
            ],
            "instagram_caption": (
                "Manter a reserva na Poupança custa centenas de reais por ano em rendimento perdido — sem ganhar segurança extra.\n\n"
                "Salve este comparativo para revisar sua liquidez diária.\n\n"
                "⚖️ Aviso Legal (CVM Resolução 20/2021): Conteúdo estritamente educativo com base em dados públicos oficiais do Banco Central do Brasil. Não constitui recomendação de investimento."
            ),
        },
    },
]


def ensure_default_reels_references(db: "PipelineDatabase") -> int:
    """Seeds starter benchmark Reels references once when `reels` refs are empty."""
    existing = db.list_editorial_references(fmt="reels", limit=1)
    if existing:
        return 0
    inserted = 0
    for item in DEFAULT_REELS_REFERENCES:
        db.save_editorial_reference(
            title=item["title"],
            fmt="reels",
            payload=item["payload"],
            theme_category=item["theme_category"],
            is_positive=item["is_positive"],
            editorial_notes=item["editorial_notes"],
        )
        inserted += 1
    return inserted
