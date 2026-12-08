import { beforeEach, describe, expect, it } from "vitest";
import { createDb, ID } from "./harness";

let ctx: Awaited<ReturnType<typeof createDb>>;
let camp: string;
beforeEach(async () => {
  ctx = await createDb();
  const r = await ctx.admin(
    `insert into campaigns (org_id, project_id, name, status, concurrency, max_retries) values ($1, $2, 'C', 'running', 1, 1) returning id`,
    [ID.orgA, ID.proj1],
  );
  camp = r.rows[0].id;
  await ctx.admin(`insert into campaign_leads (campaign_id, lead_id, org_id) values ($1, $2, $4), ($1, $3, $4)`, [camp, ID.leadA1, ID.leadA2, ID.orgA]);
});

const claim = async (max = 20) => (await ctx.admin("select * from claim_campaign_leads($1, $2)", [camp, max])).rows;
const finish = async (lead: string, res: string) => (await ctx.admin("select finish_campaign_lead($1, $2, $3) as s", [camp, lead, res])).rows[0].s as string;
const state = async (lead: string) => (await ctx.admin("select state, attempts, last_result from campaign_leads where campaign_id=$1 and lead_id=$2", [camp, lead])).rows[0];

describe("claiming leads", () => {
  it("never takes more than the campaign's concurrency", async () => {
    expect(await claim()).toHaveLength(1);
    expect(await claim()).toHaveLength(0); // the one slot is busy
    await ctx.admin("update campaigns set concurrency = 2 where id = $1", [camp]);
    expect(await claim()).toHaveLength(1); // the second lead
    expect(await claim()).toHaveLength(0);
  });
  it("hands nothing out for a paused or stopped campaign", async () => {
    for (const s of ["paused", "stopped"]) {
      await ctx.admin("update campaigns set status = $2 where id = $1", [camp, s]);
      expect(await claim()).toHaveLength(0);
    }
  });
  it("releases a dialing lead that never reported back after 20 minutes", async () => {
    const [a] = await claim();
    await ctx.admin("update campaign_leads set claimed_at = now() - interval '25 minutes' where campaign_id=$1 and lead_id=$2", [camp, a.lead_id]);
    const next = await claim();
    expect(next).toHaveLength(1); // slot freed
    expect((await state(a.lead_id)).last_result).toBe("lost");
  });
});

describe("retries and finishing", () => {
  it("an answered or rejected call is final", async () => {
    const [a] = await claim();
    expect(await finish(a.lead_id, "answered")).toBe("done");
    const [b] = await claim();
    expect(await finish(b.lead_id, "rejected")).toBe("done");
    expect((await ctx.admin("select status from campaigns where id=$1", [camp])).rows[0].status).toBe("completed");
  });
  it("no answer is retried once later, then gives up", async () => {
    const [a] = await claim();
    expect(await finish(a.lead_id, "no_answer")).toBe("queued");
    const s = await state(a.lead_id);
    expect(s.attempts).toBe(1);
    // not due yet: 3 hours wait
    expect((await ctx.admin("select next_attempt_at > now() + interval '2 hours' as later from campaign_leads where campaign_id=$1 and lead_id=$2", [camp, a.lead_id])).rows[0].later).toBe(true);
    await ctx.admin("update campaign_leads set next_attempt_at = now() where campaign_id=$1 and lead_id=$2", [camp, a.lead_id]);
    await ctx.admin("update campaigns set concurrency = 2 where id = $1", [camp]);
    const rows = await claim();
    const again = rows.find((r) => r.lead_id === a.lead_id)!;
    expect(again.attempts).toBe(2);
    expect(await finish(a.lead_id, "no_answer")).toBe("failed"); // max_retries = 1
  });
  it("reporting the same result twice changes nothing", async () => {
    const [a] = await claim();
    expect(await finish(a.lead_id, "answered")).toBe("done");
    expect(await finish(a.lead_id, "no_answer")).toBe("done");
  });
  it("rejects unknown results", async () => {
    const [a] = await claim();
    await expect(finish(a.lead_id, "banana")).rejects.toThrow();
  });
});

describe("guards", () => {
  it("only one live real call per lead, but practice calls are unrestricted", async () => {
    const mk = (provider: string) => ctx.admin(
      `insert into calls (org_id, lead_id, project_id, provider, status) values ($1,$2,$3,$4,'initiated')`, [ID.orgA, ID.leadA1, ID.proj1, provider]);
    await mk("exotel");
    await expect(mk("exotel")).rejects.toThrow();
    await mk("browser_test");
    await mk("browser_test");
  });
  it("a call cannot point at a lead of another organisation or another project", async () => {
    await expect(ctx.admin(`insert into calls (org_id, lead_id, project_id) values ($1,$2,$3)`, [ID.orgA, ID.leadB1, ID.proj1])).rejects.toThrow(/does not match/);
    await expect(ctx.admin(`insert into calls (org_id, lead_id, project_id) values ($1,$2,$3)`, [ID.orgA, ID.leadA1, ID.proj2])).rejects.toThrow(/does not match/);
  });
  it("a campaign cannot hold a lead from another project or organisation", async () => {
    await expect(ctx.admin(`insert into campaign_leads (campaign_id, lead_id, org_id) values ($1,$2,$3)`, [camp, ID.leadB1, ID.orgA])).rejects.toThrow(/does not belong/);
  });
  it("telephony credentials are never readable by the client's own browser session", async () => {
    await ctx.admin(`insert into org_telephony (org_id, provider, caller_id, credentials_enc) values ($1,'exotel','+912240000000','secret')`, [ID.orgA]);
    const ok = await ctx.as(ID.adminA, (q) => q("select provider, caller_id, kyc_status from org_telephony"));
    expect(ok.rows).toHaveLength(1);
    await expect(ctx.as(ID.adminA, (q) => q("select credentials_enc from org_telephony"))).rejects.toThrow();
    expect((await ctx.as(ID.adminB, (q) => q("select provider from org_telephony"))).rows).toHaveLength(0);
    expect((await ctx.as(ID.empA1, (q) => q("select provider from org_telephony"))).rows).toHaveLength(0);
  });
});
