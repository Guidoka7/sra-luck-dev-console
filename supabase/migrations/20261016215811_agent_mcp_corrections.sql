begin;
create table public.dev_agent_settings (
 id text primary key check(id='default'),
 mcp_connection_id uuid not null references public.dev_ai_connections(id),
 ai_connection_id uuid references public.dev_ai_connections(id),
 automatic boolean not null default false,
 configured_by uuid references public.dev_users(id),
 updated_at timestamptz not null default now(),
 last_tick_at timestamptz,
 last_errors jsonb not null default '[]'::jsonb,
 tick_locked_until timestamptz
);
create table public.dev_agent_reports (
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null references public.dev_ai_connections(id),
 observed_at timestamptz not null default now(),
 data jsonb not null check(octet_length(data::text)<64000)
);
create index dev_agent_reports_time on public.dev_agent_reports(observed_at desc);
create table public.dev_agent_fixes (
 id uuid primary key default gen_random_uuid(),
 problem_id text not null check(length(problem_id)<250), title text not null,
 repo text not null check(repo in ('sra','console')), repository text not null,
 path text not null, state text not null check(state in ('preparing','draft','committing','awaiting_ci','deploying','verifying','resolved','not_resolved','unknown','failed')),
 base_sha text not null, source_blob text not null, content text check(octet_length(content)<48001), patch_hash text,
 summary text, validation jsonb not null default '{}'::jsonb,
 branch text, commit_sha text, merge_sha text, pr_number integer, deployment_id text,
 deployed_at timestamptz, verification jsonb, notice text,
 revision uuid not null default gen_random_uuid(), created_by uuid references public.dev_users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index dev_agent_one_active_fix on public.dev_agent_fixes(problem_id,repository)
 where state not in ('failed','resolved','not_resolved');
create index dev_agent_fixes_time on public.dev_agent_fixes(updated_at desc);
create function public.dev_agent_claim_tick() returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.dev_agent_settings set tick_locked_until=now()+interval '3 minutes'
 where id='default' and automatic=true and (tick_locked_until is null or tick_locked_until<now())
 and (last_tick_at is null or last_tick_at<now()-interval '1 hour');
 return found;
end; $$;
alter table public.dev_agent_settings enable row level security;
alter table public.dev_agent_reports enable row level security;
alter table public.dev_agent_fixes enable row level security;
revoke all on public.dev_agent_settings,public.dev_agent_reports,public.dev_agent_fixes from public,anon,authenticated;
grant select,insert,update on public.dev_agent_settings,public.dev_agent_reports,public.dev_agent_fixes to service_role;
revoke all on function public.dev_agent_claim_tick() from public,anon,authenticated;
grant execute on function public.dev_agent_claim_tick() to service_role;
-- Reuse the unique verified aggregate MCP and the existing OpenAI model connection.
-- No credential changes or extra provider. An errored OpenAI remains blocked by the runtime.
insert into public.dev_agent_settings(id,mcp_connection_id,ai_connection_id,automatic,configured_by)
select 'default',m.id,(select a.id from public.dev_ai_connections a where a.kind='openai' and a.enabled and a.model is not null order by a.updated_at desc limit 1),true,m.updated_by
from public.dev_ai_connections m
where m.enabled and m.kind='mcp' and m.last_status='verified'
 and m.approved_tools ?& array['crm_sync_progress','system_monitoring_status','crm_audit_history','mcp_capabilities']
 and (select count(*) from public.dev_ai_connections c where c.enabled and c.kind='mcp' and c.last_status='verified'
 and c.approved_tools ?& array['crm_sync_progress','system_monitoring_status','crm_audit_history','mcp_capabilities'])=1
on conflict(id) do nothing;
commit;
