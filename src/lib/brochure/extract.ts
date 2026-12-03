import "server-only";
import { createHash } from "node:crypto";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_BYTES = 25 * 1024 * 1024;

/** The text of each page, in reading order. Nothing here calls a language model or any outside service. */
export async function pdfPages(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return (Array.isArray(text) ? text : [text]).map((t) => t.replace(/[ \t]+/g, " ").trim());
}

/** Identifies the brochure's wording, ignoring spacing and case, so re-uploading the same brochure changes nothing. */
export function contentHash(pages: string[]): string {
  return createHash("sha256").update(pages.join("\n").toLowerCase().replace(/\s+/g, " ").trim()).digest("hex");
}
