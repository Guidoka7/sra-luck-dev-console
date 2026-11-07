-- Segurança: cobertura técnica observada no Supabase, somente leitura.
-- RLS e GRANTs não substituem testes HTTP reais com usuário autenticado.
SELECT c.relname AS tabela,
       c.relrowsecurity AS rls_habilitada,
       (SELECT COUNT(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname)::integer AS politicas,
       has_table_privilege('anon',c.oid,'SELECT') AS anon_leitura,
       has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_leitura,
       has_table_privilege('anon',c.oid,'INSERT') AS anon_insercao
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r'
  AND c.relname IN (
    'clientes','boletos','dev_users','dev_connector_secrets','dev_audit_logs',
    'integracoes_credenciais','push_tokens','web_push_subscriptions','marketing_access_config')
ORDER BY c.relname;
