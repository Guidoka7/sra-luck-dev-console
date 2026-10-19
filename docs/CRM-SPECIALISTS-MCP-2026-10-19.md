# Especialistas CRM alimentados pelo MCP

Cinco especialistas determinísticos no drawer existente de Relatório dos agentes:

- Escopo dos funis: importações fora da seleção e vendas em funis excluídos.
- Identidade e duplicidades: correspondências ambíguas por identificadores confiáveis.
- Preferência pela venda: negociação perdida usada apesar de venda elegível da mesma identidade.
- Fechamento e modalidade: campos obrigatórios ausentes.
- Reconciliação dos vínculos: divergência de IDs e duplicidade de vínculos no espelho local.

Todos compartilham `crm_sync_progress.especialistas` da conexão MCP já configurada. Não há chamadas a modelo de IA para esta análise. A conexão OpenAI opcional continua restrita à proposta de correções de código. Ausência dessa conexão não bloqueia os especialistas nem a coleta MCP.

A seleção de especialistas em Alimentação dos agentes controla somente quais relatórios aparecem ativos. Não desativa filtros de importação, não libera funis excluídos e não autoriza escrita no RD.

## Contrato da origem

A captura existente faz GET adicional, fixo e somente leitura em `/api/admin/integrations/rd-station/importacoes/especialistas`, autenticado pelo conector já existente. A indisponibilidade desta extensão preserva a auditoria de progresso, mas deixa especialistas sem evidência.

Resposta versão 1: `escopo: "espelho_local"`, `completa`, `verificado_em` (consulta), `evidencia_em` (observação mais antiga no espelho) e `metricas` com inteiros não negativos ou `null`:

`funis_excluidos_importados`, `vendas_excluidas_em_conflito`, `identidades_ambiguas`, `perdidos_preferidos_com_venda`, `sem_fechamento`, `sem_modalidade`, `divergencias_vinculo`.

O MCP sanitiza o contrato e descarta campos livres e registros pessoais. Coleta e evidência precisam estar dentro de 26 horas, com tolerância de cinco minutos para relógio. Dados antigos, métricas ausentes, versão desconhecida ou varredura incompleta nunca viram zero ocorrências.

Esta auditoria não comprova paridade integral com o RD, nem corrige clientes automaticamente. Uma venda em funil excluído gera revisão e mantém a exclusão.

## Migração e verificação

Migração aditiva `crm_specialists_settings` aplicada ao banco que já possui as tabelas de agentes (`xkoewdrblitvzxqpnvfk`), sem alteração de tabelas de clientes. RLS da configuração preservada; `anon` não possui SELECT e `authenticated` não possui UPDATE. O projeto dedicado antigo `grjjatjnbcxksvftoqiv` não possui essas tabelas e não foi alterado.

A execução real exige a publicação coordenada do endpoint na aplicação e do Console. Um preview do MCP permanece isolado das fontes de produção. Alteração do contrato exige validar novamente a conexão e a aprovação das ferramentas, conforme o mecanismo existente de digest.
