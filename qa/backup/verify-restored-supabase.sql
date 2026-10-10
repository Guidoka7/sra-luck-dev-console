-- Acceptance checks for restored Supabase Sra. Luck / Dev Console projects.
-- READ ONLY. Run against an isolated restore, NEVER treat successful SELECT as proof
-- that credentials, Storage bytes, RLS behaviour or end-to-end login work.
-- Compare all counts against a contemporaneous, privately archived pre-backup
-- manifest from the SAME project, not the numbers committed on 09/10/2026.
--
-- Expected structural baseline for the known Dev Console migrations:
-- 14 dev_* tables with RLS enabled, 44 constraints, 29 indexes,
-- no direct grants to anon/authenticated, no technical FK orphan.
-- Differences should block approval until explained.
--
-- Safe to run with psql -v ON_ERROR_STOP=1 -f <this-script>.
-- Does not return object paths, email, usernames, tokens or client row data.

WITH dev_tables AS (
  SELECT c.oid, c.relname, c.relrowsecurity
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname LIKE 'dev_%'
), findings AS (
  SELECT
    (SELECT count(*) FROM dev_tables) AS dev_tables,
    (SELECT count(*) FROM dev_tables WHERE relrowsecurity) AS dev_rls_enabled,
    (SELECT count(*) FROM pg_constraint
      WHERE conrelid IN (SELECT oid FROM dev_tables)) AS dev_constraints,
    (SELECT count(*) FROM pg_index
      WHERE indrelid IN (SELECT oid FROM dev_tables)) AS dev_indexes,
    (SELECT count(*) FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND table_name LIKE 'dev_%'
        AND grantee IN ('anon', 'authenticated')) AS dev_direct_client_grants,
    (SELECT count(*) FROM public.dev_users u LEFT JOIN auth.users a
      ON a.id = u.auth_user_id WHERE a.id IS NULL) AS dev_user_auth_orphans,
    (SELECT count(*) FROM public.dev_incident_events e
      LEFT JOIN public.dev_incidents i ON i.id = e.incident_id
      WHERE i.id IS NULL) AS dev_incident_orphans,
    (SELECT count(*) FROM public.dev_incidents) AS dev_incidents,
    (SELECT count(*) FROM public.dev_audit_logs) AS dev_audit_logs,
    (SELECT count(*) FROM public.dev_metric_snapshots) AS dev_metric_snapshots,
    (SELECT count(*) FROM auth.users) AS auth_users,
    (SELECT count(*) FROM storage.buckets) AS storage_buckets,
    (SELECT count(*) FROM storage.buckets WHERE public) AS storage_public_buckets,
    (SELECT count(*) FROM storage.objects) AS storage_objects,
    (SELECT coalesce(sum((metadata->>'size')::bigint),0)
      FROM storage.objects) AS storage_metadata_bytes
)
SELECT * FROM findings;
