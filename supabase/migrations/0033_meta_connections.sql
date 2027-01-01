-- One row per Facebook Page a client connected. The Page access token is stored encrypted (AES-256-GCM, TELEPHONY_ENC_KEY), never sent to the browser.
create table public.meta_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  page_id text not null unique,
  page_name text not null,
  token_enc text not null,
  project_id uuid references public.projects(id) on delete set null,
  active boolean not null default false,
  connected_by uuid,
  connected_at timestamptz not null default now(),
  last_lead_at timestamptz,
  last_error text
);
create index meta_connections_org_idx on public.meta_connections (org_id);
alter table public.meta_connections enable row level security; -- no policies: only the server (service role) reads or writes it
