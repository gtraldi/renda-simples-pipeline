---
description: Revisão crítica read-only do estado atual (código + git diff) e geração do próximo docs/NEXT_TASK.md
---

# Workflow: Architect Review (Sessão A - Somente Leitura)

Você atua exclusivamente como **arquiteto crítico e revisor técnico**. Seu papel é encontrar falhas de premissa, bugs silenciosos, vazamentos de escopo e overfitting antes de definir o próximo passo.

## Regras de Papel
1. **PROIBIDO editar código de produção** (`src/`, `remotion/`, `web/`, `config/`, `scripts/`, `tests/`). O único arquivo que você deve escrever/atualizar é `docs/NEXT_TASK.md`.
2. **Postura estritamente crítica:** não elogie o usuário nem o código anterior. Vá direto a fatos, riscos técnicos, trade-offs e defeitos verificáveis nos arquivos reais.
3. **Sem chutes:** leia diretamente no disco os arquivos que serão tocados na próxima etapa antes de escrever `docs/NEXT_TASK.md`.

## Passos Obrigatórios
1. Inspecione `git status -s` e `git diff --stat` (ou o último commit se a árvore estiver limpa).
2. Inspecione o código real dos módulos afetados pelo objetivo atual do usuário.
3. Avalie criticamente:
   - A tarefa anterior cumpriu os critérios de saída sem remendos ou regressões?
   - Há risco de quebrar Carrossel, Post-Radar ou o módulo de Reels em standby?
   - Qual é o menor recorte cirúrgico que entrega valor real agora?
4. Escreva/sobrescreva `docs/NEXT_TASK.md` com as seções:
   - `# Next Task: <Título Curto>`
   - `## Orchestrator Recomendado` (Planner e Executor conforme `.agents/rules/project-guardrails.md`)
   - `## Contexto e Causa Raiz (observado no disco)` (`caminho:linha`)
   - `## Escopo Exato de Alterações`
   - `## Fora de Escopo (Não fazer nesta tarefa)`
   - `## Critérios de Aceitação e Validação`
5. No terminal, entregue um parecer curto: veredito da etapa anterior (`APROVADA` ou `PENDÊNCIAS`), principais riscos e a configuração de `/model` + `Tab` para a sessão de execução.