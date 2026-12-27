-- Follow-up calls the agent places by itself: a call back at the time the customer asked for, and a reminder before a booked meeting or visit.
-- Both are off unless switched on for the calling round (campaigns) or, for calls outside a round, for the project (agent_training).
alter table campaigns add column if not exists auto_callback boolean not null default false,
  add column if not exists auto_reminder boolean not null default false;
alter table agent_training add column if not exists auto_callback boolean not null default false,
  add column if not exists auto_reminder boolean not null default false;

create table if not exists scheduled_calls (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  lead_id uuid not null references leads (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  campaign_id uuid references campaigns (id) on delete set null,
  kind text not null check (kind in ('callback', 'reminder')),
  due_at timestamptz not null,
  appointment_at timestamptz,                    -- reminders only: the meeting or visit itself
  note text,
  state text not null default 'pending' check (state in ('pending', 'dialing', 'done', 'missed', 'cancelled')),
  attempts integer not null default 0,
  claimed_at timestamptz,
  last_result text,
  task_id uuid references callback_tasks (id) on delete set null,
  visit_id uuid references site_visits (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'callback' or appointment_at is not null)
);
-- One upcoming call of each kind per lead: a new time replaces the old one.
create unique index if not exists scheduled_calls_one_pending on scheduled_calls (lead_id, kind) where state = 'pending';
create index if not exists scheduled_calls_due on scheduled_calls (due_at) where state in ('pending', 'dialing');
create index if not exists scheduled_calls_org on scheduled_calls (org_id, due_at);
alter table calls add column if not exists scheduled_call_id uuid references scheduled_calls (id) on delete set null;

alter table scheduled_calls enable row level security;
create policy scheduled_calls_select on scheduled_calls for select to authenticated
  using (is_super_admin() or is_org_admin(org_id)
    or (has_org_access(org_id) and exists (select 1 from leads l where l.id = lead_id and l.assigned_to = auth.uid())));
revoke all on scheduled_calls from authenticated, anon;
grant select on scheduled_calls to authenticated;

/** When to remind: 2 hours before, or 30 minutes before when it was booked at short notice. Never before 9 AM India time. Null = too close to be useful. */
create or replace function reminder_time(p_appt timestamptz, p_now timestamptz default now()) returns timestamptz
language plpgsql stable set search_path = public as $$
declare t timestamptz; day_open timestamptz; evening_before timestamptz;
begin
  t := p_appt - interval '2 hours';
  if t < p_now + interval '45 minutes' then t := p_appt - interval '30 minutes'; end if;
  day_open := (date_trunc('day', p_appt at time zone 'Asia/Kolkata') + interval '9 hours') at time zone 'Asia/Kolkata';
  if t < day_open then
    t := day_open;
    if t > p_appt - interval '20 minutes' then -- a 9 AM meeting: remind the evening before
      evening_before := day_open - interval '15 hours';
      t := evening_before;
    end if;
  end if;
  if t < p_now + interval '10 minutes' then return null; end if;
  return t;
end $$;

/** Customer calls are only placed between 9 AM and 9 PM India time; a time outside that moves to the next opening. */
create or replace function callback_time(p_at timestamptz) returns timestamptz
language plpgsql immutable set search_path = public as $$
declare l timestamp := p_at at time zone 'Asia/Kolkata';
begin
  if l::time < time '09:00' then return (date_trunc('day', l) + interval '9 hours') at time zone 'Asia/Kolkata'; end if;
  if l::time > time '20:45' then return (date_trunc('day', l) + interval '1 day 10 hours') at time zone 'Asia/Kolkata'; end if;
  return p_at;
end $$;

/** Queues a follow-up that was agreed on a call. p_at is the callback time, or the meeting time for a reminder. Returns what happened. */
create or replace function schedule_followup(p_call uuid, p_kind text, p_at timestamptz, p_note text default null, p_task uuid default null, p_visit uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare k calls; c campaigns; enabled boolean; due timestamptz;
begin
  if p_kind not in ('callback', 'reminder') then raise exception 'bad kind'; end if;
  select * into k from calls where id = p_call;
  if k.id is null then return 'unknown_call'; end if;
  if k.provider = 'browser_test' then return 'practice'; end if;

  -- A new time replaces the old one, and so does its follow-up task, even if automatic calls have since been switched off.
  update callback_tasks t set status = 'cancelled' from scheduled_calls s
   where s.lead_id = k.lead_id and s.kind = p_kind and (s.state = 'pending' or s.id = k.scheduled_call_id)
     and t.id = s.task_id and t.id is distinct from p_task and t.status = 'open';
  update scheduled_calls set state = 'cancelled', last_result = 'replaced' where lead_id = k.lead_id and kind = p_kind and state = 'pending';

  if k.campaign_id is not null then
    select * into c from campaigns where id = k.campaign_id;
    if c.status = 'stopped' then return 'round_stopped'; end if;
    enabled := case p_kind when 'callback' then c.auto_callback else c.auto_reminder end;
  else
    select case p_kind when 'callback' then t.auto_callback else t.auto_reminder end into enabled
      from agent_training t where t.org_id = k.org_id and t.project_id = k.project_id;
  end if;
  if not coalesce(enabled, false) then return 'switched_off'; end if;
  if p_at is null then return 'no_time'; end if;
  if p_at < now() - interval '5 minutes' or p_at > now() + interval '60 days' then return 'bad_time'; end if;
  due := case p_kind when 'callback' then callback_time(p_at) else reminder_time(p_at) end;
  if due is null then return 'too_close'; end if;

  insert into scheduled_calls (org_id, lead_id, project_id, campaign_id, kind, due_at, appointment_at, note, task_id, visit_id)
  values (k.org_id, k.lead_id, k.project_id, k.campaign_id, p_kind, due, case when p_kind = 'reminder' then p_at end, left(p_note, 300), p_task, p_visit);
  return 'scheduled';
end $$;

/** Hands out follow-up calls that are due. Anything that no longer makes sense is closed first, so nobody is reminded late or called after cancelling. */
create or replace function claim_scheduled_calls(p_max integer default 8, p_now timestamptz default now())
returns setof scheduled_calls language plpgsql security definer set search_path = public as $$
declare clock time := (p_now at time zone 'Asia/Kolkata')::time;
begin
  -- A call that never reported back.
  update scheduled_calls s set state = case when s.attempts < 2 and not exists (select 1 from scheduled_calls n where n.lead_id = s.lead_id and n.kind = s.kind and n.state = 'pending') then 'pending' else 'missed' end,
    last_result = 'lost' where s.state = 'dialing' and s.claimed_at < p_now - interval '20 minutes';

  update scheduled_calls s set state = 'cancelled', last_result = 'no_longer_needed' where s.state = 'pending' and (
    exists (select 1 from leads l where l.id = s.lead_id and l.status in ('do_not_contact', 'wrong_number', 'not_interested'))
    or exists (select 1 from campaigns c where c.id = s.campaign_id and c.status = 'stopped')
    or exists (select 1 from site_visits v where v.id = s.visit_id and v.status in ('cancelled', 'attended', 'no_show'))
    or (s.kind = 'callback' and exists (select 1 from callback_tasks t where t.id = s.task_id and t.status <> 'open'))
    or (s.kind = 'reminder' and exists (select 1 from callback_tasks t where t.id = s.task_id and t.status = 'cancelled')));

  update scheduled_calls s set state = 'missed', last_result = coalesce(s.last_result, 'too_late') where s.state = 'pending'
    and ((s.kind = 'reminder' and s.appointment_at < p_now + interval '10 minutes') or (s.kind = 'callback' and s.due_at < p_now - interval '6 hours'));

  if clock < time '09:00' or clock >= time '21:00' then return; end if;
  return query
    with due as (
      select s.id from scheduled_calls s where s.state = 'pending' and s.due_at <= p_now
        and not exists (select 1 from campaigns c where c.id = s.campaign_id and c.status = 'paused')
      order by s.due_at limit p_max for update skip locked
    )
    update scheduled_calls s set state = 'dialing', attempts = s.attempts + 1, claimed_at = p_now from due where s.id = due.id returning s.*;
end $$;

/** Nothing was dialled (balance, line or service not ready): put it back without using up an attempt. */
create or replace function release_scheduled_call(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update scheduled_calls s set attempts = greatest(0, s.attempts - 1), claimed_at = null, last_result = left(p_reason, 60),
    state = case when exists (select 1 from scheduled_calls n where n.lead_id = s.lead_id and n.kind = s.kind and n.state = 'pending') then 'cancelled' else 'pending' end
   where s.id = p_id and s.state = 'dialing';
end $$;

/** Records how a follow-up call ended. Not reached = one more try 10 minutes later. p_result 'voicemail' may correct an earlier 'answered' from the carrier. */
create or replace function finish_scheduled_call(p_call uuid, p_result text) returns text
language plpgsql security definer set search_path = public as $$
declare s scheduled_calls; retry_at timestamptz := now() + interval '10 minutes'; next_state text;
begin
  select sc.* into s from scheduled_calls sc join calls k on k.scheduled_call_id = sc.id where k.id = p_call for update of sc;
  if s.id is null then return 'missing'; end if;
  if s.state <> 'dialing' and not (p_result = 'voicemail' and s.state = 'done') then return s.state; end if;
  if p_result = 'answered' then next_state := 'done';
  elsif p_result = 'rejected' or s.attempts >= 2 then next_state := 'missed';
  elsif s.kind = 'reminder' and retry_at > s.appointment_at - interval '10 minutes' then next_state := 'missed';
  elsif exists (select 1 from scheduled_calls n where n.lead_id = s.lead_id and n.kind = s.kind and n.state = 'pending') then next_state := 'cancelled';
  else next_state := 'pending';
  end if;
  update scheduled_calls set state = next_state, last_result = p_result, due_at = case when next_state = 'pending' then retry_at else due_at end where id = s.id;
  -- The call back happened, so its follow-up task is finished; if it was only voicemail, the task is open again.
  if s.kind = 'callback' and s.task_id is not null then
    if next_state = 'done' then update callback_tasks set status = 'done' where id = s.task_id and status = 'open';
    elsif p_result = 'voicemail' and s.state = 'done' then update callback_tasks set status = 'open' where id = s.task_id and status = 'done'; end if;
  end if;
  return next_state;
end $$;

/** When the team confirms, moves or cancels a visit, its reminder follows. */
create or replace function trg_visit_reminder() returns trigger language plpgsql security definer set search_path = public as $$
declare prev scheduled_calls; due timestamptz;
begin
  if new.status not in ('confirmed', 'rescheduled') or new.scheduled_at is null then return new; end if;
  if old.scheduled_at is not distinct from new.scheduled_at and old.status = new.status then return new; end if;
  select * into prev from scheduled_calls where visit_id = new.id and kind = 'reminder' order by created_at desc limit 1;
  if prev.state = 'pending' and prev.appointment_at = new.scheduled_at then return new; end if;
  if prev.id is null and not coalesce((select t.auto_reminder from agent_training t where t.org_id = new.org_id and t.project_id = new.project_id), false) then return new; end if;
  if prev.state in ('done', 'dialing') and prev.appointment_at = new.scheduled_at then return new; end if;
  update scheduled_calls set state = 'cancelled', last_result = 'replaced' where lead_id = new.lead_id and kind = 'reminder' and state = 'pending';
  due := reminder_time(new.scheduled_at);
  if due is null then return new; end if;
  insert into scheduled_calls (org_id, lead_id, project_id, campaign_id, kind, due_at, appointment_at, note, visit_id)
  values (new.org_id, new.lead_id, new.project_id, prev.campaign_id, 'reminder', due, new.scheduled_at, prev.note, new.id);
  return new;
end $$;
drop trigger if exists visit_reminder on site_visits;
create trigger visit_reminder after update on site_visits for each row execute function trg_visit_reminder();

revoke execute on function schedule_followup(uuid, text, timestamptz, text, uuid, uuid), claim_scheduled_calls(integer, timestamptz),
  release_scheduled_call(uuid, text), finish_scheduled_call(uuid, text), trg_visit_reminder() from public, anon, authenticated;
