import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { dt } from "@/lib/format";
import { restoreVersion } from "./actions";
import { ProductDocumentUploader } from "@/components/product-document-uploader";
import { BrochureUploader } from "@/components/brochure-uploader";

export const maxDuration = 60; // reading a long brochure can take a little while

export default async function BrochurePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("partner_admin", "super_admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name, category").eq("id", id).maybeSingle();
  if (!project) notFound();
  const { count } = await supabase.from("leads").select("id", { count: "exact", head: true }).eq("project_id", id);
  const { data: versions } = await supabase.from("project_kb_versions").select("id, version, status, source_document, extracted_at").eq("project_id", id).order("version", { ascending: false }).limit(20);
  return (
    <>
      <PageHeader title={project.name} subtitle="Train your agent using a PDF. No AI tokens are used to extract text." actions={<Link href={session.role==="super_admin"?`/admin/projects/${id}`:"/projects"} className="text-sm underline">Back to product</Link>} />
      <div className="max-w-2xl space-y-8">
        {project.category?.startsWith("industry:") ? <ProductDocumentUploader projectId={id}/> : <BrochureUploader projectId={id} leadCount={count ?? 0} adminMode={session.role==="super_admin"}/>}
        {(versions ?? []).length > 0 && (
          <Card title="Earlier versions">
            <ul className="divide-y divide-[var(--border-subtle)] text-sm">
              {versions!.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div><div className="font-medium">Version {v.version}{v.status === "approved" ? " (live)" : ""}</div><div className="text-xs text-[var(--text-body)]">{v.source_document ?? "Added by hand"} · {v.extracted_at ? dt(v.extracted_at) : ""}</div></div>
                  {v.status !== "approved" && v.status !== "draft" && (
                    <form action={restoreVersion}><input type="hidden" name="version_id" value={v.id} /><input type="hidden" name="project_id" value={id} /><button className="min-h-11 rounded-[10px] border border-[var(--border-default)] px-4 text-sm font-medium">Use this version</button></form>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
