# QA do Mapa do Ecossistema — evidências e pendências (13/10/2026)

## Escopo testado
Branch de revisão: `feat/inline-drawer-operations-all-nodes-20261013` (PR #42, depende dos PRs #41 e #40).
Branch isolada de execução Node: `qa/full-ecosystem-verification-20261013`.
Essa branch **não deve ser incorporada à produção** porque seu `.vercelignore`/outputs são uma configuração temporária de runner. Em vez de publicar scripts/SQL na Vercel de produção, compila `dist/` estático após `npm run check`.

### Evidência objetiva
Deploy QA: `dpl_4qvxBdoVQs4ZvbKLGyEisNgEfCVS`.
Git SHA do runner: `72d9713616931d8a9e49b2d20db1742b3a2e9727`.
Resultado Vercel: **READY**.
Resultado do build: `npm run check && node scripts/build-static.mjs`.
- Validação estrutural: **PASS** — 29 HTML, 70 JS, 12/12 funções Vercel.
- Varredura básica de segredos: **PASS** — 149 arquivos analisados.
- Testes Node da primeira execução: **192 passaram, 0 falhas, 0 ignorados**.
- Build estático: **PASS** — 87 arquivos em `dist/` (29 páginas HTML + assets).
- Isolamento: não executou pagamento, envio de mensagens, importação RD, sincronização Conta Azul, rotação VAPID, mudança de RLS, chaves, gateway nem deploy de produção.

### Bugs corrigidos e transferidos ao PR #42
1. Teste da interface mobile: atualização da assinatura `renderMobileOps(..., embedded)` e compatibilidade com os draws Android/iOS/PWA.
2. Falso positivo de diagnóstico nos módulos `sec-rls`, `fin-campanhas`, `bi-reunioes` e `int-meta`. O módulo não fica homologado com GET genérico; o check `functional-proof` permanece `not_tested` até prova específica.
3. Cada um dos **66 módulos operacionais** recebeu cenário de QA `source_contract`. O botão executa leitura autenticada da fonte de cada módulo, registra resultado no `dev_audit_logs` e não altera dados de clientes. O escopo é **`contract`**, sem atribuir `moduleApproved=true`.
4. A verificação geral de 66 módulos (`ecosystem-run`) confirma persistência da auditoria **por releitura independente do ID**, validando ator, ação, data do relatório e contagem antes de exibir `evidenceSaved=true`.

### Pendências para homologar tudo no ambiente real
- **GitHub Actions**: jobs `validate`, `Secret scan` e `Dependency audit` falham em 2-4 segundos, com **zero passos e runner_name vazio**. A leitura de logs devolve `BlobNotFound`. Não atribuir essas falhas ao código sem uma execução de runner. Investigar em GitHub Actions e Billing/quotas/permissões na conta proprietária; sem acesso administrativo não é possível retificar esse bloqueio.
- **Cloudflare Workers**: auto-build continua falhando; logs Cloudflare não estavam acessíveis pela conexão disponível. A variante Workers é **somente estática, sem APIs**, e não substitui a aplicação Vercel.
- **Ambiente e credenciais**: o cadastro de variáveis Vercel contém 23 chaves de configuração; presença não comprova validade, escopo OAuth, permissões ou contrato React ativo. Não copiar ou expor segredos no relatório.
- **Meta Ads e Google Calendar**: requerem configuração OAuth, permissões/escopos, endpoints específicos reais e testes de insight/eventos; um status genérico de integrações não aprova o módulo.
- **Conta Azul e RD Station**: requerem tokens válidos e conta autorizada. Importação, sincronização, paginação, deduplicação e impacto financeiro devem passar por sandbox/dados QA antes de operar em produção.
- **Financeiro**: validar comprovantes, parcelas, gateway, conciliação, juros/feriados, campanhas e liberação com casos controlados; não efetuar baixas ou avisos em massa para 'testar'.
- **App da Cliente**: login, expiração, PIN, Face ID/biometria, UF/cidade, PWA/Service Worker, Android e iOS precisam de navegador/aparelhos QA e sessões separadas; callbacks/lojas exigem ambientes e credenciais.
- **Segurança/RLS**: testes negativos com tokens QA diferentes, prova de acesso negado entre clientes, políticas RLS e auditoria.
- **BI e Marketing**: confronto de linhas de reuniões, campanhas/origens, vendas, métricas de ROI, data de realização e regiões, sem usar testes genéricos ou clientes reais indevidamente.
- **Backup/restauração**: a suíte comprova comportamento do verificador de manifestos e dumps, não uma restauração real. Falta restaurar em ambiente isolado e comparar integridade.
- **Homologação em navegador autenticado da Preview**: ainda não executada; o sucesso do build não equivale a teste E2E.

### Regra de aceite
- **Unit/integration tests automáticos aprovados**: confirmado para o SHA acima.
- **QA técnico de contrato disponível em cada módulo**: implementado; execução autenticada individual ainda não realizada nesta entrega.
- **QA funcional completo de cada operação**: não concluído. A matriz deve manter esses itens pendentes até evidência real e auditada do ambiente correto.
- PR aberto e Preview READY não implicam merge, domínio de produção atualizado ou homologação E2E.

## Continuação — revisão do painel de integração e controle de ativação
- O catálogo de integração e os contratos React foram conferidos em `worker/web-push-config.ts`, `worker/integrations-core.ts` e nos formulários administrativos.
- **Web Push / VAPID**: o formulário de configuração passa a renderizar também no fluxo normal do catálogo `DCIntegracoes.abrir` (antes só no fallback), mantendo teste, geração/importação e proteção contra rotação automática. Nenhuma chave foi gerada/alterada nesta intervenção.
- **Meta Ads e Google Calendar**: desabilitados os comandos genéricos de teste/ativação sem adapter operacional; detalhes do catálogo e diagnóstico continuam consultáveis, sem falso status funcional.
- Adicionados dois testes de regressão verificando o Web Push com catálogo completo e a recusa de ativação/QA cosméticos da Meta.
- Deploy isolado de validação `dpl_VoRrEQLQUBmSBRtjQy45pL5H84eE`, commit `55c2828649040981a5c539d13cebb332c3270890`, status **READY**, resultado **194 testes PASS, 0 FAIL**, sem ações contra clientes ou fornecedores.
- GitHub Actions continua sem inicializar steps e o check de Cloudflare Workers permanece falhando; não houve acesso autenticado aos logs do Cloudflare para resolver a causa de infraestrutura.
