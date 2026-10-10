# Homologação progressiva — Dev Console / Aplicativo Cliente
Data: 2026-10-10 · Escopo: Dev Console, infraestrutura, provedores Android/iOS e login da CLIENTE. Painel administrativo expressamente fora do escopo.

## Critério de conclusão
- **API respondeu** ≠ **módulo homologado**.
- **CI verde** ≠ **versão implantada**.
- **Credencial cadastrada** ≠ **permissão do provedor validada**.
- **FCM validate_only aceito** ≠ **push recebido no aparelho**.
- **Google Cloud Build READY** ≠ **loja publicada**.
- **Teste com fixture/mocks** ≠ **E2E autenticado**.
- Nunca marcar como concluído sem registrar ambiente, versão/commit, data, resultado e evidência.

## Evidências diretas (somente leitura)
1. Supabase `sra-luck-production`: PostgreSQL acessível na consulta 2026-10-10; 18 sessões / `max_connections=60`, 1 ativa, `android_push_tokens=0`. Snapshot pontual, não disponibilidade garantida.
2. Supabase `sra-luck-dev`: `dev_connector_secrets=0` e última `dev_infra_scans` / `dev_metric_snapshots` em 2026-10-01. Coletor não homologado; **prioridade crítica**.
3. Vercel Dev Console: existem *nomes* de variáveis `DEV_SUPABASE_*`, `SRA_LUCK_BASE_URL`, `SRA_LUCK_SERVICE_TOKEN`, `DEV_VERCEL_*`, `CLOUDFLARE_*`, `CRON_SECRET`. **Valores não lidos**. Não foram identificadas variáveis `MOBILE_*` nesse projeto.
4. Vercel Dev Console: último deployment de produção listado era commit antigo `2ced0e40...`; integrações recentes na `main` **não estão comprovadas em produção**.
5. React: `google-services.json` Android identifica projeto público `sra-luck` e package `br.com.sraluck.app`. Backend contém FCM HTTP v1, mas nenhum dispositivo foi registrado no momento da consulta.
6. GitHub Actions Dev Console: testes de lint, estrutura, unidade e segurança aprovados em commits da `main` a partir das correções recentes. Integrações externas sem segredo não foram validadas ponta a ponta.
7. Google Play: corrigida URL equivocada de tracks. Agora usa a API oficial `edits.insert` → `edits.tracks.list` → `edits.delete` sem commit. Teste de contrato/mock prova apenas o fluxo HTTP; prova com chave real depende do usuário.
8. React App Cliente: PR **#162** adiciona contrato de capacidades read-only, em branch isolada, sem mudar CPF + nascimento e sem tocar no Admin. Só considerar API disponível quando esse PR for revisado, implantado e testado.

## Matriz de módulos
| Módulo | Evidência já existente | Pendente de QA real | Ação |
|---|---|---|---|
| Supabase Dev | DB consultável | coleta horária, métricas e alarmes | Configurar `DEV_CONSOLE_URL` e `CRON_SECRET` no **GitHub Actions Secrets**; conferir runs, resposta `scanCount` e novas linhas na tabela |
| Supabase Sra. Luck | DB respondeu | alarmes contínuos de conexões, CPU, RAM, OOM e cron | Verificar Management API, thresholds e execução real do guardian |
| Vercel Dev | metadados de projeto e variáveis existentes | implantação de `main`, build e QA autenticado | Resolver bloqueio de deploy, publicar apenas release revisado e validar versão |
| GitHub CI | validações automatizadas executadas | proteção de branch, execução autorizada de ações manuais | Revisar regras de aprovação e `manual-release.yml` |
| Cloudflare | campos existentes no cofre/env | Analytics Worker e quotas com API | Abrir módulo Infraestrutura e testar com conta permitida |
| CRM RD Station | integração existente preservada | paginação, funis, erros de OAuth, duplicidade, idempotência | Testar pela aba Integrações sem alterar funis/credenciais |
| Conta Azul | integração existente preservada | consultas financeiras e conciliação | Teste somente leitura; não lançar pagamentos |
| Mercado Pago e bancos | integrações existentes preservadas | endpoints corretos e escopo de cada conector | Registrar resposta HTTP e logs, sem executar transferências |
| Web Push/VAPID | implementação existente no app | registro de assinatura e recebimento em dispositivo QA | Solicitar consentimento e testar entrega em aparelho de homologação |
| FCM Android | código React e SDK público | conta de serviço Dev e entrega real em dispositivo | Configurar credencial no cofre, testar `validate_only`, depois registrar Android QA e testar exibição |
| Google Play | API de tracks corrigida/testada com fixture | serviço autorizado/consulta real e estados | Configurar `MOBILE_PLAY_*` no drawer; executar consulta; conferir Play Console |
| App Store | cliente API preparado | chave Apple, bundle ID, consulta real | Configurar `MOBILE_APPLE_*` no drawer; conferir estados da App Store |
| Google Cloud Build | consulta + trigger com confirmação/RBAC | IAM real e build final com assinatura | Configurar `MOBILE_GCLOUD_*`; testar trigger e distinguir build vs loja |
| App Cliente login | CPF + nascimento existe, sem fluxo de cadastro inicial | passkeys, PIN, UF/cidade e teste em aparelho | PR React #162 informa capacidades reais. Não habilitar CPF sozinho |
| Marketing / Admin | fora do escopo | não homologar por ora | Retomar quando o painel administrativo estiver pronto |

## Configuração pelo usuário (não enviar segredos pelo chat)
No Dev Console, **Mapa do Ecossistema → Aplicativos Android/iOS → Provedor → Configurações técnicas**. Owner/developer pode salvar **um campo por vez** no cofre. Campo vazio preserva o valor. Consultas verificam a conta e exibem status oficial. Configure:

- **Firebase:** `MOBILE_FIREBASE_PROJECT_ID`, `MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON`. O JSON FCM do backend React não é migrado automaticamente; a conta de serviço pública no APK NÃO autoriza mensagens.
- **Google Play:** `MOBILE_PLAY_PACKAGE`, `MOBILE_PLAY_SERVICE_ACCOUNT_JSON`. Autorize o serviço no Play Console antes de consultar releases.
- **Apple:** `MOBILE_APPLE_BUNDLE_ID`, `MOBILE_APPLE_ISSUER_ID`, `MOBILE_APPLE_KEY_ID`, `MOBILE_APPLE_PRIVATE_KEY` (.p8).
- **Google Cloud Build:** `MOBILE_GCLOUD_PROJECT_ID`, `MOBILE_GCLOUD_LOCATION`, `MOBILE_GCLOUD_SERVICE_ACCOUNT_JSON`, `MOBILE_GCLOUD_TRIGGER_ID`, `MOBILE_GCLOUD_BUILD_BRANCH`. Execução manual e pausa/ativação de trigger exige RBAC e confirmação literal. Nenhuma opção publica automaticamente lojas.

## Fluxo para cada ocorrência
**Detectar → Fonte + data + request ID → Hipóteses → Teste seguro → Ação confirmada por permissões → Reteste → Evidência → Encerrar.**
O botão "Homologar módulos" do mapa consulta APIs/metadata sem disparar correções. Estados `not_configured`, `stale`, `not_tested`, `unverified` não devem aparecer como sucesso. Resultados públicos só serão considerados de produção após comprovado o SHA implantado.

## Bloqueios reais
- **B1:** implementação nova não presente no deployment de produção da Vercel; a validação autenticada E2E continua bloqueada.
- **B2:** coleta persistida do Dev não atualizada desde 01/10. Mesmo se o GitHub Actions estiver verde, não significa banco monitorado.
- **B3:** nenhum dispositivo Android FCM registrado no banco na última consulta; exigir QA real.
- **B4:** contas Play/App Store/Cloud Build ainda requerem credenciais e IAM; sem dados de revisão antes de conectar.
- **B5:** React branch PR #162 pendente de publicação; ainda não suportados PIN, passkey e localização.
- **B6:** app Android em QA; **não** há pipeline AAB assinado e iOS homologado. Publicação automática em loja não deve ser exibida como ativa.

## Atualização: Mapa operacional com 66 módulos
- A camada `api/_lib/ecosystem-modules.js` contém uma **allowlist explícita com os 66 IDs** do HTML aprovado. Cada nó tem destino de navegação válido, critério de diagnóstico, próximo passo e política de teste; Admin/Marketing seguem fora do escopo E2E atual.
- `GET /api/infra-scan?mode=ecosystem-node&node=<id>` exige `infrastructure.view`, rejeita nó não conhecido e retorna estados com fonte, data, HTTP/latência e indicação de *conectividade vs. funcionalidade*. Nenhuma leitura retorna CPF, token, credenciais ou corpo financeiro.
- Os nós com fonte real têm botão de **reteste controlado** no drawer, chamando o mecanismo existente `POST /api/problemas {teste:<id>}`. Isso só faz GET remoto e tenta salvar latência no banco Dev; exibe se houve persistência, sem anunciar correção nem sucesso E2E.
- Para **RD Station, Conta Azul, Gemini e Web Push**, a fonte `/api/admin/integrations/status` do React produz o status individual baseado em credenciais, persistência, atividade, último teste e estado de validação. Ausência de M2M → `blocked`/`not_configured`, nunca verde. Sem verificação recente → `stale`; conectividade recente é no máximo `partial` no mapa.
- Vercel, GitHub, Supabase e Android/iOS continuam abrindo drawers específicos (incluindo gráficos de memória, releases, FCM `validate_only` e Cloud Build). Os demais abrem o inspector técnico genérico com links reais para os módulos existentes.
- **Importante**: a tabela de incidentes é orientada a evento, não um heartbeat periódico. `dev_incidents` antigo não é indicador de coletor parado. `dev_infra_scans`, `dev_metric_snapshots` e `dev_job_runs` continuam sujeitos a verificação de frescor.
- Testes automáticos: `tests/ecosystem-modules.test.js` valida cobertura dos 66 IDs, páginas existentes, RBAC, escopo excluído e que módulos sem teste não são marcados como saudáveis. Aprovação de CI cobre código/contratos, não produção.

### Homologação ainda necessária
- Deploy no Vercel Dev Console com commit atual na `main` e verificação autenticada dos 66 cliques, inclusive permissões viewer/operator/developer.
- Validar token M2M com React publicado; `/api/admin/integrations/status` precisa realmente retornar estados por provedor sem expor dados privados.
- Corrigir coleta Guardian: verificar secrets GitHub e cron até haver evidência nova persistida no Supabase Dev.
- PIN, passkey, UF/cidade, Play/App Store e demais integrações com chaves faltantes não podem ser marcados completos enquanto não houver backend e testes reais.

### Evidência adicional do deployment em 10/10/2026
- Preview solicitado via API Vercel na equipe `team_WBzLPHvTwzV00FkfcrBbo6md`, projeto `prj_VLmTB4fHQnpE3RFzKzuIOsZ3wTDx` com ref `main`. Resposta **HTTP 402 `resource_creation_blocked`**; nenhuma implantação nova foi confirmada. Erro informa ação do proprietário na equipe/conta e possível contato com Vercel Support. Não mudar plano/billing/segurança automaticamente.
- Até liberar publicação, **CI e execução de contrato na branch são homologação de código, não homologação de interface autenticada nem integração de produção**.
- O diagnóstico específico de RD Station, Conta Azul, Web Push e Gemini consulta `/api/admin/integrations/status` e revela apenas flags de credencial/persistência/teste e tempo da última verificação; nunca tokens. A conectividade demonstrada aparece como **atenção/teste parcial**.
- Histórico de incidentes eventual não deve ser confundido com atraso de snapshots agendados. O collector Guardian necessita retomada comprovada.
