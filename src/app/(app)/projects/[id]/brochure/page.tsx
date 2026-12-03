import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { BrochureUploader } from "@/components/brochure-uploader";

export const maxDuration = 60; // reading a long brochure can take a little while

export default async function BrochurePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("partner_admin", "super_admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", id).maybeSingle();
  if (!project) notFound();
  const { count } = await supabase.from("leads").select("id", { count: "exact", head: true }).eq("project_id", id);
  return (
    <>
      <PageHeader title={`Teach Riya about ${project.name}`} subtitle="Upload the brochure. That is all." actions={<Link href="/projects" className="text-sm underline">Back to projects</Link>} />
      <div className="max-w-2xl"><BrochureUploader projectId={id} leadCount={count ?? 0} /></div>
    </>
  );
}
