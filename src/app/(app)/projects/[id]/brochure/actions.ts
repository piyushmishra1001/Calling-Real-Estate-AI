"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/friendly-error";
import { CATEGORIES } from "@/lib/brochure/lexicon";

const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));
import { MAX_PDF_BYTES, contentHash, pdfPages } from "@/lib/brochure/extract";
import { parseBrochure } from "@/lib/brochure/parse";
import { assemble, diffFacts } from "@/lib/brochure/assemble";

const BUCKET = "brochures";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PrepareResult = { ok: true; path: string; token: string } | { ok: false; error: string };

/** Step 1: hands the browser a one-time place to put the PDF, so large brochures never pass through the app server. */
export async function prepareBrochureUpload(projectId: string): Promise<PrepareResult> {
  const s = await requireRole("partner_admin", "super_admin");
  if (!UUID.test(projectId)) return { ok: false, error: "That project could not be found." };
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle(); // RLS: only your projects
  if (!project) return { ok: false, error: "That project could not be found." };
  const path = `${s.orgId ?? "platform"}/${projectId}/${randomUUID()}.pdf`;
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: friendlyError(error, "We could not start the upload. Please try again.") };
  return { ok: true, path, token: data.token };
}

export type BrochureResult =
  | {
      ok: true; project: string; unchanged: boolean; version: number | null;
      facts: { label: string; value: string }[];
      changes: { added: string[]; changed: string[]; removed: string[] };
      held: string[]; conflicts: { label: string; values: string[] }[]; missing: string[];
    }
  | { ok: false; error: string };

const labelOf = (k: string) => (k.startsWith("custom:") ? k.slice(7) : CATEGORY_LABEL[k] ?? k);

/** Step 2: read the PDF with fixed rules (no AI), publish what it clearly says as a new version, and report what was left out. */
export async function processBrochure(projectId: string, path: string, fileName: string): Promise<BrochureResult> {
  const s = await requireRole("partner_admin", "super_admin");
  if (!UUID.test(projectId) || !path.startsWith(`${s.orgId ?? "platform"}/${projectId}/`) || !path.endsWith(".pdf") || path.includes("..")) {
    return { ok: false, error: "That upload could not be matched to the project. Please try again." };
  }
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (!project) return { ok: false, error: "That project could not be found." };

  const admin = createAdminClient();
  try {
    const { data: file, error } = await admin.storage.from(BUCKET).download(path);
    if (error || !file) return { ok: false, error: "We could not find the uploaded file. Please upload it again." };
    if (file.size > MAX_PDF_BYTES) return { ok: false, error: "That file is larger than 25 MB. Please upload a smaller PDF." };
    let pages: string[] = [];
    try { pages = await pdfPages(new Uint8Array(await file.arrayBuffer())); } catch { return { ok: false, error: "We could not open that file. Please check it is a normal PDF." }; }
    if (pages.join("").length < 300) return { ok: false, error: "This PDF looks like pictures only, so we cannot read the words. Please upload a PDF where the text can be selected." };

    const a = assemble(parseBrochure(pages));
    if (Object.keys(a.facts).length < 2) {
      return { ok: false, error: `We could only find ${Object.keys(a.facts).length === 1 ? "one clear fact" : "no clear facts"} in this brochure. A brochure with written details such as location, home sizes and amenities works best.` };
    }

    const hash = contentHash(pages);
    const { data: live } = await supabase.from("project_kb_versions").select("id, version, facts, content_hash").eq("project_id", projectId).eq("status", "approved").order("version", { ascending: false }).limit(1).maybeSingle();
    const prevFacts = (live?.facts ?? {}) as Record<string, string>;
    const changes = live ? diffFacts(prevFacts, a.facts) : { added: Object.keys(a.facts), changed: [], removed: [] };

    const source = `brochure: ${fileName.replace(/[^\w .()-]/g, "").slice(0, 80) || "upload.pdf"}`;
    const { data: id, error: pubErr } = await supabase.rpc("publish_brochure_kb", {
      p_project: projectId, p_facts: a.facts, p_source: source, p_hash: hash, p_held: a.held,
      p_notes: { conflicts: a.conflicts, missing: a.missing }, p_changes: { ...changes, from_version: live?.version ?? null },
    });
    if (pubErr) return { ok: false, error: friendlyError(pubErr, "We read the brochure but could not save the facts. Please try again.") };
    const unchanged = !!live && id === live.id;
    const { data: row } = await supabase.from("project_kb_versions").select("version").eq("id", id as string).maybeSingle();
    if (!unchanged) await audit(s, "brochure.publish", "project_kb_versions", String(id), { projectId, facts: Object.keys(a.facts), held: Object.keys(a.held), conflicts: a.conflicts.length });
    revalidatePath("/projects");
    revalidatePath(`/projects/${projectId}/brochure`);
    return {
      ok: true, project: project.name, unchanged, version: row?.version ?? null,
      facts: Object.entries(a.facts).map(([k, value]) => ({ label: labelOf(k), value })),
      changes: { added: changes.added.map(labelOf), changed: changes.changed.map(labelOf), removed: changes.removed.map(labelOf) },
      held: Object.keys(a.held).map(labelOf), conflicts: a.conflicts, missing: a.missing,
    };
  } finally {
    await admin.storage.from(BUCKET).remove([path]).catch(() => {}); // the PDF itself is not kept; its facts are
  }
}

/** Brings an earlier version back. It becomes a new version, so the history stays in order. */
export async function restoreVersion(formData: FormData) {
  const s = await requireRole("partner_admin", "super_admin");
  const versionId = String(formData.get("version_id") ?? "");
  const projectId = String(formData.get("project_id") ?? "");
  if (!UUID.test(versionId) || !UUID.test(projectId)) return;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("restore_kb_version", { p_version: versionId });
  if (error) return;
  await audit(s, "brochure.restore", "project_kb_versions", String(data), { projectId });
  revalidatePath(`/projects/${projectId}/brochure`);
  revalidatePath("/projects");
}
