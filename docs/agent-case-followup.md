# Relatórios e acompanhamento das correções

O drawer de cada agente reúne escopo, consulta atual, alertas, ações e correções do seu domínio. Uma falha de uma fonte não transforma todos os agentes em indisponíveis: cada agente operacional usa suas próprias fontes obrigatórias. Dados ausentes permanecem desconhecidos.

## Da proposta ao resultado

1. Uma pequena correção permitida é preparada para revisão.
2. Commit e publicação continuam exigindo as aprovações e permissões existentes.
3. Depois da publicação autorizada, o agente consulta o deploy e confirma ambiente, SHA e versão ativa em produção.
4. A primeira observação de READY já executa uma nova coleta dos detectores.
5. O caso permanece em observação por 24 horas, pois os erros usam uma janela móvel. Uma ocorrência com horário posterior ao deploy sinaliza recorrência imediatamente.
6. Falta de dados ou falha de consulta não fecha o caso. Nova tentativa é permitida quando a correção falhou ou não resolveu, mantendo vínculo com a tentativa anterior.
7. O resultado final se refere ao sinal observado. Ausência de erros não prova um teste funcional completo, nem recebimento de push no aparelho.

## Execução

- Novo cron autenticado `mode=agent-followup`: diário às 08:35 de Brasília, até 3 casos por execução, priorizando os menos recentemente consultados.
- O acompanhamento não chama modelo de IA nem gera/publica alterações. Usa o principal ativo com `agents.run` e a configuração automática existente.
- Lease por revisão e intervalo mínimo de 5 minutos evitam coletas duplicadas entre cron e navegador.
- A tela atualiza o acompanhamento a cada 30 segundos, respeitando o intervalo mínimo de 5 minutos entre verificações do mesmo caso. Fechar a tela não remove os casos do banco; o próximo acompanhamento automático depende do cron diário.
- A tentativa de publicar cron de 5 minutos foi recusada pela Vercel (`cron_jobs_limits_reached`): a conta está no plano Hobby. Não há acompanhamento a cada 5 minutos com a tela fechada. Isso exige um agendamento mais frequente disponível; nenhum plano foi alterado.
- Últimas 12 análises por tentativa; visão geral limitada aos 30 registros de correção mais recentes. Tentativas não resolvidas permanecem acionáveis.
- Se outra versão substituir o deploy esperado, o caso exige revisão; não se executa um novo deploy às cegas.
- Os detectores atuais de correção observam o Sra. Luck. Uma proposta voltada ao próprio Console não é encerrada com base nesses detectores.
- CRM permanece somente leitura; especialistas apontam o que revisar, sem modificar negociações ou regras de importação.

## Validação antes de chamar de operacional

A implantação do código não basta: em produção, validar um caso aprovado passando por commit, CI, deploy, primeira coleta e resultado; testar cron com a tela fechada, credenciais e permissões do principal, recorrência e indisponibilidade de fontes. Não há caso real executado automaticamente pela implementação desta mudança.
