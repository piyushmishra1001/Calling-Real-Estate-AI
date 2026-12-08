-- Dialer foundations: telephony accounts per client (credentials encrypted by the app), a safe queue-claiming function,
-- retry rules, and database-level guards against duplicate calls and cross-project / cross-organisation mix-ups.

create table org_telephony (
  org_id uuid primary key references organizations (id) on delete cascade,
  provider text not null check (provider in ('exotel', 'plivo', 'vobiz')),
  mode text not null default 'platform' check (mode in ('platform', 'byot')), -- platform = Crari's account, byot = the client's own
  caller_id text not null check (caller_id ~ '^\+?[0-9]{8,15}$'),             -- the KYC-verified number or ExoPhone shown to the customer
  kyc_status text not null default 'pending' check (kyc_status in ('pending', 'verified', 'rejected')),
  credentials_enc text,                                                       -- AES-256-GCM, written and read only by the server
  updated_at timestamptz not null default now()
);
alter table org_telephony enable row level security;
create policy telephony_select on org_telephony for select to authenticated using (is_super_admin() or is_org_admin(org_id));
-- Browsers can see which number and status, never the encrypted credentials.
revoke all on org_telephony from authenticated, anon;
grant select (org_id, provider, mode, caller_id, kyc_status, updated_at) on org_telephony to authenticated;

alter table campaign_leads
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists claimed_at timestamptz,
  add column if not exists last_call_id uuid references calls (id),
  add column if not exists last_result text;
create index if not exists campaign_leads_due on campaign_leads (campaign_id, next_attempt_at) where state = 'queued';

-- A provider's call id belongs to exactly one call row.
create unique index if not exists calls_provider_call_unique on calls (provider, provider_call_id) where provider_call_id is not null;

-- A call, and a lead inside a campaign, must always belong to the same organisation and project as the thing they point at.
create function trg_call_scope() returns trigger language plpgsql as $$
declare l leads; c campaigns;
begin
  select * into l from leads where id = new.lead_id;
  if l.id is null or l.org_id <> new.org_id or l.project_id <> new.project_id then
    raise exception 'call does not match its lead (organisation or project)';
  end if;
  if new.campaign_id is not null then
    select * into c from campaigns where id = new.campaign_id;
    if c.id is null or c.org_id <> new.org_id or c.project_id <> new.project_id then
      raise exception 'call does not match its campaign';
    end if;
  end if;
  return new;
end $$;
create trigger calls_scope before insert on calls for each row execute function trg_call_scope();

create function trg_campaign_lead_scope() returns trigger language plpgsql as $$
declare l leads; c campaigns;
begin
  select * into l from leads where id = new.lead_id;
  select * into c from campaigns where id = new.campaign_id;
  if l.id is null or c.id is null or l.org_id <> c.org_id or l.project_id <> c.project_id or new.org_id <> c.org_id then
    raise exception 'lead does not belong to this campaign''s organisation and project';
  end if;
  return new;
end $$;
create trigger campaign_leads_scope before insert on campaign_leads for each row execute function trg_campaign_lead_scope();

-- One live (not yet finished) real call per lead at a time.
create unique index if not exists calls_one_live_per_lead on calls (lead_id)
  where provider is not null and provider <> 'browser_test' and ended_at is null and status in ('initiated', 'ringing', 'in_progress');

-- Takes up to the campaign's free concurrency slots of due leads. Safe to run from several workers at once (skip locked).
-- Dialing rows stuck for 20 minutes are released as failed first, so a lost callback can never block a campaign forever.
create function claim_campaign_leads(p_campaign uuid, p_max integer default 20) returns table (lead_id uuid, attempts integer)
  language plpgsql security definer set search_path = public as $$
declare c campaigns; busy integer; free integer;
begin
  select * into c from campaigns where id = p_campaign and status = 'running' for update;
  if c.id is null then return; end if;
  update campaign_leads cl set state = case when cl.attempts <= c.max_retries then 'queued' else 'failed' end,
    next_attempt_at = now() + interval '30 minutes', last_result = 'lost'
    where cl.campaign_id = p_campaign and cl.state = 'dialing' and cl.claimed_at < now() - interval '20 minutes';
  select count(*) into busy from campaign_leads cl where cl.campaign_id = p_campaign and cl.state = 'dialing';
  free := least(c.concurrency - busy, p_max);
  if free <= 0 then return; end if;
  return query
    with due as (
      select cl.lead_id from campaign_leads cl
      where cl.campaign_id = p_campaign and cl.state = 'queued' and cl.next_attempt_at <= now()
      order by cl.next_attempt_at, cl.attempts limit free for update skip locked
    )
    update campaign_leads cl set state = 'dialing', attempts = cl.attempts + 1, claimed_at = now()
    from due where cl.campaign_id = p_campaign and cl.lead_id = due.lead_id
    returning cl.lead_id, cl.attempts;
end $$;

-- Records how a call attempt ended and decides what happens to the lead next.
--   answered / rejected -> finished (a person who declines is not called again)
--   no_answer / busy / failed -> retried later while attempts remain (busy soon, no answer after a few hours)
create function finish_campaign_lead(p_campaign uuid, p_lead uuid, p_result text, p_call uuid default null) returns text
  language plpgsql security definer set search_path = public as $$
declare c campaigns; cl campaign_leads; next_state text; wait interval;
begin
  if p_result not in ('answered', 'rejected', 'no_answer', 'busy', 'failed') then raise exception 'bad result'; end if;
  select * into c from campaigns where id = p_campaign;
  select * into cl from campaign_leads where campaign_id = p_campaign and lead_id = p_lead for update;
  if cl.lead_id is null then return 'missing'; end if;
  if cl.state not in ('dialing') then return cl.state; end if; -- already settled: reporting twice changes nothing
  if p_result in ('answered', 'rejected') then next_state := 'done';
  elsif cl.attempts <= c.max_retries and c.status in ('running', 'paused') then
    next_state := 'queued';
    wait := case p_result when 'busy' then interval '30 minutes' when 'no_answer' then interval '3 hours' else interval '1 hour' end;
  else next_state := 'failed';
  end if;
  update campaign_leads set state = next_state, last_result = p_result, last_call_id = coalesce(p_call, last_call_id),
    next_attempt_at = case when next_state = 'queued' then now() + wait else next_attempt_at end
    where campaign_id = p_campaign and lead_id = p_lead;
  -- A campaign with nothing queued or in progress is complete.
  if c.status = 'running' and not exists (select 1 from campaign_leads where campaign_id = p_campaign and state in ('queued', 'dialing')) then
    update campaigns set status = 'completed' where id = p_campaign;
  end if;
  return next_state;
end $$;

revoke execute on function claim_campaign_leads(uuid, integer), finish_campaign_lead(uuid, uuid, text, uuid) from public, anon, authenticated;
