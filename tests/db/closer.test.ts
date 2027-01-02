import { beforeEach, describe, expect, it } from "vitest";
import { createDb, ID } from "./harness";

let ctx: Awaited<ReturnType<typeof createDb>>;
beforeEach(async () => { ctx = await createDb({ stubRlsAutoEnable: true }); });

const PLAN = `[{"name":"Starter","price":"five rupees per minute","description":"Pay as you go"}]`;
const proposal = (org: string, proj: string) => `insert into training_proposals (org_id, project_id, old_wording, new_wording) values ('${org}', '${proj}', '{}', '{"dos":"x"}')`;

describe("migration 0038", () => {
  it("leaves every project a validator with no plans, and limits role and plans", async () => {
    await ctx.admin(`insert into agent_training (org_id, project_id) values ('${ID.orgA}', '${ID.proj1}')`);
    const r = await ctx.admin("select agent_role, closer_plans from agent_training");
    expect(r.rows).toEqual([{ agent_role: "validator", closer_plans: [] }]);
    await expect(ctx.admin("update agent_training set agent_role = 'boss'")).rejects.toThrow();
    await expect(ctx.admin(`update agent_training set closer_plans = '[1,2,3,4]'`)).rejects.toThrow();
    await ctx.as(ID.adminA, (q) => q(`update agent_training set agent_role = 'closer', closer_plans = '${PLAN}'`));
  });
  it("lets only the owning organisation's admin see and decide wording suggestions", async () => {
    await ctx.admin(proposal(ID.orgA, ID.proj1)); await ctx.admin(proposal(ID.orgB, ID.proj1));
    expect((await ctx.as(ID.adminA, (q) => q("select org_id, status from training_proposals"))).rows).toEqual([{ org_id: ID.orgA, status: "proposed" }]);
    expect((await ctx.as(ID.empA1, (q) => q("select * from training_proposals"))).rows).toHaveLength(0);
    await expect(ctx.as(ID.adminA, (q) => q(proposal(ID.orgB, ID.proj1)))).rejects.toThrow();
    await expect(ctx.as(ID.adminB, (q) => q(proposal(ID.orgB, ID.proj2)))).rejects.toThrow();
    await ctx.as(ID.adminA, (q) => q("update training_proposals set status = 'applied'"));
    expect((await ctx.admin("select status from training_proposals order by status")).rows.map((r) => r.status)).toEqual(["applied", "proposed"]);
  });
  it("keeps one closing request per call, readable by admins and written only by the server", async () => {
    const call = "40000000-0000-0000-0000-0000000000c1";
    await ctx.admin(`insert into calls (id, org_id, lead_id, project_id, provider, status) values ('${call}', '${ID.orgA}', '${ID.leadA1}', '${ID.proj1}', 'plivo', 'completed')`);
    const ins = `insert into closing_requests (org_id, project_id, lead_id, call_id, plan_name, plan_price) values ('${ID.orgA}', '${ID.proj1}', '${ID.leadA1}', '${call}', 'Starter', 'five rupees per minute')`;
    await expect(ctx.as(ID.adminA, (q) => q(ins))).rejects.toThrow();
    await ctx.admin(ins);
    await expect(ctx.admin(ins)).rejects.toThrow();
    expect((await ctx.as(ID.adminA, (q) => q("select plan_name from closing_requests"))).rows).toHaveLength(1);
    expect((await ctx.as(ID.adminB, (q) => q("select plan_name from closing_requests"))).rows).toHaveLength(0);
    expect((await ctx.as(ID.empA1, (q) => q("select plan_name from closing_requests"))).rows).toHaveLength(0);
  });
});
