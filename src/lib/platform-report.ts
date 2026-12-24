import { createAdminClient } from "@/lib/supabase/admin";

/** One month (IST) of platform numbers, per client. Home and Usage both read this, so they can never disagree. */
export type ClientRow = {
  orgId: string; name: string; status: string;
  ratePaise: number; balancePaise: number;
  placed: number; answered: number; billableCalls: number; practice: number;
  billedSeconds: number; chargedPaise: number;
  aiCost: number; carrierCost: number; lastCallAt: string | null;
};
export type PlatformMonth = {
  rows: ClientRow[];
  totals: Omit<ClientRow, "orgId" | "name" | "status" | "ratePaise" | "lastCallAt">;
  clients: number; clientsPaused: number; leads: number; projects: number;
  visits: { requested: number; booked: number; done: number };
  carrierRecorded: boolean;
};

const GRACE = 15;

export async function loadPlatformMonth(start: Date, end: Date): Promise<PlatformMonth | null> {
  const db = createAdminClient();
  const s = start.toISOString(), e = end.toISOString();
  const [orgs, wallets, calls, ledger, leads, projects, visits] = await Promise.all([
    db.from("organizations").select("id, name, status").order("name"),
    db.from("org_wallet").select("org_id, balance_paise, price_per_min_paise"),
    db.from("calls").select("org_id, provider, connected, duration_seconds, started_at, outcome, stt_cost_inr, tts_cost_inr, llm_cost_inr, orchestration_cost_inr, telephony_cost_inr", { count: "exact" }).gte("started_at", s).lt("started_at", e).limit(20000),
    db.from("wallet_ledger").select("org_id, amount_paise, note", { count: "exact" }).eq("kind", "call_charge").gte("created_at", s).lt("created_at", e).limit(20000),
    db.from("leads").select("id", { count: "exact", head: true }),
    db.from("projects").select("id", { count: "exact", head: true }),
    db.from("site_visits").select("status"),
  ]);
  if (orgs.error || calls.error || ledger.error) return null;
  if ((calls.count ?? 0) > (calls.data?.length ?? 0) || (ledger.count ?? 0) > (ledger.data?.length ?? 0)) return null;

  const byOrg = new Map<string, ClientRow>();
  const wmap = new Map((wallets.data ?? []).map((w) => [w.org_id as string, w]));
  for (const o of orgs.data ?? []) {
    const w = wmap.get(o.id);
    byOrg.set(o.id, { orgId: o.id, name: o.name, status: o.status, ratePaise: Number(w?.price_per_min_paise ?? 0), balancePaise: Number(w?.balance_paise ?? 0), placed: 0, answered: 0, billableCalls: 0, practice: 0, billedSeconds: 0, chargedPaise: 0, aiCost: 0, carrierCost: 0, lastCallAt: null });
  }
  for (const c of calls.data ?? []) {
    const r = byOrg.get(c.org_id as string); if (!r) continue;
    r.aiCost += Number(c.stt_cost_inr ?? 0) + Number(c.tts_cost_inr ?? 0) + Number(c.llm_cost_inr ?? 0) + Number(c.orchestration_cost_inr ?? 0);
    r.carrierCost += Number(c.telephony_cost_inr ?? 0);
    if (c.provider === "browser_test") { r.practice++; continue; }
    r.placed++;
    if (c.connected) {
      r.answered++;
      const o = c.outcome as { duration_source?: string } | null;
      if (o?.duration_source === "carrier_cdr" && c.duration_seconds >= GRACE) r.billableCalls++;
    }
    if (!r.lastCallAt || c.started_at > r.lastCallAt) r.lastCallAt = c.started_at;
  }
  for (const l of ledger.data ?? []) {
    const r = byOrg.get(l.org_id as string); if (!r) continue;
    r.chargedPaise += -Number(l.amount_paise);
    r.billedSeconds += Number(/billed (\d+)s/.exec(l.note ?? "")?.[1] ?? /(\d+)s at/.exec(l.note ?? "")?.[1] ?? 0);
  }
  const rows = [...byOrg.values()].sort((a, b) => b.chargedPaise - a.chargedPaise || a.name.localeCompare(b.name));
  const totals = rows.reduce((t, r) => ({
    balancePaise: t.balancePaise + r.balancePaise, placed: t.placed + r.placed, answered: t.answered + r.answered,
    billableCalls: t.billableCalls + r.billableCalls, practice: t.practice + r.practice, billedSeconds: t.billedSeconds + r.billedSeconds,
    chargedPaise: t.chargedPaise + r.chargedPaise, aiCost: t.aiCost + r.aiCost, carrierCost: t.carrierCost + r.carrierCost,
  }), { balancePaise: 0, placed: 0, answered: 0, billableCalls: 0, practice: 0, billedSeconds: 0, chargedPaise: 0, aiCost: 0, carrierCost: 0 });
  const v = visits.data ?? [];
  return {
    rows, totals,
    clients: rows.filter((r) => r.status === "active").length,
    clientsPaused: rows.filter((r) => r.status !== "active").length,
    leads: leads.count ?? 0, projects: projects.count ?? 0,
    visits: { requested: v.length, booked: v.filter((x) => ["confirmed", "attended"].includes(x.status)).length, done: v.filter((x) => x.status === "attended").length },
    // Carrier cost is only trustworthy once at least one call has it; until then we say "not recorded", never ₹0.
    carrierRecorded: totals.carrierCost > 0,
  };
}

export function istMonth(m?: string) {
  const ok = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const now = new Date(Date.now() + 5.5 * 3_600_000);
  const [y, mo] = ok ? m!.split("-").map(Number) : [now.getUTCFullYear(), now.getUTCMonth() + 1];
  const k = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return {
    start: new Date(Date.UTC(y, mo - 1, 1) - 5.5 * 3_600_000), end: new Date(Date.UTC(y, mo, 1) - 5.5 * 3_600_000),
    key: k(new Date(Date.UTC(y, mo - 1, 1))), prev: k(new Date(Date.UTC(y, mo - 2, 1))), next: k(new Date(Date.UTC(y, mo, 1))),
    label: new Date(Date.UTC(y, mo - 1, 15)).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }),
  };
}
