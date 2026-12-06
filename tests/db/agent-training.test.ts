import { beforeEach, describe, expect, it } from "vitest";
import { createDb, ID } from "./harness";

let ctx: Awaited<ReturnType<typeof createDb>>;
beforeEach(async () => { ctx = await createDb(); });

const ins = (org: string, proj: string) => `insert into agent_training (org_id, project_id, tone_notes) values ('${org}', '${proj}', 'calm')`;

describe("agent training access", () => {
  it("a partner admin trains their own org's project and cannot touch another org's", async () => {
    await ctx.as(ID.adminA, (q) => q(ins(ID.orgA, ID.proj1)));
    await expect(ctx.as(ID.adminA, (q) => q(ins(ID.orgB, ID.proj1)))).rejects.toThrow();
    await ctx.admin(ins(ID.orgB, ID.proj1));
    const a = await ctx.as(ID.adminA, (q) => q("select org_id from agent_training"));
    expect(a.rows.map((r) => r.org_id)).toEqual([ID.orgA]);
    const b = await ctx.as(ID.adminB, (q) => q("select org_id from agent_training"));
    expect(b.rows.map((r) => r.org_id)).toEqual([ID.orgB]);
  });
  it("employees cannot read or write it, and a project not assigned to the org is refused", async () => {
    await ctx.admin(ins(ID.orgA, ID.proj1));
    const e = await ctx.as(ID.empA1, (q) => q("select * from agent_training"));
    expect(e.rows).toHaveLength(0);
    await expect(ctx.as(ID.empA1, (q) => q(ins(ID.orgA, ID.proj2)))).rejects.toThrow();
    await expect(ctx.as(ID.adminB, (q) => q(ins(ID.orgB, ID.proj2)))).rejects.toThrow(); // proj2 is org A only
  });
  it("rejects oversized text and impossible hours", async () => {
    await expect(ctx.admin(`insert into agent_training (org_id, project_id, dos) values ('${ID.orgA}','${ID.proj1}', repeat('x', 901))`)).rejects.toThrow();
    await expect(ctx.admin(`insert into agent_training (org_id, project_id, hours_start, hours_end) values ('${ID.orgA}','${ID.proj1}', 19, 10)`)).rejects.toThrow();
  });
});
