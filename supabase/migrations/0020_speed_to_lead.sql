-- Speed to lead: an "always on" campaign takes every new lead of its project as soon as it is created, so the dialer (every minute) calls it within about a minute (inside the campaign's calling window).
alter table campaigns add column if not exists auto_enroll boolean not null default false;

create or replace function enroll_new_lead() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is null then return new; end if;
  insert into campaign_leads (campaign_id, lead_id, org_id, state)
    select c.id, new.id, new.org_id, 'queued' from campaigns c
    where c.project_id = new.project_id and c.org_id = new.org_id and c.status = 'running' and c.auto_enroll
    on conflict (campaign_id, lead_id) do nothing;
  return new;
end $$;

drop trigger if exists leads_auto_enroll on leads;
create trigger leads_auto_enroll after insert on leads for each row execute function enroll_new_lead();

-- An always-on campaign never completes just because its queue is empty.
create or replace function finish_campaign_lead(p_campaign uuid, p_lead uuid, p_result text, p_call uuid default null) returns text
  language plpgsql security definer set search_path = public as $$
declare c campaigns; cl campaign_leads; next_state text; wait interval;
begin
  if p_result not in ('answered', 'rejected', 'no_answer', 'busy', 'failed') then raise exception 'bad result'; end if;
  select * into c from campaigns where id = p_campaign;
  select * into cl from campaign_leads where campaign_id = p_campaign and lead_id = p_lead for update;
  if cl.lead_id is null then return 'missing'; end if;
  if cl.state not in ('dialing') then return cl.state; end if;
  if p_result in ('answered', 'rejected') then next_state := 'done';
  elsif cl.attempts <= c.max_retries and c.status in ('running', 'paused') then
    next_state := 'queued';
    wait := case p_result when 'busy' then interval '30 minutes' when 'no_answer' then interval '3 hours' else interval '1 hour' end;
  else next_state := 'failed';
  end if;
  update campaign_leads set state = next_state, last_result = p_result, last_call_id = coalesce(p_call, last_call_id),
    next_attempt_at = case when next_state = 'queued' then now() + wait else next_attempt_at end
    where campaign_id = p_campaign and lead_id = p_lead;
  if c.status = 'running' and not c.auto_enroll and not exists (select 1 from campaign_leads where campaign_id = p_campaign and state in ('queued', 'dialing')) then
    update campaigns set status = 'completed' where id = p_campaign;
  end if;
  return next_state;
end $$;
revoke execute on function finish_campaign_lead(uuid, uuid, text, uuid) from public, anon, authenticated;
