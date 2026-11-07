# QA funcional — controles de evidência e bloqueios (13/10/2026 UTC)

## Origem e limites
- Código base: Dev Console `main` após o PR #35 (`da0b446b`).
- Execuções somente leitura: GitHub API (runs/check-runs), Vercel (deploys/env **sem decrypt**, logs recentes), Supabase atual `xkoewdrblitvzxqpnvfk` e Supabase Dev histórico `grjjatjnbcxksvftoqiv`. Não houve alteração de credencial, pagamento, banco, política de segurança, agenda, destinatário ou webhook.
- CI principal e segurança do SHA `e14671a` e do SHA `da0b446b`: conclusão `failure` segundos após iniciar, jobs sem steps e logs de runner indisponíveis no conector. **Causa raiz não estabelecida**; investigar permissões/Actions/billing da conta, quotas e mensagens do job no GitHub. Não declarar falha de código sem execução.
- Vercel Juntoapp confirma deployment `READY` da versão `e14671a`. O PR #35 está integrado na `main`, **mas não confirmado no deployment Vercel**; a publicação Git é manual conforme `vercel.json`.
- `dev_infra_scans`: último ponto observado de todas as fontes em `2026-10-12T11:46:37.701Z`. Cron Vercel diário às 11 UTC; GitHub Guardian horário com jobs que falharam. Restauração de frescor exige novas linhas reais e conferência da causa do erro do agendador.

## Distinção GitHub / observabilidade
O Dev Console consultava GitHub Actions e classificava `providerOk=true` como estado de saúde positivo, ainda que os workflows mais novos da main tivessem `failure`. A alteração separa:
1. **API GitHub acessível:** o usuário/serviço consegue consultar a API; não é teste de CI.
2. **CI do SHA main:** `Validate Dev Console` e `Repository security` exigem `conclusion=success` e `head_sha` igual ao SHA atual do repositório; falhas aparecem em `ci_failed`; resultados ausentes/não executados em `ci_unverified`.
3. **Guardian:** relatório do workflow exibido em separado; job aprovado ainda não prova snapshot persistido.
4. **Frescor:** incidentes são event-driven e seu registro histórico não deve invalidar a leitura periódica das tabelas de métricas. Sem amostras recentes, o nó continua pendente.

## Evidências reais dos provedores
- Vercel project: 23 variáveis listadas (metadados apenas); `CRON_SECRET` e `SRA_LUCK_SERVICE_TOKEN` têm entradas para produção/preview.
- Na lista de variáveis de produção não apareceu `GITHUB_TOKEN`. Verificar separadamente cofre `dev_connector_secrets` antes de afirmar que está ausente em todas as fontes.
- `MOBILE_FIREBASE_PROJECT_ID` e `MOBILE_PLAY_PACKAGE` aparecem em Preview; não há evidência de autorização da produção, conta de serviço ou entrega em loja.
- `integracoes_estado`: `rd_station`, `gemini` e `web_push` ativos; `conta_azul` inativo. Isso comprova **flags internas**, não autenticação independente nem efeito funcional.
- `integracao_importacoes`: 4650 registros concluídos do RD e 2 com erro; a auditoria das contagens das fontes externas e deduplicação ainda é necessária. `integracao_catalogos` contém entradas com `erro_em` para contagens e espelho de contatos; não limpar esses erros artificialmente.
- SQL de segurança em `qa/security-table-boundaries-readonly.sql` executado nos dois projetos: nas tabelas críticas presentes, RLS habilitada, zero políticas e grants `anon`/`authenticated` sem acesso SELECT/INSERT público. Indica barreira estrutural, mas não comprova autorização HTTP, sessão nem isolamento entre clientes. Não criar política aberta apenas para silenciar o advisor.
- No projeto Dev antigo `grjjatjnbcxksvftoqiv` as 14 tabelas Dev constam vazias. O conjunto de tabelas técnicas Dev no `xkoew...` contém histórico recente; **não trocar URLs de banco sem plano de migração e teste de login**.

## Pendências que não podem ser marcadas concluídas
- GitHub Actions faturamento/permissões/runner e o Guardian com prova nova persistida.
- Consulta de GitHub privado via token protegido no ambiente correto; Vercel API com token autorizado ao projeto/equipe; Supabase Management Metrics conforme RBAC.
- OAuth Conta Azul e confirmações do provedor (somente leitura); Meta Ads e Google Agenda precisam adapters verdadeiros se ausentes no React.
- Sessão real de cliente, fluxos financeiros, segurança funcional, passkey, push em Android/iPhone, publicação em lojas e recuperação testada de backup.
- BI com fonte, dados de reunião, pipeline e reconciliação ao dataset oficial.
- CRM → clientes/financeiro/marketing: 825 vendas, 824 sem `cliente_id` no registro e nenhum par UF/cidade nos campos locais. Isso **não prova bug** sem comparar a etapa de conversão e a fonte de localização.

## Critérios para publicação
Não liberar uma versão por `READY` da Vercel, compilação Cloudflare ou semelhança com um mock. Após aprovação de CI, fazer Preview autenticada, conferir relações de status, verificar auditoria e, se confirmado, publicar por procedimento manual autorizado. Nenhum contrato ou QA funcional será promovido artificialmente a `functionalVerified=true`.
