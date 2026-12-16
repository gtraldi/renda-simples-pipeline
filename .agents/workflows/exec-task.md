---
description: Executa docs/NEXT_TASK.md dentro dos guardrails, valida código e roda ponytail-review
---

# Workflow: Execute Task (Sessão B - Implementação)

Execute estritamente a tarefa descrita em `docs/NEXT_TASK.md`, obedecendo integralmente `.agents/rules/project-guardrails.md`.

## Passos Obrigatórios
1. **Leitura prévia:** leia `docs/NEXT_TASK.md` e inspecione todos os arquivos listados no escopo antes de editar qualquer linha.
2. **Execução cirúrgica:**
   - Implemente apenas o que está em `Escopo Exato de Alterações`.
   - Respeite rigorosamente `Fora de Escopo` e a lista de Arquivos Protegidos.
   - Se encontrar bloqueio estrutural não previsto, pare e reporte a causa raiz em vez de criar workarounds silenciosos.
3. **Validação técnica:**
   - Adicione/atualize testes unitários cobrindo os novos contratos e edge cases.
   - Rode todos os comandos obrigatórios de `.agents/rules/project-guardrails.md` após a última edição.
   - Confira `git diff --name-only` para garantir zero toque indevido em arquivos protegidos.
4. **Revisão final e relatório:**
   - Rode `ponytail-review` no diff final.
   - Entregue um relatório objetivo no terminal: arquivos alterados, causa raiz encontrada (se aplicável), resultado dos testes/typecheck e riscos/pendências reais.
   - **Não faça `git commit`** automaticamente; aguarde revisão do usuário.