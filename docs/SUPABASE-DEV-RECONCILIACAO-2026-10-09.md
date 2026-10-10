# Reconciliação do Supabase exclusivo — Dev Console

**Data da verificação:** 09/10/2026  
**Estado:** diagnóstico de leitura concluído; **migração NÃO realizada**.  
**Responsável pela publicação:** a definir durante a homologação.  
**Regra:** não alterar variáveis, bancos, usuários, segredos ou deploys sem backup verificado, aprovação de janela e testes.

## 1. Contexto e identidade das fontes

| Papel | Projeto Supabase | Project ref | Estado observado |
|---|---|---|---|
| Destino pretendido para dados técnicos do Console | `sra-luck-dev-console` | `grjjatjnbcxksvftoqiv` | `ACTIVE_HEALTHY`, região São Paulo |
| Operacional principal Sra. Luck, atualmente usado pelo Console | `sra-luck-production` | `xkoewdrblitvzxqpnvfk` | `ACTIVE_HEALTHY`, região São Paulo |

Na Vercel `juntoapp`, o projeto `sra-luck-dev-console` configura **DEV_SUPABASE_URL**, **DEV_SUPABASE_PROJECT_REF** e **SRA_SUPABASE_PROJECT_REF** para a referência `xkoewdrblitvzxqpnvfk`, inclusive para `production` e `preview`. O React também está associado ao banco operacional principal, como esperado. Já o README e `ARCHITECTURE.md` do Console exigem banco exclusivo para autenticação e controle.

**Conclusão:** existe um desvio entre o isolamento documentado e a configuração real. A documentação não autoriza a troca imediata da conexão. Além disso, `preview` herda referências de produção — risco de testes provocarem operações em dados reais.

## 2. Comparação estrutural — consultas somente de leitura

Foram comparadas as 14 tabelas públicas `dev_*` nas duas bases:

`dev_users`, `dev_auth_events`, `dev_audit_logs`, `dev_incidents`, `dev_incident_events`, `dev_job_runs`, `dev_connectors`, `dev_infra_scans`, `dev_metric_snapshots`, `dev_resource_thresholds`, `dev_custom_apis`, `dev_bi_oauth`, `dev_connector_secrets` e `dev_bi_oauth_states`.

**Resultado observado:**
- Mesmo conjunto de 14 tabelas, mesmo conjunto de colunas, tipos e nulabilidade para cada tabela.
- **44 constraints** em cada banco, sem divergência na definição (incluindo 6 FKs).
- **29 índices** em cada banco, definições equivalentes.
- Nenhum trigger encontrado em `information_schema.triggers` para essas tabelas.
- RLS habilitada nas 14 tabelas, sem políticas para `anon` ou `authenticated` nas tabelas verificadas; grants diretos correspondem a `service_role`.
- O Supabase Advisor informa `rls_enabled_no_policy` como **INFO**, compatível com um painel server-side de acesso apenas por service role — não adicionar política aberta para silenciar o alerta.
- **Isto NÃO prova equivalência de rotinas, funções, grants de schema, segredos, usuários Auth ou conteúdo.** Também não substitui revisão de aplicação e autenticação.

## 3. Divergência de dados (contagem exata, 09/10/2026)

| Tabela | Console exclusivo | Operacional principal |
|---|---:|---:|
| `dev_users` | 1 | 1 |
| `dev_auth_events` | 26 | 32 |
| `dev_audit_logs` | 138 | 171 |
| `dev_incidents` | 47 | 52 |
| `dev_incident_events` | 128 | 143 |
| `dev_job_runs` | 6 | 7 |
| `dev_connectors` | 0 | 0 |
| `dev_infra_scans` | 115 | 147 |
| `dev_metric_snapshots` | 414 | 506 |
| `dev_resource_thresholds` | 21 | 21 |
| `dev_custom_apis` | 0 | 0 |
| `dev_bi_oauth` | 0 | 0 |
| `dev_connector_secrets` | 0 | 0 |
| `dev_bi_oauth_states` | 0 | 0 |
| `auth.users` (total do projeto, não só operadores) | 1 | 8 |

### Última atividade observada

| Fonte | Console exclusivo | Operacional principal |
|---|---|---|
| `dev_audit_logs.created_at` | 30/09/2026 | 09/10/2026 |
| `dev_incidents.created_at` | 01/10/2026 | 09/10/2026 |
| `dev_metric_snapshots.observed_at` | 01/10/2026 | 09/10/2026 |
| `dev_job_runs.started_at` | 01/10/2026 | 09/10/2026 |

O banco operacional tem atividade mais recente. Posteriormente às contagens, o **dry-run por PK** documentado em `docs/SUPABASE-DEV-DRY-RUN-RESULTADO-2026-10-09.md` comprovou no instante da leitura que os **896 registros** da base exclusiva (14 tabelas `dev_*`) tinham identificadores presentes no operacional, onde havia **1.080 registros**, incluindo **184 exclusivos do operacional** e **9 registros comuns com conteúdo alterado**. A comparação de IDs não equivale a uma migração nem substitui um snapshot sincronizado. Os 9 registros alterados correspondem a datas de login/atualização e campos de status/atividade de incidentes; nenhum dado foi transferido.

A tabela `dev_users` referencia `auth.users(id)` via FK; incidentes e auditorias dependem de `dev_users`. **Nunca copiar `auth.users` por INSERT ou substituir diretamente IDs de autenticação entre projetos.** Usar fluxo administrativo de identidade aprovado e mapeamento de FK, verificando proprietário e papéis.

## 4. Plano proposto — etapas obrigatórias e critérios de aceite

### Fase A — Preparação, sem writes
1. Designar titular da base operacional e da base exclusiva; aprovar destino de `dev_*` conforme arquitetura do Console.
2. Identificar os fluxos reais de autenticação e sessão, cron, escrita de incidentes e fontes de métricas. Verificar quais variáveis o código consome e o comportamento de produção/preview.
3. Conferir chaves primárias, eventuais conflitos, relações de Auth e histórico de registros, em processo restrito e auditável.
4. Conferir se `DEV_SUPABASE_SERVICE_ROLE_KEY`, `DEV_SUPABASE_ANON_KEY`, `DEV_SUPABASE_ACCESS_TOKEN` e `DEV_SESSION_SECRET` estão associados ao ambiente correto, sem revelar valores.
5. Validar o plano de recuperação da equipe (backup consistente, exportação segura cifrada, teste de restauração e capacidade real de rollback).
6. Preparar ambiente de staging/preview com banco exclusivo e usuário de teste. **Não apontar funções em preview para o banco operacional**.

### Fase B — Reconciliação dos dados
1. Obter snapshots consistentes dos dois bancos e preservar metadados de origem, versões e integridade.
2. Elaborar mapa de conflitos de PK e FK por tabela, inclusive `dev_users` ↔ Supabase Auth.
3. Construir importação idempotente controlada das diferenças, com ordenação de dependências e modo `dry-run`; não somar contagens nem usar `INSERT ON CONFLICT DO NOTHING` como resolução indiscriminada.
4. Não transportar indiscriminadamente credenciais cifradas, chaves, tokens, valores de `auth.users`, `dev_connector_secrets`, sessões ou estados OAuth — compatibilidade de cifragem e rotação precisam de processo próprio.
5. Comparar totais **e conjuntos de PKs**, referências válidas, timestamps e amostras de leitura somente em ambiente de homologação.

### Fase C — Corte controlado e retorno seguro
1. Definir janela de manutenção, responsável, critério de pausa de writes e rollback, considerando que duas bases não oferecem transação atômica entre si.
2. Exportar delta final após congelar escrita, reconciliar e validar; anotar watermark de auditoria.
3. Alterar **apenas o projeto Dev Console** e suas variáveis DEV coerentes em conjunto, mantendo intactas as variáveis `SRA_*` que apontam ao banco principal; alterar o ambiente de preview/teste primeiro.
4. Verificar login/logout real com usuário técnico de homologação, perfis RBAC, incidentes, histórico, jobs, alertas, leitura das APIs Sra. Luck, e que nenhuma escrita técnica cai no banco errado.
5. Em produção, repetir com aprovação, observar logs e métricas; se houver falha, restaurar conjunto coerente de variáveis e conexões, reconciliar registros surgidos durante o incidente.
6. Só descontinuar tabelas `dev_*` duplicadas do banco operacional em outro ciclo, após retenção, backup testado e confirmação de que não existe mais referência a elas. **Não apagar nesta tarefa.**

### Critério de conclusão da tarefa de segregação
- Console produção e preview com origem técnica correta, sem depender de `dev_*` no banco principal;
- Auth/RBAC e acesso administrativo homologados, incluindo troca de senha e sessão;
- histórico do Console reconciliado sem perda comprovada;
- scripts, migrations e rollback documentados, testes automatizados e manuais verdes;
- restauração real comprovada e validação de monitoramento/cron;
- confirmação explícita da empresa de que isolamento foi implementado e aceito.

## 5. Evidências e escopo da auditoria
Fontes: Supabase MCP `execute_sql` (somente `SELECT` sobre contagens/metadados), `get_advisors`, configuração das variáveis Vercel (sem expor conteúdo sensível), arquivos `README.md`, `ARCHITECTURE.md`, `SECURITY.md`, `.env.example` do Dev Console.

**Nenhuma migração, alteração de senha, rotação de chave, backup/restauração ou troca de conexão foi executada.** Este documento NÃO encerra a tarefa de versionamento/migração/segregação do checklist geral. 
