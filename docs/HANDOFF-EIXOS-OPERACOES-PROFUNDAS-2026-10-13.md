# Dev Console — aprofundamento operacional dos 10 eixos restantes
Data: 13/10/2026

## Objetivo
Entregar configurações e ferramentas reais no Mapa do Ecossistema, sem fingir que uma API 200, um status visual verde ou uma variável de ambiente equivale a homologação funcional.

Este PR depende da branch `feat/app-cliente-profundidade-foco-20261013` (PR #40) e **não altera a produção**. Os eixos mantêm foco e o botão de retorno já implementados no PR #40.

## Interface por eixo
Cada módulo fora do App da Cliente abre uma Central de Operações especializada, com quatro abas:
1. **Operação:** funções da área e acesso aos contratos canônicos de módulos filhos; botão de consulta específica por módulo com resultado real do servidor.
2. **Evidências:** verificações reais, respostas, indicação da fonte, HTTP/latência quando existentes, timestamp e separação entre contrato e QA ponta a ponta.
3. **Configurações:** somente formulários devolvidos pelo catálogo autenticado do backend, que aplicam checagem de permissão, concorrência, confirmação explícita e releitura; editor OAuth/provider existente quando autorizado.
4. **QA e aceite:** requisitos por módulo, cenários explicitamente permitidos no servidor e histórico de execução com evidência persistida. Um cenário isolado não aprova automaticamente o módulo.

## Áreas
| Eixo | Submódulos e fonte real | Configuração / limite |
|---|---|---|
| Administração | Clientes, comercial, agenda, atendimento, métricas | Consulta protegida. Regra de prazo/teto pelo editor existente na Agenda; Admin continua não homologado. |
| Financeiro | Recebíveis, comprovantes/conciliação, elegibilidade, Conta Azul, cobrança | Editor atual de liberação e rotinas de notificação; **sem baixa, aprovação de comprovante ou envio automático pelo mapa**. |
| Dev Console | Estado técnico, erros, segredos mascarados e deploy | Somente editores de origem reais e serviços especializados existentes. |
| Infraestrutura e dados | GitHub, Vercel, Supabase, backup, jobs e Power BI | Operações dos provedores já implementadas, quando acessíveis. Nenhum botão restaura banco ou altera branches. |
| Integrações | RD, Conta Azul, Meta, Agenda Google, Gemini | RD/CA/Gemini usam os editores do catálogo React e checagens de provedor. Meta/Agenda dependem de conector real. |
| Marketing | Localização, CRM/campanhas, ROI, previsão anual, funis | Campos de orçamento e previsão já permitidos no catálogo; vínculo com Meta sem teste real não é homologado. |
| Notificações | Web Push, Firebase e campanhas | **Novo editor real** dos parâmetros de rotina de atraso. Não envia ao abrir. |
| Distribuição/mobile | Android, iOS, atualização, Firebase e biometria | Play/Apple/FCM/Cloud com controles existentes; aprovação de loja e hardware requerem QA no aparelho. |
| Segurança | Sessões, RLS, credenciais, auditoria e documentos | Diagnósticos protegidos; não existe switch de RLS, política ou segredo improvisado. |
| Estabilização/QA | Checklist, homologação, riscos, aceite e auditoria persistida | QA autorizados auditados; sem marcação automática de 66 itens como concluídos. |

### Novo contrato de configuração: notificações financeiras
No React, **`worker/admin-notificacoes.ts`** implementa `GET /api/admin/notificacoes/automacao` (retorna `config`) e `PATCH` autenticado para configurações. Os controles usam exclusivamente esse contrato real:
- `atraso_habilitado`: habilitar/desabilitar avisos de atraso;
- `frequencia_atraso_horas`: intervalo, inteiro de 1 a 720 horas;
- `max_tentativas`: inteiro de 1 a 10;
- `atraso_recorrente_intervalo_dias`: inteiro de 1 a 30 dias.

O editor faz `GET` autenticado, valida os tipos, habilita campo somente com `notifications.manage`; em alteração, relê valores e baseline, envia `PATCH` via `/api/infra-scan?mode=ecosystem-qa-save`, relê e tenta persistir evento de QA. O backend requer **`notifications.manage` e `agents.run`**, faz whitelist de chaves/limites e impede alterações que substituam edições concorrentes.
Para **ligar** `atraso_habilitado`, além da confirmação usual é necessário digitar `ATIVAR AVISOS`, pois a rotina agendada pode efetuar comunicações financeiras. **Nenhuma alteração ou disparo foi realizado nos dados de produção por esta entrega.**

## Garantias técnicas
- 11 eixos e 66 módulos operacionais originais; nenhum módulo/ID server foi substituído, nem foi criada conexão artificial.
- Instanciação do painel depende de ID existente em `byId`; `canonical` encaminha view-only a um contrato existente.
- Links são internos e pré-filtrados `*.html`. O resultado de `GET` não expõe payloads de clientes, segredos, tokens nem respostas brutas das origens; exibe apenas evidência filtrada pelo servidor.
- Todos os cenários de QA pedem consentimento no clique e precisam de permissão `scenario.permission`; ação permitida é novamente validada no servidor.
- Provedores e módulos sem backend editável têm ferramentas de diagnóstico, sem switches aparentando salvar.
- APIs de cobrança/notificação são sensíveis: **abrir o drawer e consultar dados nunca inicia envio**.

## Estado da validação
- Confirmado por revisão do código React: o contrato GET/PATCH de `/api/admin/notificacoes/automacao` e a proteção de sessão/mesma origem + permissão de gestão para mutações.
- Scripts novos e alterados submetidos à checagem sintática V8; mapeamento dos 10 eixos confrontado com `SPEC` e os 66 contratos.
- Suíte Node do projeto e teste em navegador autenticado não foram confirmados nesta entrega, pois os workflows existentes vinham falhando sem executar etapas.
- **Não homologar alterações em ambiente real ou E2E** até confirmar Preview, privilégios, confirmação de campos, trilha de auditoria, dispositivo e comportamento real de comunicação.
