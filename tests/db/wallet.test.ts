import { beforeEach, describe, expect, it } from "vitest";
import { createDb, ID } from "./harness";

let ctx: Awaited<ReturnType<typeof createDb>>;
beforeEach(async () => {
  ctx = await createDb();
  await ctx.admin("update org_entitlements set monthly_minute_limit = 1000, daily_call_limit = 50");
});

const newCall = async (opts: { provider?: string | null; connected?: boolean; secs?: number; source?: string; endReason?: string } = {}) => {
  const r = await ctx.admin(
    `insert into calls (org_id, lead_id, project_id, provider, connected, duration_seconds, outcome, status, ended_at)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, 'completed', now()) returning id`,
    [ID.orgA, ID.leadA1, ID.proj1, opts.provider === undefined ? "exotel" : opts.provider, opts.connected ?? true, opts.secs ?? 90, JSON.stringify({ duration_source: opts.source ?? "carrier_cdr", ...(opts.endReason ? { end_reason: opts.endReason } : {}) })],
  );
  return r.rows[0].id as string;
};
const gate = async () => (await ctx.admin("select can_start_call($1) as r", [ID.orgA])).rows[0].r as { allowed: boolean; reason: string };
const balance = async () => Number((await ctx.admin("select balance_paise from org_wallet where org_id = $1", [ID.orgA])).rows[0].balance_paise);

describe("prepaid wallet", () => {
  it("gets a wallet row for every org, not enforced until a price is set", async () => {
    expect((await ctx.admin("select count(*)::int n from org_wallet")).rows[0].n).toBe(2);
    expect((await gate()).allowed).toBe(true);
  });

  it("blocks calls at zero balance once a price is set, and allows them after a top-up", async () => {
    await ctx.admin("select wallet_set_price($1, 300, 5000)", [ID.orgA]);
    expect(await gate()).toEqual({ allowed: false, reason: "insufficient_balance" });
    await ctx.admin("select wallet_credit($1, 50000, 'topup', 'first recharge', null)", [ID.orgA]);
    expect((await gate()).allowed).toBe(true);
  });

  it("charges a connected carrier-verified call exactly once at the client's price", async () => {
    await ctx.admin("select wallet_set_price($1, 300, 0)", [ID.orgA]);
    await ctx.admin("select wallet_credit($1, 10000, 'topup', null, null)", [ID.orgA]);
    const id = await newCall({ secs: 90 });
    expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [id])).rows[0].a)).toBe(450); // 90s at 300 paise/min
    expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [id])).rows[0].a)).toBe(0);   // second attempt is a no-op
    expect(await balance()).toBe(10000 - 450);
    const ledger = await ctx.admin("select kind, amount_paise, balance_after_paise from wallet_ledger where org_id = $1 order by created_at, kind", [ID.orgA]);
    expect(ledger.rows).toHaveLength(2);
  });

  it("charges a practice call per second like a real call, but only once", async () => {
    await ctx.admin("select wallet_set_price($1, 300, 0)", [ID.orgA]);
    await ctx.admin("select wallet_credit($1, 10000, 'topup', null, null)", [ID.orgA]);
    const id = await newCall({ provider: "browser_test", source: "browser_test" });
    expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [id])).rows[0].a)).toBeGreaterThan(0);
    expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [id])).rows[0].a)).toBe(0);
    expect(await balance()).toBeLessThan(10000);
  });

  it("never bills voicemail or silent lines, and refunds one that was charged before the worker reported", async () => {
    await ctx.admin("select wallet_set_price($1, 300, 0)", [ID.orgA]);
    await ctx.admin("select wallet_credit($1, 10000, 'topup', null, null)", [ID.orgA]);
    const vm = await newCall({ secs: 40, endReason: "voicemail" });
    expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [vm])).rows[0].a)).toBe(0);
    const late = await newCall({ secs: 60 });
    expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [late])).rows[0].a)).toBe(300);
    expect(await balance()).toBe(9700);
    expect(Number((await ctx.admin("select wallet_refund_call($1) as a", [late])).rows[0].a)).toBe(300);
    expect(Number((await ctx.admin("select wallet_refund_call($1) as a", [late])).rows[0].a)).toBe(0); // only once
    expect(await balance()).toBe(10000);
  });

  it("never charges unanswered, under-15-second or worker-clock-only real calls", async () => {
    await ctx.admin("select wallet_set_price($1, 300, 0)", [ID.orgA]);
    await ctx.admin("select wallet_credit($1, 10000, 'topup', null, null)", [ID.orgA]);
    for (const c of [{ connected: false }, { provider: "browser_test", secs: 14 }, { secs: 14 }, { source: "worker_clock" }, { provider: null }]) {
      const id = await newCall(c);
      expect(Number((await ctx.admin("select wallet_charge_call($1) as a", [id])).rows[0].a)).toBe(0);
    }
    expect(await balance()).toBe(10000);
  });

  it("organisations cannot read each other's wallet and cannot move money themselves", async () => {
    await ctx.admin("select wallet_credit($1, 700, 'topup', null, null)", [ID.orgB]);
    const a = await ctx.as(ID.adminA, (q) => q("select org_id from org_wallet"));
    expect(a.rows.map((r) => r.org_id)).toEqual([ID.orgA]);
    expect((await ctx.as(ID.empA1, (q) => q("select * from org_wallet"))).rows).toHaveLength(0);
    await expect(ctx.as(ID.adminA, (q) => q("update org_wallet set balance_paise = 999999 where org_id = $1", [ID.orgA]))).rejects.toThrow();
    await expect(ctx.as(ID.adminA, (q) => q("select wallet_credit($1, 999999, 'topup', null, null)", [ID.orgA]))).rejects.toThrow();
    await expect(ctx.as(ID.adminA, (q) => q("select wallet_charge_call(gen_random_uuid())"))).rejects.toThrow();
  });

  it("practice calls no longer use up the monthly call limits", async () => {
    await ctx.admin("update org_entitlements set daily_call_limit = 1 where org_id = $1", [ID.orgA]);
    await newCall({ provider: "browser_test" });
    expect((await gate()).allowed).toBe(true);
    await newCall({ provider: "exotel" });
    expect((await gate()).reason).toBe("daily_limit_reached");
  });
});
