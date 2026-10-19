-- Preferences are isolated to Dev Console; no CRM tables or MCP credentials change.
alter table public.dev_agent_settings
  add column if not exists agent_profiles jsonb not null default '{}'::jsonb;
alter table public.dev_agent_settings
  add constraint dev_agent_profiles_object check (
    jsonb_typeof(agent_profiles) = 'object'
    and octet_length(agent_profiles::text) <= 16000
  );
