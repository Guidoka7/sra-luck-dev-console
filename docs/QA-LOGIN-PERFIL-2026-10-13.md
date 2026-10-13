# QA funcional do módulo Login e Perfil
Data: 13/10/2026

## Origem da divergência visual
O drawer mostrava GET `/api/cliente/session` como 'Proteção da sessão', mas o catálogo esperava HTTP 401. O handler real do React, `worker/index.ts`, retorna **HTTP 200** com `{autenticado:false}` para solicitações sem `cliente_session`; retorna HTTP 503 se o segredo de sessão estiver indisponível, e com token válido retorna `autenticado:true` e ID. Esse é um contrato de consulta, não aceitação E2E.

## O que foi corrigido
- Atualização do catálogo para refletir HTTP 200 + `autenticado:false` e rejeitar retorno autenticado indevido.
- Novo QA executável diretamente no drawer **Login e perfil**: `client_session_denial` — solicitações reais ao React somente com GET e **sem token M2M ou cookie de cliente verdadeiro**.
- Verificações individuais:
  1. GET `/api/cliente/session` sem cookie devolve HTTP 200, `autenticado:false`, sem identificador de cliente.
  2. Resposta da sessão declara `Cache-Control: no-store`.
  3. Cookie inválido e aleatório não autentica nem vaza identificador.
  4. GET `/api/cliente/perfil/foto` sem cookie retorna 401 e não entrega arquivo privado.
  5. O mesmo endpoint com cookie forjado retorna 401.
- A execução exige autenticação e permissão no Dev Console; grava resultado e releitura de auditoria. O relatório guarda status e verificações, **não guarda cookies, respostas de clientes ou credenciais**.
- O campo `scope: security_boundary` não aprova o módulo. Apenas confirma os cenários negativos. A marcação geral de QA funcional continua pendente.

## Aceite funcional ainda necessário
- Fazer login com duas contas de QA distintas, cada uma associada a cliente QA **existente em ambiente isolado**.
- Conferir sessão válida, expiração de 30 dias ou vencimento controlado em ambiente QA, revogação de acesso quando aplicável, logout, persistência esperada e segregação dos endpoints autenticados.
- Confirmar comportamento nos navegadores reais, Android e iOS; testar recuperação de senha/CPF+data de nascimento sem identificar cliente real.
- Comparar **uma mudança autorizada** em requisitos de acesso ao app com seu resultado na jornada, sem alterar regra comercial de produção para marcar check verde.

## Limites
O novo teste negativo pode passar com quatro solicitações GET sem provar autenticação bem-sucedida, expiração ou isolamento. Não executar login com dados reais, forçar logout de clientes nem rotacionar sessões de produção.
