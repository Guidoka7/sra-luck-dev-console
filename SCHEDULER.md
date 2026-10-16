# Scheduler do Infrastructure Guardian

O Dev Console não embute um scheduler em memória, porque Vercel Functions não permanecem executando continuamente. A coleta automática é disparada por `GET /api/infra-scan`, autenticado com `CRON_SECRET`.

## Vercel Pro / Enterprise

Para observabilidade operacional, uma frequência inicial razoável é 5 minutos:

```json
{
  "crons": [
    { "path": "/api/infra-scan", "schedule": "*/5 * * * *" }
  ]
}
```

A Vercel envia `Authorization: Bearer <CRON_SECRET>` automaticamente quando `CRON_SECRET` está configurado no projeto.

## Vercel Hobby

Hobby permite cron somente uma vez por dia. Não coloque uma expressão de 5 minutos no `vercel.json`, pois o deployment será rejeitado. Para desenvolvimento, use varredura manual pelo painel ou um scheduler externo autorizado. Para monitoramento de produção em intervalos curtos, use um plano/scheduler compatível.

## Varredura horária gratuita (GitHub Actions)

`.github/workflows/guardian-scan.yml` chama `GET /api/infra-scan` de hora em hora (minuto 17). É o que dá densidade aos gráficos de histórico da Visão Geral (infraestrutura e latência dos fluxos testados). Para ligar, crie no repositório os secrets `DEV_CONSOLE_URL` (ex.: `https://seu-dev-console.vercel.app`) e `CRON_SECRET` (o mesmo valor da Vercel). Sem eles, o job só avisa e termina. Em repositório privado, cada execução consome ~1 minuto da cota do GitHub Actions (~720 min/mês); para reduzir, troque o cron para `17 */2 * * *`.

## Central de Problemas no mesmo agendamento

A execução agendada de `/api/infra-scan` também roda a Central de Problemas: aplica sozinha só as correções seguras (L2: teste de conexão de integração). Rotinas que enviam notificação de cobrança à cliente **nunca** rodam sozinhas: exigem confirmação humana (L3), verifica se o problema sumiu, grava a latência de cada fluxo testado (`dev_metric_snapshots`, `source = probe`), abre/atualiza incidentes `source=problems` para o que continua crítico/alto e mitiga os que desapareceram. O resultado fica em `dev_job_runs` (`job_key = problems.autofix`).

## Segurança

- `CRON_SECRET` deve existir somente no backend.
- `GET /api/infra-scan` rejeita requisições sem o Bearer correto.
- A UI usa `POST /api/infra-scan` e exige sessão + `agents.run`.
- O scheduler nunca recebe credenciais dos providers; ele só aciona a Function, que lê as variáveis privadas da Vercel.

## Auditoria CRM / IA e MCP

Um cron separado da Vercel aciona `GET /api/crm-audit` diariamente às 11:15 UTC (08:15 Brasília; em Hobby pode ocorrer dentro da janela da hora). Usa a mesma autenticação `CRON_SECRET` e a mesma Function `api/infra-scan.js`, portanto não cria nova Function. Salva somente metadados em `dev_job_runs`, sem consulta automática de ferramentas MCP ou geração de IA. É possível verificar manualmente na aba Integrações → IA e MCP com permissão `agents.run`. Consulte `docs/MCP-AUDITORIA-CRM-2026-10-16.md` para evidências, bloqueios e rollback.
