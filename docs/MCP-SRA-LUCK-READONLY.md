# Servidor MCP Sra. Luck — fase 1 (somente leitura)

**Situação:** código em revisão. Não declarar produção ativa antes de publicar, configurar o segredo, validar o protocolo e conferir logs.

## Objetivo e arquitetura

`ChatGPT/Claude/cliente MCP -> HTTPS /api/mcp -> token próprio -> MCP stateless -> consultas agregadas do Dev Console`.

Reutiliza a função Vercel `api/infra-scan.js` via rewrite `/api/mcp`, sem criar uma nova Function. Não altera RD Station, o agendador, o cursor de importação, o banco do aplicativo nem tabelas do Dev Console. A leitura de progresso usa as duas rotas **GET** fixas e o M2M já existente em `crm-audit.js`. Na evolução para reconciliação, filtrar somente negociações com `closed_at` preenchido e modalidade **Online** ou **Presencial**; excluir explicitamente os funis **Inadimplentes** e **Vendas**, respeitar a seleção vigente e nunca reler/importar cadastros indiscriminadamente.

O serviço é **deny by default**: sem a variável `SRA_MCP_READ_TOKEN` configurada com 32 ou mais caracteres, responde 503; token ausente/incorreto, 401. O segredo nunca deve ser usado em frontend, repositório ou documentação pública. Gere uma credencial exclusiva para cada ambiente. Esta fase usa um **Bearer compartilhado** para acesso técnico; não há OAuth, login individual ou escopo por usuário. Portanto, **não habilite acesso de colaboradores sem controle adicional**.

## Ferramentas publicadas

| Tool | Fonte | Acesso | Restrições |
| --- | --- | --- | --- |
| `crm_sync_progress` | `crm-audit.capture()` | GETs fixos ao app via M2M viewer | Apenas contagens de funis, leitura e erros; **não comprova** paridade por ID |
| `crm_audit_history` | `crm-audit.history()` | Leitura Supabase Dev | 14 execuções sanitizadas, sem payload nem PII |
| `system_monitoring_status` | `dev_infra_scans` | SELECT read-only | Fonte, status e data; não expõe summaries |
| `mcp_capabilities` | Conteúdo fixo | Nenhuma fonte | Explica limitações |

Nenhuma ferramenta aceita SQL arbitrário, identificador de cliente, URL, credencial, argumentos de sincronização ou ação de escrita. O servidor não implementa operações de modificar/excluir/importar. Metadados de ferramentas `readOnlyHint` são auxiliares: a garantia vem das rotas e do código.

**O que este MCP não entrega:** lista nominal de clientes, duplicidades por ID, reconciliação independente, acompanhamento de cada contrato, ações no CRM, agente LLM autônomo. Não declarar `100% sincronizado` com base em andamento ou quantidade de páginas.

## Publicação e credencial

1. Rodar `npm ci && npm run check` e revisão de segurança na branch.
2. Criar o segredo: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Na Vercel do **Dev Console**, cadastrar `SRA_MCP_READ_TOKEN` apenas em variáveis de **servidor**. Usar valores diferentes em Preview e Produção. Nunca usar `NEXT_PUBLIC_`.
4. Confirmar que as credenciais M2M de **leitura** da Sra. Luck e a conexão Supabase Dev estão configuradas no ambiente selecionado. No preview, usar somente alvo e token preview. Não aproveitar credenciais de produção num preview de homologação.
5. Fazer o deploy de Preview, testar, validar ausência de PII no resultado e só então considerar publicação na main/produção.
6. Na configuração remota, usar `https://<dominio-do-dev-console>/api/mcp` e cabeçalho `Authorization: Bearer <SRA_MCP_READ_TOKEN>`. Não é uma URL do ChatGPT/Claude, e o token pertence ao **nosso** servidor.

Exemplo de teste com token obtido no ambiente local (não colocar segredo no histórico do shell ou em mensagem):

```bash
curl -i -X POST "https://<dominio-do-dev-console>/api/mcp" \
  -H "Authorization: Bearer $SRA_MCP_READ_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"teste-auditoria","version":"1.0.0"}}}'
```

Em seguida confirmar via cliente MCP real as chamadas `tools/list` e `tools/call` para cada ferramenta, e testar token ausente, errado, payload grande, outra origem, método não permitido, RD offline e Supabase indisponível.

## Vincular aos chats

- **Claude**: `Personalizar > Conectores > Adicionar conector personalizado`; endereço remoto `/api/mcp`, autenticação por cabeçalho fixo com Bearer quando a interface permitir. Claude admite credenciais fixas em cabeçalhos de solicitação, segundo a documentação atual.
- **ChatGPT**: em `Plugins > Adicionar servidor MCP personalizado` (quando habilitado no plano/ambiente), informar endpoint HTTPS e configurar autenticação disponível. **Não assumir** que aceita o Bearer estático neste fluxo. A integração de produção autenticada deve seguir OAuth 2.1 do contrato MCP, com autorização individual e renovação de tokens, se o modo de conexão exigir. Até essa etapa, ChatGPT permanece **não homologado**.

Referências: https://support.claude.com/pt/articles/11175166-comece-com-conectores-personalizados-usando-mcp-remoto ; https://developers.openai.com/plugins/build/auth ; https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/node/streamableHttp.html

## Automações e agente inteligente (fase posterior)

A auditoria diária já existente `/api/crm-audit` é determinística, independente deste MCP; ela não usa LLM. Para um agente que interpreta tendências, explique apenas relatórios **sem PII** via modelo de IA, com um executor agendado, política de ferramentas autorizadas, limites de chamadas/custos, trilha de auditoria e revisão humana. A orquestração precisa de runtime e credencial do modelo ou de outro executor autorizado; **MCP sozinho não executa tarefas em segundo plano**.

Etapas obrigatórias antes de ampliar: OAuth 2.1 por usuário com escopos `read:crm-aggregates`, `read:monitoring` e revogação; limitação de requisições persistente; revisão de LGPD/privacidade e retenção; reconciliação por IDs com provas determinísticas sem exposição de PII; verificação ponta a ponta dos conectores Claude e ChatGPT.

## Rollback

Remover o rewrite `/api/mcp`, reverter o commit e revogar imediatamente `SRA_MCP_READ_TOKEN`. Não tocar nas tabelas de clientes ou na integração RD.
