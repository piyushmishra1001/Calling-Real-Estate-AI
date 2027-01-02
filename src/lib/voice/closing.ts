import type { SupabaseClient } from "@supabase/supabase-js";
import { closerForWorker, type Plan } from "@/lib/training";
import { exactAmountPaise, paymentLinksFor, whatsAppFor, type PaymentLinkProvider } from "@/lib/payments/links";

type Call = { id: string; org_id: string; project_id: string };
type Lead = { id: string; phone: string; status: string; assigned_to: string | null };
export type Recorded = { ok: true; plan: Plan; first: boolean } | { ok: false; status: number; error: string };

/**
 * The customer agreed to a plan on a call. Checks the plan against the plans saved for this organisation and project (the worker sends only
 * a name; the price comes from here), records it once per call and opens a follow-up task. Safe to repeat: the worker retries.
 */
export async function recordPaymentLinkRequest(admin: SupabaseClient, call: Call, lead: Lead, planName: string): Promise<Recorded> {
  if (["do_not_contact", "wrong_number"].includes(lead.status)) return { ok: false, status: 409, error: "lead must not be contacted" };
  const { data: row, error: readError } = await admin.from("agent_training").select("agent_role, closer_plans").eq("org_id", call.org_id).eq("project_id", call.project_id).maybeSingle();
  if (readError) return { ok: false, status: 500, error: "plans could not be read" };
  const closer = closerForWorker(row);
  const plan = "plans" in closer ? closer.plans.find((p) => p.name.toLowerCase() === planName.trim().toLowerCase()) : undefined;
  if (!plan) return { ok: false, status: 422, error: "not an approved plan" };

  const { data: made, error: saveError } = await admin.from("closing_requests")
    .upsert({ org_id: call.org_id, project_id: call.project_id, lead_id: lead.id, call_id: call.id, plan_name: plan.name, plan_price: plan.price }, { onConflict: "call_id", ignoreDuplicates: true }).select("id");
  if (saveError) return { ok: false, status: 500, error: "closing request could not be saved" };
  const first = (made ?? []).length > 0;
  if (!first) {
    const { data: prior } = await admin.from("closing_requests").select("plan_name").eq("call_id", call.id).maybeSingle();
    if (prior?.plan_name !== plan.name) return { ok: false, status: 409, error: "another plan was already requested on this call" };
  }

  // Looked up even on a repeat, so a task that failed to save the first time is still opened.
  const tag = `(call ${call.id})`;
  const { data: task, error: lookupError } = await admin.from("callback_tasks").select("id").eq("org_id", call.org_id).eq("lead_id", lead.id).like("notes", `Send payment link:%${tag}%`).limit(1).maybeSingle();
  if (lookupError) return { ok: false, status: 500, error: "task lookup failed" };
  if (!task) {
    const { error } = await admin.from("callback_tasks").insert({ org_id: call.org_id, lead_id: lead.id, assigned_to: lead.assigned_to, due_at: new Date().toISOString(), notes: `Send payment link: ${plan.name} ${tag}` });
    if (error) return { ok: false, status: 500, error: "task could not be saved" };
  }
  return { ok: true, plan, first };
}

/** Optional extra after the task exists: make the link, and message it, only for what is configured. Any problem leaves the task for the team. */
export async function deliverPaymentLink(admin: SupabaseClient, call: Call, lead: Lead, plan: Plan,
  deps: { links: PaymentLinkProvider | null; whatsapp: ReturnType<typeof whatsAppFor> } = { links: paymentLinksFor(call.org_id), whatsapp: whatsAppFor() }): Promise<"task_only" | "link_created" | "link_sent"> {
  const amountPaise = exactAmountPaise(plan.price);
  if (!deps.links || amountPaise === null) return "task_only";
  const link = await deps.links.createLink({ amountPaise, description: plan.name, reference: call.id });
  if (!link.ok) { console.error("[payment link]", link.error); return "task_only"; }
  await admin.from("closing_requests").update({ status: "link_created", provider: deps.links.name, provider_link_id: link.id, link_url: link.url }).eq("call_id", call.id);
  await admin.from("callback_tasks").update({ notes: `Send payment link: ${plan.name} (call ${call.id}) ${link.url}` }).eq("org_id", call.org_id).eq("lead_id", lead.id).like("notes", `Send payment link:%(call ${call.id})%`);
  if (!deps.whatsapp) return "link_created";
  // They may have opted out later in the same call.
  const { data: opt, error } = await admin.from("opt_outs").select("phone").eq("org_id", call.org_id).eq("phone", lead.phone).maybeSingle();
  if (opt || error) return "link_created";
  const sent = await deps.whatsapp.provider.send({ to: lead.phone, templateId: deps.whatsapp.template, variables: { plan: plan.name, link: link.url } });
  if (sent.status !== "accepted") { console.error("[payment link]", sent.reason); return "link_created"; }
  await admin.from("closing_requests").update({ status: "link_sent" }).eq("call_id", call.id);
  return "link_sent";
}
