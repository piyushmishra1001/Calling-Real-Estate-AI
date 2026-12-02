-- A call is billable when it connected and lasted at least 15 seconds. Shorter connected calls are free.
-- Generated, so it can never drift from the call record. Keep GRACE_SECONDS in src/lib/usage.ts equal to 15.
alter table calls
  add column if not exists billable boolean generated always as (connected and duration_seconds >= 15) stored;

create index if not exists calls_org_billable on calls (org_id, started_at) where billable;
