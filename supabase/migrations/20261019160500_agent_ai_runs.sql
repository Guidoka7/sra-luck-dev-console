-- Metadata-only records: no prompts, customer data, tool outputs or credentials.
create table if not exists public.dev_agent_ai_runs (
 id uuid primary key default gen_random_uuid(),
 agent_id text not null check (agent_id in ('saude','bugs','app','notificacoes','jornada','integracoes','infra')),
 problem_key text not null check(length(problem_key) <= 200),
 connection_id uuid references public.dev_ai_connections(id),
 provider text check(provider in ('openai','anthropic')),
 model text check(length(model)<=160),
 status text not null check(status in ('running','succeeded','failed','unknown')),
 error_code text check(length(error_code)<=64),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 duration_ms integer check(duration_ms >= 0),
 actor_id uuid references public.dev_users(id)
);
create index if not exists dev_agent_ai_runs_recent on public.dev_agent_ai_runs(started_at desc);
alter table public.dev_agent_ai_runs enable row level security;
revoke all on public.dev_agent_ai_runs from public,anon,authenticated;
grant select,insert,update on public.dev_agent_ai_runs to service_role;
