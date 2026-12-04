"use server";

import { randomUUID, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/friendly-error";
import { saveAndApproveKb } from "@/app/(app)/admin/actions";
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
  const { data: project } = await supabase.from("projects").select("id, category").eq("id", projectId).maybeSingle(); // RLS: only your projects
  if (!project) return { ok: false, error: "That project could not be found." };
  if (project.category?.startsWith("industry:") && !(await canEditProduct(projectId))) return {ok:false,error:"Only the platform owner can update a shared product's knowledge."};
  const storage = createAdminClient().storage;
  // Bootstrap only the dedicated private PDF bucket, never alter existing settings.
  let bucket = await storage.getBucket(BUCKET);
  if (bucket.error) {
    const code = String((bucket.error as {statusCode?:string|number}).statusCode ?? "");
    if (code !== "404" && !/not found|does not exist|not exist/i.test(bucket.error.message)) {
      console.error("[pdf.storage.lookup]", bucket.error.message);
      return {ok:false,error:"Unable to check document storage. Contact platform support."};
    }
    const created = await storage.createBucket(BUCKET, {public:false, fileSizeLimit:MAX_PDF_BYTES, allowedMimeTypes:["application/pdf"]});
    bucket = await storage.getBucket(BUCKET);
    if (bucket.error || !bucket.data) {
      console.error("[pdf.storage.setup]", created.error?.message ?? bucket.error?.message);
      return {ok:false,error:"Private PDF storage could not be initialized. The platform owner must create the private brochures bucket in Supabase."};
    }
  }
  if (!bucket.data || bucket.data.public) return {ok:false,error:"PDF storage is not private. Ask the platform owner to correct the bucket settings before uploading."};
  const path = `${s.orgId ?? "platform"}/${projectId}/${randomUUID()}.pdf`;
  const { data, error } = await storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[pdf.storage.sign]", error?.message);
    return {ok:false,error:"Unable to start the secure PDF upload. Please try again or contact platform support."};
  }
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
  const { data: project } = await supabase.from("projects").select("id, name, category").eq("id", projectId).maybeSingle();
  if (!project) return { ok: false, error: "That project could not be found." };

  if (project.category?.startsWith("industry:")) return { ok: false, error: "Use the product document reader for this industry." };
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
      return { ok: false, error: "This document does not contain enough recognizable real-estate facts. If it describes a different product, check the product industry in the admin settings before uploading again. Otherwise try a text-based property brochure with clear details." };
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
    revalidatePath(`/admin/projects/${projectId}`);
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


// Generic product documents must not run through the property-specific classifier.
export type ProductDocumentResult = { ok: true; text: string; pages: number; truncated: boolean; source: string } | { ok: false; error: string };

async function canEditProduct(projectId: string) {
  const s = await requireRole("partner_admin", "super_admin");
  if (!UUID.test(projectId)) return null;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, category").eq("id", projectId).maybeSingle();
  if (!project?.category?.startsWith("industry:")) return null;
  if (s.role !== "super_admin") {
    // Shared product knowledge is global to the project, so partners may not rewrite shared projects.
    const { data: assignments, error } = await createAdminClient().from("project_assignments").select("org_id").eq("project_id", projectId);
    if (error || assignments?.length !== 1 || assignments[0].org_id !== s.orgId) return null;
  }
  return { s, supabase };
}

export async function readProductDocument(projectId: string, path: string, fileName: string): Promise<ProductDocumentResult> {
  const context = await canEditProduct(projectId);
  if (!context || !path.startsWith(`${context.s.orgId ?? "platform"}/${projectId}/`) || !path.endsWith(".pdf") || path.includes("..")) return { ok: false, error: "You cannot edit this product document. Ask your platform administrator if the product is shared." };
  const admin = createAdminClient();
  try {
    const { data: file, error } = await admin.storage.from(BUCKET).download(path);
    if (error || !file) return { ok: false, error: "Upload not found. Please choose the file again." };
    if (file.size > MAX_PDF_BYTES) return { ok: false, error: "Choose a PDF smaller than 25 MB." };
    let pages: string[];
    try { pages = await pdfPages(new Uint8Array(await file.arrayBuffer())); } catch { return { ok: false, error: "Unable to read this PDF. Check the file is not damaged or password protected." }; }
    if (!pages.some(p => p.trim().length > 0)) return { ok: false, error: "This PDF has no selectable text. Scanned PDFs need OCR, which is not available yet. Upload a text-based PDF instead." };
    const all = pages.map((p,i) => p.trim() ? `[Page ${i+1}]\n${p}` : "").filter(Boolean).join("\n\n");
    return { ok: true, text: all.slice(0,10000), pages: pages.length, truncated: all.length > 10000, source: fileName.replace(/[^\w .()-]/g, "").slice(0,80) || "upload.pdf" };
  } finally {
    await admin.storage.from(BUCKET).remove([path]).catch(() => {});
  }
}

export async function publishProductDocument(projectId: string, text: string, source: string, verified: boolean): Promise<{ok:true;version:number|null}|{ok:false;error:string}> {
  const context = await canEditProduct(projectId);
  if (!context) return {ok:false,error:"You cannot edit this product's knowledge."};
  if (!verified || typeof text !== "string" || !text.trim() || text.length > 10000) return {ok:false,error:"Review the extracted text and confirm the approved product information."};
  const facts: Record<string,string> = {product_information:text.trim()};
  const {data:live,error:readErr} = await context.supabase.from("project_kb_versions").select("id,version,facts,faqs").eq("project_id",projectId).eq("status","approved").maybeSingle();
  if (readErr) return {ok:false,error:"Could not read the current knowledge version."};
  // Avoid silently erasing separately approved FAQs or facts when replacing a document.
  if (live && ((Array.isArray(live.faqs) && live.faqs.length > 0) || Object.keys(live.facts ?? {}).some(k=>k!=="product_information" && k!=="qualification_criteria"))) return {ok:false,error:"This product has additional approved facts or FAQs. Ask the platform administrator to merge the new document with those facts manually."};
  if (typeof live?.facts?.qualification_criteria === "string") facts.qualification_criteria = live.facts.qualification_criteria;
  const hash = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  const {data:id,error} = await context.supabase.rpc("publish_brochure_kb",{p_project:projectId,p_facts:facts,p_source:"document: "+String(source).replace(/[^\w .()-]/g,"").slice(0,80),p_hash:hash,p_held:{},p_notes:{},p_changes:{from_version:live?.version??null}});
  if (error || !id) {
    if (context.s.role === "super_admin" && (error?.code === "PGRST202" || error?.code === "42883")) {
      const form = new FormData();
      form.set("project_id", projectId);
      form.set("product_information", facts.product_information);
      if (facts.qualification_criteria) form.set("qualification_criteria",facts.qualification_criteria);
      form.set("source", "document: "+String(source).replace(/[^\w .()-]/g,"").slice(0,80));
      const saved = await saveAndApproveKb(undefined, form);
      if (saved?.error || !saved?.message) return {ok:false,error:"Knowledge could not be approved. Check the knowledge history before retrying."};
      const {data:approved} = await context.supabase.from("project_kb_versions").select("version").eq("project_id",projectId).eq("status","approved").order("version",{ascending:false}).limit(1).maybeSingle();
      revalidatePath("/projects"); revalidatePath(`/projects/${projectId}/brochure`);
      return {ok:true,version:approved?.version??null};
    }
    console.error("[pdf.knowledge.publish]",error?.code,error?.message);
    return {ok:false,error:"Could not publish the extracted knowledge. The platform owner must verify the knowledge database migration."};
  }
  const {data:row} = await context.supabase.from("project_kb_versions").select("version").eq("id",id).maybeSingle();
  await audit(context.s,"product.document_publish","project_kb_versions",String(id),{projectId});
  revalidatePath("/projects"); revalidatePath(`/admin/projects/${projectId}`); revalidatePath(`/projects/${projectId}/brochure`);
  return {ok:true,version:row?.version??null};
}
