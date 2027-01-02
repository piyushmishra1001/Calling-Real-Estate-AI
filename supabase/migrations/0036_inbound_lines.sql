-- Inbound calling: a business number that customers call, and which project and voice answers it.
create table inbound_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  label text not null default '',
  number text not null,                        -- digits with country code, as customers dial it (for display)
  agent text not null default 'riya' check (agent in ('riya','arjun','meera')),
  hook_key text not null unique,               -- secret part of the address the carrier calls; identifies this line
  active boolean not null default true,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (org_id, number)
);
create index inbound_lines_org on inbound_lines (org_id);
alter table inbound_lines enable row level security;  -- no policies: read and written only through the server's service client

alter table calls add column if not exists direction text not null default 'outbound' check (direction in ('outbound','inbound'));
