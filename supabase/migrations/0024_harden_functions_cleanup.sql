-- Action functions already check the caller inside, but anonymous visitors should not be able to reach them at all.
revoke execute on function public.approve_kb_version(uuid), public.reject_kb_version(uuid), public.restore_kb_version(uuid),
  public.publish_brochure_kb(uuid, jsonb, text, text, jsonb, jsonb, jsonb), public.set_org_brand(uuid, text, text, text),
  public.partner_stats(uuid), public.platform_stats(), public.can_start_call(uuid), public.usage_alert_level(uuid),
  public.kb_can_publish(uuid) from public, anon;

-- Trigger and internal functions run as triggers; nobody needs to call them over the API.
revoke execute on function public.handle_new_user(), public.enroll_new_lead(), public.rls_auto_enable(),
  public.trg_campaign_super_guard(), public.trg_lead_guard(), public.trg_lead_status_history(), public.trg_opt_out_applies(),
  public.trg_org_defaults(), public.trg_org_wallet(), public.trg_seat_limit() from public, anon, authenticated;

alter function public.auth_uid() set search_path = public, auth;
alter function public.trg_call_scope() set search_path = public;
alter function public.trg_campaign_lead_scope() set search_path = public;

-- Practice calls that were opened in a browser and never finished.
update public.calls set status = 'no_response', ended_at = started_at
 where provider = 'browser_test' and ended_at is null and outcome is null and started_at < now() - interval '30 minutes';
-- A lead left in the dialing queue by a call that never started.
update public.leads set status = 'new' where status in ('queued','calling') and coalesce(last_interaction_at, created_at) < now() - interval '1 hour';
