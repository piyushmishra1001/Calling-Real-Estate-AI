import { beforeEach, describe, expect, it } from "vitest";
import { createDb, ID } from "./harness";

let ctx: Awaited<ReturnType<typeof createDb>>;
const CLIENT1 = "00000000-0000-0000-0000-0000000000d1"; // sees proj1 only
const CLIENT2 = "00000000-0000-0000-0000-0000000000d2"; // sees proj2 only

async function invite(id: string, email: string, projectIds: string[]) {
  await ctx.admin("insert into invitations (org_id, email, role, token_hash, project_ids) values ($1, $2, 'client_viewer', 'h', $3::uuid[])", [ID.orgA, email, projectIds]);
  await ctx.admin("insert into auth.users (id, email) values ($1, $2)", [id, email]);
}

beforeEach(async () => {
  ctx = await createDb();
  await invite(CLIENT1, "c1@end.test", [ID.proj1]);
  await invite(CLIENT2, "c2@end.test", [ID.proj2]);
  await ctx.admin("insert into leads (id, org_id, project_id, name, phone) values ('30000000-0000-0000-0000-0000000000a9', $1, $2, 'Lead P2', '+919800000009')", [ID.orgA, ID.proj2]);
});

describe("client portal isolation", () => {
  it("creates a client with access only to the invited projects", async () => {
    const g = await ctx.admin("select project_id from client_project_access where user_id = $1", [CLIENT1]);
    expect(g.rows.map((r) => r.project_id)).toEqual([ID.proj1]);
  });

  it("a client sees only their project's leads, and never another organisation's leads on a shared project", async () => {
    const r = await ctx.as(CLIENT1, (q) => q("select name from client_leads order by name"));
    expect(r.rows.map((x) => x.name)).toEqual(["Lead A1", "Lead A2"]); // not Lead B1 (org B, same project), not Lead P2
    const r2 = await ctx.as(CLIENT2, (q) => q("select name from client_leads"));
    expect(r2.rows.map((x) => x.name)).toEqual(["Lead P2"]);
  });

  it("a client sees only their projects", async () => {
    const r = await ctx.as(CLIENT1, (q) => q("select name from client_projects"));
    expect(r.rows.map((x) => x.name)).toEqual(["Skyline Heights"]);
  });

  it("a client cannot read the working tables directly", async () => {
    for (const t of ["leads", "calls", "lead_activities", "site_visits", "callback_tasks", "campaigns", "profiles"]) {
      const r = await ctx.as(CLIENT1, (q) => q(`select count(*)::int as n from ${t}`));
      expect(r.rows[0].n, t).toBe(t === "profiles" ? 1 : 0); // a profile may read only itself
    }
  });

  it("a client cannot change anything", async () => {
    const upd = await ctx.as(CLIENT1, (q) => q("update leads set name = 'x' returning id"));
    expect(upd.rows).toHaveLength(0);
    await expect(ctx.as(CLIENT1, (q) => q("insert into leads (org_id, project_id, name, phone) values ($1, $2, 'n', '+919800000010')", [ID.orgA, ID.proj1]))).rejects.toThrow();
    await expect(ctx.as(CLIENT1, (q) => q("insert into client_project_access (user_id, project_id, org_id) values ($1, $2, $3)", [CLIENT1, ID.proj2, ID.orgA]))).rejects.toThrow();
  });

  it("the timeline hides notes and shows only status changes, calls and visits", async () => {
    await ctx.admin("insert into lead_activities (org_id, lead_id, kind, payload) values ($1, $2, 'note', '{\"text\":\"secret\"}')", [ID.orgA, ID.leadA1]);
    await ctx.admin("insert into lead_activities (org_id, lead_id, kind, from_status, to_status) values ($1, $2, 'status_change', 'new', 'interested')", [ID.orgA, ID.leadA1]);
    const r = await ctx.as(CLIENT1, (q) => q("select kind from client_timeline where lead_id = $1", [ID.leadA1]));
    expect(r.rows.map((x) => x.kind)).toEqual(["status_change"]);
  });

  it("client logins do not use a seat", async () => {
    await ctx.admin("update org_entitlements set seats = 3 where org_id = $1", [ID.orgA]);
    await invite("00000000-0000-0000-0000-0000000000d3", "c3@end.test", [ID.proj1]); // would throw if counted
    expect((await ctx.admin("select 1 from profiles where id = '00000000-0000-0000-0000-0000000000d3'")).rows).toHaveLength(1);
  });

  it("a partner admin cannot grant a project that is not assigned to their organisation", async () => {
    await ctx.admin("insert into projects (id, name) values ('20000000-0000-0000-0000-000000000003', 'Not assigned')");
    await expect(ctx.as(ID.adminA, (q) => q("insert into client_project_access (user_id, project_id, org_id) values ($1, '20000000-0000-0000-0000-000000000003', $2)", [CLIENT1, ID.orgA]))).rejects.toThrow();
  });
});

describe("brochure publishing and versions", () => {
  const publish = (user: string, project: string, facts = { location: "Mulund" }, hash = "h1") =>
    ctx.as(user, (q) => q("select publish_brochure_kb($1, $2::jsonb, 'brochure: x.pdf', $3, '{\"pricing\":\"p\"}'::jsonb, '{\"missing\":[\"Developer\"]}'::jsonb, '{}'::jsonb) as id", [project, JSON.stringify(facts), hash]));

  it("lets a partner admin publish for an assigned project, as the approver", async () => {
    await publish(ID.adminA, ID.proj2);
    const r = await ctx.admin("select status, reviewed_by, auto_published, held_back, content_hash, notes from project_kb_versions where project_id = $1", [ID.proj2]);
    expect(r.rows[0]).toMatchObject({ status: "approved", reviewed_by: ID.adminA, auto_published: true, held_back: { pricing: "p" }, content_hash: "h1", notes: { missing: ["Developer"] } });
  });

  it("makes a new version for a changed brochure and supersedes the old one", async () => {
    await publish(ID.adminA, ID.proj2);
    await publish(ID.adminA, ID.proj2, { location: "Thane" }, "h2");
    const r = await ctx.admin("select status from project_kb_versions where project_id = $1 order by version", [ID.proj2]);
    expect(r.rows.map((x) => x.status)).toEqual(["superseded", "approved"]);
  });

  it("creates nothing when the same brochure is uploaded again", async () => {
    const a = await publish(ID.adminA, ID.proj2);
    const b = await publish(ID.adminA, ID.proj2);
    expect(b.rows[0].id).toBe(a.rows[0].id);
    expect((await ctx.admin("select count(*)::int as n from project_kb_versions where project_id = $1", [ID.proj2])).rows[0].n).toBe(1);
  });

  it("restores an earlier version as a new live version", async () => {
    const first = await publish(ID.adminA, ID.proj2, { location: "Mulund" }, "h1");
    await publish(ID.adminA, ID.proj2, { location: "Thane" }, "h2");
    await ctx.as(ID.adminA, (q) => q("select restore_kb_version($1)", [first.rows[0].id]));
    const live = await ctx.admin("select facts, version from project_kb_versions where project_id = $1 and status = 'approved'", [ID.proj2]);
    expect(live.rows).toHaveLength(1);
    expect(live.rows[0]).toMatchObject({ facts: { location: "Mulund" }, version: 3 });
  });

  it("refuses another partner's project, employees and clients", async () => {
    await expect(publish(ID.adminB, ID.proj2)).rejects.toThrow(/not allowed/);
    await expect(publish(ID.empA1, ID.proj2)).rejects.toThrow(/not allowed/);
    await expect(publish(CLIENT1, ID.proj1)).rejects.toThrow(/not allowed/);
    const v = await publish(ID.adminA, ID.proj2);
    await expect(ctx.as(ID.adminB, (q) => q("select restore_kb_version($1)", [v.rows[0].id]))).rejects.toThrow(/not allowed/);
  });

  it("refuses an empty set of facts", async () => {
    await expect(publish(ID.adminA, ID.proj2, {} as never)).rejects.toThrow(/no verified facts/);
  });
});
