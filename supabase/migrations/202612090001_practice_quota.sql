-- Reserve the full three-minute practice-call allowance atomically before audio starts.
-- Browser practice is not billed to the customer wallet. It consumes the organisation's
-- monthly minute entitlement and a separate platform-wide daily practice budget.
-- Only service_role may claim; signed worker events go through the CRM.
create or replace function public.reserve_practice_call(p_call uuid, p_daily_seconds integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c calls%rowtype;
  e org_entitlements%rowtype;
  ks boolean;
  org_state org_status;
  used_seconds bigint;
  daily_seconds bigint;
  calls_today bigint;
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  month_start timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  -- Serialize all practice reservations, including cross-instance token replays.
  select calling_kill_switch into ks from platform_settings where id=1 for update;
  if ks is distinct from false then return jsonb_build_object('allowed',false,'reason','kill_switch'); end if;
  select * into c from calls where id=p_call for update;
  if not found or c.provider is distinct from 'browser_test' or c.status <> 'initiated' or c.ended_at is not null
     or c.started_at < now() - interval '5 minutes' then
    return jsonb_build_object('allowed',false,'reason','expired_or_used');
  end if;
  select status into org_state from organizations where id=c.org_id;
  select * into e from org_entitlements where org_id=c.org_id for update;
  if org_state is distinct from 'active' or e.org_id is null or e.monthly_minute_limit <= 0 then
    return jsonb_build_object('allowed',false,'reason','no_ai_entitlement');
  end if;
  if not exists (select 1 from leads l join project_assignments a on a.project_id=l.project_id and a.org_id=l.org_id
    where l.id=c.lead_id and l.org_id=c.org_id and l.project_id=c.project_id and l.status <> 'do_not_contact') then
    return jsonb_build_object('allowed',false,'reason','project_unavailable');
  end if;
  select coalesce(sum(case when provider='browser_test' and status='practice_running' and ended_at is null then 180
    else greatest(duration_seconds,0) end),0) into used_seconds
  from calls where org_id=c.org_id and id<>c.id and started_at>=month_start;
  if used_seconds + 180 > e.monthly_minute_limit::bigint * 60 then
    return jsonb_build_object('allowed',false,'reason','monthly_limit_reached');
  end if;
  select count(*) into calls_today from calls where org_id=c.org_id and id<>c.id and started_at>=day_start
    and (provider is distinct from 'browser_test' or status='practice_running' or ended_at is not null);
  if e.daily_call_limit > 0 and calls_today>=e.daily_call_limit then
    return jsonb_build_object('allowed',false,'reason','daily_limit_reached');
  end if;
  select coalesce(sum(case when status='practice_running' and ended_at is null then 180 else greatest(duration_seconds,0) end),0)
    into daily_seconds from calls where provider='browser_test' and started_at>=day_start and id<>c.id;
  if p_daily_seconds is null or p_daily_seconds < 180 or daily_seconds + 180 > p_daily_seconds then
    return jsonb_build_object('allowed',false,'reason','platform_practice_limit');
  end if;
  update calls set status='practice_running', started_at=now() where id=c.id;
  return jsonb_build_object('allowed',true,'reason','ok');
end $$;
revoke all on function public.reserve_practice_call(uuid,integer) from public, anon, authenticated;
grant execute on function public.reserve_practice_call(uuid,integer) to service_role;
