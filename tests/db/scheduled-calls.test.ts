import { beforeEach, describe, expect, it } from "vitest";
import { createDb, ID } from "./harness";

let ctx: Awaited<ReturnType<typeof createDb>>;
let camp: string;
let call: string;
const one = async (sql: string, p: unknown[] = []) => (await ctx.admin(sql, p)).rows[0];
const newCall = async (extra: { campaign?: string | null; provider?: string; sched?: string } = {}) =>
  (await one("insert into calls (org_id, lead_id, project_id, campaign_id, provider, status, scheduled_call_id, ended_at) values ($1,$2,$3,$4,$5,'completed',$6,now()) returning id",
    [ID.orgA, ID.leadA1, ID.proj1, extra.campaign === undefined ? camp : extra.campaign, extra.provider ?? "plivo", extra.sched ?? null])).id as string;
const plan = async (kind: string, at: string | null, task: string | null = null, visit: string | null = null, c = call) =>
  (await one("select schedule_followup($1,$2,$3::timestamptz,'n',$4,$5) as r", [c, kind, at, task, visit])).r as string;
const rows = async () => (await ctx.admin("select * from scheduled_calls order by created_at, id")).rows;
const noon = "((date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day 12 hours') at time zone 'Asia/Kolkata')"; // tomorrow, 12 PM India
const at = async (expr: string) => (await one(`select (${expr})::text as t`)).t as string;
const claimAt = async (expr: string) => (await ctx.admin(`select * from claim_scheduled_calls(8, ${expr})`)).rows;
const task = async () => (await one("insert into callback_tasks (org_id, lead_id, notes) values ($1,$2,'x') returning id", [ID.orgA, ID.leadA1])).id as string;

beforeEach(async () => {
  ctx = await createDb();
  camp = (await one("insert into campaigns (org_id, project_id, name, status, auto_callback, auto_reminder) values ($1,$2,'C','running',true,true) returning id", [ID.orgA, ID.proj1])).id;
  call = await newCall();
});

describe("when follow-up calls are placed", () => {
  const rem = async (appt: string, now: string) => (await one("select to_char(reminder_time($1::timestamptz,$2::timestamptz) at time zone 'Asia/Kolkata','DD HH24:MI') as t", [appt, now])).t;
  it("reminds 2 hours before, closer for short notice, and never before 9 AM", async () => {
    expect(await rem("2026-12-29 15:00+05:30", "2026-12-28 11:00+05:30")).toBe("29 13:00");
    expect(await rem("2026-12-28 13:00+05:30", "2026-12-28 11:30+05:30")).toBe("28 12:30"); // booked 90 minutes ahead
    expect(await rem("2026-12-29 10:00+05:30", "2026-12-28 11:00+05:30")).toBe("29 09:00");
    expect(await rem("2026-12-29 09:00+05:30", "2026-12-28 11:00+05:30")).toBe("28 18:00"); // the evening before
    expect(await rem("2026-12-28 12:00+05:30", "2026-12-28 11:30+05:30")).toBeNull(); // too close
  });
  it("moves a callback asked for at night to the next opening", async () => {
    const cb = async (t: string) => (await one("select to_char(callback_time($1::timestamptz) at time zone 'Asia/Kolkata','DD HH24:MI') as t", [t])).t;
    expect(await cb("2026-12-28 17:30+05:30")).toBe("28 17:30");
    expect(await cb("2026-12-28 07:00+05:30")).toBe("28 09:00");
    expect(await cb("2026-12-28 23:00+05:30")).toBe("29 10:00");
  });
});

describe("queueing", () => {
  it("queues only when the round has it switched on", async () => {
    expect(await plan("callback", await at(noon))).toBe("scheduled");
    await ctx.admin("update campaigns set auto_reminder = false where id=$1", [camp]);
    expect(await plan("reminder", await at(noon))).toBe("switched_off");
    expect((await rows()).map((r) => r.kind)).toEqual(["callback"]);
  });
  it("uses the project setting for a call outside a round, and is off by default", async () => {
    const c = await newCall({ campaign: null });
    expect(await plan("callback", await at(noon), null, null, c)).toBe("switched_off");
    await ctx.admin("insert into agent_training (org_id, project_id, auto_callback) values ($1,$2,true)", [ID.orgA, ID.proj1]);
    expect(await plan("callback", await at(noon), null, null, c)).toBe("scheduled");
  });
  it("never queues from a browser practice call, a stopped round, a missing time or a past time", async () => {
    expect(await plan("callback", await at(noon), null, null, await newCall({ provider: "browser_test" }))).toBe("practice");
    expect(await plan("callback", null)).toBe("no_time");
    expect(await plan("callback", await at("now() - interval '1 day'"))).toBe("bad_time");
    await ctx.admin("update campaigns set status='stopped' where id=$1", [camp]);
    expect(await plan("callback", await at(noon))).toBe("round_stopped");
  });
  it("a new time replaces the old call and its old task", async () => {
    const t1 = await task(), t2 = await task();
    await plan("reminder", await at(noon), t1);
    await plan("reminder", await at(`${noon} + interval '2 hours'`), t2);
    expect((await rows()).map((r) => r.state).sort()).toEqual(["cancelled", "pending"]);
    expect((await one("select status from callback_tasks where id=$1", [t1])).status).toBe("cancelled");
    expect((await one("select status from callback_tasks where id=$1", [t2])).status).toBe("open");
  });
});

describe("dialling", () => {
  it("hands out a due call once, and only between 9 AM and 9 PM", async () => {
    await plan("callback", await at(noon));
    expect(await claimAt(`${noon} - interval '1 minute'`)).toHaveLength(0);
    expect(await claimAt(noon)).toHaveLength(1);
    expect(await claimAt(noon)).toHaveLength(0);
    await ctx.admin(`update scheduled_calls set state='pending', due_at=${noon} + interval '9 hours 30 minutes'`);
    expect(await claimAt(`${noon} + interval '9 hours 40 minutes'`)).toHaveLength(0); // 9:40 PM
  });
  it("waits while the round is paused and drops it when the round is stopped", async () => {
    await plan("callback", await at(noon));
    await ctx.admin("update campaigns set status='paused' where id=$1", [camp]);
    expect(await claimAt(noon)).toHaveLength(0);
    expect((await rows())[0].state).toBe("pending");
    await ctx.admin("update campaigns set status='stopped' where id=$1", [camp]);
    expect(await claimAt(noon)).toHaveLength(0);
    expect((await rows())[0].state).toBe("cancelled");
  });
  it("still works after the round has completed", async () => {
    await plan("callback", await at(noon));
    await ctx.admin("update campaigns set status='completed' where id=$1", [camp]);
    expect(await claimAt(noon)).toHaveLength(1);
  });
  it("does not call someone who opted out, or whose follow-up the team already handled", async () => {
    const t = await task();
    await plan("callback", await at(noon), t);
    await ctx.admin("update callback_tasks set status='done' where id=$1", [t]);
    expect(await claimAt(noon)).toHaveLength(0);
    await plan("callback", await at(noon));
    await ctx.admin("insert into opt_outs (org_id, phone) values ($1,'+919800000001')", [ID.orgA]);
    expect(await claimAt(noon)).toHaveLength(0);
  });
  it("still reminds about a meeting the team ticked off, but never after it began", async () => {
    const t = await task();
    await plan("reminder", await at(`${noon} + interval '2 hours'`), t);
    await ctx.admin("update callback_tasks set status='done' where id=$1", [t]);
    expect(await claimAt(`${noon} + interval '1 minute'`)).toHaveLength(1);
    await ctx.admin("update scheduled_calls set state='pending'");
    expect(await claimAt(`${noon} + interval '1 hour 55 minutes'`)).toHaveLength(0);
    expect((await rows())[0].state).toBe("missed");
  });
});

describe("after the call", () => {
  const dial = async () => { const [s] = await claimAt(noon); return { s, c: await newCall({ sched: s.id }) }; };
  const finish = async (c: string, r: string) => (await one("select finish_scheduled_call($1,$2) as s", [c, r])).s as string;
  it("an answered call back closes the task", async () => {
    const t = await task(); await plan("callback", await at(noon), t);
    const { c } = await dial();
    expect(await finish(c, "answered")).toBe("done");
    expect((await one("select status from callback_tasks where id=$1", [t])).status).toBe("done");
  });
  it("not reached is tried once more, then given up; a declined call is not repeated", async () => {
    await plan("callback", await at(noon));
    const { c } = await dial();
    expect(await finish(c, "no_answer")).toBe("pending");
    await ctx.admin(`update scheduled_calls set due_at=${noon}`);
    expect(await finish((await dial()).c, "busy")).toBe("missed");
    await plan("callback", await at(noon));
    expect(await finish((await dial()).c, "rejected")).toBe("missed");
  });
  it("voicemail corrects the carrier's 'answered', whichever report comes first", async () => {
    const t = await task(); await plan("callback", await at(noon), t);
    const { c } = await dial();
    await finish(c, "answered");
    expect(await finish(c, "voicemail")).toBe("pending");
    expect((await one("select status from callback_tasks where id=$1", [t])).status).toBe("open");
    expect(await finish(c, "answered")).toBe("pending"); // late carrier report changes nothing
  });
  it("releasing without dialling keeps the attempt", async () => {
    await plan("callback", await at(noon));
    const [s] = await claimAt(noon);
    await ctx.admin("select release_scheduled_call($1,'insufficient_balance')", [s.id]);
    expect((await rows())[0]).toMatchObject({ state: "pending", attempts: 0, last_result: "insufficient_balance" });
  });
  it("a new time agreed during the reminder call replaces the finished one", async () => {
    const t1 = await task(), t2 = await task();
    await plan("reminder", await at(`${noon} + interval '2 hours'`), t1);
    const { c } = await dial();
    expect(await plan("reminder", await at(`${noon} + interval '1 day'`), t2, null, c)).toBe("scheduled");
    expect(await finish(c, "answered")).toBe("done");
    expect((await rows()).map((r) => r.state).sort()).toEqual(["done", "pending"]);
    expect((await one("select status from callback_tasks where id=$1", [t1])).status).toBe("cancelled");
  });
});

describe("visits", () => {
  it("the reminder follows the time the team confirms, and stops when the visit is cancelled", async () => {
    const v = (await one(`insert into site_visits (org_id, lead_id, project_id, status, preferred_at) values ($1,$2,$3,'requested',${noon}) returning id`, [ID.orgA, ID.leadA1, ID.proj1])).id;
    await plan("reminder", await at(noon), null, v);
    await ctx.admin(`update site_visits set status='confirmed', confirmation_source='human', scheduled_at=${noon} + interval '3 hours' where id=$1`, [v]);
    const pending = (await rows()).filter((r) => r.state === "pending");
    expect(pending).toHaveLength(1);
    expect(+new Date(pending[0].appointment_at)).toBe(+new Date((await one(`select ${noon} + interval '3 hours' as t`)).t));
    await ctx.admin("update site_visits set status='cancelled' where id=$1", [v]);
    expect(await claimAt(`${noon} + interval '1 hour'`)).toHaveLength(0);
    expect((await rows()).some((r) => r.state === "pending")).toBe(false);
  });
});

describe("access", () => {
  it("only the organisation sees its follow-up calls, and nobody can write them directly", async () => {
    await plan("callback", await at(noon));
    const seen = (u: string) => ctx.as(u, async (q) => (await q("select id from scheduled_calls")).rows.length);
    expect(await seen(ID.adminA)).toBe(1);
    expect(await seen(ID.empA1)).toBe(1); // the lead's owner
    expect(await seen(ID.empA2)).toBe(0);
    expect(await seen(ID.adminB)).toBe(0);
    await expect(ctx.as(ID.adminA, (q) => q("update scheduled_calls set due_at = now()"))).rejects.toThrow();
    await expect(ctx.as(ID.adminA, (q) => q("select schedule_followup($1,'callback',now())", [call]))).rejects.toThrow();
  });
});
