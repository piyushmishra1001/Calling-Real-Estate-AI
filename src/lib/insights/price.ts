import type { SupabaseClient } from "@supabase/supabase-js";

const LAKH = 100_000;
const CRORE = 10_000_000;

/** Every rupee amount written in free text ("2.26 crore to 2.44 crore", "₹85 lakh", "1.2 Cr"). */
export function parseRupeeAmounts(text: string | null | undefined): number[] {
  if (!text) return [];
  const out: number[] = [];
  for (const m of text.toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|lak\b|l\b)/g)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    out.push(Math.round(n * (m[2].startsWith("c") ? CRORE : LAKH)));
  }
  return out;
}

/** The lowest price a product starts at, from its approved pricing text. Null when no price can be read. */
export function priceFloorFromText(pricing: string | null | undefined): number | null {
  const all = parseRupeeAmounts(pricing);
  return all.length ? Math.min(...all) : null;
}

/** Lowest starting price per project, read from each project's approved knowledge. */
export async function loadPriceFloors(db: SupabaseClient, projectIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const ids = [...new Set(projectIds.filter(Boolean))];
  if (!ids.length) return out;
  const { data } = await db.from("project_kb_versions").select("project_id, facts").in("project_id", ids).eq("status", "approved");
  for (const row of data ?? []) {
    const p = (row.facts as Record<string, unknown> | null)?.pricing;
    const floor = priceFloorFromText(typeof p === "string" ? p : p == null ? null : JSON.stringify(p));
    if (floor) out.set(row.project_id as string, floor);
  }
  return out;
}
