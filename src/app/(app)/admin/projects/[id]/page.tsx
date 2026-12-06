import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { INDUSTRIES, industryOf, industryLabel, QUESTIONS } from "@/lib/product-industries";
import { ProductDocumentUploader } from "@/components/product-document-uploader";
import { BrochureUploader } from "@/components/brochure-uploader";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Empty, Notice, PageHeader, btn, btnDanger, btnGhost, input, label, words } from "@/components/ui";
import { dt } from "@/lib/format";
import { saveAndApproveKb, decideKb, setAssignment, submitKbForReview, updateProjectIndustry } from "../../actions";

const FIELDS: [string, string][] = [
  ["location", "Location"], ["configurations", "Configurations and sizes"], ["pricing", "Pricing"], ["paymentPlans", "Payment plans"],
  ["possession", "Possession"], ["amenities", "Amenities"], ["connectivity", "Connectivity"], ["siteVisitAddress", "Site-visit address"],
];
const TONE: Record<string, "green" | "amber" | "red" | "slate"> = { approved: "green", pending_review: "amber", draft: "slate", rejected: "red", superseded: "slate" };

export default async function AdminProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole("super_admin");
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
  if (!project) notFound();
  const [{ data: orgs }, { data: assigned }, { data: versions }] = await Promise.all([
    supabase.from("organizations").select("id, name, status").order("name"),
    supabase.from("project_assignments").select("org_id").eq("project_id", id),
    supabase.from("project_kb_versions").select("*").eq("project_id", id).order("version", { ascending: false }),
  ]);
  const industry = industryOf(project.category);
  const generic = industry !== "real_estate";
  const assignedIds = new Set((assigned ?? []).map((a) => a.org_id));
  const latest = (versions ?? []).find((v) => v.status === "approved") ?? (versions ?? [])[0];
  const fromProject: Record<string, string> = {
    location: project.location ?? "", configurations: (project.configurations ?? []).join(", "), paymentPlans: project.payment_plans ?? "",
    possession: project.possession ?? "", amenities: (project.amenities ?? []).join(", "), connectivity: project.connectivity ?? "", siteVisitAddress: project.site_visit_address ?? "",
  };
  const latestFacts = { ...fromProject, ...((latest?.facts ?? {}) as Record<string, string>) };

  return (
    <>
      <PageHeader title={project.name} subtitle={[industryLabel(industry), project.developer, project.location].filter(Boolean).join(" · ")} actions={<Link href="/admin/projects" className={btnGhost}>Back</Link>} />
      <div className="mb-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)] p-4"><details><summary className="cursor-pointer text-sm font-medium">Industry: {industryLabel(industry)} · Change</summary><div className="mt-4"><p className="mb-3 text-sm text-[var(--text-body)]">Select the correct industry before training. For an older property project, confirm its existing real-estate classification without deleting its leads or knowledge. Changing an active product to a different industry is still restricted.</p><ActionForm action={updateProjectIndustry} submit="Update industry"><input type="hidden" name="project_id" value={id}/><label htmlFor="edit-industry" className={label}>Industry</label><select id="edit-industry" name="industry" defaultValue={industry} className={input}>{INDUSTRIES.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select>{!String(project.category??"").startsWith("industry:") && <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" name="confirm_legacy_property" className="mt-1"/>I confirm this existing project is real estate and its approved knowledge describes this property.</label>}</ActionForm></div></details></div>
      <div key={industry} className="mb-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)] p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-semibold tracking-tight">Train from a PDF</h2><p className="mt-1 text-sm text-[var(--text-body)]">Add product knowledge without typing everything by hand.</p></div><Badge tone={latest?.status === "approved" ? "green" : "slate"}>{latest?.status === "approved" ? `Knowledge v${latest.version}` : "Not trained"}</Badge></div>
        {generic ? <ProductDocumentUploader projectId={id}/> : <BrochureUploader projectId={id} leadCount={0} adminMode/>}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Knowledge history">
            <div className="mb-3"><Notice tone="blue">Only published knowledge is used during calls. Earlier versions are retained.</Notice></div>
            {(versions ?? []).length === 0 ? <Empty>No versions yet.</Empty> : (
              <ul className="space-y-3">
                {versions!.map((v) => (
                  <li key={v.id} className="rounded border border-slate-200 p-3 text-sm">
                    <div className="flex items-center justify-between"><span className="font-medium">Version {v.version} <span className="text-xs font-normal text-slate-500">· {v.source_document}</span></span><Badge tone={TONE[v.status]}>{words(v.status)}</Badge></div>
                    <details className="mt-2"><summary className="cursor-pointer text-xs font-medium text-[var(--brand)]">View saved knowledge</summary><ul className="mt-2 space-y-2 text-sm text-slate-700">{Object.entries(v.facts as Record<string, string>).map(([k,val])=><li key={k} className="whitespace-pre-wrap break-words"><strong>{k}:</strong> {val}</li>)}</ul></details>
                    {Array.isArray(v.faqs) && v.faqs.length > 0 && <p className="mt-1 text-xs text-slate-500">{v.faqs.length} approved FAQ(s)</p>}
                    {v.reviewed_at && <p className="mt-1 text-xs text-slate-500">Reviewed {dt(v.reviewed_at)}</p>}
                    <div className="mt-2 flex gap-2">
                      {v.status === "draft" && <form action={submitKbForReview}><input type="hidden" name="id" value={v.id} /><button className={btnGhost}>Submit for review</button></form>}
                      {v.status === "pending_review" && (
                        <form action={decideKb} className="flex gap-2"><input type="hidden" name="id" value={v.id} />
                          <button name="decision" value="approve" className={btn}>Approve</button><button name="decision" value="reject" className={btnDanger}>Reject</button></form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card><details><summary className="cursor-pointer text-sm font-semibold">Edit knowledge manually (optional)</summary><div className="mt-4">
            <ActionForm action={saveAndApproveKb} submit="Save and approve">
              <input type="hidden" name="project_id" value={id} />
              {generic ? <div><label className={label}>Approved product information</label><ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-[var(--text-body)]">{QUESTIONS[industry].map(q=><li key={q}>{q}</li>)}</ul><textarea name="product_information" rows={8} maxLength={10000} defaultValue={latestFacts.product_information ?? ""} className={input} placeholder={QUESTIONS[industry].join("\n")}/></div> : FIELDS.map(([k, l]) => <div key={k}><label className={label}>{l}</label><input name={k} defaultValue={latestFacts[k] ?? ""} className={input} /></div>)}
              <div><label className={label}>Ideal customer / qualification criteria</label><textarea name="qualification_criteria" rows={4} maxLength={2000} className={input} defaultValue={latestFacts.qualification_criteria ?? ""} placeholder="Required customer need, suitable budget or eligibility, geography, buying timeline, and any disqualifiers. Only include relevant business criteria."/><p className="mt-1 text-xs text-[var(--text-body)]">Without criteria, the agent records interest but does not mark a lead as matched.</p></div>
              <div><label className={label}>FAQs, one per line: question | answer</label><textarea name="faqs" rows={4} className={input} defaultValue={(Array.isArray(latest?.faqs) ? latest.faqs : []).map((f: {q: string; a: string}) => `${f.q} | ${f.a}`).join("\n")} placeholder="What is included? | Approved answer." /></div>
              <div><label className={label}>Source document</label><input name="source" placeholder="e.g. Brochure v3, 12 Nov 2026" className={input} /></div>
            </ActionForm></div></details>
          </Card>
        </div>
        <Card title="Assigned partners">
          <p className="mb-2 text-xs text-slate-500">Each partner sees only their own leads, even on a shared project.</p>
          <ul className="space-y-2 text-sm">
            {(orgs ?? []).map((o) => (
              <li key={o.id} className="flex items-center justify-between"><span>{o.name}</span>
                <form action={setAssignment}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="org_id" value={o.id} />
                  <button name="assign" value={String(!assignedIds.has(o.id))} className={assignedIds.has(o.id) ? btnDanger : btnGhost}>{assignedIds.has(o.id) ? "Unassign" : "Assign"}</button></form></li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
