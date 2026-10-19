-- Preferences are isolated to Dev Console; no CRM tables or MCP credentials change.
alter table public.dev_agent_settings
  add column if not exists agent_profiles jsonb not null default '{}'::jsonb;
alter table public.dev_agent_settings
  add constraint dev_agent_profiles_object check (
    jsonb_typeof(agent_profiles) = 'object'
    and octet_length(agent_profiles::text) <= 16000
  );

-- Preserve the pre-existing MCP-only route on the active Dev Console database.
-- On installations without that migration, keep the safe, no-generative default.
alter table public.dev_agent_settings
  add column if not exists analysis_route text not null default 'mcp' check (analysis_route in ('mcp','ai'));
