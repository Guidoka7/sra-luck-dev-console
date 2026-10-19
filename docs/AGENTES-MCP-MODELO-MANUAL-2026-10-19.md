# Operação dos agentes — MCP como fonte, modelo manual

## Situação do ambiente em 19/10/2026 (evidência observada)

- Projeto consultado: Supabase `sra-luck-production` (`xkoewdrblitvzxqpnvfk`), diferente do Supabase legado do Dev Console.
- A conexão MCP `SRA_MCP_READ_TOKEN` estava habilitada, verificada, com quatro ferramentas cadastradas e autorizadas: `crm_sync_progress`, `crm_audit_history`, `system_monitoring_status` e `mcp_capabilities`.
- Relatórios de alimentação já existem em `dev_agent_reports`, incluindo 19/10 às 15:29 UTC; são dois documentos agregados: progresso CRM e estados de monitoramento.
- Duas conexões OpenAI estavam em erro `UPSTREAM_HTTP`. Esse erro NÃO é um erro do MCP verificado. Não usar essas conexões como fonte de agentes.
- Nenhuma das fontes MCP atuais contém IDs suficientes para comprovar conciliação completa CRM × clientes; faltam recibos de entrega mobile, evidência de restauração de backup e dados financeiros por contrato.

## Alteração proposta e política de execução

O modo dos agentes usa exclusivamente MCP + regras determinísticas para varredura no servidor, coleta e diagnósticos verificáveis. O `tick` não chama API OpenAI nem gera patches automaticamente. O login no ChatGPT/Work não é transferido para o servidor via MCP. O campo de escolha é **uma preferência manual**, não uma credencial, uma sessão nem um comando de execução do modelo.

Na aba Agentes → Relatório e correções → Alimentação:
1. Selecionar a conexão MCP já autorizada.
2. Escolher `MCP (sem IA)`, `ChatGPT (manual)` ou `ChatGPT Work (manual)`.
3. Preencher livremente o nome do modelo desejado (ex.: `GPT-6.1 Sol`). Não se faz autodetecção, nem seleção implícita, nem uso da API.
4. Manter a coleta agendada somente após o teste. Salvar registra `analysis_route`, `manual_model` e elimina o vínculo `ai_connection_id` para esse fluxo.
5. Para análise por modelo ChatGPT/Work, o usuário deve abrir esse ambiente e usar seu MCP/conectores autorizados ali, quando suportado. O Dev Console apenas apresenta evidências verificáveis.

A rota `POST /api/agentes` (`analisar`) agora retorna diagnóstico **MCP + regras** com carimbo da coleta, cobertura e ressalvas, não geração de texto de LLM. A auditoria dessa ação é `agents.mcp_analysis` com `model_executed=false`. Corrigir código exige processo separado com aprovação humana; a UI não oferece preparação automática na modalidade manual. Histórico de propostas antigas não é descartado.

A alimentação agregada atual ainda consulta apenas duas das quatro ferramentas MCP: `crm_sync_progress` e `system_monitoring_status`. As ferramentas `crm_audit_history` e `mcp_capabilities` continuam disponíveis na área de testes manuais da integração. Não expandir a coleta automaticamente sem revisão dos limites e dos contratos de saída.

## Agendamento existente e auditoria

- Vercel: `GET /api/infra-scan?mode=agent-cycle`, cron `30 11 * * *` (08:30 Brasília).
- Guardian: `GET /api/infra-scan`, 11:00 UTC; CRM Audit: 11:15 UTC.
- Ciclo MCP preserva lock `dev_agent_claim_tick`, usuário configurador ativo, autorização por digest, limite da conexão e guarda dos últimos 14 relatórios. Não reexecutar tentativa de resultado remoto desconhecido.
- A tarefa agendada no ChatGPT é **independente** dos cron jobs do Dev Console; ela só pode conferir e explicar dados se as ferramentas estiverem disponíveis no contexto da execução.
- Relatórios auditáveis no Drawer: `dev_agent_reports`, `dev_ai_runs`, `dev_agent_settings.last_tick_at/last_errors` e `dev_job_runs`. Datas de consulta não comprovam atualidade das fontes subjacentes.
- Para cada agente, distinguir `partial` de `not_verified`. O MCP existente não prova saúde de todas as áreas.

## Implantação segura

1. **Executado em produção em 19/10/2026:** migration `20261019155216_agent_mcp_manual_route.sql`, histórico `20261019155216 / agent_mcp_manual_route`. Confirmar no Supabase as colunas e duas constraints após cada restauração ou novo ambiente. A alteração é aditiva (duas colunas e duas constraints), sem seleção manual de modelo automática.
2. Validar `npm ci && npm run check` e testes de segurança no commit final. Se GitHub Actions não iniciar ou falhar, **não** tratar como aprovado e não publicar.
3. Realizar deploy de preview sem usar credenciais de produção onde não forem autorizadas. Conferir o drawer, o bloqueio de API, os campos manuais e o diagnóstico. Confirmar que a origem RD Station continua somente leitura.
4. Publicar após aprovação e verificações. No drawer, gravar a configuração `work` ou `chatgpt` e modelo selecionado pelo operador; somente então testar manualmente o acesso aos conectores no ambiente escolhido.
5. Rodar `Atualizar dados pelo MCP` com ator autorizado; verificar dois `mcp_call` bem-sucedidos com IDs de execução e um `dev_agent_reports` novo. Não contar `connection verified` como prova de coleta.
6. Acionar `Executar varredura agora` ou aguardar o cron; conferir trava, erros, relatórios novos, carimbo de cada fonte, cobertura por agente e ausência de novas chamadas `generate` à OpenAI.
7. Um relatório com fonte ausente deve mostrar `NÃO VERIFICADO`, não `OK`. Um `401` ou `429` deve aparecer como bloqueio, com causa e horário.
8. Não modificar dados no RD Station. Commit/deploy ou correções críticas dependem de aprovação específica.

## Critério de conclusão

Só aprovar a nova rotina após confirmar: migração correta, CI validado, preview funcional, execução real MCP, relatório persistido, agendamento comprovado, nenhuma chamada automática à OpenAI, ausência de exposição de segredos/PII e rastreabilidade das lacunas de cobertura. Se qualquer critério falhar, registrar como `BLOQUEADO` ou `PARCIAL` e conservar PR aberto.

Rollback: reverter o deploy/código; as colunas aditivas podem permanecer sem efeito. **Não** destruir relatórios de auditoria nem remover credenciais existentes.
