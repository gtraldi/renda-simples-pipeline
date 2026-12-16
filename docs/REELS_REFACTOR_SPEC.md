# Especificação de Refatoração: Pipeline de Reels (`@rendasimplesbrasil`)

## 1. Contexto e Objetivo
Refatorar exclusivamente o fluxo de **Reels** do `renda-simples-pipeline` para entregar:
1. Qualidade visual editorial limpa e consistente com a identidade já validada nos posts `Radar` e `Carrossel` (paleta Carbono `#070D17`, Papel `#F6F5F1`, Lima `#B6F23C` cirúrgico, alerta `danger_rose`, tipografia `Plus Jakarta Sans` com `tabular-nums`).
2. Ritmo dinâmico de narrativa e movimento (micro-eventos visuais a cada 2.5s a 3.5s, ações visuais vinculadas à fala e encerramento obrigatório com CTA da marca).
3. Separação clara em **2 Presets Oficiais** (`editorial_news` e `motion_explainer`).
4. Custo operacional próximo de zero: 100% renderizado localmente em Remotion (React/SVG) usando apenas as APIs já ativas (Gemini, DeepSeek e Google AI Studio TTS).

---

## 2. Guardrails Duros (Escopo Protegido e Anti-Over-Engineering)

### 2.1 Arquivos e Fluxos Protegidos (NÃO ALTERAR)
Não modificar lógica, layouts ou quebrar testes de:
- `remotion/src/compositions/CarouselSlideComposition.tsx`
- `remotion/src/compositions/RadarPostComposition.tsx`
- `src/data/bcb_client.py`
- `src/script/phonetic_normalizer.py`
- `web/app.js` e `web/radar_ui.js` (não reescrever frontend; manter compatibilidade de payload com `src/web/api.py` e `web/reels_ui.js`).

### 2.2 Regras Anti-Over-Engineering (Obrigatórias)
1. **Inspecionar antes de criar:** Antes de editar qualquer módulo, ler integralmente `src/script/schemas.py`, `src/script/writers.py`, `src/script/motion_director.py`, `src/editor/voice_engine.py`, `src/render/motion_qa.py`, `src/render/remotion_runner.py`, `remotion/src/compositions/ReelsComposition.tsx` e `remotion/src/theme/tokens.ts`.
2. **Não empilhar camadas:** É proibido criar novos arquivos monolíticos ao lado de `DynamicVisuals.tsx`, `GenerativeMotionStage.tsx`, `ReelsMotionVisuals.tsx` e `UnifiedHeroLayouts.tsx`. Deve-se consolidar e remover legado não utilizado.
3. **Proibido criar DSLs ou motores de layout genéricos:** Não implementar motor de física customizado, nem pedir coordenadas `(x, y, w)` livres para LLMs. Use um catálogo fechado de atos tipados com layout determinístico em código.
4. **Zero dependências externas desnecessárias:** Não instalar bibliotecas pesadas de animação, não depender de fontes externas não empacotadas (manter `Plus Jakarta Sans` + fallback `ui-monospace` nativo apenas para metadados/logs de terminal) e não introduzir APIs pagas novas.
5. **Compatibilidade retroativa:** Manter normalização/alias para valores antigos de `direction_mode` (`explainer_editorial` -> `editorial_news`, `motion_graphics` -> `motion_explainer`) para não quebrar `web/reels_ui.js`, `src/web/api.py` ou briefs antigos no SQLite (`src/db/database.py`).

---

## 3. Problemas Atuais Mapeados (Raiz dos Bugs)
1. **Sequestro de cenas editoriais (`src/script/motion_director.py`):** O diretor atual sobrescreve 50% a 65% das cenas (inclusive cenas com `has_single_photo`) trocando por `GenerativeMotion`. Isso destrói fotos sangradas de impacto e encolhe imagens boas dentro de caixas com setas.
2. **Coordenadas livres por LLM (`x: 20..80, y: 18..82`):** Gerar geometria via LLM produz layouts estilo SmartArt e exige ~27 KB de remendos em `src/render/motion_qa.py`.
3. **Cenas estáticas e cards vazios:** Cenas de 8 a 10 segundos sem variação visual, ou caixas escuras vazias com 1 a 2 linhas de texto no meio da tela quando falta imagem.
4. **Animação apenas de entrada (sem ação/consequência):** `trigger_word` hoje só controla entrada de elementos; falta mudança de estado sincronizada dentro da cena (`action_word`), como zoom no trecho de um print, carimbo batendo, pilar rachando, dominós caindo ou curva quebrando.
5. **Prints sem direção de câmera:** Imagens e prints anexados entram inteiros e estáticos, difíceis de ler no celular.
6. **Colisão de Safe Zone e poluição simultânea:** Legenda karaokê colidindo com badges/títulos, elementos muito próximos do rodapé do Instagram (onde ficam @, descrição e áudio) e excesso de headers/barras competindo em cenas de foto sangrada.
7. **Roteiro com cadência de artigo e sem CTA final:** Frases longas deixam a voz do Google AI Studio monótona, e falta um bloco de fechamento padrão com pergunta de engajamento + convite para seguir `@rendasimplesbrasil`.
8. **Código morto no pipeline:** `src/data/higgsfield_broll.py`, `src/script/claude_client.py` e componentes Remotion legados geram ruído e fallbacks opacos.

---

## 4. Arquitetura Alvo: Os 2 Presets Oficiais

Padronizar o seletor `reel_preset: Literal["editorial_news", "motion_explainer"]` (com mapeamento automático a partir de `direction_mode` legado).

### Preset 1: `editorial_news` (Protagonismo de Mídia Sangrada e Evidência)
- **Caso de uso:** Notícias quentes, bastidores corporativos, fatos de mercado, formato Radar em vídeo.
- **Composição visual:** 60% a 75% das cenas usam mídia real (fotos sangradas em `cover` com ancoragem facial e Ken Burns, ou prints/notícias com pan & zoom focado).
- **Apoio analítico:** No máximo 1 a 2 atos gráficos/causais no meio do vídeo para ilustrar mecanismo ou impacto.
- **Trava dura:** `motion_director.py` NUNCA pode sobrescrever cenas com mídia anexada (`has_single_photo`, `FullBleedEditorial`, `EvidenceSpotlight`, `MultiImageGrid`) com diagramas genéricos de caixas.

### Preset 2: `motion_explainer` (Protagonismo de Metáforas Visuais e Dados)
- **Caso de uso:** Conceitos financeiros, teses, risco estrutural, indicadores, comparativos e educação de mercado.
- **Composição visual:** 70% a 100% das cenas usam atos vetoriais/tipográficos de tela cheia com ação sincronizada à fala (pode usar foto pontual em gancho ou evidência se o brief fornecer mídia).
- **Trava dura:** Proibido gerar "card de título vazio" como preenchimento. Toda cena conceitual precisa usar um ato semântico tipado com mudança de estado (`action_word`).

---

## 5. Especificação de Roteiro, Ritmo, Contrato e QA (Backend Python)

### 5.1 Regras de Roteiro (`config/reels_director_guidelines.md` e `src/script/writers.py`)
Atualizar as diretrizes e prompts do roteirista com 4 travas obrigatórias:
1. **Cadência para TTS dinâmico (Google AI Studio):**
   - Média de **6 a 12 palavras por frase**.
   - Priorizar contraste retórico curto para gerar pausas naturais e ênfase na voz (ex.: *"Não foi um produto. Foi uma pessoa."* / *"Isso não é ruído. É risco precificado."*).
   - Proibido redigir parágrafos expositivos longos com cara de artigo lido.
2. **Duração alvo:** Padrão de **40s a 65s** (máximo 90s apenas se o brief pedir aprofundamento explícito).
3. **Micro-beats obrigatórios:** Nenhuma cena pode passar de **3.5 segundos sem mudança visual relevante**. Cenas entre 4s e 8s devem declarar explicitamente `action_word` (mudança de estado no meio da cena) ou ser divididas em 2 cenas consecutivas de atos diferentes.
4. **Encerramento obrigatório (`ClosingCTA`):**
   - Última cena do vídeo (4s a 5.5s).
   - Estrutura em 2 batidas faladas:
     1. Pergunta curta de engajamento vinculada ao tema (gera comentários).
     2. CTA direto ligado à proposta de valor do perfil (ex.: *"Segue a Renda Simples para acompanhar o mercado sem ruído e proteger sua carteira."*).
   - Proibido encerrar o roteiro apenas com aviso legal seco ou corte abrupto.

### 5.2 Contrato Tipado no Schema (`src/script/schemas.py` e `src/script/motion_director.py`)
- **Remover dependência de coordenadas livres `(x, y, w)` geradas por LLM.**
- Substituir o schema frouxo de nós posicionados livremente por especificações tipadas por ato (`act_type` + payload estruturado específico do ato + `action_word: Optional[str]` + `sfx_cue: Optional[str]`).
- **Regra de honestidade factual mantida:** Nunca inventar números ou percentuais fora do brief; gráficos e barras devem respeitar mesma unidade/escala.
- **Resolução de `action_word` (sincronia resiliente):**
  - Reutilizar exatamente o mecanismo de alinhamento palavra-frame já existente entre `src/editor/voice_engine.py` e `ReelsComposition.tsx`.
  - Nunca escolher as 2 últimas palavras da fala como `action_word`.
  - **Fallback determinístico:** Se `action_word` não for encontrada nos timestamps do áudio, disparar a ação automaticamente em `45%` da duração em frames da cena.

### 5.3 Refatoração do QA (`src/render/motion_qa.py`)
Substituir lógicas frágeis de recálculo geométrico de caixas livres por validações determinísticas de qualidade:
1. Bloquear/corrigir repetição do mesmo `act_type` em cenas consecutivas.
2. Garantir que cenas > 4.0s tenham `action_word` ou micro-beat válido.
3. Garantir presença do ato `ClosingCTA` na última cena.
4. Validar honestidade numérica (nenhum percentual/valor inventado no visual fora do brief/fala).
5. Validar `reel_preset` (no `editorial_news`, garantir preservação das mídias anexadas).

---

## 6. Especificação Visual e de Motion (Remotion / TypeScript)

### 6.1 Consolidação de Diretórios
Isolar componentes usados por Carrossel/Radar sem quebrá-los e organizar os componentes de Reels de forma limpa:
- `remotion/src/components/reels/primitives/`: primitivas reutilizáveis.
- `remotion/src/components/reels/acts/`: catálogo fechado dos 8 atos oficiais.
- Remover arquivos/componentes mortos de `DynamicVisuals.tsx`, `GenerativeMotionStage.tsx`, `ReelsMotionVisuals.tsx` e `UnifiedHeroLayouts.tsx` somente após validar que não há imports ativos em Carousel, Radar ou Reels.

### 6.2 Safe Zone Rígida de Instagram Reels (`remotion/src/theme/tokens.ts` e `BrandShell.tsx`)
Canvas `1080x1920` com margens travadas em constante única:
- `SAFE_TOP = 180` (abaixo do notch/header do Reels).
- `SAFE_BOTTOM = 360` (acima do @, legenda do post e barra de áudio).
- `SAFE_RIGHT = 140` (na metade inferior, livre dos botões de curtir/comentar/compartilhar).
- `SAFE_LEFT = 72`.
- **Faixa exclusiva de legenda karaokê:** `y = 1360` até `y = 1520` (centralizada, com margem de respiro). Nenhum badge, card, gráfico ou manchete de ato pode invadir essa faixa.
- **Limpeza visual em cenas de foto sangrada:** Máximo de 2 elementos gráficos simultâneos sobre a foto (manchete curta + badge opcional). Remover barra de progresso fixa e headers poluídos sobre fotos full-bleed.

### 6.3 Primitivas Transversais (Física `spring`, nunca linear seco)
1. **`CameraKenBurns`**: Movimento contínuo obrigatório em fotos sangradas (ex.: scale `1.00 -> 1.07` ou pan suave, ancorado em `focal_y: 18..22%` para rostos).
2. **`AnimatedStamp`**: Carimbo diagonal (ex.: `ASSINADO`, `ALERTA`, `RISCO`, texto curto do tema) que entra na `action_word` com `spring` (`scale 1.5 -> 1.0`) + micro-shake (2px por 4 frames) + SFX `pop`.
3. **`HighlighterStrike`**: Marca-texto `#B6F23C` ou risco diagonal `danger_rose` animado via `strokeDashoffset` sobre palavra/frase-chave na `action_word`.
4. **`EditorialTicker`**: Faixa discreta opcional no topo seguro (`y = 130` ou acima da área ativa sem colidir) com rolagem suave de dados do tema em `tabular-nums`, usada principalmente no preset `motion_explainer`.

### 6.4 Catálogo Fechado dos 8 Atos Oficiais (100% Agnósticos de Tema)
Reaproveitar/evoluir os atos existentes onde já funcionam bem e padronizar todos sob a mesma interface de props:

1. **`FullBleedEditorial`** (evolução do `SplitMediaEditorial` / `MediaShowcase`):
   - Foto sangrada `cover` + `CameraKenBurns` + vinheta escura editorial `#070D17` + manchete limpa (4 a 10 palavras) + `AnimatedStamp` ou `HighlighterStrike` opcional na `action_word`.
2. **`EvidenceSpotlight`** (evolução do `GuidedEvidenceTour` / `NewsClipping`):
   - Recebe print/imagem anexada + `focus_region` (`top` | `center` | `bottom` ou foco configurável) + frase destacada.
   - 0s a 1.0s: visão geral da evidência com sombra editorial; na `action_word` (ou a partir de 1.0s): **pan & zoom suave direto para o trecho falado** + escurecimento leve do entorno + marca-texto animado.
3. **`MultiImageGrid`** (manter e refinar existente):
   - Quando a fala citar 2 a 4 entidades/pessoas/ativos com mídia, exibe todos e ilumina cada item no timestamp da fala.
4. **`KineticContrast`** (evolução do `KineticBeat`):
   - Tela cheia (Carbono `#070D17`, Papel `#F6F5F1` ou Lima `#B6F23C`), tipografia gigante em contraste.
   - Suporta premissa falsa riscada com `HighlighterStrike` para revelar a premissa real na `action_word`.
5. **`DominoChain`** (novo ato causal):
   - 3 a 4 blocos verticais rotulados com substantivos reais do tema.
   - Na `action_word`, inclinam e derrubam em cascata sequencial via `spring` com SFX sincronizado.
6. **`StressFracture`** (novo ato de dependência/vulnerabilidade):
   - Pilar/estrutura central sustentando um rótulo/carga principal do tema.
   - Na `action_word`, uma fissura SVG percorre o pilar com micro-shake e destaca o ponto de risco em `danger_rose` ou `#B6F23C`.
7. **`BreakingDataChart`** (evolução do `ProgressiveLineChart` / `AnimatedVersusDuel`):
   - Gráfico de linha ou barras com matemática honesta e unidades idênticas.
   - Suporta `action_word` como ponto de inflexão onde a curva/barra muda de cor, destaca o delta ou exibe alerta pontual.
8. **`TerminalRiskPanel`** (novo ato analítico técnico):
   - Painel limpo inspirado em terminal financeiro (Carbono `#070D17`, bordas sutis, `tabular-nums`): linhas de dependência/fatores entrando em sequência com SFX `tick` + barra de status/intensidade animada na `action_word` (usar escala qualitativa quando não houver percentual factual no brief).
9. **`ClosingCTA`** (ato obrigatório de fechamento):
   - Pergunta curta de engajamento em destaque + bloco limpo com logo da marca (`assets/brand/`), `@rendasimplesbrasil` e chamada para seguir + aviso educativo discreto fora da zona morta inferior.

### 6.5 Sound Design (SFX) e Mixagem de Áudio
- Usar os arquivos existentes em `assets/sfx/` (`whoosh.wav`, `pop.wav`, `tick.wav`) e `assets/bgm/`.
- Disparar automaticamente:
  - `whoosh.wav` (volume sutil) na troca de ato/superfície.
  - `pop.wav` na `action_word` (carimbos, dominós, fissura, quebra de gráfico).
  - `tick.wav` na entrada sequencial de itens no `TerminalRiskPanel` ou contadores.
- Garantir ducking da BGM sob a narração para manter a voz 100% nítida.

---

## 7. Plano de Execução em 4 Fases (Executar 1 Fase por Vez)

### Fase 1: Auditoria e Limpeza de Dívida Técnica
- Remover `src/data/higgsfield_broll.py` e `src/script/claude_client.py` + limpar referências em `src/script/ai_orchestrator.py`, `src/web/api.py`, `.env.example` e testes.
- Mapear imports de `CarouselSlideComposition.tsx`, `RadarPostComposition.tsx` e `ReelsComposition.tsx` em relação aos arquivos em `remotion/src/components/`.
- Isolar dependências estáticas (Carousel/Radar) e preparar estrutura `remotion/src/components/reels/{primitives,acts}/`, deletando código comprovadamente morto.
- **Gate de conclusão:** `pytest` verde + `npm --prefix remotion run build` (ou checagem TypeScript `npx --prefix remotion tsc --noEmit`) sem erros + zero regressão em Carousel/Radar.

### Fase 2: Presets, Ritmo de Roteiro, Contrato Tipado e QA
- Atualizar `config/reels_director_guidelines.md`, `src/script/schemas.py`, `src/script/writers.py`, `src/script/motion_director.py`, `src/script/mock_writers.py` e `src/render/motion_qa.py`.
- Implementar `reel_preset` (`editorial_news` | `motion_explainer`) com alias para `direction_mode` legado.
- Eliminar geração de coordenadas `(x, y, w)` livres no `motion_director.py`, adotando o catálogo tipado com `action_word` e `ClosingCTA` obrigatório.
- Atualizar testes de schema, roteiro, diretor e QA.
- **Gate de conclusão:** `pytest` 100% verde + rodar geração dry-run/mock de 1 payload `editorial_news` e 1 payload `motion_explainer` validando JSON contra o schema (incluindo frases curtas, preservação de mídia no editorial e `ClosingCTA` presente).

### Fase 3: Catálogo de Primitivas e Atos no Remotion
- Implementar/consolidar as 4 primitivas e os atos oficiais em `remotion/src/components/reels/` e conectar no `ReelsComposition.tsx`.
- Garantir sincronia de `action_word` via timestamps do áudio com fallback determinístico em 45% da cena.
- Garantir que `ReelsComposition.tsx` não contenha fallbacks para caixas pretas genéricas vazias.
- **Gate de conclusão:** `npx --prefix remotion tsc --noEmit` limpo + renderizar 2 vídeos de validação (1 `editorial_news` e 1 `motion_explainer`) via `remotion/render-job.mjs` ou runner local sem erros de runtime.

### Fase 4: Safe Zones, SFX, Integração Web Leve e Regressão Final
- Travar constantes de Safe Zone em `remotion/src/theme/tokens.ts` e garantir zero colisão entre legenda karaokê, badges e zona morta inferior do Instagram.
- Conectar disparos de SFX (`whoosh`, `pop`, `tick`) por evento/ato e revisar volume/ducking da BGM.
- Se necessário, expor os 2 presets (`editorial_news` e `motion_explainer`) de forma limpa em `web/reels_ui.js` / `src/web/api.py` sem mexer no restante da UI.
- Rodar suíte completa de testes + verificação final de render.
- **Gate de conclusão:** `pytest` 100% verde + TypeScript limpo + 2 MP4s finais gerados e conferidos quanto a safe zone, SFX e ritmo.

---

## 8. Evolução Arquitetural: Full-Canvas, Variedade Real, Visual Critic e Arte Sob Demanda

### Fase 3B — Refinamento Visual Full-Canvas, `layout_variant` e Roteamento de Mídia
**Objetivo:** Eliminar a "síndrome do card retangular centralizado", corrigir colisões geométricas detectadas na inspeção visual dos MP4s da Fase 3 e dar silhueta vertical 9:16 própria a cada ato.

1. **Silhuetas Full-Canvas (`y: 220..1320`) em vez de cards pequenos:**
   - Proibido encapsular `BreakingDataChart`, `DominoChain`, `StressFracture`, `TerminalRiskPanel` e `ClosingCTA` em caixas pequenas no centro de 60% de fundo vazio.
   - Cada ato deve ocupar o palco vertical com geometria distinta: gráficos sangrados da base sem moldura de dashboard, tipografia monumental, divisões de tela 50/50, pilha assimétrica e terminal full-stage.
2. **Campo `layout_variant` no `act_payload` (com default determinístico):**
   - `BreakingDataChart`: `vertical_bars` | `divergence_curve` (curva ampla com área sombreada entre séries e callout grande do delta) | `split_duel` (tela dividida proporcional).
   - `KineticContrast`: `strike_reveal` | `split_contrast` (50/50 de cor) | `monumental_stat` (métrica gigante preenchendo o palco).
   - `DominoChain`: `tilting_row` (com padding superior rígido para o bloco 01 NUNCA tocar o título) | `vertical_cascade` (cascata vertical 9:16).
   - `StressFracture`: `pillar_crack` (pilar estrutural grande, altura >= 520px, com fratura completa e separação física + micro-shake em `action_frame`; proibido caixinha pequena com traço de 15px) | `scale_tilt` (balança vetorial ampla inclinando com peso).
   - `motion_director.py` e `mock_writers.py` devem alternar `layout_variant` para nunca repetir a mesma composição no mesmo vídeo.
3. **Correções geométricas obrigatórias:**
   - `MultiImageGrid`: substituir 3 fatias verticais espremidas por layout 9:16 respirável (1 destaque largo no topo + 2 cards embaixo, ou lista vertical escalonada), sem mutilar imagens horizontais.
   - `EvidenceSpotlight`: pan & zoom suave respeitando os limites da imagem para nunca cortar palavras nas bordas laterais, com destaque visível na frase-chave.
   - `ClosingCTA`: ampliar presença vertical da pergunta de engajamento + lockup `@rendasimplesbrasil`.
4. **Roteamento rígido foto vs. screenshot (`src/data/media_inspector.py`, `src/web/media_scoping.py`, `src/render/motion_qa.py`):**
   - Screenshots/prints com texto (tweets, manchetes, tabelas) NUNCA podem ser atribuídos a `FullBleedEditorial` (que aplica `cover` e corta texto nas bordas) — rotear exclusivamente para `EvidenceSpotlight`.
   - Garantir que o script de validação use mídia coerente com o brief (sem vazar imagens de outro brief).

---

### Fase 5 — Visual Critic (Contact Sheet + JSON Patch) e Arte Editorial Sob Demanda (`EditorialVisual`)
**Objetivo:** Elevar originalidade por tema e confiabilidade visual antes do render final mantendo custo alvo de US$ 0,10 a US$ 0,25 por vídeo, sem permitir que LLMs escrevam código TSX em runtime.

#### 5.1 Pre-render de Contact Sheet (`remotion/render-job.mjs` + `src/render/remotion_runner.py`)
- Adicionar modo `--mode=contact-sheet` no `remotion/render-job.mjs` reaproveitando o bundle único do Remotion.
- Renderizar via `renderStill` exatamente **2 frames por cena** em resolução média (`540x960` para velocidade):
  - `Frame A`: `scene.startFrame + 18` (estado de entrada estabilizado).
  - `Frame B`: `scene.actionFrame + 18` (estado pós-clímax/consequência).
- Montar no Python (Pillow) 1 ou 2 grades numeradas (`contact_sheet.jpg`) rotulando cada célula (`C1-A`, `C1-B`, `C2-A`, `C2-B`...) salvas no diretório do job.

#### 5.2 Visual Critic (`src/render/visual_critic.py` + `src/script/gemini_client.py`)
- Adicionar método multimodal no `gemini_client.py` (registrado no `api_monitor.py`) enviando `contact_sheet.jpg` + resumo estruturado do `ReelsScript` (JSON) para Gemini Flash Vision.
- **Permissões estritas (JSON Patch apenas — NUNCA editar código):** o Crítico avalia 5 critérios objetivos e retorna um schema Pydantic `VisualCriticReview` (`approved: bool`, `issues: list[...]`, `patches: list[SceneVisualPatch]`):
  1. Colisão visual ou invasão da faixa de legenda/safe zone.
  2. Texto cortado nas bordas (ex.: print em `FullBleedEditorial` -> trocar para `EvidenceSpotlight` ou ajustar `focus_region`).
  3. Incoerência semântica entre a imagem renderizada e a fala/tópico da cena (sinalizar `replace_media_query` para nova busca).
  4. Monotonia visual (3+ cenas seguidas com mesma `surface` ou `layout_variant` -> alternar `dark`/`paper`/`lime` ou variante).
  5. Headline excessivamente longa quebrando o respiro -> sugerir encurtamento mantendo sentido factual.
- **Trava de custo e latência:** executar **no máximo 1 rodada** de revisão + patch por render (configurável por flag `enable_visual_critic: bool = True`, desligável em dry-runs/testes), rodar `audit_and_autofix_reels_payload` após aplicar o patch e só então executar o `renderMedia` final do MP4.

#### 5.3 Originalidade por Tema: Ato `EditorialVisual` (Slot de Arte Sob Demanda)
- Em `motion_explainer` (ou em cenas sem foto real no `editorial_news`), permitir no máximo **1 a 2 cenas por vídeo** com o ato `EditorialVisual` (`act_payload`: `visual_concept`, `headline`, `caption_tag`, `stamp_text`, `surface`, `image_path`).
- Quando `image_path` não for fornecido, gerar a imagem editorial via `gemini_client.py` (registrada no `api_monitor.py`) usando um prompt de direção de arte travado na identidade do perfil (estética editorial minimalista, alto contraste, fundo Carbono `#070D17` ou Papel `#F6F5F1`, único acento Verde-Lima `#B6F23C`, zero texto dentro da imagem gerada) e salvar na pasta de mídia do brief.
- No Remotion (`remotion/src/components/reels/acts/EditorialVisual.tsx`), animar essa arte dentro de um palco blindado usando `CameraKenBurns` + `HighlighterStrike` / `AnimatedStamp` em `action_frame`.
- Proibido usar os PNGs 3D legados de `assets/props/`.

### Fase 3C — Dinamismo Visual Contínuo, Transições e Higiene de Dados
**Objetivo:** Eliminar a sensação de "anima em 0,5s e congela por 3,5s", dar profundidade editorial ao fundo e impedir que lixo de metadado/truncamento vaze para o vídeo renderizado.

1. **Movimento Contínuo e Profundidade (`FluidCameraWorld.tsx` + `ReelsComposition.tsx`):**
   - Adicionar camada de atmosfera editorial discreta e animada atrás dos atos conceituais (dot-grid ou linhas sutis com deslocamento contínuo + halo radial suave no foco, adaptados às superfícies `dark`/`paper`/`lime`).
   - Aplicar micro-drift contínuo de câmera (`scale 1.00 -> 1.035`) ao longo de 100% da cena para nenhuma tela parecer slide estático.
   - Isolar cada cena em container com `overflow: hidden` (ou corte seco limpo em inversão de superfície) para impedir que badges da cena seguinte vazem sobre a cena anterior na transição.
2. **Progressão Viva até o Fim da Cena (proibido congelar após 0,5s):**
   - `BreakingDataChart`: barras mais esguias (evitando blocos largos quase quadrados), contadores numéricos vivos rolando até o valor final e destaque claro do delta/gap em `action_frame`; em `divergence_curve`, desenhar a trajetória de `M0` a `M12` progressivamente ao longo de ~75% da cena com ponto luminoso na ponta.
   - `EvidenceSpotlight`: pan & zoom perceptível (`1.00 -> 1.20` com clamp seguro contra corte lateral) + vinheta focada + `HighlighterStrike` em `action_frame`.
   - `FullBleedEditorial`: `CameraKenBurns` mais visível (`1.00 -> 1.12`), entrada escalonada da manchete e parallax leve entre imagem e texto.
   - `KineticContrast`: compactar o respiro vertical no `strike_reveal` (sem vazio morto entre badge, bloco central e apoio).
   - `ClosingCTA`: entrada escalonada (pergunta → lockup `@rendasimplesbrasil` → pulso sutil no CTA em `action_frame`).
3. **Higiene de Labels e Captions (`config/reels_director_guidelines.md`, `motion_qa.py` e atos TSX):**
   - Proibido exibir nomes de arquivo ou slugs como legenda de mídia (rejeitar strings com `_`, extensão ou formato slug; omitir a etiqueta se não houver legenda editorial humana).
   - Proibido truncamento que corte palavras no meio ou deixe parênteses abertos (cortar apenas em fronteira limpa e instruir o roteirista/diretor a usar rótulos curtos sem traduções longas entre parênteses).