# Mapa: controles reais e verificação operacional

## Ambiente e versão

PRs #32 e #33 mesclados na `main`. Projeto Vercel `prj_QsrusRrmmUGL46OQE13PY9bgvELi`, equipe Juntoapp. Domínio conferido: `https://sra-luck-dev-console-juntoapp.vercel.app/mapa-ecossistema.html`.

O backend do Sra. Luck em uso aponta para `sra-luck-react-tan.vercel.app`, cuja versão implantada está na branch `feat/marketing-password-gate-20261010`, SHA `ae729e8`. Os contratos foram rastreados nessa versão; a `main` do React não contém todas as funções implantadas.

A auditoria atual do Console está no banco `xkoewdrblitvzxqpnvfk`. O projeto antigo `grjjatjnbcxksvftoqiv` contém estrutura Dev, mas não recebeu o relatório executado nesta sessão. Nenhuma URL de banco ou credencial foi alterada neste trabalho.

## Controles ligados ao backend

| Nós | Configuração real | Persistência |
| --- | --- | --- |
| cliente, cliente-login | Exigir financeiro e procedimento no acesso | POST `/api/admin/regras-operacionais` |
| cliente-liberacao, fin-liberacao | Percentuais de parcelas pagas por plano | POST `/api/admin/regras-operacionais` |
| admin-agenda, financeiro, mkt-forecast | Prazo em dias úteis e teto mensal de liberação | POST `/api/admin/regras-operacionais` |
| marketing | Cores principal, secundária e destaque | PATCH `/api/admin/configuracoes` |
| mkt-roi | Orçamento mensal | PATCH `/api/admin/configuracoes` |
| admin-comercial, int-rd, mkt-atribuicao, mkt-funil | Funis, etapas, responsáveis, origens e campos | Editor existente do RD, com versão controlada pelo servidor |
| fin-ca, int-ca | Funções e conexão Conta Azul | Editor existente Conta Azul |
| int-gemini | Modelo, limites e instruções por função | Editor existente Gemini |

Os controles somente habilitam campos confirmados pela leitura do ambiente. Gravam apenas os campos alterados, exigem confirmação e verificam o resultado com uma nova leitura. Uma mudança concorrente observada na releitura prévia bloqueia a gravação; as APIs de regras/configurações existentes não oferecem comparação atômica por versão. As funções de integração preservam sua validação por versão original.

Nenhuma regra comercial, cor, orçamento, credencial, parcela ou cliente foi alterada automaticamente. O teste de formulário com percentual `0` foi rejeitado pelo navegador e o campo voltou a `60`, sem gravação.

## Evidências confirmadas

- Catálogo explícito dos 66 módulos, com fontes, funções e aceitação por módulo.
- Endpoint `ecosystem-report`: leitura dos 66 nós, até quatro módulos em paralelo e deduplicação das fontes compartilhadas na mesma execução.
- Endpoint `ecosystem-run`: execução autorizada por `agents.run` e registro verificável em `dev_audit_logs`. Não executa operações de negócio.
- Primeiro relatório gravado: `dffc9af8-42a5-4e08-ae5b-8750fe25d392`, em 13/10/2026 01:01:43 UTC. Persistência confirmada por SQL no banco atual. A contagem de pendentes foi corrigida depois dessa primeira execução para reconciliar os 66 nós.
- RD Station: reteste real e `conectado=true` persistido em `logs_alteracoes`, 13/10/2026 01:06:13 UTC.
- Gemini: reteste real e `conectado=true` persistido em `logs_alteracoes`, 13/10/2026 01:07:12 UTC. Nenhuma mensagem foi publicada.
- Editor RD aberto pelo mapa: sete funções catalogadas, seis disponíveis; 15 funis consultados, seleção, campos e filtros existentes preservados.
- Editor Gemini aberto pelo mapa: duas funções disponíveis com modelo, temperatura, tokens, limite diário e instruções.
- Controles de elegibilidade carregaram 60/70/80 com limites 1–100 e gravação inicialmente desabilitada por ausência de alterações.
- `npm run check`: 156 testes, validação sintática/HTML e segurança passaram.
- Corrigidos: sequência assíncrona confundida com ID do nó no drawer de infraestrutura; seleção do inspector depois de busca/navegação; total de categorias do relatório.

## Bloqueios reais

| Área | Evidência | Dependência necessária |
| --- | --- | --- |
| Conta Azul | Catálogo informa credenciais ausentes | Configurar e autorizar OAuth na integração existente |
| Vercel no Console | Provedor retorna `Not authorized` | Token do servidor com acesso ao projeto/equipe corretos |
| GitHub no Console | Actions API retorna 404 | Token de leitura que alcance o repositório privado |
| Métricas Supabase no Console | Management Metrics API retorna 403 | Credencial de métricas autorizada para o projeto atual |
| Marketing via M2M | APIs de dados retornam 403 | Contrato técnico específico que preserve a proteção de Marketing; não houve bypass |
| Meta Ads e Google Agenda | Não aparecem no catálogo de provedores do React | Implementar adapters/contratos e depois autorizar credenciais |
| Conciliação | Backend retorna `disponivel=false` | Implementar e homologar provider/fluxo de conciliação |
| BI | Recepção sem métricas/modelo homologados | Fonte, OAuth/coleta, mapeamento e reconciliação do dataset |
| Mobile | Cofre Dev sem Firebase/Play/Apple/Cloud Build específicos | Credenciais próprias dos provedores e testes em aparelho real |
| Biometria | Sem contrato de passkey no aplicativo implantado | Implementação autoritativa no React e teste em aparelho |
| Backup | Metadados não provam restauração | Restaurar em ambiente isolado e verificar integridade |

## Critério de status

`contractVerified` significa somente que as consultas descritas responderam com o contrato esperado. A sessão da cliente inclui teste negativo de rejeição de uma consulta sem cookie; isso não valida login positivo nem isolamento entre duas contas. `functionalVerified` permanece falso sem um cenário ponta a ponta comprovado. Credenciais cadastradas, catálogo, HTTP 200, merge ou deploy não substituem essa evidência.

As linhas agregam alertas da árvore, inclusive nós recolhidos, e abrem o diagnóstico correspondente. Verde técnico permanece estático; alertas têm uma linha contínua com destaque em movimento. Sem evidência completa, cinza. Animações respeitam movimento reduzido.

## Verificação final nesta sessão

Produção `READY`, SHA `06cc9609c2a1936720a740db5fc592d221cc2259`. Relatório `365772fb-4080-46f2-8936-35d8aff25401`, gravado em 13/10/2026 01:18:19 UTC e confirmado por SQL: 66 nós, 28 contratos verificados, 30 com bloqueios, 8 pendentes e zero nós com QA funcional integral certificado. Os totais reconciliam os 66 nós.

Os nove formulários foram conferidos no navegador autenticado após corrigir a seleção por busca. Todos carregaram seus campos reais habilitados para owner e mantiveram Salvar desabilitado sem mudanças. Leitura e renderização confirmadas; não foi realizado teste positivo de alteração comercial em produção.

Prints entregues: mapa final, editor RD, regras de elegibilidade e resultado da verificação. A homologação integral dos 66 módulos permanece pendente pelas dependências da tabela acima.
