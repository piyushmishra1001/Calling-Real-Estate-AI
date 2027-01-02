import { beforeEach, describe, expect, it, vi } from "vitest";
import { closerForWorker, parseCloser, sameWording, savedPlans, wordingChanges, wordingOf } from "@/lib/training";
import { exactAmountPaise, paymentLinksFor, RazorpayLinks, whatsAppFor, WhatsAppCloud } from "@/lib/payments/links";
import { deliverPaymentLink, recordPaymentLinkRequest } from "@/lib/voice/closing";
import { prepareCallSession } from "@/lib/voice/session-builder";
import { signForTest, workerEvent } from "@/lib/voice/worker-events";
import { fakeDb } from "../fixtures/fake-db";

const state = vi.hoisted(() => ({ db: null as unknown, user: { userId: "u", orgId: "org", role: "partner_admin" }, later: [] as (() => Promise<void>)[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.db }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.db }));
vi.mock("@/lib/auth", () => ({ requireRole: async () => state.user, audit: async () => {} }));
vi.mock("@/lib/webhooks", () => ({ emitWebhook: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/server", async (orig) => ({ ...(await orig<object>()), after: (f: () => Promise<void>) => { state.later.push(f); } }));

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const PLANS = [{ name: "Starter", price: "five rupees per minute", description: "Pay as you go" }, { name: "Setup", price: "Rs 4,999", description: "One-time setup" }];
const U = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;
const call = { id: U(1), org_id: U(2), project_id: U(4), lead_id: U(3), provider: "plivo", ended_at: null, outcome: {} };
const lead = { id: U(3), org_id: U(2), phone: "+910000000000", status: "connected", assigned_to: null, name: "Test Person", project_id: U(4), projects: { name: "Orbit", category: "industry:finance", developer: "Acme" } };
const training = (over = {}) => ({ org_id: U(2), project_id: U(4), agent: "riya", language: "en-IN", tone_notes: "calm", agent_role: "closer", closer_plans: PLANS, updated_at: "t0", ...over });
const db = (over: Record<string, Record<string, unknown>[]> = {}, opts = {}) => fakeDb({
  calls: [{ ...call }], leads: [{ ...lead }], agent_training: [training()], closing_requests: [], callback_tasks: [], opt_outs: [],
  project_kb_versions: [{ project_id: U(4), status: "approved", facts: { product_information: "Calls leads" }, faqs: [] }], ...over }, opts);

describe("role and plans on the training form", () => {
  it("defaults to validator and reads up to three complete plans", () => {
    expect(parseCloser(form({}))).toEqual({ ok: true, value: { agent_role: "validator", closer_plans: [] } });
    const r = parseCloser(form({ agent_role: "closer", plan_name_0: " Starter ", plan_price_0: "five  rupees", plan_description_0: "x", plan_name_2: "Two", plan_price_2: "p", plan_description_2: "d", plan_name_3: "ignored" }));
    expect(r).toEqual({ ok: true, value: { agent_role: "closer", closer_plans: [{ name: "Starter", price: "five rupees", description: "x" }, { name: "Two", price: "p", description: "d" }] } });
  });
  it("refuses unknown roles, half-filled plans and repeated names", () => {
    expect(parseCloser(form({ agent_role: "boss" })).ok).toBe(false);
    expect(parseCloser(form({ plan_name_0: "A" })).ok).toBe(false);
    expect(parseCloser(form({ plan_name_0: "A", plan_price_0: "p", plan_description_0: "d", plan_name_1: "a", plan_price_1: "p", plan_description_1: "d" })).ok).toBe(false);
  });
  it("sends nothing extra to the worker unless it is a closer with a plan", () => {
    for (const row of [null, {}, { agent_role: "validator", closer_plans: PLANS }, { agent_role: "closer", closer_plans: [] }, { agent_role: "closer", closer_plans: [{ name: "x" }] }, { agent_role: "closer", closer_plans: "bad" }]) expect(closerForWorker(row)).toEqual({});
    expect(closerForWorker({ agent_role: "closer", closer_plans: PLANS })).toEqual({ agent_role: "closer", plans: PLANS });
    expect(savedPlans([...PLANS, ...PLANS, { name: "3", price: "3", description: "3" }, { name: "4", price: "4", description: "4" }])).toHaveLength(3);
  });
});

describe("call session (practice calls and the real dialer both use this)", () => {
  const build = async (d: ReturnType<typeof db>) => { const p = await prepareCallSession(d, d, U(3), "project"); if (!p.ok) throw new Error(p.error); const { open_windows, ...rest } = p.session(U(1)); expect(open_windows).toBeTypeOf("object"); return rest as Record<string, unknown>; }; // open times depend on the clock
  it("carries the closer, and is unchanged for a validator or before the migration", async () => {
    expect(await build(db())).toMatchObject({ agent_role: "closer", plans: PLANS, training: { tone_notes: "calm" } });
    const validator = await build(db({ agent_training: [training({ agent_role: "validator" })] }));
    const before = await build(db({}, { missing: ["agent_role", "closer_plans"] }));
    expect(before).toEqual(validator);
    expect(Object.keys(before)).not.toContain("agent_role"); expect(Object.keys(before)).not.toContain("plans");
    expect(before.training).toEqual({ tone_notes: "calm" }); // the saved training still reaches the call
  });
});

describe("payment link request", () => {
  const post = async (body: object) => {
    const { POST } = await import("@/app/api/voice/events/route");
    const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000));
    return POST(new Request("https://app.test/api/voice/events", { method: "POST", body: raw, headers: { "x-timestamp": ts, "x-signature": signForTest("s", ts, raw) } }));
  };
  const ev = { call_id: U(1), org_id: U(2), lead_id: U(3), project_id: U(4), type: "payment_link_requested", plan: "starter" };
  beforeEach(() => { vi.stubEnv("VOICE_WORKER_SECRET", "s"); for (const k of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_ORG_IDS"]) vi.stubEnv(k, ""); state.later = []; });

  it("drops any amount the call sends", () => {
    expect(workerEvent.parse({ ...ev, amount: 1, price: "one rupee" })).toEqual(ev);
    expect(workerEvent.safeParse({ ...ev, plan: "" }).success).toBe(false);
  });
  it("records one closing request with the saved price and one task, however often it is repeated, and nothing else when nothing is configured", async () => {
    const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network expected"));
    const d = db(); state.db = d;
    expect((await post({ ...ev, amount: 1 })).status).toBe(200);
    expect((await post(ev)).status).toBe(200);
    expect(d.tables.closing_requests).toMatchObject([{ call_id: U(1), plan_name: "Starter", plan_price: "five rupees per minute" }]);
    expect(d.tables.callback_tasks.map((t) => t.notes)).toEqual([`Send payment link: Starter (call ${U(1)})`]);
    expect(state.later).toHaveLength(1);
    await state.later[0]();
    expect(http).not.toHaveBeenCalled(); http.mockRestore();
    expect((await post({ ...ev, plan: "Setup" })).status).toBe(409); // one per call
    expect(d.tables.callback_tasks).toHaveLength(1);
  });
  it("refuses an unknown plan, a validator project, a do-not-contact lead and a bad signature, and ignores practice calls", async () => {
    for (const [d, plan, status] of [[db(), "Gold", 422], [db({ agent_training: [training({ agent_role: "validator" })] }), "Starter", 422], [db({ leads: [{ ...lead, status: "do_not_contact" }] }), "Starter", 409], [db({}, { missing: ["agent_role"] }), "Starter", 500], [db({ calls: [{ ...call, provider: "browser_test" }] }), "Starter", 200]] as const) {
      state.db = d;
      expect((await post({ ...ev, plan })).status).toBe(status);
      expect(d.tables.closing_requests).toHaveLength(0); expect(d.tables.callback_tasks).toHaveLength(0);
    }
    vi.stubEnv("VOICE_WORKER_SECRET", "other"); state.db = db();
    expect((await post(ev)).status).toBe(401);
  });
  it("opens the task on the retry if it could not be saved the first time", async () => {
    const failInsert = new Set(["callback_tasks"]), d = db({}, { failInsert });
    expect(await recordPaymentLinkRequest(d, call, lead, "Starter")).toMatchObject({ ok: false, status: 500 });
    failInsert.clear();
    expect(await recordPaymentLinkRequest(d, call, lead, "Starter")).toMatchObject({ ok: true });
    expect(d.tables.closing_requests).toHaveLength(1); expect(d.tables.callback_tasks).toHaveLength(1);
  });
});

describe("payment provider, off by default", () => {
  const ok = (body: object) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  it("needs both keys and a listed organisation", () => {
    const keys = { RAZORPAY_KEY_ID: "k", RAZORPAY_KEY_SECRET: "s" };
    for (const env of [{}, { RAZORPAY_KEY_ID: "k", RAZORPAY_ORG_IDS: "org" }, keys, { ...keys, RAZORPAY_ORG_IDS: "other" }]) expect(paymentLinksFor("org", env)).toBeNull();
    expect(paymentLinksFor("org", { ...keys, RAZORPAY_ORG_IDS: "other, org" })?.name).toBe("razorpay");
    expect(whatsAppFor({})).toBeNull(); expect(whatsAppFor({ WHATSAPP_PHONE_NUMBER_ID: "1", WHATSAPP_ACCESS_TOKEN: "t" })).toBeNull();
  });
  it("only turns an unmistakable single rupee amount into money", () => {
    expect(["Rs 4,999", "₹4999 only", "4,999 rupees", "Rs. 4,999/-", "INR 1,00,000"].map(exactAmountPaise)).toEqual([499900, 499900, 499900, 499900, 10000000]);
    expect(exactAmountPaise("Rs 99.50")).toBe(9950);
    for (const p of ["Rs 5 per minute", "from Rs 999", "five rupees", "Rs 999 to Rs 1999", "4999", "Rs 4,999 per month", "Rs 0", ""]) expect(exactAmountPaise(p)).toBeNull();
  });
  it("asks Razorpay for the saved amount and switches off its own messages", async () => {
    const http = ok({ id: "plink_1", short_url: "https://rzp.test/x" });
    expect(await new RazorpayLinks("k", "s", http).createLink({ amountPaise: 499900, description: "Setup", reference: "r" })).toEqual({ ok: true, id: "plink_1", url: "https://rzp.test/x" });
    const [url, init] = http.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.razorpay.com/v1/payment_links");
    expect(JSON.parse(String(init.body))).toEqual({ amount: 499900, currency: "INR", description: "Setup", reference_id: "r", notify: { sms: false, email: false }, reminder_enable: false });
    expect(await new RazorpayLinks("k", "s", (async () => new Response("", { status: 401 })) as typeof fetch).createLink({ amountPaise: 1, description: "", reference: "" })).toMatchObject({ ok: false });
  });
  it("creates and messages a link only with mocks configured, never to someone who opted out", async () => {
    const links = new RazorpayLinks("k", "s", ok({ id: "plink_1", short_url: "https://rzp.test/x" }));
    const http = ok({ messages: [{ id: "wamid.1" }] });
    const whatsapp = { provider: new WhatsAppCloud("1", "t", "v1", "en", http), template: "pay" };
    const run = async (over: object, plan = PLANS[1], deps: Parameters<typeof deliverPaymentLink>[4] = { links, whatsapp }) => { const d = db(over as never); await recordPaymentLinkRequest(d, call, lead, plan.name); return [await deliverPaymentLink(d, call, lead, plan, deps), d] as const; };
    const [sent, d] = await run({});
    expect(sent).toBe("link_sent");
    expect(d.tables.closing_requests[0]).toMatchObject({ status: "link_sent", link_url: "https://rzp.test/x" });
    expect(d.tables.callback_tasks[0].notes).toContain("https://rzp.test/x");
    expect(http).toHaveBeenCalledTimes(1);
    expect((await run({ opt_outs: [{ org_id: U(2), phone: lead.phone }] }))[0]).toBe("link_created");
    expect(http).toHaveBeenCalledTimes(1);
    expect((await run({}, PLANS[0]))[0]).toBe("task_only"); // a per-minute price is never turned into an amount
    expect((await run({}, PLANS[1], { links, whatsapp: null }))[0]).toBe("link_created");
  });
});

describe("saving, applying and undoing on the training page", () => {
  const P = U(5), base = { hours_start: "10", hours_end: "19", cutoff_time: "17:30", project_id: U(4) };
  const plan = { plan_name_0: "A", plan_price_0: "p", plan_description_0: "d" };
  const load = () => import("@/app/(app)/projects/[id]/training/actions");
  beforeEach(() => { state.user = { userId: "u", orgId: U(2), role: "partner_admin" }; });

  it("saves role and plans, and still saves the rest when the columns are missing", async () => {
    const { saveTraining } = await load();
    let d = db(); state.db = d;
    expect(await saveTraining(undefined, form({ ...base, ...plan, agent_role: "closer", dos: "listen" }))).toMatchObject({ message: "Saved. Riya uses this on her next call." });
    expect(d.tables.agent_training[0]).toMatchObject({ agent_role: "closer", closer_plans: [{ name: "A", price: "p", description: "d" }], dos: "listen" });
    expect((await saveTraining(undefined, form({ ...base, agent_role: "closer" })))?.message).toContain("works as a validator");
    d = db({ agent_training: [] }, { missing: ["agent_role"] }); state.db = d;
    expect((await saveTraining(undefined, form({ ...base, ...plan, agent_role: "closer", dos: "listen" })))?.message).toContain("database update");
    expect(d.tables.agent_training[0]).toMatchObject({ dos: "listen" });
  });
  it("applies only the five style fields, undoes them, and refuses a stale suggestion", async () => {
    const { decideProposal } = await load();
    const proposal = { id: P, org_id: U(2), project_id: U(4), status: "proposed", old_wording: { tone_notes: "calm" }, new_wording: { tone_notes: "warm", dos: "listen first", pricing_reply: "free!", closer_plans: [], agent_role: "validator" } };
    const d = db({ training_proposals: [proposal] }); state.db = d;
    const row = d.tables.agent_training[0];
    expect((await decideProposal(undefined, form({ proposal_id: P })))?.message).toContain("Applied");
    expect(row).toMatchObject({ tone_notes: "warm", dos: "listen first", agent_role: "closer", closer_plans: PLANS });
    expect(row.pricing_reply).toBeUndefined(); expect(d.tables.training_proposals[0].status).toBe("applied");
    expect((await decideProposal(undefined, form({ proposal_id: P })))?.error).toContain("already handled");
    expect((await decideProposal(undefined, form({ proposal_id: P, undo: "1" })))?.message).toContain("Undone");
    expect(row).toMatchObject({ tone_notes: "calm", dos: "" }); expect(d.tables.training_proposals[0].status).toBe("undone");
    d.tables.training_proposals[0].status = "proposed"; row.tone_notes = "edited since";
    expect((await decideProposal(undefined, form({ proposal_id: P })))?.error).toContain("edited since");
    expect(row.tone_notes).toBe("edited since");
  });
  it("describes changes for the screen and ignores key order and unknown fields", () => {
    expect(sameWording({ tone_notes: "a", x: 1 }, { x: 2, tone_notes: " a " })).toBe(true);
    expect(wordingOf(null)).toEqual({ tone_notes: "", dos: "", donts: "", handover_line: "", examples: [] });
    expect(wordingChanges({ dos: "a" }, { dos: "b", examples: [{ customer: "c", riya: "r" }] })).toEqual([{ label: "Always do", from: "a", to: "b" }, { label: "Examples", from: "(empty)", to: '"c" → "r"' }]);
  });
});
