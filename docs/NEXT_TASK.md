# Next Task: Blindagem de Privacidade em Mídia + Feature Flag de Reels (Foco Carrossel e Post-Radar)

## Orchestrator Recomendado
- Planner: `Gemini 4 Neon (high)`
- Executor: `Gemini 4 Hydrogen (medium)`

## Contexto e Objetivo
O Web Studio passará a focar exclusivamente em **Carrossel** e **Post-Radar**, mantendo todo o código de **Reels** intacto em standby (oculto na UI via feature flag) para reuso futuro. Antes de produzir lâminas em escala, precisamos corrigir o vazamento crítico de privacidade onde uma busca de mídia retornou um recorte geolocalizado do Google Maps.

## Inspeção Obrigatória no Disco Antes de Editar
1. Inspecione `src/data/media_finder.py`, `src/web/media_scoping.py` e `src/render/media_inspector.py` para identificar a **causa raiz exata** de como uma imagem geolocalizada do Google Maps (ou fallback de cache) pôde entrar no pipeline.
2. Inspecione `src/web/api.py` (`GET /api/meta`), `web/index.html`, `web/app.js` e `web/reels_ui.js` para mapear exatamente onde os controles/abas/opções de Reels aparecem na UI.

## Escopo Exato de Alterações
1. **Blindagem de Privacidade em Mídia (`src/data/media_finder.py`, `src/web/media_scoping.py` e/ou `src/render/media_inspector.py`):**
   - Remova o vetor causador do vazamento (scraping geolocalizado / fallback cego de cache fora do escopo do brief).
   - Aplique política **fail-closed**:
     - Bloqueie explicitamente domínios e padrões de mapas (`maps.google`, `googleusercontent.com/maps`, `openstreetmap`, `mapbox`, etc.).
     - Garanta isolamento por `brief_id` (nunca puxar arquivo aleatório de cache global quando a busca falhar).
     - Se nenhuma mídia limpa e pertinente for encontrada, retorne vazio/sem mídia em vez de cair em fallback aleatório.
2. **Feature Flag de Reels (`STUDIO_ENABLE_REELS`):**
   - Em `src/web/api.py`: leia `STUDIO_ENABLE_REELS` do ambiente (default `false`) e exponha `features: { "reels_enabled": bool }` em `GET /api/meta`.
   - Mantenha todos os endpoints de backend de Reels funcionando normalmente (para uso futuro via CLI/agente).
   - Em `web/app.js` / `web/index.html` (alteração mínima e condicional): quando `features.reels_enabled === false`, oculte da interface os seletores, abas e botões de criação/edição de Reels, deixando **Carrossel** e **Post-Radar** como únicas opções visíveis.
3. **Testes Unitários:**
   - Adicione testes cobrindo: (a) bloqueio de URLs/domínios de mapas e ausência de fallback cego no `media_finder.py` / `media_scoping.py`; (b) exposição de `features.reels_enabled` em `GET /api/meta` (default `false` e override `true`).

## Fora de Escopo (Não fazer nesta tarefa)
- Não deletar `ReelsComposition.tsx`, `web/reels_ui.js`, `voice_engine.py`, `motion_director.py`, endpoints de Reels ou testes de Reels.
- Não alterar layouts de Carrossel ou Post-Radar (`CarouselSlideComposition.tsx`, `RadarPostComposition.tsx`, `UnifiedHeroLayouts.tsx`, `DynamicVisuals.tsx`, `BrandShell.tsx`, `web/radar_ui.js`).
- Não implementar `FactPack` nem `scripts/audit_reel.py` nesta tarefa.

## Critérios de Aceitação e Validação
- [ ] Causa raiz do vazamento do Google Maps documentada no relatório final (`arquivo:linha`).
- [ ] `.venv/bin/pytest -q` 100% verde (incluindo todos os testes existentes de Reels + novos testes de privacidade e feature flag).
- [ ] `npx --prefix remotion tsc -p remotion/tsconfig.json --noEmit` exit 0.
- [ ] `node --check web/app.js && node --check web/reels_ui.js` exit 0.
- [ ] `git diff --name-only` sem nenhuma alteração nos Arquivos Protegidos.
- [ ] `ponytail-review` executado no diff final.