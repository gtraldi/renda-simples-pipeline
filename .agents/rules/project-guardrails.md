# Project Guardrails (renda-simples-pipeline)

Estas regras valem para todas as sessões neste repositório.

## 1. Foco Atual do Produto
- **Ativo no Web Studio:** Carrossel e Post-Radar (lâminas de imagem).
- **Em Standby Reutilizável:** Módulo de Reels (`ReelsComposition.tsx`, `components/reels/`, `voice_engine.py`, `motion_director.py`, `web/reels_ui.js`). **PROIBIDO deletar** lógica ou testes de Reels; eles devem continuar compilando e passando para reuso futuro via agente.

## 2. Arquivos Protegidos (PROIBIDO alterar sem autorização explícita no `NEXT_TASK.md`)
- `remotion/src/compositions/CarouselSlideComposition.tsx`
- `remotion/src/compositions/RadarPostComposition.tsx`
- `remotion/src/components/UnifiedHeroLayouts.tsx`
- `remotion/src/components/DynamicVisuals.tsx`
- `remotion/src/components/BrandShell.tsx`
- `web/radar_ui.js`
- `src/data/bcb_client.py`
- `src/script/phonetic_normalizer.py`

*(Nota: `web/app.js` só pode receber alterações mínimas e cirúrgicas quando explicitamente listadas em `docs/NEXT_TASK.md`.)*

## 3. Skills Ignoradas
- Ignore `lemo-opuscar` e `rendasimples-content-engine` em tarefas de engenharia de pipeline.

## 4. Invariantes de Engenharia e Produto
- **Privacidade de mídia (fail-closed):** proibido scraping geolocalizado e proibido fallback cego de cache. Nenhuma mídia externa entra em Carrossel, Post-Radar ou Reels sem origem permitida e bloqueio de mapas/dados pessoais.
- **Rigor factual:** proibido inventar métricas ou renderizar gráficos sem dados verificados. Cálculos comparativos devem rodar em Python, nunca de cabeça no LLM.
- **Linguagem editorial:** público do `@rendasimplesbrasil` é o brasileiro médio; todo termo técnico precisa de tradução prática imediata.
- **Paleta da marca:** Carbono `#070D17`, Papel `#F6F5F1`, Lima `#B6F23C`.
- **Anti-overfitting:** regras e validadores devem ser estruturais e genéricos, nunca acoplados a um brief específico.
- **Controle de Git:** nunca fazer `git commit` automaticamente sem confirmação do usuário.

## 5. Validação Obrigatória após a última edição
1. `.venv/bin/pytest -q`
2. `npx --prefix remotion tsc -p remotion/tsconfig.json --noEmit`
3. `node --check web/app.js && node --check web/reels_ui.js`
4. Conferir `git diff --name-only` contra os Arquivos Protegidos.

## 6. Matriz de Modelo e Effort (Orchestrator)
Todo `docs/NEXT_TASK.md` deve indicar no topo a configuração recomendada:
- **Arquitetura, segurança de mídia, pesquisa factual (`FactPack`), contratos Python:** Planner `Carbon`/`Neon (high)` | Executor `Hydrogen (medium)`
- **Remotion, layouts visuais, componentes gráficos:** Planner `Neon (high)` | Executor `Hydrogen (high)`
- **Feature flags, UI simples, config, ajustes pontuais:** Planner `Neon (medium)` | Executor `Hydrogen (low)`