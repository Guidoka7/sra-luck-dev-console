# Dry-run de reconciliação por identificador — 09/10/2026

**Execução:** comparação estritamente read-only das bases Supabase; nenhuma instrução de `INSERT`, `UPDATE`, `DELETE`, alteração de Auth ou variáveis Vercel executada.

**Origem atualmente usada pelo Console:** `sra-luck-production` (`xkoewdrblitvzxqpnvfk`).  
**Destino indicado pela arquitetura do Console:** `sra-luck-dev-console` (`grjjatjnbcxksvftoqiv`).

## Técnica da verificação

Foram consultados `id` e conteúdo de linhas nas tabelas técnicas por `SELECT`, convertidos **dentro de cada banco** a impressões digitais `md5(id::text)` e `md5(to_jsonb(row)::text)`; a comparação foi feita na sessão de auditoria e **somente contagens agregadas** são registradas aqui. O MD5 serve para comparação de igualdade em diagnóstico, **não para autenticação, anonimização forte ou armazenamento permanente de identificadores**. Nenhuma impressão digital individual foi versionada.

As consultas não envolveram CPF, prontuários, boletos ou dados pessoais de clientes. Houve leitura de hash de campos técnicos em memória para comparação; não foram exibidos valores de perfis, tokens nem credenciais.

## Resultado por tabela (PKs e diferenças)

| Tabela | Dedicado | Produção | IDs comuns | Só no dedicado | Só em produção | Mesmo ID com conteúdo diferente |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `dev_users` | 1 | 1 | 1 | 0 | 0 | 1 |
| `dev_auth_events` | 26 | 32 | 26 | 0 | 6 | 0 |
| `dev_audit_logs` | 138 | 171 | 138 | 0 | 33 | 0 |
| `dev_incidents` | 47 | 52 | 47 | 0 | 5 | 8 |
| `dev_incident_events` | 128 | 143 | 128 | 0 | 15 | 0 |
| `dev_job_runs` | 6 | 7 | 6 | 0 | 1 | 0 |
| `dev_infra_scans` | 115 | 147 | 115 | 0 | 32 | 0 |
| `dev_metric_snapshots` | 414 | 506 | 414 | 0 | 92 | 0 |
| `dev_resource_thresholds` | 21 | 21 | 21 | 0 | 0 | 0 |
| `dev_connectors` | 0 | 0 | 0 | 0 | 0 | 0 |
| `dev_custom_apis` | 0 | 0 | 0 | 0 | 0 | 0 |
| `dev_bi_oauth` | 0 | 0 | 0 | 0 | 0 | 0 |
| `dev_connector_secrets` | 0 | 0 | 0 | 0 | 0 | 0 |
| `dev_bi_oauth_states` | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **896** | **1.080** | **896** | **0** | **184** | **9** |

**Interpretação:** no instante da comparação, o conjunto de PKs da base dedicada está contido no conjunto de PKs da base operacional nas 14 tabelas. **Não** significa que os dados sejam cópia exata: há 9 registros com conteúdo diferente, e operações concorrentes poderiam modificar o resultado após a leitura. Não foi feito snapshot transacional distribuído entre os bancos.

## Campos divergentes dos registros comuns (apenas nomes e contagens)

- `dev_users` (1 linha): `updated_at` (1) e `last_login_at` (1).
- `dev_incidents` (8 linhas): `last_seen_at` (8), `status` (7), `metadata` (2), `occurrence_count` (2), `severity` (1).
- Nenhuma outra linha comum das 14 tabelas apresentou diferença pela impressão digital de conteúdo utilizada.

**Tratamento recomendado:** mudanças de incidentes e login são dados operacionais que exigem prevalência temporal documentada; não substituir indiscriminadamente linhas por uma versão mais antiga. A fonte de verdade deverá ser confirmada no momento do corte.

## Identidade técnica e integridade referencial

Comparação agregada sem exibir IDs nem e-mails:

- `dev_users` possui **1 conta técnica ativa** em cada base; coincide o identificador da linha, o identificador referenciado em `auth.users`, o e-mail normalizado (comparado por hash) e o papel (role).
- O registro relacionado em `auth.users` existe em ambos os projetos.
- A coincidência de referências **não** garante equivalência de senha, métodos MFA, sessão ou tokens. Não exportar nem inserir manualmente identidades em `auth.users`.
- Verificados cinco tipos de relações, com **0 órfãos** em ambas as bases: `dev_users → auth.users`; `dev_audit_logs → dev_users`; `dev_incident_events → dev_incidents`; `dev_incident_events → dev_users`; `dev_incidents → dev_users`.

## Estrutura e acesso

- 14 tabelas com colunas/tipos/nulabilidade equivalentes.
- 44 constraints e 29 índices por banco com definições coincidentes.
- RLS presente nas 14 tabelas, sem políticas abertas encontradas, grants diretos dessas tabelas a `service_role`.
- Aviso informativo do Supabase `rls_enabled_no_policy` para essas tabelas é consistente com modelo de acesso exclusivo do backend; não abrir políticas para resolver aviso. Além disso, os dois bancos registraram aviso de proteção contra senhas vazadas a configurar na administração de Auth: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.
- **Escopo limitado**: não substitui revisão de funções, privilégios fora das tabelas `dev_*`, backups, chaves ou políticas em outras tabelas.

## Decisão técnica derivada do dry-run

- `sra-luck-production` é a **fonte operacional que contém o histórico mais recente**. O desenho da aplicação destina dados técnicos a `sra-luck-dev-console`.
- A direção preferível, **se o isolamento for confirmado**, é reconciliar o histórico atual do operacional → banco dedicado, com testes e revalidação sob congelamento de escrita. Não restaurar cegamente o dedicado antigo; perderia 184 linhas adicionais e reverteria 9 registros com alterações posteriores.
- A migração **não deve ser executada agora**: não existe backup/restauração homologados, validação funcional de login no banco dedicado, suspensão coordenada de escritores, teste em staging nem plano operacional de corte aprovado.

## Critérios antes de qualquer escrita

1. Backup recuperável de ambas as bases, inclusive `auth`, seguido de **restauração testada** em ambiente isolado e inventário dos serviços que gravam `dev_*`.
2. Perfil técnico de homologação no banco dedicado com login/logout e permissões testados (sem reaproveitar tokens do banco operacional).
3. Simulação transacional da carga em cópia isolada; verificação de PK/FK, checksums, contagens, autenticação e **zero escrita** no operacional via aplicação de teste.
4. Janela autorizada para pausar escritores e agendadores. Rodar novo diff **após** pausa: números de 09/10 não são um watermark de corte.
5. Delta idempotente validado em staging, incluindo ordem de relações e precedência explícita para os 9 registros alterados. Sem copiar estado OAuth/segredos sem processo de rotação.
6. Corte conjunto das configurações `DEV_SUPABASE_*` para o projeto correto, mantendo `SRA_SUPABASE_*` na produção, monitoramento de sessão + incidentes, plano de retorno documentado.
7. Registro da validação de comportamento em produção e aceite do responsável, antes de encerrar qualquer item amplo do checklist.

## Estado
**Diagnóstico de comparação: executado, reconciliado por PK e registrado. Migração: NÃO executada. Checklist geral: 1/22 concluído**, sem nova tarefa integralmente encerrada nesta rodada.
