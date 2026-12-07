-- Prepaid wallet: each client org has a balance and its own price per minute. All money is stored in paise (integers, no float drift).
-- Charges happen once per call, only for real, carrier-verified, billable calls. Practice calls never touch the wallet.
create table org_wallet (
  org_id uuid primary key references organizations (id) on delete cascade,
  balance_paise bigint not null default 0,
  price_per_min_paise integer not null default 0 check (price_per_min_paise between 0 and 100000),
  enforced boolean not null default false,        -- true once a price is set: calls are blocked when the balance cannot cover a minute
  low_balance_paise bigint not null default 0,    -- warn the client below this
  updated_at timestamptz not null default now()
);

create table wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  kind text not null check (kind in ('topup', 'call_charge', 'adjustment', 'refund')),
  amount_paise bigint not null,                   -- signed: top-ups positive, charges negative
  balance_after_paise bigint not null,
  call_id uuid references calls (id),
  note text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  check ((kind = 'call_charge') = (call_id is not null and amount_paise <= 0))
);
create unique index wallet_one_charge_per_call on wallet_ledger (call_id) where kind = 'call_charge';
create index wallet_ledger_org_time on wallet_ledger (org_id, created_at desc);

alter table org_wallet enable row level security;
alter table wallet_ledger enable row level security;
create policy wallet_select on org_wallet for select to authenticated using (is_super_admin() or is_org_admin(org_id));
create policy ledger_select on wallet_ledger for select to authenticated using (is_super_admin() or is_org_admin(org_id));
grant select on org_wallet, wallet_ledger to authenticated;
-- No insert/update/delete policy: balances change only through the functions below, which only the server can run.

-- Every organisation gets a wallet row (not enforced until a price is set).
insert into org_wallet (org_id) select id from organizations on conflict do nothing;
create function trg_org_wallet() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into org_wallet (org_id) values (new.id) on conflict do nothing; return new; end $$;
create trigger org_wallet_create after insert on organizations for each row execute function trg_org_wallet();

-- Super admin sets the client's price per minute (rupees as paise). Setting a price turns enforcement on.
create function wallet_set_price(p_org uuid, p_price_paise integer, p_low_paise bigint default 0) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_price_paise <= 0 then raise exception 'price must be positive'; end if;
  insert into org_wallet (org_id, price_per_min_paise, enforced, low_balance_paise)
  values (p_org, p_price_paise, true, greatest(p_low_paise, 0))
  on conflict (org_id) do update set price_per_min_paise = excluded.price_per_min_paise, enforced = true,
    low_balance_paise = excluded.low_balance_paise, updated_at = now();
end $$;

-- Adds money (positive) or corrects it (adjustment). Locks the wallet row so two top-ups cannot race.
create function wallet_credit(p_org uuid, p_amount_paise bigint, p_kind text, p_note text, p_by uuid) returns bigint
  language plpgsql security definer set search_path = public as $$
declare bal bigint;
begin
  if p_kind not in ('topup', 'adjustment', 'refund') then raise exception 'bad kind'; end if;
  if p_kind = 'topup' and p_amount_paise <= 0 then raise exception 'top-up must be positive'; end if;
  insert into org_wallet (org_id) values (p_org) on conflict do nothing;
  update org_wallet set balance_paise = balance_paise + p_amount_paise, updated_at = now()
    where org_id = p_org returning balance_paise into bal;
  insert into wallet_ledger (org_id, kind, amount_paise, balance_after_paise, note, created_by)
  values (p_org, p_kind, p_amount_paise, bal, p_note, p_by);
  return bal;
end $$;

-- Charges one finished call, once. Returns the amount charged in paise (0 when nothing is chargeable).
-- Chargeable = a real call (not a browser practice call) that connected, ran 15+ seconds, with the duration confirmed by the carrier.
create function wallet_charge_call(p_call uuid) returns bigint
  language plpgsql security definer set search_path = public as $$
declare c calls; w org_wallet; amt bigint; bal bigint;
begin
  select * into c from calls where id = p_call;
  if c.id is null or c.provider is null or c.provider = 'browser_test' then return 0; end if;
  if not c.connected or c.duration_seconds < 15 or coalesce(c.outcome ->> 'duration_source', '') <> 'carrier_cdr' then return 0; end if;
  select * into w from org_wallet where org_id = c.org_id for update;
  if w.org_id is null or w.price_per_min_paise <= 0 then return 0; end if;
  if exists (select 1 from wallet_ledger where call_id = p_call and kind = 'call_charge') then return 0; end if;
  amt := round(c.duration_seconds * w.price_per_min_paise / 60.0);
  update org_wallet set balance_paise = balance_paise - amt, updated_at = now() where org_id = c.org_id returning balance_paise into bal;
  insert into wallet_ledger (org_id, kind, amount_paise, balance_after_paise, call_id, note)
  values (c.org_id, 'call_charge', -amt, bal, p_call, c.duration_seconds || 's at ' || w.price_per_min_paise || ' paise/min');
  return amt;
end $$;

-- Server-only: users must never move money themselves.
revoke execute on function wallet_set_price(uuid, integer, bigint), wallet_credit(uuid, bigint, text, text, uuid), wallet_charge_call(uuid) from public, anon, authenticated;

-- The calling gate now also refuses to start a call the wallet cannot cover for at least one minute.
create or replace function can_start_call(p_org uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare
  ks boolean;
  st org_status;
  ent org_entitlements;
  w org_wallet;
  minutes_used numeric;
  calls_today integer;
begin
  if auth.uid() is not null and not (is_super_admin() or has_org_access(p_org) or is_org_admin(p_org)) then
    raise exception 'not allowed';
  end if;

  select calling_kill_switch into ks from platform_settings where id = 1;
  if ks then return jsonb_build_object('allowed', false, 'reason', 'kill_switch'); end if;

  select status into st from organizations where id = p_org;
  if st is null or st <> 'active' then
    return jsonb_build_object('allowed', false, 'reason', 'organisation_not_active');
  end if;

  select * into ent from org_entitlements where org_id = p_org;
  if ent.monthly_minute_limit <= 0 then
    return jsonb_build_object('allowed', false, 'reason', 'no_ai_entitlement');
  end if;

  select * into w from org_wallet where org_id = p_org;
  if w.enforced and w.balance_paise < w.price_per_min_paise then
    return jsonb_build_object('allowed', false, 'reason', 'insufficient_balance');
  end if;

  select coalesce(sum(duration_seconds), 0) / 60.0 into minutes_used
  from calls where org_id = p_org and provider is distinct from 'browser_test' and started_at >= date_trunc('month', now());
  if minutes_used >= ent.monthly_minute_limit then
    return jsonb_build_object('allowed', false, 'reason', 'monthly_limit_reached');
  end if;

  select count(*) into calls_today from calls where org_id = p_org and provider is distinct from 'browser_test' and started_at >= date_trunc('day', now());
  if ent.daily_call_limit > 0 and calls_today >= ent.daily_call_limit then
    return jsonb_build_object('allowed', false, 'reason', 'daily_limit_reached');
  end if;

  return jsonb_build_object('allowed', true, 'reason', 'ok');
end $$;
