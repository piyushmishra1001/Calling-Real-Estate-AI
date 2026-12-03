import { CATEGORY_BY_ID } from "./lexicon";
import type { Found } from "./parse";

export type Assembled = {
  /** Facts Riya may say. */
  facts: Record<string, string>;
  /** Facts found but not said by Riya (money, law, dates). */
  held: Record<string, string>;
  /** Things the brochure says two different ways. Riya says neither. */
  conflicts: { label: string; values: string[] }[];
  /** Useful topics the brochure never mentions. */
  missing: string[];
};

const EXPECTED = ["location", "configurations", "amenities", "siteVisitAddress", "developer"];
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const unique = (xs: string[]) => { const seen = new Set<string>(); return xs.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };
const MAX = 900;

/** Two single-valued statements agree when one contains the other ("Mulund West" and "Mulund West, Mumbai"). */
const same = (a: string, b: string) => { const x = key(a), y = key(b); return x === y || x.includes(y) || y.includes(x); };

// Sizes per home type, e.g. "2 BHK" -> ["650"]. Two non-overlapping sizes for one type contradict each other.
function sizeConflicts(values: string[]): { type: string; sizes: string[] }[] {
  const byType = new Map<string, Set<string>>();
  for (const v of values) {
    const t = v.match(/\b(\d(?:\.5)?)\s*(?:bhk|bed(?:room)?s?|rk)\b/i); const s = v.match(/\b(\d{3,5})(?:\s*[-–to]+\s*(\d{3,5}))?\s*(?:sq\.?\s*(?:ft|feet)|sqft|sft)/i);
    if (!t || !s) continue;
    // Same home description (for example "3 BHK villa") with different sizes is a contradiction; "Type A" and "Type B" are not.
    const type = v.slice(0, s.index).replace(/[^\w ]+/g, " ").replace(/\b(?:carpet|area|approx|about|of)\b/gi, " ").replace(/\s+/g, " ").trim().toUpperCase(); const range = s[2] ? `${s[1]}-${s[2]}` : s[1];
    byType.set(type, (byType.get(type) ?? new Set()).add(range));
  }
  const bad: { type: string; sizes: string[] }[] = [];
  for (const [type, sizes] of byType) {
    const r = [...sizes].map((x) => x.split("-").map(Number) as [number, number | undefined]).map(([a, b]) => [a, b ?? a]);
    const overlap = r.every(([a1, b1]) => r.every(([a2, b2]) => a1 <= b2 && a2 <= b1));
    if (!overlap) bad.push({ type, sizes: [...sizes] });
  }
  return bad;
}

export function assemble(found: Found[]): Assembled {
  const out: Assembled = { facts: {}, held: {}, conflicts: [], missing: [] };
  const groups = new Map<string, Found[]>();
  for (const f of found) groups.set(f.key, [...(groups.get(f.key) ?? []), f]);

  for (const [k, items] of groups) {
    const cat = CATEGORY_BY_ID.get(k);
    const label = items[0].label;
    const held = items[0].held;
    let values = unique(items.map((i) => i.value));
    const target = held ? out.held : out.facts;

    const single = cat?.single || k.startsWith("custom:");
    if (single && values.length > 1) {
      // Keep the longest of values that agree; anything left means the brochure contradicts itself.
      const distinct: string[] = [];
      for (const v of values) { const i = distinct.findIndex((d) => same(d, v)); if (i === -1) distinct.push(v); else if (v.length > distinct[i].length) distinct[i] = v; }
      if (distinct.length > 1) { out.conflicts.push({ label, values: distinct }); continue; }
      values = distinct;
    }
    if (k === "configurations") {
      const bad = sizeConflicts(values);
      for (const b of bad) {
        out.conflicts.push({ label: `Size of ${b.type.toLowerCase().replace(/\bbhk\b/, "BHK")}`, values: b.sizes.map((s) => `${s} sq ft`) });
        values = values.filter((v) => !v.toUpperCase().includes(b.type));
      }
    }
    if (values.length === 0) continue;
    const joined = (cat?.list ? values.join(", ") : single ? values[0] : values.join("; ")).slice(0, MAX);
    target[cat ? k : label] = joined;
  }

  out.missing = EXPECTED.filter((id) => !out.facts[id] && !out.conflicts.some((c) => c.label === CATEGORY_BY_ID.get(id)?.label || (id === "configurations" && c.label.startsWith("Size of")))).map((id) => CATEGORY_BY_ID.get(id)!.label);
  return out;
}

/** What changed between two published versions, in words a person can read. */
export function diffFacts(prev: Record<string, string>, next: Record<string, string>) {
  const added = Object.keys(next).filter((k) => !(k in prev));
  const removed = Object.keys(prev).filter((k) => !(k in next));
  const changed = Object.keys(next).filter((k) => k in prev && prev[k] !== next[k]);
  return { added, removed, changed };
}
