import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Notice, PageHeader } from "@/components/ui";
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
    supabase.from("agent_training").select("project_id, agent").eq("org_id", s.orgId!),
    supabase.from("org_wallet").select("balance_paise, price_per_min_paise, enforced").eq("org_id", s.orgId!).maybeSingle(),
    supabase.from("org_telephony").select("kyc_status").eq("org_id", s.orgId!).maybeSingle(),
  ]);
  const agentOf = new Map((training ?? []).map((t) => [t.project_id, t.agent as Agent]));
  const counts = new Map<string, { total: number; callable: number; noConsent: number }>();
  for (const l of leads ?? []) {
    const c = counts.get(l.project_id) ?? { total: 0, callable: 0, noConsent: 0 };
    c.total++;
    if ((l.consent_status === "granted" || (!consentRequired() && l.consent_status !== "denied")) && ["new", "queued", "no_answer", "callback_requested"].includes(l.status)) c.callable++;
    if (consentRequired() ? l.consent_status !== "granted" : l.consent_status === "denied") c.noConsent++;
    counts.set(l.project_id, c);
  }
  const list: RunProject[] = (projects ?? []).map((p) => ({
    id: p.id, name: p.name, industry: industryOf(p.category), agent: agentOf.get(p.id) ?? "riya",
    leads: counts.get(p.id)?.total ?? 0, callable: counts.get(p.id)?.callable ?? 0, noConsent: counts.get(p.id)?.noConsent ?? 0,
  }));
  const bal = Number(w?.balance_paise ?? 0), price = Number(w?.price_per_min_paise ?? 0);
  const left = minutesLeft(bal, price);
  const telOk = tel?.kyc_status === "verified";
  return (
    <>
      <PageHeader title="Start calling" subtitle="Four steps: pick a project, add your leads, choose an agent, start. Your agent calls only people who agreed to be contacted." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-4"><div className="text-xs font-medium text-slate-500">Talktime left</div><div className="mt-1 text-2xl font-semibold">{left === null ? "Not set up" : `${left.toLocaleString("en-IN")} min`}</div><div className="text-xs text-slate-500">Balance {paiseToInr(bal)}{price ? ` · ${paiseToInr(price)}/min` : ""}. <Link className="underline" href="/billing">Billing</Link></div></div>
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-4"><div className="text-xs font-medium text-slate-500">Phone line</div><div className="mt-1 text-2xl font-semibold">{telOk ? "Ready" : "Being set up"}</div><div className="text-xs text-slate-500">{telOk ? "Your calling number is verified." : "Calls start once your number is verified by our team."}</div></div>
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-4"><div className="text-xs font-medium text-slate-500">Industries enabled for calling</div><div className="mt-1 text-2xl font-semibold">{industryCallingAllowed() ? "All" : "Real estate"}</div><div className="text-xs text-slate-500">{industryCallingAllowed() ? "Other industries are switched on." : "Others can be set up and tested in the browser now."}</div></div>
      </div>
      {left !== null && left <= 0 && <div className="mb-4"><Notice tone="red">Your talktime is used up. Add credits on the Billing page to continue.</Notice></div>}
      <RunFlow projects={list} industries={INDUSTRIES.map(([id, label]) => ({ id, label }))} />
    </>
  );
}
