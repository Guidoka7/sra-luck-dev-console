# Cloudflare Workers e GitHub Actions — diagnóstico operacional em 13/10/2026

## Cloudflare: correção estrutural proposta, ainda sem validação de deploy remoto
A conta usa o Worker `sra-luck-dev-console`. Este Worker é um **espelho estático** (29 páginas HTML e pasta `assets`), sem as Vercel Functions `/api/*`; não serve para autenticação/QA E2E do Dev Console.
O código já tinha `scripts/build-static.mjs` e `wrangler.jsonc` com `assets.directory = "./dist"`. Entretanto, Cloudflare Workers Builds **ignora a seção build.command do Wrangler**: a Build Command tem que ser cadastrada no painel do Worker. Sem gerar `dist/` antes de `wrangler deploy`, a implantação estática pode falhar.

Documentação oficial: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/

### Configuração do serviço Cloudflare (requer acesso autenticado à conta)
No Worker `sra-luck-dev-console`, em **Settings → Build**:
- **Build command:** `npm run check && npm run check:cloudflare`
- **Deploy command:** `npx wrangler deploy` (ou `npm run deploy:cloudflare` como alternativa explícita, que executa validação novamente)
- **Preview command:** `npx wrangler preview`
- **Root directory:** raiz do repositório
- **Config:** `wrangler.jsonc` versionado e `dist/` gerado durante o build
- **Tokens/permissões:** não alterar à distância sem autorização; nunca copiar tokens para commits.

O script `npm run check:cloudflare` gera `dist/` e verifica a lista estática, cabeçalhos, início `index.html`, todas as páginas HTML, ausência de migrations/scripts/API/symlinks e exclusão de arquivos sensíveis. `npm run build:cloudflare` somente gera o artefato. Esses scripts têm nomes próprios para **não** adicionar `npm run build` genérico, que poderia interferir com a detecção de build no projeto Vercel de produção.

**Estado:** a causa acima é consistente com a configuração do repositório, mas o **log do build Cloudflare não está disponível nesta conexão**, portanto não pode ser declarada a causa única nem afirmar que o Worker foi reparado. A correção de script foi criada em PR; aplicação dos parâmetros em Cloudflare é pendente. Não publicar um espelho estático quebrado como Dev Console completo.

## GitHub Actions: falha antes do runner
Repositório: `Guidoka7/sra-luck-dev-console`, `main` não alterada. Run de validação no commit `4d309a27`: `38376016923`.
Tentativa inicial: falha em cerca de quatro segundos; `validate` sem etapas executadas e sem runner.
Foi solicitado **rerun failed jobs** pelo conector GitHub. Tentativa 2: status **failure**; job `115230715145`, zero passos, `runner_name` vazio, iniciado em `2026-10-13T09:39:27Z` e finalizado em `09:39:30Z`. Portanto o código dos passos, Node e scripts sequer iniciaram.
Outros dois jobs independentes (Secret scan e Dependency audit) também falham antes de qualquer etapa.

Investigação dependente do proprietário/admin da conta:
1. GitHub → Settings → Billing & licensing → Budgets and alerts / Actions usage, conferir allowance, payment method, orçamento `Actions` e `Stop usage`.
2. GitHub → repositório → Settings → Actions → General, conferir permissão para executar Actions e políticas dos runners.
3. Se essas condições estiverem corretas, abrir ticket de suporte com Run ID `38376016923`, Job ID `115230715145`, dados de 0 etapas/runner vazio e horário UTC para diagnosticar provisionamento.
Não afirmar que erro é de faturamento sem verificar a conta. Não tentar limpar ou reinicializar billing/Actions às cegas.

## Validação alternativa comprovada
Foi possível executar **194 testes Node, zero falhas**, além de validação estrutural e checagem básica de segredos, em Vercel Preview QA isolada `dpl_VoRrEQLQUBmSBRtjQy45pL5H84eE` antes desta atualização. Isso não substitui Gitleaks histórico nem npm audit no GitHub Actions, que ainda não iniciou.

## Critério de aceite
- **Build estático local/Preview:** só após `npm run check:cloudflare` concluído e arquivos auditados.
- **Cloudflare implantado:** somente quando o build remoto passar e a URL servidora responder corretamente.
- **Dev Console funcional:** requer ambiente Vercel com API, autenticação e QAs reais; o Worker estático sozinho jamais comprova isso.
- **GitHub Actions liberado:** somente com runner executando e jobs completando com logs e resultado verde.

## Atualização de QA — build estático reproduzível
- Branch de runner `qa/full-ecosystem-verification-20261013`, deploy isolado `dpl_2ozWfmFtSLofxKLL2nbVVnshAkPg`, SHA `4993a2d9cf8cb79e10638acd7de2131e9e471778`, status **READY**.
- O gate `npm run check && npm run check:cloudflare` executou **197 testes Node, zero falhas**.
- `Cloudflare static: OK`: **89 arquivos**, entre eles **29 páginas HTML e 58 assets**, além de `_headers` e `_redirects`.
- **Verificação de segurança estática:** whitelist de páginas/assets, checagem de symlinks, extensões sensíveis, diretórios internos, cobertura das páginas e configuração Wrangler apontando apenas para `dist`.
- Este deploy ocorreu em Vercel apenas para execução da suíte; **não** é prova de deploy Cloudflare, não resolve o check remoto vermelho nem autoriza merge em produção.
- A primeira execução desse gate identificou que o runner de QA havia ignorado `wrangler.jsonc`; a segunda identificou uma asserção que não diferenciava `outputDirectory=dist` da Preview isolada. Ambos foram corrigidos apenas onde cabível, mantendo intacto o fluxo normal de Functions Vercel.
