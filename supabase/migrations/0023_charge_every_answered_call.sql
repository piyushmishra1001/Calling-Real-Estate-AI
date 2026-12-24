-- Billing: every answered call is charged in 30-second pulses (ceil(duration/30)*30 seconds at the rate), with no free seconds.
-- Not charged: unanswered dials, voicemail or silence, and calls where our own AI was unavailable.
create or replace function public.wallet_charge_call(p_call uuid) returns bigint
 language plpgsql security definer set search_path to 'public' as $function$
declare c calls; w org_wallet; amt bigint; bal bigint; practice boolean; billed_s integer;
begin
  select * into c from calls where id = p_call;
  if c.id is null or c.provider is null then return 0; end if;
  practice := c.provider = 'browser_test';
  if not c.connected or c.duration_seconds < 1 then return 0; end if;
  if coalesce(c.outcome ->> 'end_reason', '') in ('voicemail', 'no_speech', 'ai_unavailable') then return 0; end if;
  if not practice and coalesce(c.outcome ->> 'duration_source', '') <> 'carrier_cdr' then return 0; end if;
  select * into w from org_wallet where org_id = c.org_id for update;
  if w.org_id is null or w.price_per_min_paise <= 0 then return 0; end if;
  if exists (select 1 from wallet_ledger where call_id = p_call and kind = 'call_charge') then return 0; end if;
  billed_s := ceil(c.duration_seconds / 30.0)::integer * 30;
  amt := round(billed_s * w.price_per_min_paise / 60.0);
  update org_wallet set balance_paise = balance_paise - amt, updated_at = now() where org_id = c.org_id returning balance_paise into bal;
  insert into wallet_ledger (org_id, kind, amount_paise, balance_after_paise, call_id, note)
  values (c.org_id, 'call_charge', -amt, bal, p_call, (case when practice then 'Practice call · ' else '' end) || c.duration_seconds || 's at ' || w.price_per_min_paise || ' paise/min · billed ' || billed_s || 's');
  return amt;
end $function$;
