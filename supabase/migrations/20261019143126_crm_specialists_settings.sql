begin;
-- Controls report visibility only. The importer keeps its mandatory eligibility rules.
alter table public.dev_agent_settings add column if not exists crm_specialists jsonb not null
 default '["scope","identity","won","required","links"]'::jsonb;
alter table public.dev_agent_settings add constraint dev_agent_specialists_array
 check (jsonb_typeof(crm_specialists)='array' and crm_specialists <@ '["scope","identity","won","required","links"]'::jsonb);
commit;
