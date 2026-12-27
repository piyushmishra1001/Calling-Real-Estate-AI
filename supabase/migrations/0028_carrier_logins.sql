-- One saved login per carrier per client, so switching carrier never loses the others.
-- org_telephony stays the ACTIVE line (what dials); this table keeps every carrier's login and caller number.
create table if not exists org_carrier_logins (
  org_id uuid not null references organizations(id) on delete cascade,
  provider text not null check (provider in ('exotel', 'vobiz', 'plivo')),
  caller_id text,
  credentials_enc text,
  updated_at timestamptz not null default now(),
  primary key (org_id, provider)
);
alter table org_carrier_logins enable row level security; -- no policies: only the server (service role) reads or writes it
insert into org_carrier_logins (org_id, provider, caller_id, credentials_enc)
  select org_id, provider, caller_id, credentials_enc from org_telephony
  on conflict do nothing;
