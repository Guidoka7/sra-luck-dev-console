# QA funcional — evidência real da integridade e cobertura (12/10/2026, BRT)

**Ambiente consultado:** Supabase `xkoewdrblitvzxqpnvfk` (projeto nomeado `sra-luck-production`, no qual também existem tabelas técnicas do Dev Console). Não assumir que esta estrutura corresponde a todos os ambientes do aplicativo. Nenhuma credencial ou PII foi extraída.

**Código do Dev Console implantado:** `e14671ac3fa85f750cfc6cd127f5b294a958918b` na Vercel Juntoapp, deployment `dpl_59LzkVwnW1UP2i3EbUbN7fRj8DdZ`, `READY`. Essa evidência comprova publicação do SHA, não testes autenticados.

## O que foi EXECUTADO
Os três SELECTs de `qa/ecosystem-live-integrity-20261013.sql` foram executados no banco real com conector Supabase. São verificações **somente leitura**, sem qualquer atualização em clientes, boletos, regras, credenciais ou notificações.

- 9 regras de integridade verificadas: **7 com amostra e zero violações; 2 sem amostra** (parcela duplicada por contrato de crédito, conciliação financeira).
- Universo observado: **7 clientes, 192 boletos, 5 agendamentos, 825 vendas, 0 conciliações, 0 execuções BI**.
- Nas vendas: **825 com ID do RD, 1 com cliente vinculado, 824 sem vínculo de cliente, 184 com tipo de agendamento CRM, 0 com UF e cidade locais preenchidas juntas**.
- Isto não autoriza inferir perda de dados, falha de importação ou erro comercial: requer comparar escopo de importação/conversão e ambiente correto. Em particular, não preencher cidade/UF artificialmente para fazer o mapa parecer saudável.
- A tabela `dev_audit_logs` tinha um registro `ecosystem.functional_qa`, cenário `configuration_change` para `cliente-login`, com `passed=true`, observado em 13/10/2026 01:50 UTC. Isso demonstra confirmação de alteração/releitura registrada, **não login positivo, expiração, sessão ou segurança ponta a ponta**.

## Infraestrutura pendente
- Guardian: `dev_infra_scans` mais recente às **2026-10-12 11:46:37 UTC**; coleta horária não comprovada como atual.
- GitHub Actions: workflows Validate Dev Console e Repository security do SHA `e14671a` apresentam `failure` com jobs sem etapas registradas. Não se pôde recuperar logs; não presumir erro no código nem aprovação de CI.
- A publicação da aplicação **não** substitui testes de interface, login de cliente, OAuth real, refresh BI, entrega push ou restauração de backup.

## Requisitos de aceite que continuam obrigatórios
1. **Cliente/login:** conta de QA autorizada, sucesso e negação de sessão, isolamento entre contas, expiração; registrar requests e efeito real.
2. **Financeiro/agenda:** conciliação e integridade dos lançamentos, regras de percentual e liberação com testes autorizados e reversíveis em ambiente de homologação; nunca baixar parcelas só para obter um verde.
3. **CRM/Marketing:** reconciliar vendas RD, vínculos com clientes, tipo de agendamento, UF/cidade e dados da fonte oficial antes do mapa de calor. Estado sem amostra é pendente, não sucesso.
4. **Infraestrutura:** restabelecer varredura agendada e confirmar novas linhas nos scans, snapshots e jobs com horário/fonte.
5. **Provedores:** Conta Azul, Vercel, GitHub Metrics, Meta Ads, Google Agenda, Play, Apple, Firebase e Cloud Build exigem autorização técnica válida e teste do respectivo fluxo; teste de conexão isolado não equivale a homologação funcional.
6. **BI/backup/mobile:** dataset e reconciliação de números; restore isolado; recebimento real de notificação em dispositivo de QA, sem disparo para clientes.

**Política de status:** `INTEGRIDADE_CONSISTENTE_QA_FUNCIONAL_PENDENTE` é só integridade de dados na amostra. `SEM_AMOSTRA` é bloqueio de evidência. Nenhum dos resultados cria aprovação dos 66 módulos.

## Reprodução

Abrir `qa/ecosystem-live-integrity-20261013.sql` no editor SQL do **projeto Supabase que se pretende homologar** e executar apenas os SELECTs. Registrar projeto, commit do React, data, resultado agregado, responsáveis e critérios de negócio. A execução do SQL não testa telas, permissões de usuários finais ou transferências financeiras.
