-- Generic integrations: API keys (hashed), outbound webhooks with a delivery log, and top-up requests.
-- All writes go through the server (service role); organisation admins may only read their own rows.

create table api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  key_prefix text not null,
  key_hash text not null unique,
  created_by uuid,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_keys_org on api_keys (org_id, created_at desc);

create table webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  secret text not null,
  events text[] not null default array['call.completed'],
  active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  last_status integer,
  last_delivery_at timestamptz
);
create index webhook_endpoints_org on webhook_endpoints (org_id);

create table webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references webhook_endpoints(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  event text not null,
  payload jsonb not null,
  status integer,
  error text,
  created_at timestamptz not null default now()
);
create index webhook_deliveries_endpoint on webhook_deliveries (endpoint_id, created_at desc);

create table topup_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  amount_paise bigint not null check (amount_paise between 100 and 10000000000),
  note text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index topup_requests_org on topup_requests (org_id, created_at desc);

alter table api_keys enable row level security;
alter table webhook_endpoints enable row level security;
alter table webhook_deliveries enable row level security;
alter table topup_requests enable row level security;

create policy api_keys_select on api_keys for select to authenticated using (is_super_admin() or is_org_admin(org_id));
create policy webhook_endpoints_select on webhook_endpoints for select to authenticated using (is_super_admin() or is_org_admin(org_id));
create policy webhook_deliveries_select on webhook_deliveries for select to authenticated using (is_super_admin() or is_org_admin(org_id));
create policy topup_requests_select on topup_requests for select to authenticated using (is_super_admin() or is_org_admin(org_id));

revoke all on api_keys, webhook_endpoints, webhook_deliveries, topup_requests from anon, authenticated;
-- Never expose the hash or the signing secret to the browser role.
grant select (id, org_id, name, key_prefix, created_at, last_used_at, revoked_at) on api_keys to authenticated;
grant select (id, org_id, url, events, active, created_at, last_status, last_delivery_at) on webhook_endpoints to authenticated;
grant select on webhook_deliveries, topup_requests to authenticated;
