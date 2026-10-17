# Agentes: alimentação MCP e correções revisáveis

A configuração reaproveita a conexão MCP agregada já verificada e a conexão OpenAI já cadastrada que possui modelo. Não cria nem troca credenciais. Na inspeção de 16/10/2026, a OpenAI estava em `error / UPSTREAM_HTTP`; geração e análise permanecem bloqueadas até teste real da conexão em Integrações. O MCP GitHub cadastrado é readonly e não é usado para escrever código.

## Fluxo

- Agentes → Relatório e correções abre o drawer com relatório MCP formatado, dados técnicos recolhidos, bloqueios e histórico persistente.
- O Guardian chama o ciclo server-side no agendamento existente. O drawer consulta estados a cada 30 segundos e acompanha deploys enquanto a tela está aberta. O ciclo automático tem trava persistente e frequência máxima de uma hora; coleta MCP a cada seis horas para respeitar a cota da conexão.
- Alimentação usa apenas `crm_sync_progress` e `system_monitoring_status`, com autorização por digest, limites e auditoria da conexão existente. CRM permanece somente leitura. Horário de coleta não substitui horário das fontes.
- Para uma falha técnica com arquivo identificado na evidência, o ciclo pode preparar uma proposta por dia. Falhas sem arquivo exigem indicação do caminho no drawer; nunca há busca genérica nem inferência de um arquivo sem evidência.
- A proposta só pode mudar um arquivo existente de interface, até 60 linhas; regras financeiras, CRM, autenticação, configuração, dependências e acesso a credenciais ficam fora do escopo. A validação estática não executa código gerado. Ela não comprova correção funcional.
- Commit cria branch `agent-fix/<id>` e PR, preservando a versão revisada. Nenhuma alteração chega à main sem o botão Deploy.
- Deploy verifica main/base, SHA, arquivo exato, ausência de arquivos extras e CI bem-sucedido no SHA aprovado. CI ausente, cancelado, pulado, pendente ou com falha bloqueia a publicação. Precisa de GitHub/Vercel configurados com acesso existente ao projeto.
- Deploy faz merge e publica o SHA de merge. Não muda permissões, proteções ou política de publicação automática.
- Verificação exige deploy READY de produção, SHA esperado e alvo atual do projeto. Nunca usa apenas HTTP 200 para resolver o incidente. Exige fontes disponíveis e ausência da falha após 24 horas (a telemetria de erros tem janela móvel de 24h).
- O relatório registra `verifying`, `resolved`, `not_resolved`, `failed` ou `unknown`; conclusão nova gera aviso no painel. Sem deploy real não há teste ponta a ponta nem comprovação de resolução. Não envia notificações a clientes.
- Operações externas ambíguas ficam em `unknown` sem repetição automática. O operador confere branch/PR/deploy em Engenharia antes de qualquer recuperação manual.

## Persistência e acesso

Migration `20261016215811_agent_mcp_corrections.sql`: configurações, relatórios agregados, propostas e evidências com RLS e acesso exclusivo de `service_role`. O navegador recebe apenas conteúdo autorizado por sessão/RBAC. Leituras de código exigem `code.view`; análise/preparação exige `ai.execute`; configuração exige `agents.configure` e `ai.execute`; commit/deploy exige `releases.manage`. Prompts e credenciais não são registrados nos logs de IA.

## Limitações atuais

- Erro na OpenAI impede gerar patches; MCP não fornece inferência de um modelo nem transfere a assinatura ChatGPT ao servidor.
- Alterações em TSX/JSX/CSS dependem do CI do repositório para compilação e testes. Scripts JS clássicos também passam por parsing sem execução.
- Ausência de acesso ao conector, testes do GitHub ou cron executável impede certificar funcionamento autônomo. Não há bypass para essas falhas.
- O verificador acompanha a falha operacional original; cobertura visual ou de interação específica continua dependendo do teste funcional descrito na proposta e dos testes disponíveis no projeto.

## Validação

`npm run check`: sintaxe, contratos, segurança e testes. Casos novos cobrem alteração pequena sem execução, escopo, código remoto, tamanho, sintaxe, evidência de arquivo, fonte ausente, SHA/deploy divergente, janela de observação, OpenAI indisponível, hash alterado e ferramenta MCP modificada.

## Bloqueio de publicação observado

Os checks do GitHub falharam sem iniciar o runner. A interface do GitHub informou falha de pagamentos recentes ou necessidade de aumentar o limite de gastos. Isso bloqueia tanto o Guardian por Actions quanto os gates de CI. Não foram alterados dados de cobrança, limites ou proteções. Testes locais: 296 aprovados; segurança do repositório e pacote estático aprovados.

## Operacionalização em 17/10/2026

O ciclo tem fallback diário próprio às 08:30 de São Paulo (`30 11 * * *`), além da chamada pelo Guardian existente. A trava compartilhada impede duplicidade. O drawer permite Executar ciclo agora pelo mesmo serviço, com RBAC de agents.run e ai.execute; não ignora a trava nem a cota. A coleta automática usa o usuário configurador ativo e autorizado; se ele perder o acesso, interrompe e registra o bloqueio. O Firebase publicado permanece preservado. A migration já estava aplicada; não reaplicar.

Análise e correções continuam dependendo da validação real da conexão OpenAI existente. A assinatura do ChatGPT não substitui uma credencial do provedor no servidor. CI em falha ou sem execução bloqueia Deploy; não há bypass.
# Análise operacional das evidências MCP

O drawer agora prioriza evidências por regras verificáveis, mesmo com a OpenAI indisponível. A leitura usa até 14 relatórios da conexão MCP selecionada, dentro de 14 dias, sem novas chamadas MCP, alterações de schema ou operações no CRM. A análise não consome tokens de IA.

- Verifica oito fontes esperadas e a data de cada registro (janela de 26 horas para a rotina diária); atualizar o relatório não torna um registro antigo recente. Dados ausentes, duplicados, futuros ou inválidos permanecem desconhecidos.
- Destaca falhas de sincronização, seleção alterada, revisão pendente, contagens inconsistentes e passada incompleta. As recomendações preservam os filtros de elegibilidade e funis excluídos; nenhuma delas executa importação, reprocessamento ou exclusão.
- Compara contagens apenas quando há duas coletas da mesma conexão e seleção declarada estável. Contagens iguais de funis não garantem identidade da seleção, e quedas no contador não viram progresso negativo.
- Sinaliza possível estagnação somente com consultas distintas, pelo menos 24 horas entre elas, passada incompleta, contador estável e mesma última execução. É uma hipótese para investigar, nunca autorização para reiniciar a sincronização.
- Recorrência conta relatórios consecutivos, não incidentes independentes. Um alerta ausente em nova evidência válida aparece como “não observado”, sem marcar o problema resolvido.
- A análise OpenAI recebe prioridades, cobertura, tendências e limitações sanitizadas, em vez do payload MCP bruto. Deve separar fatos, hipóteses e testes necessários. As restrições de escopo, aprovação de Commit/Deploy, CI e verificação em produção continuam obrigatórias.

O MCP continua sendo uma fonte de dados somente leitura; essa camada não transforma o protocolo em modelo de linguagem nem substitui a reconciliação por ID, a validação no dispositivo ou uma credencial OpenAI válida para gerar correções.
