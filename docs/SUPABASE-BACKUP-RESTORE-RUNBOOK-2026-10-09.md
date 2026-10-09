# Backup e restauração de homologação — Sra. Luck / Dev Console

**Diagnóstico em 09/10/2026. Não foi gerado nenhum backup nesta auditoria.** Este documento é um **runbook operacional**, não evidência de restauração bem-sucedida.

## Bloqueador principal

As duas organizações Supabase atualmente estão no plano **Free**. A documentação oficial do Supabase afirma que backups automáticos gerenciados são recursos dos planos Pro, Team e Enterprise; para projetos Free recomenda `supabase db dump` e armazenamento externo. Ver: https://supabase.com/docs/guides/platform/backups

| Projeto | Ref | Plano | Tamanho do Postgres (aprox.) | Buckets | Objetos Storage | Auth identities | MFA factors |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Dev Console dedicado | `grjjatjnbcxksvftoqiv` | Free | 12 MB | 0 | 0 | 1 | 0 |
| Sra. Luck Production | `xkoewdrblitvzxqpnvfk` | Free | 62 MB | 4 | 61 | 8 | 0 |

Contagens referem-se ao momento da consulta; não são limites nem inventário permanente. O Postgres do projeto de produção contém dados operacionais, de clientes e de autenticação. **Nunca usar um dump completo dele como fixture pública de testes ou como artefato de GitHub.**

## Ações necessárias antes de executar um backup

1. Obter aprovação do responsável pela produção, destino cifrado seguro (fora do repositório), prazo de retenção e responsável pelo acesso.
2. Usar uma máquina operacional segura, com Supabase CLI e Docker instalados e comando `supabase db dump --help` revisado. Não transmitir nem registrar URLs contendo senhas em chats, tickets ou histórico de shell.
3. Obter em **Project → Connect** a URL de conexão **session pooler** de cada projeto; confirmar ref e host, não usar uma string de um projeto no outro. Validar versão do CLI, SSL, IP/IPv6 e permissões.
4. Usar um diretório protegido **fora da pasta Git**. Arquivos `roles.sql`, `schema.sql` e `data.sql` são altamente sensíveis. Encriptar antes de subir a qualquer repositório de backup externo. Limitar permissões de sistema de arquivos.
5. Usar cópias independentes para cada projeto e registrar data/hora UTC do início e término, ref do banco, versão da ferramenta, quantidade de objetos Storage, local externo cifrado e custódia.

## Comandos de referência — somente exportação, sem escrita no banco

A página oficial https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore lista três operações distintas. Os trechos abaixo são **modelos** para uma estação segura configurada pela pessoa responsável, e não um script já executado:

```bash
# Executar FORA da pasta de qualquer repositório Git e em pasta protegida.
# Definir DB_URL de forma segura na sessão (NÃO colar credencial em terminal gravado ou logs).
# Conferir manualmente que a conexão aponta ao projeto desejado ANTES dos comandos.
supabase db dump --db-url "$DB_URL" -f roles.sql --role-only
supabase db dump --db-url "$DB_URL" -f schema.sql
supabase db dump --db-url "$DB_URL" -f data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
```

O comando de schema padrão não substitui auditoria de objetos customizados em `auth`/`storage`, e o histórico `supabase_migrations` pode requerer exportação separada. O dump de banco contém **metadados de Storage, não os bytes dos arquivos enviados**. Fonte: https://supabase.com/docs/guides/platform/backups

Para o projeto Sra. Luck Production, preservar **separadamente os 61 objetos em quatro buckets**, respeitando acesso privado, tamanho, versões, conteúdo e checksums. Não commitar arquivos de clientes. O banco dedicado não tinha objetos Storage na consulta de 09/10.

### Inventário e integridade de arquivos Storage (novidade do PR)

Um inventário somente de metadados confirmou **4 buckets privados**, **61 objetos em 2 buckets** e **5.491.373 bytes** (soma do campo de tamanho no metadado). Esse número é uma referência de 09/10, **não a expectativa para o backup de uma data posterior**: realizar nova contagem e congelar escritores quando iniciar a captura.

Na estação privada autorizada, exportar em JSON o resultado da seguinte consulta **somente leitura**, sem enviar o resultado ao GitHub ou aos chats:

```sql
select jsonb_build_object(
  'projectRef', 'xkoewdrblitvzxqpnvfk',
  'capturedAt', now(),
  'buckets', coalesce((select jsonb_agg(id order by id) from storage.buckets), '[]'::jsonb),
  'expectedObjectCount', (select count(*) from storage.objects),
  'expectedBytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0),
  'objects', coalesce((
    select jsonb_agg(
      jsonb_build_object('bucket', bucket_id, 'key', name, 'bytes', (metadata->>'size')::bigint)
      order by bucket_id, name
    ) from storage.objects
  ), '[]'::jsonb)
);
```

Salvar o objeto retornado como `storage-inventory.json` **apenas no diretório privado de backup**. Esse arquivo pode conter nomes de arquivos das clientes, portanto tratá-lo como dado sensível. Exportar os bytes reais pelo mecanismo autenticado de Storage em `storage/<bucket-id>/<nome-exato-do-objeto>`, respeitando pastas. O banco do Console pode produzir inventário vazio (zero buckets, zero objetos), desde que confirmado por nova consulta.

A cópia completa deverá ser validada localmente com:

```bash
node scripts/verify-supabase-storage-backup.cjs manifest "/caminho/privado/dump" xkoewdrblitvzxqpnvfk
node scripts/verify-supabase-storage-backup.cjs verify "/caminho/privado/dump" xkoewdrblitvzxqpnvfk
```

O utilitário faz **validação offline**, sem consultar o banco: compara o inventário exportado com os arquivos presentes, recusa arquivos faltantes/extras, tamanho inesperado, referências incorretas e caminhos inseguros, e grava hashes SHA-256 em `storage-backup-manifest.json` (também privado). A verificação posterior detecta alteração de bytes mesmo sem alteração de tamanho. **Não gera exportação, não obtém inventário por conta própria, não certifica que o snapshot esteja completo e não comprova restauração.** A saída do programa não imprime nomes de arquivos.

O conjunto restaurável precisa conter, no mesmo ponto de recuperação: **dumps SQL, inventário Storage, bytes completos de Storage, hashes de integridade e chave de descriptografia**. Verificar a restauração de arquivos privados e o acesso autorizado no ambiente isolado, além de conferir as tabelas.


### Verificador local de integridade implementado no PR #19

Depois de produzir os três dumps no diretório cifrado/protegido **fora do Git**, é possível gerar e verificar checksums SHA-256 e o ref esperado usando apenas Node.js. O utilitário nunca acessa banco, não imprime dados dos dumps e não substitui restauração:

```bash
node scripts/verify-supabase-backup.cjs manifest "/caminho/privado/dump" grjjatjnbcxksvftoqiv
node scripts/verify-supabase-backup.cjs verify "/caminho/privado/dump" grjjatjnbcxksvftoqiv
```

Para o outro banco, use a referência `xkoewdrblitvzxqpnvfk` e outro diretório. O programa se recusa a substituir manifesto preexistente e a validar arquivos vazios, links simbólicos ou hashes diferentes. Mantenha `backup-manifest.json` **fora do Git**; o manifesto não é criptografia nem comprovação de restauração. O programa só verifica os arquivos `roles.sql`, `schema.sql` e `data.sql`; a exportação do Storage continua fora do seu escopo.

### Validação física imediata (sem restaurar ainda)
- Três arquivos de dump com tamanho maior que zero, execução sem erro, nome/ref corretos, timestamps e checksum SHA-256 de cada arquivo.
- Guardar manifestos de hashes **fora do repositório** ao lado dos backups cifrados.
- Conferir disponibilidade, permissão de leitura e restauração da chave do cofre externo; ao menos uma cópia em local distinto do servidor de origem.
- Verificar a consistência temporal: operações sequenciais de dump **não** formam por si só snapshot atômico de todo o ecossistema. Planejar pausa coordenada de escritores no corte.

### Consulta de aceitação da restauração

O arquivo versionado `qa/backup/verify-restored-supabase.sql` executa **somente SELECTs** e devolve indicadores agregados (14 tabelas técnicas, RLS, 44 constraints, 29 índices, grants diretos, chaves órfãs, contagens de incidentes, auditorias, usuários Auth e metadados Storage).

Foi executado sem alterações nos **dois bancos atuais** em 09/10/2026, confirmando essas invariantes estruturais nos dois. É um **ensaio da consulta**, NÃO um teste de restauração.

Após uma restauração isolada, executar por uma conexão restrita ao **clone descartável** e comparar a saída com uma linha de base retirada da **mesma origem no momento do backup**. Contagens publicadas em documentação antiga não substituem a linha de base sincronizada. Uma consulta sem erro é apenas condição necessária; não atesta integridade dos bytes do Storage, autenticação, nem comportamento em produção.

## Restauração obrigatória em ambiente isolado (NUNCA na produção)

1. Provisionar **instância descartável dedicada** / PostgreSQL de homologação compatível e completamente isolado. Em Supabase, novo projeto pode ter custo ou consumir quota; não criar automaticamente.
2. Restaurar `roles.sql`, `schema.sql` e `data.sql` conforme documentação oficial, adaptando roles/extensões e verificando objetos customizados; a documentação exemplifica `psql --single-transaction --variable ON_ERROR_STOP=1`. **Nunca usar a URL da origem no comando de restore.**
3. Executar verificação de schema, migrations, grants, RLS, tabela `auth.users`, FK `dev_users.auth_user_id`, 14 tabelas `dev_*`, 44 constraints, 29 índices e os logs técnicos.
4. No backup de Sra. Luck Production, conferir também `clientes`, `boletos`, `agendamentos`, dados CRM e integridade dos objetos dos quatro buckets.
5. Validar login/logout e RBAC com **conta de homologação**, renovação de sessão, acesso ao Console, leitura de incidentes/telemetria, cron e comportamento de erro.
6. Guardar apenas **evidências agregadas e não sensíveis** da restauração (status, contagens, data, checksum de bundle, falhas sem dados pessoais).
7. Descartar a instância de teste somente após aceite da evidência; backups cifrados devem seguir a política de retenção aprovada.

## Antes de migrar dev_*

- A comparação dos IDs, descrita em `SUPABASE-DEV-DRY-RUN-RESULTADO-2026-10-09.md`, mostra 184 registros técnicos somente na base operacional e 9 registros comuns alterados. Recalcular após bloqueio coordenado de escrita; esses totais são um retrato do passado.
- Auth contém identidades de projetos separados; coincidência de ID não assegura que senhas, sessões ou tokens sejam intercambiáveis.
- Como nenhum backup recuperável foi demonstrado, **o estado atual é BLOQUEADO PARA CORTE DE CONEXÃO E MIGRAÇÃO**.
- Alteração de plano ou assinatura para backups gerenciados exige decisão do titular e checagem de preço atual: https://supabase.com/pricing .

## Checklist de aceite de backup/restore

- [ ] Exportação dos dois bancos com arquivos completos e checksums verificados
- [ ] Exportação segura dos 61 objetos Storage do projeto de produção, com inventário por bucket e integridade
- [ ] Armazenamento externo cifrado, segregação de acesso e retenção definida
- [ ] Restauração para instância isolada executada sem erro
- [ ] Integridade de schema, auth, RLS, FK, dados e Storage pós-restore verificada
- [ ] Testes funcionais de login/Console e operações críticas com contas de QA
- [ ] Plano de rollback aprovado e ensaiado, sem alteração na origem
- [ ] Evidências técnicas arquivadas fora do repositório e aceite do responsável

**Nenhuma dessas caixas está marcada como concluída com base apenas no diagnóstico.**
