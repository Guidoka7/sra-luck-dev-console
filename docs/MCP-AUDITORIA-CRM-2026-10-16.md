# Auditoria agendada RD Station → Sra. Luck (fase 1)

Data: 16/10/2026. Continuidade da aba **Integrações → IA e MCP**. Esta implementação não altera o aplicativo Sra. Luck, nem os agendadores, cursor, seleção, origem das negociações ou credenciais do RD Station.

## Funcionamento e limites comprováveis

- Agendamento nativo Vercel: `GET /api/crm-audit`, diariamente às **11:15 UTC**, aproximadamente **08:15 em Brasília**. No plano Hobby, a plataforma pode executar a tarefa durante a hora seguinte.
- Reutiliza **`api/infra-scan.js`**, sem criar uma 13ª Function e sem alterar o cron atual do Guardian.
- `GET` autenticado com `Authorization: Bearer CRON_SECRET` efetua **uma** reserva diária por UUID determinístico e só então consulta as fontes. Um segundo acionamento no mesmo dia não executa novas consultas. `POST` manual exige sessão, `agents.run`, mesma origem e confirmação na interface. `GET` com sessão `audit.view` mostra histórico sem iniciar a auditoria.
- Resultado e métricas mínimas vão para `public.dev_job_runs` **no banco exclusivo do Dev Console**. RLS e privilégios existentes são preservados; sem migração nova. O log manual registra o usuário que acionou. Persistência falhou → não consultar a fonte.
- Solicitações autenticadas M2M, somente GET, para caminhos **fixos**, sem redirects, com timeout, limite de bytes e `x-dev-actor-role: viewer`:
  - `/api/admin/integrations/rd-station/importacoes/progresso`
  - `/api/admin/integrations/rd-station/importacoes?limite=20`
- A API não consulta todo o CRM, não percorre novamente leads/contatos, não solicita novos lotes e não modifica cursores.
- Verificações: seleção de funis, conclusão da passagem, mudança de configuração, pausa, erros das últimas 24h, execuções disponíveis e revisões pendentes.
- A resposta contém contagens de **negociações lidas**, sem e-mails, telefones, CPFs, nomes, chaves, payloads originais ou prompts. Erros são códigos sanitizados.

## Não confundir três indicadores

| Evidência | Fase 1 | Interpretação |
| --- | --- | --- |
| **Progresso do cursor** da importação existente | Implementado | Diz quais funis/páginas a importação declarou ler |
| **Falhas e revisões** das execuções recentes | Implementado | Sinaliza falhas e trabalho aguardando conferência |
| **Paridade por ID** entre negociações elegíveis no RD e vendas importadas, incluindo duplicatas e campos obrigatórios | **Pendente** | O status é **não comprovado**, inclusive quando a leitura está sem alertas |

A regra de negócio vigente na origem (15 funis selecionados, qualquer status e etapa, desde que `closed_at` esteja preenchido e `custom_fields['tipo-de-agendamento-presencial-ou-online']` seja exatamente Online ou Presencial) **não pode ser inferida** pela contagem agregada de páginas lidas. A auditoria não usa `created_at` como substituto do fechamento e não infere modalidade. <https://github.com/Guidoka7/sra-luck-react/blob/main/docs/RD-DATA-FECHAMENTO-2026-10-15.md>

## Próxima fase: reconciliação independente (não implementada)

1. Estabelecer contrato de evidência **somente leitura** no Sra. Luck para cada execução: versão/assinatura da seleção de 15 funis, marco temporal, cursor completo, intervalo consultado, conjunto paginado de IDs RD elegíveis (ou hashes determinísticos sob chave compartilhada), IDs de vendas vinculadas, IDs em revisão, validação dos campos `closed_at` e modalidade, e exceções justificadas (duplicidade/telefone).
2. Construir comparação determinística com contagens `elegiveis`, `importados`, `ausentes`, `duplicados`, `invalidos` **por funil e por execução**, exigindo conclusão total do cursor e mesma janela/assinatura. Tratar campos indisponíveis, permissões negadas, páginas incompletas e eventuais diferenças como **não comprovado**, nunca como sucesso.
3. Criar incidente com fingerprint por problema, notificação interna e resolução somente após nova evidência; jamais apagar, importar, reprocessar ou corrigir cadastros automaticamente. Se a causa exigir alteração, preparar uma proposta explícita para aprovação humana.
4. Opcionalmente conectar um provedor IA/MCP para **explicar apenas agregados não pessoais** do relatório; autorizações por ferramenta e execução automática seriam uma fase separada de segurança, sempre com allowlist somente leitura e orçamentos.

## Procedimento de homologação

1. Conferir que produção do Sra. Luck e Console usam o M2M correto e que `CRON_SECRET` está configurado de forma igual à Vercel. Nunca colar segredos em mensagens, commits ou logs.
2. Publicar e validar no ambiente de preview com credenciais **de preview**, sem tocar produção; confirmar build, testes e RBAC.
3. Fazer execução manual autenticada; conferir exatamente um registro em `dev_job_runs`, detalhes sem PII, permissão de leitura e rejeição para viewer.
4. Após publicação em produção, confirmar tarefa em **Vercel → Cron Jobs**, executar uma vez e observar registros de erro/alerta. No plano Hobby, não esperar pontualidade ao minuto.
5. Simular segundo acionamento com mesmo identificador de dia: retorno `ja_executada`, sem solicitação adicional ao Sra. Luck.
6. Testar origem com 401/403, timeout, 302 e JSON inválido. Todas as falhas deixam estado explícito, nunca `ok`.
7. Monitorar ausência de execuções (cron não acionado ou sistema sem credenciais) externamente; ausência de linha no histórico não é estado saudável.

## Rollback

Reimplantar commit anterior do Dev Console ou remover a entrada `/api/crm-audit` do `vercel.json` e a rota do `infra-scan`. Registros históricos em `dev_job_runs` são preservados para auditoria. Não há schema ou dados de cliente a reverter.
