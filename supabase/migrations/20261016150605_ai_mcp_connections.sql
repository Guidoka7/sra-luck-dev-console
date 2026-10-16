begin;
create table public.dev_ai_connections (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 2 and 80),
 kind text not null check(kind in ('openai','anthropic','mcp')),
 endpoint text not null check(endpoint ~ '^https://'),
 auth_mode text not null default 'bearer' check(auth_mode in ('none','bearer','api-key')),
 secret_cipher jsonb,
 model text check(model is null or char_length(model)<=160),
 enabled boolean not null default false,
 daily_limit integer not null default 20 check(daily_limit between 1 and 500),
 max_output_tokens integer not null default 512 check(max_output_tokens between 64 and 8192),
 timeout_ms integer not null default 20000 check(timeout_ms between 3000 and 30000),
 revision uuid not null default gen_random_uuid(),
 models jsonb not null default '[]'::jsonb check(jsonb_typeof(models)='array'),
 tools jsonb not null default '[]'::jsonb check(jsonb_typeof(tools)='array'),
 approved_tools jsonb not null default '{}'::jsonb check(jsonb_typeof(approved_tools)='object'),
 last_status text not null default 'pending' check(last_status in ('pending','verified','error')),
 last_check_at timestamptz,
 last_error_code text,
 model_list_limited boolean not null default false,
 created_by uuid references public.dev_users(id) on delete set null,
 updated_by uuid references public.dev_users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.dev_ai_runs (
 id uuid primary key,
 connection_id uuid not null references public.dev_ai_connections(id),
 actor_id uuid references public.dev_users(id) on delete set null,
 action text not null check(action in ('discover','generate','mcp_call')),
 target text,
 revision uuid not null,
 status text not null default 'running' check(status in ('running','succeeded','failed','unknown')),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 duration_ms integer,
 input_tokens integer,
 output_tokens integer,
 error_code text,
 http_status integer
);
create index dev_ai_runs_connection_started on public.dev_ai_runs(connection_id, started_at desc);
create index dev_ai_runs_started on public.dev_ai_runs(started_at desc);
create table public.dev_ai_connection_events (
 id bigint generated always as identity primary key,
 connection_id uuid not null references public.dev_ai_connections(id),
 actor_id uuid references public.dev_users(id) on delete set null,
 revision uuid not null,
 action text not null,
 details jsonb not null,
 created_at timestamptz not null default now()
);
create index dev_ai_connection_events_created on public.dev_ai_connection_events(created_at desc);
create function public.dev_ai_audit_connection() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 insert into public.dev_ai_connection_events(connection_id,actor_id,revision,action,details)
 values(new.id,new.updated_by,new.revision,case when tg_op='INSERT' then 'created' else 'updated' end,
 jsonb_build_object('kind',new.kind,'enabled',new.enabled,'key_configured',new.secret_cipher is not null,'tool_count',jsonb_array_length(new.tools),'approved_count',(select count(*) from jsonb_object_keys(new.approved_tools))));
 return new;
end;
$$;
create trigger dev_ai_connection_audit after insert or update on public.dev_ai_connections for each row execute function public.dev_ai_audit_connection();
-- Reserva atômica por conexão: quota, concorrência e idempotência antes de qualquer chamada externa.
create function public.dev_ai_reserve_run(p_connection uuid,p_actor uuid,p_run uuid,p_revision uuid,p_action text,p_target text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare c public.dev_ai_connections; used integer;
begin
 select * into c from public.dev_ai_connections where id=p_connection for update;
 if not found then raise exception 'CONNECTION_NOT_FOUND'; end if;
 if c.revision<>p_revision then raise exception 'CONNECTION_CHANGED'; end if;
 if p_action not in ('discover','generate','mcp_call') then raise exception 'ACTION_DENIED'; end if;
 if p_action<>'discover' and not c.enabled then raise exception 'CONNECTION_PAUSED'; end if;
 if exists(select 1 from public.dev_ai_runs where id=p_run) then raise exception 'DUPLICATE_RUN'; end if;
 update public.dev_ai_runs set status='unknown',finished_at=now(),error_code='LEASE_EXPIRED' where connection_id=p_connection and status='running' and started_at<now()-interval '2 minutes';
 if exists(select 1 from public.dev_ai_runs where connection_id=p_connection and status='running') then raise exception 'CONNECTION_BUSY'; end if;
 select count(*) into used from public.dev_ai_runs where connection_id=p_connection and started_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
 if used>=c.daily_limit then raise exception 'DAILY_LIMIT'; end if;
 insert into public.dev_ai_runs(id,connection_id,actor_id,action,target,revision) values(p_run,p_connection,p_actor,p_action,left(p_target,160),p_revision);
 return p_run;
end;
$$;
alter table public.dev_ai_connections enable row level security;
alter table public.dev_ai_runs enable row level security;
alter table public.dev_ai_connection_events enable row level security;
revoke all on public.dev_ai_connections,public.dev_ai_runs,public.dev_ai_connection_events from public,anon,authenticated;
grant select,insert,update on public.dev_ai_connections,public.dev_ai_runs,public.dev_ai_connection_events to service_role;
grant usage,select on sequence public.dev_ai_connection_events_id_seq to service_role;
revoke all on function public.dev_ai_reserve_run(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.dev_ai_audit_connection() from public,anon,authenticated;
grant execute on function public.dev_ai_reserve_run(uuid,uuid,uuid,uuid,text,text),public.dev_ai_audit_connection() to service_role;
comment on table public.dev_ai_connections is 'Conexões técnicas de IA/MCP. Credenciais cifradas com AES-GCM e AAD da conexão. Nunca expor ao navegador.';
comment on table public.dev_ai_runs is 'Somente metadados de execução; nenhum prompt, argumento ou resposta é persistido.';
commit;
