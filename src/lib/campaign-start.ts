import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { audit, type Session } from "@/lib/auth";
import { runDialerTick } from "@/lib/dialer";
import { evaluateCampaignStart } from "@/lib/campaign-safety";

export const INDUSTRY_BLOCK = "Calling for this industry is switched off until its workflow has been validated. Browser test calls still work.";
/** Non-property calling is off unless the platform owner switches it on (ALLOW_INDUSTRY_CALLING=1). */
export const industryCallingAllowed = () => process.env.ALLOW_INDUSTRY_CALLING === "1";

export type StartResult = { ok: true; queued: number } | { ok: false; blockers: string[] };

/** Every pre-start safety check. Nothing here places a call; it queues eligible leads and marks the campaign running. */
export async function startCampaignCore(s: Session, supabase: SupabaseClient, id: string): Promise<StartResult> {
  const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).maybeSingle();
  if (!c || !["draft", "paused"].includes(c.status)) return { ok: false, blockers: ["This campaign cannot be started from its current state."] };

  const { data: project } = await supabase.from("projects").select("category").eq("id", c.project_id).maybeSingle();
  if (!project) return { ok: false, blockers: ["Project not found."] };
  if (project.category?.startsWith("industry:") && !industryCallingAllowed()) return { ok: false, blockers: [INDUSTRY_BLOCK] };

  const [{ data: gate }, { data: kb }, { data: leads }, { data: opt }] = await Promise.all([
    supabase.rpc("can_start_call", { p_org: s.orgId! }),
    supabase.from("project_kb_versions").select("id").eq("project_id", c.project_id).eq("status", "approved").maybeSingle(),
    supabase.from("leads").select("id, phone, status, consent_status").eq("project_id", c.project_id).limit(50_000),
    supabase.from("opt_outs").select("phone").limit(50_000),
  ]);
  const decision = evaluateCampaignStart({
    gate: gate ?? { allowed: false, reason: "unknown" },
    hasApprovedKnowledgeBase: !!kb,
    window: { start: String(c.window_start).slice(0, 5), end: String(c.window_end).slice(0, 5) },
    now: new Date(),
    leads: (leads ?? []) as never,
    optedOutPhones: new Set((opt ?? []).map((o: { phone: string }) => o.phone)),
    concurrency: c.concurrency,
  });
  // Being outside the calling window is not a reason to refuse to queue: calls simply begin when it opens.
  const hard = decision.blockers.filter((b) => !b.startsWith("Outside the campaign's calling window"));
  if (hard.length > 0) {
    await audit(s, "campaign.start_blocked", "campaign", id, { blockers: hard });
    return { ok: false, blockers: hard };
  }
  if (decision.eligibleLeadIds.length > 0) {
    const rows = decision.eligibleLeadIds.map((lead_id) => ({ campaign_id: id, lead_id, org_id: s.orgId!, state: "queued" }));
    for (let i = 0; i < rows.length; i += 500) {
      await supabase.from("campaign_leads").upsert(rows.slice(i, i + 500), { onConflict: "campaign_id,lead_id", ignoreDuplicates: true });
    }
    await supabase.from("leads").update({ status: "queued" }).in("id", decision.eligibleLeadIds.slice(0, 1000)).eq("status", "new");
  }
  await supabase.from("campaigns").update({ status: "running" }).eq("id", id);
  // Dial the first batch now instead of waiting for the next scheduler tick.
  after(async () => { try { await runDialerTick(); } catch { /* the scheduler tick will pick it up */ } });
  await audit(s, "campaign.start", "campaign", id, { queued: decision.eligibleLeadIds.length, excluded: decision.excluded });
  return { ok: true, queued: decision.eligibleLeadIds.length };
}
