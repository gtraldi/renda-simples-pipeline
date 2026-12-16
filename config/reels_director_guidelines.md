# Diretrizes do Diretor de Reels (`@rendasimplesbrasil`)

> Guia 100% agnóstico de tema (renda fixa, macroeconomia, bolsa, impostos, câmbio, empresas brasileiras e globais, decisões financeiras).

## 1. Os 2 Presets Oficiais (`reel_preset`)
1. **`editorial_news` (Protagonismo de Mídia Sangrada e Evidência):**
   - Ideal para notícias quentes, bastidores corporativos, fatos de mercado e formato Radar em vídeo.
   - 60% a 75% das cenas usam mídia real combinando `FullBleedEditorial` (foto sangrada), `EvidenceSpotlight` (pan & zoom em print/evidência) e `MultiImageGrid` (2–4 entidades).
   - No máximo 1 a 2 atos gráficos/causais no meio do vídeo para ilustrar mecanismo ou impacto.
   - **Trava dura:** NUNCA sobrescrever foto única, print ou evidência anexada com diagrama de caixas.
2. **`motion_explainer` (Protagonismo de Metáforas Visuais e Dados):**
   - Ideal para conceitos financeiros, teses, risco estrutural, indicadores, comparativos e educação de mercado.
   - 70% a 100% das cenas usam atos vetoriais/tipográficos de tela cheia com ação sincronizada à fala (`action_word`).
   - **Trava dura:** PROIBIDO gerar "card de título vazio" como preenchimento. Toda cena conceitual usa um ato semântico tipado com mudança de estado.

## 2. Regras Obrigatórias de Roteiro e Cadência (TTS Google AI Studio)
1. **Cadência curta e contrastada:**
   - Média de **6 a 12 palavras por frase**.
   - Priorize contraste retórico curto para gerar pausas naturais e ênfase na voz (ex.: *"Não foi um produto. Foi uma pessoa."* / *"Isso não é ruído. É risco precificado."*).
   - **Proibido** redigir parágrafos expositivos longos com cara de artigo lido.
2. **Duração alvo e quebra de cenas:**
   - Padrão de **40s a 65s** dividido em **8 a 11 cenas curtas** (proibido molde fixo de 6 cenas longas; máximo 90s apenas se o brief pedir aprofundamento explícito).
   - **Duração por cena entre 3.5s e 6.5s** (~8 a 15 palavras faladas por cena). Cenas acima de `6.5s` devem ser divididas em 2 cenas consecutivas de atos diferentes ou declarar múltiplos `visual_beats` (`sub_beats`) sincronizados além da `action_word`.
3. **Micro-beats obrigatórios (`<= 3.5s`):**
   - Nenhuma cena pode passar de **3.5 segundos** sem mudança visual relevante.
   - Cenas entre 4s e 6.5s devem declarar explicitamente `action_word` (palavra exata da fala que dispara a mudança de estado no meio da cena — **nunca** nas 2 últimas palavras).
4. **Encerramento obrigatório (`ClosingCTA`):**
   - Última cena do vídeo travada entre **4.0s e 5.5s** (~10 a 12 palavras faladas), sempre com `act_type: "ClosingCTA"`.
   - Estrutura em no máximo **2 frases curtas**:
     1. Pergunta curta de engajamento vinculada ao tema.
     2. Chamada opcional configurada em `config/brand.json` (`brand.cta_tagline`) ou convite direto para seguir `@rendasimplesbrasil` (sem bordões fixos de teste).
   - Proibido encerrar apenas com aviso legal seco ou corte abrupto.

## 3. Catálogo Fechado dos 9 Atos Oficiais (`act_type` + `act_payload` + `action_word` + `sfx_cue`)
- `FullBleedEditorial`: foto sangrada com Ken Burns + manchete limpa (4 a 10 palavras) + carimbo ou marca-texto na `action_word`.
- `EvidenceSpotlight`: print/documento/citação com pan & zoom direto para o trecho falado na `action_word`.
- `MultiImageGrid`: 2 a 4 pessoas, empresas ou ativos citados na fala, iluminando cada item no timestamp da fala.
- `KineticContrast`: tela cheia Carbono (`#070D17`), Papel (`#F6F5F1`) ou Lima (`#B6F23C`) com premissa falsa riscada revelando a premissa real na `action_word`.
- `DominoChain`: 3 a 4 blocos com substantivos reais do tema que tombam em cascata na `action_word`.
- `StressFracture`: pilar/estrutura central sustentando carga do tema que sofre fissura na `action_word`.
- `BreakingDataChart`: curva ou barras com matemática honesta e mesma unidade; ponto de inflexão na `action_word`.
- `TerminalRiskPanel`: painel financeiro em `tabular-nums` com linhas de fatores entrando em sequência (`tick`) e intensidade na `action_word` (usar escala qualitativa quando não houver % factual no brief).
- `ClosingCTA`: pergunta de engajamento + `@rendasimplesbrasil` + convite para seguir.

## 4. Honestidade Factual, Higiene de Rótulos e Tipografia
- **Nunca invente números ou percentuais** (`85%`, `100%`) fora do brief ou da fala.
- **Nunca compare unidades incompatíveis** no mesmo gráfico.
- **Rótulos curtos sem parênteses longos:** em `blocks`, `rows`, `highlight_phrase`, `load_label`, `pillar_label` e `entity_labels`, use rótulos diretos de 2 a 5 palavras, sem explicações ou traduções longas entre parênteses.
- **Proibido slug ou nome de arquivo em legendas de mídia:** nunca emita nomes de arquivo, extensões ou slugs (`jensen_huang_test`, `NVIDIA-CHART`, `foto_01.jpg`, `screenshot_...`) em `caption`, `source_label` ou `entity_labels`; omita o rótulo quando não houver legenda editorial humana limpa.
- **Tipografia única:** `Plus Jakarta Sans` (`tabular-nums` em números); zero `prop_id` 3D (`prop_id: null`).
