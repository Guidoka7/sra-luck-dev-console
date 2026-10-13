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

## Atualização — GitHub público, Actions restabelecido e validação Cloudflare independente
**13/10/2026.** O repositório `Guidoka7/sra-luck-dev-console` passou a estar **público** por alteração do proprietário. O segundo retry dos runs anteriores, já com repositório público, terminou com **success**:
- `Validate Dev Console`: run [38378732063](https://github.com/Guidoka7/sra-luck-dev-console/actions/runs/38378732063), sucesso de `npm ci` e `npm run check`.
- `Repository security`: run [38378732145](https://github.com/Guidoka7/sra-luck-dev-console/actions/runs/38378732145), `Secret scan`/Gitleaks no histórico completo e `Dependency audit` com sucesso.
- Os runners finalmente foram provisionados; por isso o problema anterior de **zero steps** não permanece como bloqueio ativo. O diagnóstico de faturamento privado é hipótese consistente, não uma conclusão comprovada.

Adicionado workflow com permissão mínima e Actions pinadas por SHA: `.github/workflows/cloudflare-static.yml` (sem token Cloudflare e **sem deploy**). Valida código, testes, higiene básica de segredos, construção de `dist/`, whitelist de arquivos públicos e ausência de backend; por fim envia o resultado como artefato por sete dias.

Evidência atual: [Cloudflare Static Build QA — run 38381031787](https://github.com/Guidoka7/sra-luck-dev-console/actions/runs/38381031787), status **success**. Passaram as etapas `npm run check`, `npm run check:cloudflare`, confirmação dos arquivos estáticos e upload do artefato. Artefato GitHub ID `11803154294`, `sha256:d2213f289460f7dfad4cc23bc25fa8bc7e4c32edd9d70f551b3c0c8e377afca3` (hash do pacote de artefato; não é credencial).

A checagem remota **Workers Builds** ainda está vermelha e não há acesso autenticado aos logs pela integração. A documentação Cloudflare confirma que o serviço ignora o custom build de Wrangler; no Dashboard, configurar **Build command** `npm run check && npm run check:cloudflare` e **Deploy command** `npx wrangler deploy`. Revisar logs do build antes de declarar essa hipótese como causa conclusiva. Não mesclar PR nem alterar produção com base só no build local.

**Segurança de repositório público:** mesmo com Gitleaks passando, inspecionar adequação da exposição de documentação operacional e futuros commits. GitHub Actions em repositório público não dispensa RBAC, cofre de segredos, aprovação de mudanças ou uso de ambientes isolados.
