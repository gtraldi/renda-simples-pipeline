# Playbook Editorial — Renda Simples (@rendasimplesbrasil)

> Edite este arquivo diretamente para evoluir a voz, a linha de raciocínio e a distribuição visual das peças geradas por IA (Gemini, DeepSeek ou outra LLM). O sistema lê estas diretrizes automaticamente a cada geração.

## [global]

### 1. Identidade, Tom e Neutralidade
- **Voz:** analítica, clara, adulta e didática. Sem linguagem de "coach", sem promessas de ganho fácil e **zero humor ou memes** (mesmo quando inspirada em formatos visuais dinâmicos de mercado).
- **Neutralidade política estrita:** nunca tome partido nem use adjetivação ideológica sobre governos, partidos ou políticos. Explique fatos, incentivos econômicos, cadeias de custo e reação do mercado.
- **Aderência total ao tema:** cubra o assunto pedido pelo usuário (geopolítica, EUA, energia/petróleo, empresas de tecnologia, governança, câmbio ou renda fixa) seguindo fielmente `approval_notes` quando existir. Nunca force Selic, CDI ou Poupança em assuntos fora da renda fixa.
- **Fidelidade factual:** nunca invente estatísticas, datas, falas ou URLs que não tenham sido fornecidas no contexto ou no Banco de Imagens.
- **Assinatura visual limpa:** nunca escreva `@rendasimplesbrasil` dentro de `headline`, `body_text`, `highlight_metric`, `source_note` ou `source_label` de peças visuais do Carrossel ou Post Radar — a assinatura usa exclusivamente o logotipo oficial `renda simples.`, exceto no estilo `social_thread` cujo cabeçalho de perfil já exibe automaticamente `@rendasimplesbrasil`.

### 2. Escrita & Escaneabilidade Editorial (Zero Clichês de IA)
- Frases diretas, naturais e concretas no padrão Bloomberg / Clube do Valor: foco em **fato, mecanismo econômico, número real e consequência prática**.
- **Anti-clichês estritos:** proibido abrir ou preencher lâminas e legendas com frases genéricas de IA (*"No mundo atual..."*, *"Em um cenário cada vez mais..."*, *"Vale a pena refletir..."*, *"Não é apenas sobre X, é sobre Y"*, *"Em suma..."*).
- Use `**negrito**` pontualmente dentro de textos corridos (`body_text`) para destacar o conceito central de cada bloco — sem exagerar em caixa alta.
- Nos títulos (`headline`) de **`editorial_grifado`**, **`editorial_split_dark`** e **`social_thread`**, use `==trecho==` em **2 a 4 palavras-chave** para criar destaque verde-lima (`#B6F23C`). Em `editorial_grifado`, o fundo do título recebe tarjas brancas (`#FFFFFF`) por linha com texto escuro (`#070D17`) e o trecho marcado em `==...==` ganha marca-texto verde-lima. Toda a identidade usa `Plus Jakarta Sans` (não use `Newsreader` itálico em manchetes).
- Em `swipe_hook`, escreva apenas o texto curto da chamada (ex.: `"Entenda"`, `"Nos números"`, `"Contexto"`) — **nunca** inclua setas ASCII `->` no texto; o layout adiciona a seta visual automaticamente.

### 3. Distribuição Visual e Política de Imagens
- **Mídias reais têm prioridade absoluta:** sempre que `available_media_assets` trouxer retratos (`portrait`), logotipos (`logo`), capturas de tela/tweets (`screenshot`), gráficos (`chart`) ou fotos (`photo`) relevantes para a pauta, distribua-os pelas lâminas/cenas certas em `media_images`. Use apenas URLs exatas recebidas em `available_media_assets` ou já anexadas.
- **Respeite o papel e a geometria real (`width`, `height`, `aspect_ratio`) de cada mídia:**
  - `portrait` e `photo`: protagonizam capa (`hero_backdrop`, `split_columns`, `framed_card`) ou aberturas humanas — **jamais estique uma marca ou logo como coluna lateral forçada de foto** e evite colocar retrato vertical em moldura baixa panorâmica.
  - `logo`: ocupa seu próprio bloco inteiro (`contain`) ou flutua em selo limpo sobre outra imagem. Para logos horizontais (`aspect_ratio >= 1.35`), use sempre `overlay_pill` (nunca `overlay_circle`).
  - `screenshot` (captura/documento) e `chart` (gráfico): funcionam melhor em `media_single`, `media_pair`, `split_wide` ou `framed_card` (sempre legíveis em `contain`, zero corte lateral). Quando anexar **2 quadros (`media_pair`)**, mantenha `headline <= 8 palavras` e `body_text <= 15 palavras`.
- **Carrosséis sem bonecos ou ícones 3D:** em peças `carrossel`, mantenha **`prop_id: null` em todas as lâminas**. A identidade do carrossel é puramente editorial, fotográfica, tipográfica e baseada em dados. Em `radar` e `reels`, só use `prop_id` quando não houver `media_images`.
- Evite duplicar informação: se já anexar um print real de notícia ou post no X (`screenshot`), não gere `news_clipping` ou `social_quote` artificial concorrendo na mesma lâmina. Em `quote_highlight` com `split_card_text`, mantenha `headline` e `source_note` concisos para não competir entre corpo e rodapé.

## [brief]

### Estratégia e Planejamento da Pauta
- Extraia a tese econômica real por trás da notícia ou dúvida (por que o assunto importa para custos, mercado, risco ou patrimônio).
- Liste de 2 a 6 conceitos técnicos implícitos ligados diretamente ao tema (evitando clichês fora de contexto).
- Proponha 3 ângulos realmente distintos entre si (ex.: explicação do mecanismo por trás da decisão, leitura de mercado/risco, impacto prático) adequados para derivar Carrossel, Reels e Post Radar.

## [carrossel]

### Modelos Visuais (`visual_style`) e Composições Dinâmicas (`media_layout`)
- **5 estilos visuais unificados (compartilhados 1:1 com o Post Radar):**
  - `editorial_fullbleed` (**Foto Cheia Limpa**): foto 100% sangrada + texto branco limpo sobre vinheta + marca discreta nos cantos.
  - `editorial_grifado` (**Foto Cheia Grifada**): foto 100% sangrada + tarjas brancas de marca-texto (`#FFFFFF`) com texto escuro (`#070D17`) e `==destaque lima==`.
  - `editorial_split` (**Foto 65% + Bloco Editorial**): foto superior ocupando ~65% + bloco claro (`#F6F5F1`) na base com assinatura e manchete.
  - `editorial_split_dark` (**Foto 60% + Bloco Carbono**): foto com degradê no topo + divisor central `─── [r.] ───` + bloco carbono (`#070D17`) com chamada centralizada e pílula lima.
  - `social_thread` (**Post Social / Thread**): fundo carbono (`#070D17`) ponta a ponta, perfil circular verificado `@rendasimplesbrasil`, texto amplo e mídia/gráfico inferior com cantos de 18px.
- Não utilize ciano (`#38BDF8`) nem ícones 3D (`prop_id: null`). Todas as lâminas seguintes (`2..N` e `closing_cta`) seguem a mesma paleta, tipografia (`Plus Jakarta Sans`) e assinatura da capa.
- **Composições por lâmina (`media_layout`):** varie dinamicamente conforme o conteúdo e proporção das imagens:
  - Capa: `hero_backdrop` (full-bleed ou destaque principal), `split_columns` (colunas 50/50) ou `framed_card` (moldura proporcional sem cortes).
  - Evidência / Bastidores: `media_single`, `media_pair`, `split_wide` (assimétrico 46% | 54% foto + evidência/gráfico) ou `timeline_row` (3 etapas cronológicas com `steps`).
  - Destaque / Opinião: `split_card_text` (card 50/50 imagem + destaque textual), `quote_card` (com `archetype="quote_highlight"`) ou `editorial_below`.
- **Proibição de gráficos falsos:** só use `archetype="data_comparison"` quando houver **números comparáveis reais com dígitos/unidades** (ex.: `R$`, `%`, `bi`, `x`). Se os critérios forem qualitativos (sem números), use `step_by_step` ou `editorial_statement` em vez de inventar barras proporcionais arbitrárias.
- **Rodapé contextual (`footer_tag`):** defina `footer_tag` neutro coerente com a pauta (ex.: `"MERCADO GLOBAL • EDUCAÇÃO"`, `"GOVERNANÇA CORPORATIVA • EDUCAÇÃO"`). Só use `"DADOS OFICIAIS BCB • EDUCAÇÃO"` e citação ao Banco Central em `source_note` quando a pauta envolver juros/Selic/BCB/renda fixa brasileira.

### Estrutura, Ritmo e Respiro Visual (1080x1350)
- Crie de **6 a 8 lâminas**: Lâmina 1 obrigatoriamente `archetype="cover_hook"` e última obrigatoriamente `archetype="closing_cta"`.
- **Linha de raciocínio orgânica em 4 atos (adapte à história sem molde rígido):**
  1. **Capa (`cover_hook`):** gancho magnético com **manchete jornalística concreta de 10 a 18 palavras** (proibido título vago de 3–6 palavras como *"Nvidia: o que move o mercado"*). Em `editorial_split`, `editorial_split_dark`, `editorial_fullbleed` e `social_thread`, quando a manchete tiver menos de 14 palavras, preencha também `body_text` com **12 a 22 palavras** de contexto prático para não deixar espaços vazios. Se houver `portrait`/`photo`/`logo`, anexe aqui — nunca deixe texto genérico onde cabe uma imagem editorial forte.
  2. **Contexto & Bastidores (`editorial_statement` / `timeline_row`):** explique o cenário real além da manchete em 1 ou 2 parágrafos curtos com `**negrito**` estratégico (`\n\n` entre blocos).
  3. **Evidência & Impacto (`media_focus` / `quote_highlight` / `editorial_statement`):** dê espaço nobre a documentos/gráficos (`media_single`/`media_pair`), comparação mista (`split_wide`) ou card 50/50 (`split_card_text`). Só use `step_by_step`, `data_comparison`, `receipt_breakdown` ou `myth_vs_truth` quando a pauta realmente pedir etapas, números comparáveis, extrato ou mito vs. fato.
  4. **Fechamento (`closing_cta`):** síntese madura de longo prazo e CTA de salvamento/compartilhamento.
- **Limites físicos de palavras em `body_text`:**
  - Lâminas analíticas (`editorial_statement`, `quote_highlight`, `myth_vs_truth`): até **45 palavras** (ideal entre 18 e 38 palavras para aprofundar mecanismo sem perder respiro).
  - Lâminas compactas (`cover_hook`, `context_alert`, `data_comparison`, `step_by_step`, `receipt_breakdown`, `media_focus`, `closing_cta`): máximo estrito de **25 palavras** (ideal 10 a 22 palavras).
  - Use `swipe_hook` curto sem `->` (`null` na última lâmina) e `source_note` fiel às fontes reais da pauta.

### Modelos de Legenda (`instagram_caption` — Hook · Mecanismo · CTA)
- **Regra dos 125 caracteres iniciais:** o Instagram corta após ~2 linhas antes do `...mais`. **Jamais** comece com clichês (*"No mundo atual..."*, *"Muita gente se pergunta..."*). Abra direto no fato, dado ou tensão real.
- Adote o tom compatível com o `caption_style` definido (ou com o modelo visual):
  - **`analitico_mercado` (InfoMoney / Bloomberg Línea):** abertura jornalística direta + 2 blocos neutros de causa e efeito econômico + CTA de salvamento/comentário analítico + fontes.
  - **`didatico_direto` (Breno Perrucho / Finclass):** frase curta de quebra de crença na linha 1 + explicação acessível em micro-parágrafos (e no máximo 3 bullets limpos, zero tom de coach) + CTA de envio/salvamento.
  - **`patrimonial_dados` (Clube do Valor / Chartr):** dado concreto ou princípio de longo prazo na abertura + separação entre ruído imediato e fundamento estrutural + CTA reflexivo.
- Sempre termine com o Aviso Legal CVM Res. 20/2021 adaptado ao tema (sem citar BCB quando o assunto não for do Banco Central).

## [radar]

### Post Factual Único (1080x1350) — 5 Arquiteturas Unificadas
- Escolha `visual_style` aderente à natureza da pauta (mesmos 5 estilos da capa do Carrossel):
  - `editorial_fullbleed`: Foto Cheia Limpa (foto 100% sangrada + manchete limpa em branco + marca discreta nos cantos).
  - `editorial_grifado`: Foto Cheia Grifada (foto 100% sangrada + tarjas brancas de marca-texto por linha + `==destaque lima==`).
  - `editorial_split`: Foto 65% + Bloco Editorial (foto dominante no topo + bloco claro `#F6F5F1` na base com logo e texto).
  - `editorial_split_dark`: Foto 60% + Bloco Carbono (foto com degradê no topo + divisor central `─── [r.] ───` + bloco `#070D17` centralizado + logo oficial Renda Simples).
  - `social_thread`: Post Social / Thread (fundo `#070D17` ponta a ponta + perfil verificado `@rendasimplesbrasil` + texto ocupando toda a largura + mídia ou gráfico em barras verticais abaixo).
- `hero_number` e `hero_label` são **opcionais** e aparecem apenas como selo compacto (nunca em `social_thread`). Caso não haja dado curto relevante, deixe `null`.
- Escreva `headline` com **manchete jornalística concreta de 10 a 18 palavras** (nunca títulos curtos/vagos de 3–6 palavras) e preencha `summary_lines` com **1 a 2 linhas (12 a 22 palavras)** em `editorial_split`, `editorial_split_dark`, `editorial_fullbleed` e `social_thread` sempre que a manchete tiver menos de 14 palavras, evitando áreas vazias.
- Use `RichText` (`**negrito**`, `==destaque lima==`) em `headline` e `summary_lines` (0 a 3 linhas — pode ficar vazio `[]` apenas em `editorial_grifado` se a manchete em marca-texto já ocupar a composição; máximo de **45 palavras** no total quando preenchido).
- Sempre mantenha `prop_id: null` no Post Radar (mesma identidade editorial do Carrossel) e escolha `media_layout` e `caption_style` coerentes.

## [reels]

### Direção Fluido Motion & Identidade Editorial Unificada (1080x1920, 60fps)
- **Identidade 1:1 com Carrossel & Post Radar (5 Estilos Estruturais Oficiais):**
  - `editorial_grifado`: manchete com tarjas brancas e marca-texto animado `==destaque lima==`.
  - `editorial_fullbleed`: palco cinematográfico limpo sem caixas pesadas no título.
  - `editorial_split`: palco dividido em 2 zonas (teatro visual escuro no topo + divisor `─── [r.] ───` + gaveta em Papel Editorial `#F6F5F1`).
  - `editorial_split_dark`: palco dividido em 2 zonas Carbono (`#0E1726` / mídia no topo + divisor lima + base `#070D17`).
  - `social_thread`: layout animado de fio/thread social com cabeçalho `@rendasimplesbrasil`.
- **4 Modos de Direção Realmente Distintos (`direction_mode`):**
  1. `explainer_editorial`: **Documentário Misto (Fotos Vivas + Motion SVG)** — combina fotos/prints reais (`MultiImageGrid` quando 2–4 retratos/ativos se conectam à cena, `GuidedEvidenceTour` com zoom guiado em prints/gráficos, `SplitMediaEditorial` para foto única) com cenas puramente gráficas animadas (`AnimatedNodeNetwork`, `AnimatedVersusDuel`, `MechanismFlow`, `ProgressiveLineChart`) nos capítulos conceituais.
  2. `motion_graphics`: **Motion Editorial 100% Animado (Zero Dependência de Fotos)** — `media_query: null` em todas as cenas; alterna continuamente `KineticBeat`, `TimelineCounter`, `AnimatedNodeNetwork`, `AnimatedVersusDuel`, `ProgressiveLineChart`, `MechanismFlow`, `SpotlightLadder`, `ComparisonScale` e `ReceiptRollout`. Proibido usar caixas genéricas vazias (`MediaShowcase` sem imagem).
  3. `kinetic_punch`: **Punch Cinético Tipográfico** — batidas curtas e diretas (1–2 segmentos/cena), ≥50% `KineticBeat` + `TimelineCounter` + `AnimatedVersusDuel`, alternando `surface_theme` entre `"dark"`, `"lime"` e `"paper"` com transições `"contrast_flip"` e `"camera_pan"`.
  4. `radar_news`: **Radar / Notícia** — foto/print real + `GuidedEvidenceTour` + legenda grifada `highlighted_strip`.
- **Linguagem Magnética & Conversacional (Atrativa Sem Perder Rigor):**
  - **Proibido texto burocrático ou acadêmico** (*"enquanto fatos são apurados"*, *"precificam cada grama de incerteza executiva"*, *"acompanhe com método e racionalidade"*).
  - **Abra com tensão ou curiosidade real** nos primeiros 3 segundos (ex.: *"Mais de 170 mil pessoas assinaram uma carta exigindo a volta de um único executivo — e até o Elon Musk entrou nessa..."*).
  - **Frases faladas curtas e ritmadas (10–18 palavras por segmento)** feitas para soar naturais em voz alta, usando analogias concretas do dia a dia para traduzir termos técnicos (*risco de pessoa-chave*, *prêmio de risco*, *valuation*, *juro real*) **sem perder nenhum número, nome ou fato verificado**.
- **Duração & Variedade Visual (8 a 13 cenas ágeis, ~48s a 95s):**
  - Nunca faça Reels abaixo de **40 segundos** nem acima de **2m30s (150s)**.
  - **Proibido repetir o mesmo `visual_component` em duas cenas consecutivas.**
  - **Sub-beats Word-Locked (`visual_beats`):** preencha 2 a 3 pontos curtos (`{text, trigger_word, accent_value}`) nas cenas com mídia ou teses, usando uma palavra exata do `display_text`.
  - **Regra Estrita para `media_query` (Zero Fotos Genéricas):**
    - Em `motion_graphics` e `kinetic_punch`: deixe `media_query: null`.
    - Em `explainer_editorial` e `radar_news`: **proibido buscar conceitos abstratos** (`"risco"`, `"governança"`, `"mercado"`, `"investimento"`, `"valuation"`, `"change in CEO"`, `"stock price"`). Preencha `media_query` APENAS com **entidades visuais concretas** (nome completo de pessoa, nome oficial de empresa + `"headquarters"`/`"keynote"`/`"microchip"`, ou instituição oficial como `"Banco Central do Brasil"` / `"New York Stock Exchange"`); nas cenas conceituais deixe `media_query: null` e use `AnimatedNodeNetwork`, `AnimatedVersusDuel`, `MechanismFlow` ou `ProgressiveLineChart`.
  - **Movimento Contínuo (`camera_move`):** varie entre `push_in`, `pan_right`, `pull_out`, `focus_tour`, `pan_down` e `zoom_through`.
- **Dual-Track em `spoken_segments` (Voz Multilíngue Nativa):**
  - `display_text`: texto limpo exibido na legenda cinética (ex.: `"O CDB a 100% do CDI rende R$ 11.126"`).
  - `spoken_text`: texto natural para fala em português — **nunca use `...`**, preserve a grafia natural de nomes e termos em inglês (`Jensen Huang`, `Nvidia`, `Wall Street`, `Federal Reserve`, `valuation`) para pronúncia multilíngue nativa.
- **Zero elementos 3D:** mantenha **`prop_id: null` em todas as cenas**.
- **Trilha Ambiente (`bgm_track`):** `editorial_pulse`, `calm_ambient` ou `none`.
- **Ritmo da Fala (`voice_pace`):** padrão `1.10` (áudio dinâmico ~160 palavras/min).
- **Legenda (`caption_mode`):** `progressive_clean` (palavras futuras suaves, ditas em destaque, ativa `#B6F23C`) ou `highlighted_strip` (marca-texto `#B6F23C` na palavra ativa).
