-- Raw Meta (Facebook/Instagram) lead-ad notifications, kept until each lead is fetched and added to the CRM.
create table if not exists public.meta_lead_events (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  page_id text,
  form_id text,
  leadgen_id text unique,
  payload jsonb not null,
  status text not null default 'received' check (status in ('received', 'imported', 'skipped', 'failed')),
  note text
);
alter table public.meta_lead_events enable row level security; -- no policies: only the server (service role) reads or writes it
