import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { signBody } from "@/lib/voice/worker-events";
import type { Extraction } from "./verify";

export const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_TEXT_CHARS = 60_000;

/** Reads the text layer of a PDF. A scanned brochure has no text layer; the caller tells the person to type the facts instead. */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return (Array.isArray(text) ? text.join("\n") : text).replace(/[ \t]+/g, " ").trim();
}

export type WorkerResult = { ok: true; extraction: Extraction } | { ok: false; error: string };

/** Asks the voice worker (which already holds the model keys) to pull facts out of the text. Signed like every other worker call. */
export async function askWorker(text: string, projectName: string): Promise<WorkerResult> {
  const base = (process.env.VOICE_WORKER_URL ?? "").replace(/\/$/, "");
  const secret = process.env.VOICE_WORKER_SECRET ?? "";
  if (!base || !secret) return { ok: false, error: "Reading brochures is not switched on yet. The platform owner needs to finish the voice setup." };
  const body = JSON.stringify({ text: text.slice(0, MAX_TEXT_CHARS), project_name: projectName });
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const res = await fetch(`${base}/v1/kb/extract`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-timestamp": ts, "x-signature": signBody(secret, ts, body) },
      body, cache: "no-store", signal: AbortSignal.timeout(50_000),
    });
    if (!res.ok) return { ok: false, error: "We could not read the brochure just now. Please try again in a minute." };
    const j = (await res.json()) as Partial<Extraction>;
    return { ok: true, extraction: { facts: Array.isArray(j.facts) ? j.facts : [], faqs: Array.isArray(j.faqs) ? j.faqs : [] } };
  } catch {
    return { ok: false, error: "We could not reach the reader just now. Please try again in a minute." };
  }
}
