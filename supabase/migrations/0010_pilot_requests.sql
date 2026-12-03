-- Pilot requests from the public website. Written only by the server (service role); no one else can read or write.
create table if not exists pilot_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  interest text,
  source text,
  consent_text text not null,
  ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists pilot_requests_created on pilot_requests (created_at desc);
create index if not exists pilot_requests_ip_recent on pilot_requests (ip_hash, created_at desc);

-- RLS on with no policies: anon and signed-in users get nothing; the service role bypasses RLS.
alter table pilot_requests enable row level security;
revoke all on pilot_requests from anon, authenticated;
