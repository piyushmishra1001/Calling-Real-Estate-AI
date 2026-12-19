-- A call that reached voicemail, a network message or a silent line is not billed to the client, even though the carrier billed us.
-- The worker marks such calls with end_reason 'voicemail' or 'no_speech'.
create or replace function wallet_charge_call(p_call uuid) returns bigint
  language plpgsql security definer set search_path = public as $$
declare c calls; w org_wallet; amt bigint; bal bigint; practice boolean;
begin
  select * into c from calls where id = p_call;
  if c.id is null or c.provider is null then return 0; end if;
  practice := c.provider = 'browser_test';
  if not c.connected or c.duration_seconds < 15 then return 0; end if;
  if coalesce(c.outcome ->> 'end_reason', '') in ('voicemail', 'no_speech') then return 0; end if;
  if not practice and coalesce(c.outcome ->> 'duration_source', '') <> 'carrier_cdr' then return 0; end if;
  select * into w from org_wallet where org_id = c.org_id for update;
  if w.org_id is null or w.price_per_min_paise <= 0 then return 0; end if;
  if exists (select 1 from wallet_ledger where call_id = p_call and kind = 'call_charge') then return 0; end if;
  amt := round(c.duration_seconds * w.price_per_min_paise / 60.0);
  update org_wallet set balance_paise = balance_paise - amt, updated_at = now() where org_id = c.org_id returning balance_paise into bal;
  insert into wallet_ledger (org_id, kind, amount_paise, balance_after_paise, call_id, note)
  values (c.org_id, 'call_charge', -amt, bal, p_call, (case when practice then 'Practice call · ' else '' end) || c.duration_seconds || 's at ' || w.price_per_min_paise || ' paise/min');
  return amt;
end $$;

-- If the carrier's report charged the call before the worker said it was a machine, give the money back, once.
create or replace function wallet_refund_call(p_call uuid) returns bigint
  language plpgsql security definer set search_path = public as $$
declare ch wallet_ledger; bal bigint; amt bigint;
begin
  select * into ch from wallet_ledger where call_id = p_call and kind = 'call_charge';
  if ch.id is null then return 0; end if;
  perform 1 from org_wallet where org_id = ch.org_id for update;
  if exists (select 1 from wallet_ledger where call_id = p_call and kind = 'refund') then return 0; end if;
  amt := -ch.amount_paise;
  update org_wallet set balance_paise = balance_paise + amt, updated_at = now() where org_id = ch.org_id returning balance_paise into bal;
  insert into wallet_ledger (org_id, kind, amount_paise, balance_after_paise, call_id, note)
  values (ch.org_id, 'refund', amt, bal, p_call, 'Voicemail or no answer: not billed');
  return amt;
end $$;
revoke execute on function wallet_charge_call(uuid), wallet_refund_call(uuid) from public, anon, authenticated;
