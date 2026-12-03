"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/friendly-error";
import { MAX_PDF_BYTES, askWorker, pdfText } from "@/lib/brochure/extract";
import { KEY_LABEL, verifyExtraction } from "@/lib/brochure/verify";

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
  | { ok: true; project: string; facts: { label: string; value: string }[]; held: string[]; faqCount: number; dropped: number }
  | { ok: false; error: string };

/** Step 2: read the PDF, keep only facts the brochure proves, publish them. */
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
    let text = "";
    try { text = await pdfText(new Uint8Array(await file.arrayBuffer())); } catch { return { ok: false, error: "We could not open that file. Please check it is a normal PDF." }; }
    if (text.length < 300) return { ok: false, error: "This PDF looks like pictures only, so we cannot read the words. Please upload a PDF where text can be selected, or type the facts in." };

    const worker = await askWorker(text, project.name);
    if (!worker.ok) return worker;
    const v = verifyExtraction(worker.extraction, text);
    if (Object.keys(v.facts).length === 0) return { ok: false, error: "We could not find clear project facts in this brochure. Try the full brochure, or type the facts in." };

    const source = `brochure: ${fileName.replace(/[^\w .()-]/g, "").slice(0, 80) || "upload.pdf"}`;
    const { data: id, error: pubErr } = await supabase.rpc("publish_verified_kb", { p_project: projectId, p_facts: v.facts, p_faqs: v.faqs, p_source: source, p_held: v.held });
    if (pubErr) return { ok: false, error: friendlyError(pubErr, "We read the brochure but could not save the facts. Please try again.") };
    await audit(s, "brochure.publish", "project_kb_versions", String(id), { projectId, facts: Object.keys(v.facts), held: Object.keys(v.held), dropped: v.dropped });
    revalidatePath("/projects");
    return {
      ok: true, project: project.name,
      facts: Object.entries(v.facts).map(([k, value]) => ({ label: KEY_LABEL[k] ?? k, value })),
      held: Object.keys(v.held).map((k) => KEY_LABEL[k] ?? k), faqCount: v.faqs.length, dropped: v.dropped,
    };
  } finally {
    await admin.storage.from(BUCKET).remove([path]).catch(() => {}); // the PDF itself is not kept
  }
}
