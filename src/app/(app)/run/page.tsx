import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Notice, PageHeader, Tile } from "@/components/ui";
import { RunFlow, type RunProject } from "@/components/run-flow";
import { consentRequired } from "@/lib/campaign-safety";
import { INDUSTRIES, industryOf } from "@/lib/product-industries";
import { industryCallingAllowed } from "@/lib/campaign-start";
import { minutesLeft, paiseToInr } from "@/lib/wallet";
import type { Agent } from "@/lib/training";

export default async function RunPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: projects }, { data: leads }, { data: training }, { data: w }, { data: tel }] = await Promise.all([
    supabase.from("projects").select("id, name, category").order("name"),
    supabase.from("leads").select("project_id, status, consent_status").limit(50_000),
    supabase.from("agent_training").select("project_id, agent, auto_callback, auto_reminder").eq("org_id", s.orgId!),
    supabase.from("org_wallet").select("balance_paise, price_per_min_paise, enforced").eq("org_id", s.orgId!).maybeSingle(),
    supabase.from("org_telephony").select("kyc_status").eq("org_id", s.orgId!).maybeSingle(),
  ]);
  const agentOf = new Map((training ?? []).map((t) => [t.project_id, t.agent as Agent]));
  const followupsOf = new Map((training ?? []).map((t) => [t.project_id, t]));
  const counts = new Map<string, { total: number; callable: number; noConsent: number }>();
  for (const l of leads ?? []) {
    const c = counts.get(l.project_id) ?? { total: 0, callable: 0, noConsent: 0 };
    c.total++;
    if ((l.consent_status === "granted" || (!consentRequired() && l.consent_status !== "denied")) && ["new", "queued", "no_answer", "callback_requested"].includes(l.status)) c.callable++;
    if (consentRequired() ? l.consent_status !== "granted" : l.consent_status === "denied") c.noConsent++;
    counts.set(l.project_id, c);
  }
  const list: RunProject[] = (projects ?? []).map((p) => ({
    id: p.id, name: p.name, industry: industryOf(p.category), agent: agentOf.get(p.id) ?? "riya", autoCallback: followupsOf.get(p.id)?.auto_callback === true, autoReminder: followupsOf.get(p.id)?.auto_reminder === true,
    leads: counts.get(p.id)?.total ?? 0, callable: counts.get(p.id)?.callable ?? 0, noConsent: counts.get(p.id)?.noConsent ?? 0,
  }));
  const bal = Number(w?.balance_paise ?? 0), price = Number(w?.price_per_min_paise ?? 0);
  const left = minutesLeft(bal, price);
  const telOk = tel?.kyc_status === "verified";
  return (
    <>
      <PageHeader title="Start calling" subtitle="Four steps: pick a project, add your leads, choose an agent, start. Your agent calls only people who agreed to be contacted." />
      <div className="tile-row mb-5">
        <Tile label="Talktime left" value={left === null ? "Not set up" : `${left.toLocaleString("en-IN")} min`} hint={<>Balance {paiseToInr(bal)}{price ? ` · ${paiseToInr(price)}/min` : ""}. <Link className="underline" href="/billing">Billing</Link></>} />
        <Tile label="Phone line" value={telOk ? "Ready" : "Being set up"} hint={telOk ? "Your calling number is verified." : "Calls start once your number is verified by our team."} />
        <Tile label="Industries enabled for calling" value={industryCallingAllowed() ? "All" : "Real estate"} hint={industryCallingAllowed() ? "Other industries are switched on." : "Others can be set up and tested in the browser now."} />
      </div>
      {left !== null && left <= 0 && <div className="mb-4"><Notice tone="red">Your talktime is used up. Add credits on the Billing page to continue.</Notice></div>}
      <RunFlow projects={list} industries={INDUSTRIES.map(([id, label]) => ({ id, label }))} />
    </>
  );
}
