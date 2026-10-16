# IA e MCP no Dev Console

## Escopo entregue

A aba **Integrações → IA e MCP** contém dois tipos independentes de conexão:

- OpenAI e Claude (Anthropic): credencial de API própria, descoberta autenticada de modelos e geração manual de texto.
- Servidores MCP remotos: conexão Streamable HTTP pelo SDK oficial, descoberta real de ferramentas, autorização individual por esquema e execução manual.

Salvar uma configuração não executa prompts ou ferramentas. Conexões novas começam pausadas. Nenhum dado de cliente, financeiro, banco ou monitoramento é anexado automaticamente a mensagens. Não existe agente autônomo ou loop que combine IA e ferramentas nesta versão.

## Como cadastrar

### Provedor de IA

1. Adicionar OpenAI ou Claude, dar um nome e cadastrar a chave no campo do cofre.
2. Salvar; em seguida, **Testar conexão** consulta a API real de modelos (sem gerar texto).
3. Abrir Configurar, escolher um modelo efetivamente retornado, ajustar limites e ativar execução manual.
4. **Testar resposta** permite digitar a mensagem, revisar o destino e confirmar o envio. Essa chamada consome créditos da API.

As URLs dos provedores são fixas no backend: `api.openai.com` e `api.anthropic.com`. A chave nunca é enviada a uma URL configurável de provedor de IA. Uma lista parcial de modelos é identificada como parcial; apenas modelos efetivamente descobertos podem ser usados. Chaves multiworkspace Anthropic que exigem cabeçalho de workspace não são suportadas nesta versão; use uma chave restrita ao workspace.

### Servidor MCP

1. Adicionar o endereço exato HTTPS do endpoint Streamable HTTP.
2. Escolher sem autenticação, Bearer token ou x-api-key; cadastrar a credencial quando aplicável.
3. Salvar e testar. O Console faz conexão e tools/list reais, sem chamar ferramentas.
4. Abrir Ferramentas e revisar o esquema antes de autorizar cada ferramenta.
5. Ativar a conexão. Na execução manual, selecionar a ferramenta, preencher JSON e confirmar o conteúdo e o destino.

Descrições e anotações do servidor não são permissões confiáveis. Uma indicação readOnlyHint não libera execução nem garante ausência de efeitos. O digest aprovado inclui nome, descrição, esquemas e anotações. O catálogo é consultado novamente antes de cada chamada; mudança bloqueia o envio até nova revisão.

## Limites explícitos

- MCP remoto por HTTPS / Streamable HTTP, respostas JSON e SSE, usando `@modelcontextprotocol/client` 2.3.1. A negociação e a compatibilidade de protocolo ficam no SDK oficial.
- Sem stdio, processos locais, OAuth interativo, refresh automático de credenciais, sampling, roots, upload ou execução autônoma.
- Somente hosts DNS públicos com IPv4 roteável; porta 443; sem query string, credenciais embutidas ou redirecionamento. Servidores exclusivamente IPv6 não são suportados.
- Máximo de 200 ferramentas e oito páginas no catálogo; catálogo além do limite é recusado como incompleto, nunca apresentado como completo.
- Esquemas JSON são limitados em tamanho/profundidade; regex, formatos e referências não são compilados. Ferramentas com esquemas fora desse subconjunto não podem ser autorizadas.
- Prompts até 8.000 caracteres; corpo JSON até 64 KiB; respostas HTTP até 1 MiB; saída apresentada até 32.000 caracteres.
- Até 500 operações/dia por conexão (padrão 20), reinício à meia-noite UTC. Descobertas também contam. Uma operação pode envolver várias requisições de protocolo.
- Uma operação simultânea por conexão. Reserva persistente anterior à chamada externa, idempotência por UUID e ausência de retry automático.
- Tempo máximo configurável entre 3 e 30 segundos; geração com limite entre 64 e 8.192 tokens de saída (padrão 512).
- Limites monetários globais devem ser configurados no provedor. O Console registra tokens quando retornados pela API; não calcula custo em moeda nem afirma representar a fatura completa.

## Persistência e cofre

Somente o Supabase **sra-luck-dev-console** (`grjjatjnbcxksvftoqiv`) recebe as tabelas:

| Tabela | Conteúdo |
| --- | --- |
| dev_ai_connections | Configuração, ciphertext, modelos, catálogo e hashes autorizados |
| dev_ai_runs | Metadados de execução, quota, status, latência, tokens e códigos de erro |
| dev_ai_connection_events | Auditoria de alterações, hashes autorizados e limites por revisão/responsável |

A view privada dev_ai_connection_summaries lista somente metadados e contagens; os catálogos e esquemas completos são carregados sob demanda.

Credenciais usam AES-256-GCM com chave derivada de DEV_SESSION_SECRET e AAD vinculado ao UUID da conexão. Não há fallback para credenciais de outros conectores. A API do browser nunca retorna ciphertext, IV, tag ou chave. Alterar DEV_SESSION_SECRET exige planejamento de rotação das credenciais cifradas, assim como no cofre técnico existente.

Prompts, argumentos e respostas não são persistidos no histórico. São enviados somente ao serviço confirmado e a saída é apresentada como texto inerte na sessão atual do navegador. O provedor remoto pode ter sua própria retenção de dados; OpenAI recebe store:false na Responses API.

As três tabelas têm RLS habilitada e acesso negado a anon/authenticated/PUBLIC. Apenas service_role opera via backend. RPC e trigger são SECURITY INVOKER, com search_path vazio e EXECUTE revogado de usuários públicos. Nenhuma nova Vercel Function foi criada: o rewrite usa infra-scan?mode=ai-connections.

## Permissões

| Capacidade | Permissão |
| --- | --- |
| Consultar metadados | integrations.view |
| Cadastrar/alterar chave, testar e autorizar ferramentas | connectors.manage |
| Gerar texto / executar ferramenta | ai.execute |
| Consultar histórico | audit.view |

Owner mantém seu acesso existente. Developer recebe ai.execute; operator/viewer não ganham esse acesso implicitamente. O backend verifica permissões em cada chamada. Alterações de configuração usam revisão otimista para evitar sobrescrita; triggers persistem auditoria na mesma transação.

## Falhas e idempotência

A RPC dev_ai_reserve_run bloqueia a conexão por transação e valida revisão, habilitação, concorrência, idempotência e quota antes de criar o registro running. Sem persistência, não há chamada externa.

Timeout ou falha ao gravar o resultado podem deixar o efeito remoto desconhecido. O Console não reenvia automaticamente. Reservas antigas são tratadas como unknown após dois minutos na próxima reserva; o identificador anterior continua impedindo repetição. Pausar ou rotacionar uma conexão impede novas submissões; não cancela efeitos de uma chamada já iniciada.

## Validação e publicação

- Testes unitários e DOM: credencial cifrada, isolamento por conexão, DNS/socket fixados, SSRF, redirects, limites, permissões, quota, idempotência, mudança de ferramenta, confirmação, saída inerte e limpeza do campo da chave.
- Round-trip com SDKs oficiais cliente/servidor por Streamable HTTP em JSON e SSE, sem enviar dados a serviços externos.
- Testes transacionais no banco real (rollback): reserva, duplicidade, concorrência, quota e auditoria.
- npm run check; npm run check:cloudflare; npm audit --omit=dev.
- Nenhuma chave OpenAI/Anthropic ou servidor privado MCP foi cadastrada automaticamente. A autenticação e a geração reais de cada conta só são comprovadas após o responsável cadastrar a credencial e executar os testes no Console.

Rollback: publicar o commit anterior do Console e manter as tabelas sem apagar histórico. Alternativamente, pausar as conexões na configuração. Não reverter o banco do aplicativo, pois ele não é alterado por esta entrega.

## Referências oficiais

- https://developers.openai.com/api/docs/guides/text
- https://platform.claude.com/docs/en/api/overview
- https://ts.sdk.modelcontextprotocol.io/v2/clients/connect
- https://ts.sdk.modelcontextprotocol.io/v2/testing
- https://supabase.com/docs/guides/database/postgres/row-level-security

## Auditoria diária de sincronização CRM — fase 1

O Console acrescenta uma auditoria agendada **somente leitura** na mesma aba IA e MCP, com execução diária e opção manual autorizada. Esta auditoria não chama provedores IA nem ferramentas MCP automaticamente: é deliberadamente determinística e isolada. Confere progresso de funis, execuções, falhas e revisões pendentes; não lê novamente o universo de leads. A **reconciliação por ID** entre RD e vendas importadas continua **não comprovada**, mesmo sem alertas de progresso. Detalhes, limitações e plano de homologação em [MCP-AUDITORIA-CRM-2026-10-16.md](MCP-AUDITORIA-CRM-2026-10-16.md).
