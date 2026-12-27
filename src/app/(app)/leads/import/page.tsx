import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ImportForm } from "@/components/import-form";
import { Notice, PageHeader } from "@/components/ui";

export default async function ImportPage() {
  await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: projects }, { data: employees }] = await Promise.all([
    supabase.from("projects").select("id, name, category").order("name"),
    supabase.from("profiles").select("id, full_name, email").eq("role", "partner_employee").eq("is_active", true),
  ]);
  return (
    <>
      <PageHeader title="Import leads" subtitle="Upload an Excel (.xlsx) or CSV file of existing enquiries for one project." />
      {(projects ?? []).length === 0 ? (
        <Notice>You need a project before you can add leads. <Link href="/projects" className="font-semibold underline">Click here to add a project</Link>.</Notice>
      ) : (
        <ImportForm projects={projects!} employees={(employees ?? []).map((e) => ({ id: e.id, name: e.full_name ?? e.email ?? e.id }))} />
      )}
    </>
  );
}
