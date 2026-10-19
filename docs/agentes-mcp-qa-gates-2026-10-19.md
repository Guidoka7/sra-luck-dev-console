# Homologação dos agentes MCP — bloqueios e critérios de aceite

> Esta nota documenta a revisão da branch do PR #69 em 19/10/2026. Não é evidência de deploy ou de execução bem-sucedida.

## 1. Gate do GitHub Actions

Os workflows **Validate Dev Console**, **Cloudflare Static Build QA** e **Repository security** retornam `failure` antes de disponibilizar etapas de execução. A mesma condição foi observada em `main`, antes desta branch. Logo, os checks **não autorizam merge**, mas tampouco comprovam defeito específico do PR.

Para a equipe responsável pelo GitHub: conferir o motivo do job no painel Actions, disponibilidade/limites de runners hospedados, políticas/restrições da organização e limites de uso/faturamento. Não editar os workflows nem desabilitar checks apenas para obter verde. Com o executor disponível, rodar a suíte integral:

```bash
npm ci
npm run check
npm run check:cloudflare
npm run security:repository
```

Registrar SHA, saída de cada comando e evidência do CI. Testes locais ou validação de sintaxe não substituem checks obrigatórios.

## 2. Banco e destino real

Há dois projetos Supabase distintos. A inspeção das variáveis `DEV_SUPABASE_URL` e `DEV_SUPABASE_PROJECT_REF` do projeto `sra-luck-dev-console` na Vercel mostrou apontamento para o projeto usado também por `sra-luck-production`, não para o banco separado chamado `sra-luck-dev-console`.

**Não trocar o destino automaticamente.** Antes de migrar, registrar escopo, dependências, backup testado e aprovação operacional.

No banco efetivamente apontado pela Vercel foram observadas tabelas `dev_agent_settings`, `dev_agent_reports`, `dev_agent_fixes` e conexões MCP previamente cadastradas. As novas migrações de `agent_profiles` e `dev_agent_ai_runs` ainda requerem aplicação controlada nesse destino. Não reaplicar a migração-base em esquema que já contém as tabelas.

## 3. Gate MCP e análise

1. Verificar a conexão MCP existente sem alterar credenciais, confirmando ferramentas read-only aprovadas e seus digests.
2. Executar uma coleta autorizada das ferramentas `crm_sync_progress` e `system_monitoring_status` com registros agregados e timestamp atual.
3. Confirmar que o relatório indica cobertura e dados ausentes, sem declarar o CRM reconciliado por igualdade de totais.
4. No modo `analysis_route=mcp`, provar que não há chamada de IA generativa.
5. No modo `analysis_route=ai`, escolher explicitamente ChatGPT/Claude e um modelo presente no catálogo verificado; registrar execução, uso, resultado e código de falha sem prompt, credenciais ou informações de clientes.
6. Validar a configuração de cada agente: ativo/pausado, override de conexão/modelo, herança global, controle de permissões.
7. Correções de código exigem revisão humana; commit, CI, deploy e observação pós-deploy são estados distintos. Só declarar **resolvido** mediante nova evidência objetiva na versão implantada.

**CRM / RD Station sempre somente leitura.** Nenhum teste pode escrever no CRM ou importar clientes de funis excluídos. Regras de elegibilidade e deduplicação não são alteradas por este PR.

## 4. Evidências obrigatórias para concluir

- CI dos três workflows verde no SHA exato aprovado;
- migrações verificadas no banco **correto**, após backup e revisão;
- fluxo MCP → agente → relatório comprovado com horário, run_id ou equivalente;
- conexão de IA testada apenas se o modo gerativo for ativado;
- regressões e permissões verificadas;
- revisão humana antes de merge/deploy;
- pós-deploy examinado sem assumir que deploy READY equivale a correção resolvida.
