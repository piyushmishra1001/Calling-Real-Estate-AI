-- Busy and failed attempts are retried after 10 minutes, no-answer after 1 hour (was 30 minutes, 3 hours and 1 hour).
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
    wait := case p_result when 'busy' then interval '10 minutes' when 'no_answer' then interval '1 hour' else interval '10 minutes' end;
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
