# Renda Simples Content Engine (`@rendasimplesbrasil`) — Contrato Operacional

Este repositório implementa o motor local de produção de conteúdo educativo financeiro da marca **Renda Simples** (`@rendasimplesbrasil`), estruturado em **1 Núcleo Editorial (`Brief`) $\rightarrow$ N Entregáveis (`carrossel` | `radar` | `reels`)**.

---

## 1. Identidade Editorial & Guardrails Inegociáveis

1. **Tom de Voz:** Calmo, adulto, empático e didático (ritmo médio de ~2,3 palavras/s no Reels). Sem agressividade de "coach", sem promessa de enriquecimento rápido, sem clickbait enganoso.
2. **Neutralidade Política Estrita:** Nunca citar partidos, presidentes, ministros ou juízos político-ideológicos. Foco 100% em matemática financeira, regras contratuais e eficiência líquida.
3. **Zero Taxas Hardcoded:** Todo dado macroeconômico (Selic Meta `432`, CDI `4389`, IPCA 12m `13522`, IPCA mensal `433`, Poupança `195`) deve vir em tempo real de `src/data/bcb_client.py`. Se a API do BCB estiver fora, a geração deve falhar explicitamente.
4. **Compliance CVM (Resolução 20/2021):** Toda peça e legenda (`caption.txt`) deve explicitar que o conteúdo é estritamente educativo baseado em dados públicos oficiais do Banco Central do Brasil e não constitui recomendação personalizada de investimento.
5. **Paleta Light Theme Obrigatória (Default):**
   - Fundo papel: `#F7F8FA`
   - Cards elevados: `#FFFFFF` (borda `#CBD5E1`)
   - Texto / Títulos / Estrutura: `#0B1F3A` (Deep Navy) e `#1E3A5F` (Slate)
   - Destaque / Ênfase / Legenda Cinética: `#B6F23C` (Brand Lime)
   - Tipografia: `Plus Jakarta Sans` (display/corpo) e `JetBrains Mono` (taxas, R$, badges).
6. **Regras por Formato:**
   - **Carrossel (`1080x1350`, 4:5):** 6 a 8 lâminas; máximo estrito de **25 palavras no corpo de cada lâmina**; margem interna mínima de `80px`; nunca passa por TTS ou vídeo; sempre gera `preview_grid.png` e `caption.txt`.
   - **Post Radar (`1080x1350`, 4:5):** Factual e jornalístico para dados do dia (Copom, IPCA, Focus); nunca passa por TTS.
   - **Reels (`1080x1920`, 9:16, 60fps):** Zonas Seguras estritas (`X: 80..920px`, `Y: 240..1480px`); **áudio contínuo único** (`master_narration.mp3`) sem cortes ou sobreposição; sistema **Dual-Track** (`display_text` visual limpo vs. `spoken_text` normalizado foneticamente sem `...` e sem siglas literais como `CDB`).

---

## 2. Fluxo de Aprovação (Gates Humanos)

Nenhum entregável pode pular etapas no SQLite (`data/pipeline.db`):
1. `brief` $\rightarrow$ Cria um `brief` com taxas reais do BCB e 3 ângulos (`status = DRAFT`).
2. **Gate 1 (Você valida):** `approve-brief --brief-id <ID> --angle <1|2|3>` (`status = APPROVED`).
3. `draft` $\rightarrow$ Gera roteiro JSON estrito para `carrossel`, `radar` ou `reels` (`status = SCRIPT_DRAFT`).
4. **Ajuste Cirúrgico (opcional):** `edit-item --deliverable-id <ID> --index <K> --instruction "..."` altera apenas 1 lâmina/cena sem regerar as demais.
5. **Gate 2 (Você valida):** `approve-script --deliverable-id <ID>` (`status = SCRIPT_APPROVED`).
6. `render` $\rightarrow$ Renderiza os arquivos finais em `exports/<YYYY-MM-DD>/<slug>/` via Remotion (`status = RENDERED`).

---

## 3. Comandos Rápidos da CLI

Sempre execute usando o ambiente virtual `.venv/bin/python`:

```bash
# Sugerir pautas com base em notícias e BCB ao vivo
.venv/bin/python main.py radar-check

# Criar núcleo editorial (Brief + Matemática + 3 Ângulos)
.venv/bin/python main.py brief --topic "Poupança vs CDB 100% CDI com R$ 10.000" --amount 10000 --months 12

# Aprovar ângulo do Brief (Gate 1)
.venv/bin/python main.py approve-brief --brief-id 1 --angle 1

# Gerar rascunho de um ou mais formatos derivados do mesmo Brief
.venv/bin/python main.py draft --brief-id 1 --format carrossel
.venv/bin/python main.py draft --brief-id 1 --format reels
.venv/bin/python main.py draft --brief-id 1 --format radar

# Editar uma única lâmina (ou cena) mantendo o restante intacto
.venv/bin/python main.py edit-item --deliverable-id 1 --index 2 --instruction "Deixe a explicação do FGC mais curta e direta"

# Aprovar roteiro final (Gate 2)
.venv/bin/python main.py approve-script --deliverable-id 1

# Renderizar peça aprovada
.venv/bin/python main.py render --deliverable-id 1
.venv/bin/python main.py render --deliverable-id 2 --tts edge --safe-zone

# Listar vozes disponíveis na sua conta ElevenLabs
.venv/bin/python main.py list-voices
```
