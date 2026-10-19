-- Preferências de análise dos agentes; nenhuma credencial de IA é copiada ou consultada.
-- Aplicar no banco de produção Sra. Luck ANTES do deploy da interface MCP.
alter table public.dev_agent_settings
  add column if not exists analysis_route text not null default 'mcp',
  add column if not exists manual_model text;

do $guard$
begin
 if not exists (
   select 1 from pg_constraint where conname='dev_agent_analysis_route_check'
     and conrelid='public.dev_agent_settings'::regclass
 ) then
   alter table public.dev_agent_settings
     add constraint dev_agent_analysis_route_check
     check (analysis_route in ('mcp','chatgpt','work'));
 end if;
 if not exists (
   select 1 from pg_constraint where conname='dev_agent_manual_model_length_check'
     and conrelid='public.dev_agent_settings'::regclass
 ) then
   alter table public.dev_agent_settings
     add constraint dev_agent_manual_model_length_check
     check (manual_model is null or char_length(manual_model)<=100);
 end if;
end $guard$;

-- A escolha será gravada manualmente no drawer. A configuração anterior
-- continua armazenada até o operador selecionar o modo MCP no painel.
-- As ferramentas MCP seguem com controle por digest e operações somente leitura.
