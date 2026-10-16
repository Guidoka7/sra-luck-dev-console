begin;
-- A lista não carrega catálogos completos nem ciphertext. Detalhes são lidos sob demanda.
create view public.dev_ai_connection_summaries with (security_invoker=true) as
 select id,name,kind,endpoint,auth_mode,model,enabled,daily_limit,max_output_tokens,timeout_ms,revision,
 last_status,last_check_at,last_error_code,model_list_limited,created_at,updated_at,
 secret_cipher is not null as key_configured,
 jsonb_array_length(tools) as tool_count,jsonb_array_length(models) as model_count,
 (select count(*) from jsonb_object_keys(approved_tools)) as approved_count
 from public.dev_ai_connections;
revoke all on public.dev_ai_connection_summaries from public,anon,authenticated;
grant select on public.dev_ai_connection_summaries to service_role;
-- Registra os hashes autorizados e limites por revisão sem registrar segredos ou conteúdo de chamadas.
create or replace function public.dev_ai_audit_connection() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 insert into public.dev_ai_connection_events(connection_id,actor_id,revision,action,details)
 values(new.id,new.updated_by,new.revision,case when tg_op='INSERT' then 'created' else 'updated' end,
 jsonb_build_object('kind',new.kind,'endpoint',new.endpoint,'model',new.model,'enabled',new.enabled,'auth_mode',new.auth_mode,
 'daily_limit',new.daily_limit,'timeout_ms',new.timeout_ms,'max_output_tokens',new.max_output_tokens,
 'key_configured',new.secret_cipher is not null,'tool_count',jsonb_array_length(new.tools),'approved_tools',new.approved_tools));
 return new;
end;
$$;
revoke all on function public.dev_ai_audit_connection() from public,anon,authenticated;
grant execute on function public.dev_ai_audit_connection() to service_role;
commit;
