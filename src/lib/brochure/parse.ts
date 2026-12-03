import { CATEGORIES, CONTACT, MONEY, looksHeld, type Category } from "./lexicon";

/** One statement found in the brochure, with the page it came from. */
export type Found = { key: string; label: string; value: string; page: number; held: boolean };

const BULLET = /^\s*(?:[•●▪◦‣▸►✓✔✅➤➢*•●▪-]|\d{1,2}[.)])\s+/;
const norm = (s: string) => s.normalize("NFKC").replace(/[ ​-‍﻿]/g, " ").replace(/[ \t]+/g, " ").trim();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const words = (s: string) => s.split(/\s+/).filter(Boolean);

function cleanPages(pages: string[]): string[][] {
  const split = pages.map((p) => p.split(/\r?\n/).map(norm).filter(Boolean));
  const seen = new Map<string, number>();
  for (const lines of split) for (const l of new Set(lines)) seen.set(l, (seen.get(l) ?? 0) + 1);
  // Running headers and footers repeat on most pages; page numbers are noise.
  return split.map((lines) => lines.filter((l) => !(pages.length >= 3 && (seen.get(l) ?? 0) >= 3 && l.length < 80) && !/^(?:page\s*)?\d{1,3}(?:\s*(?:\/|of)\s*\d{1,3})?$/i.test(l)));
}

/** Joins lines that were only broken by the page layout ("co-\nworking", or a sentence that continues on the next line). */
function joinWrapped(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const startsNew = BULLET.test(line) || /^[A-Z0-9₹]/.test(line);
    if (prev && !BULLET.test(prev) && /-$/.test(prev) && /^[a-z]/.test(line)) out[out.length - 1] = prev + line;
    else if (prev && !BULLET.test(prev) && !BULLET.test(line) && /\b(?:the|and|of|to|in|at|a|an|with|near|for|from|by|on|or|close|within)$/i.test(prev)) out[out.length - 1] = `${prev} ${line}`;
    else if (prev && !/[.:;!?]$/.test(prev) && !startsNew && words(prev).length > 3) out[out.length - 1] = `${prev} ${line}`;
    else if (prev && /[,]$/.test(prev) && !BULLET.test(line)) out[out.length - 1] = `${prev} ${line}`;
    else out.push(line);
  }
  return out;
}

function headingCategory(line: string): Category | undefined {
  return CATEGORIES.find((c) => c.heading?.test(line));
}

function isHeading(line: string, inListSection: boolean): boolean {
  const w = words(line);
  if (w.length === 0 || w.length > 7 || line.length > 52 || /[.,;]$/.test(line) || BULLET.test(line) || /\d{3,}/.test(line)) return false;
  if (/:\s*\S/.test(line)) return false; // "Label: value"
  const letters = line.replace(/[^A-Za-z]/g, "");
  if (!letters) return false;
  const upper = letters === letters.toUpperCase();
  const titled = w.filter((x) => /^[A-Z]/.test(x)).length / w.length >= 0.6;
  if (inListSection && !upper && !headingCategory(line) && !/:$/.test(line)) return false; // an item in an amenities grid
  return upper || /:$/.test(line) || (titled && w.length <= 5 && !!headingCategory(line));
}

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[A-Z0-9₹])/).map((s) => s.trim()).filter(Boolean);
}

function fieldCategory(label: string): Category | undefined {
  return CATEGORIES.find((c) => c.field?.test(label));
}

export function parseBrochure(pages: string[]): Found[] {
  const found: Found[] = [];
  const add = (cat: Category | undefined, label: string, value: string, page: number, keyOverride?: string) => {
    const v = value.replace(/\s+/g, " ").replace(/^[\s:–—-]+|[\s;,.]+$/g, "").trim();
    if (v.length < 2 || v.length > 400 || CONTACT.test(v)) return;
    const held = cat ? !!cat.held : looksHeld(`${label} ${v}`);
    found.push({ key: keyOverride ?? cat?.id ?? `custom:${slug(label)}`, label: cat?.label ?? label, value: v, page, held });
  };

  cleanPages(pages).forEach((lines, idx) => {
    const page = idx + 1;
    let section: Category | undefined;
    const body = joinWrapped(lines);

    for (const line of body) {
      const inList = !!section?.list;
      if (isHeading(line, inList)) {
        section = headingCategory(line) ?? undefined; // an unknown heading ends the previous section
        continue;
      }

      // 1. "Label: value" — kept even when the label is one we have never seen.
      const kv = line.match(/^([A-Za-z][A-Za-z &/'’.()-]{1,38}?)\s*[:–—]\s+(\S.*)$/);
      if (kv && words(kv[1]).length <= 5 && !/^(?:call|visit|contact|scan|email|phone|tel|note|t&c)\b/i.test(kv[1])) {
        const cat = fieldCategory(kv[1]);
        if (cat?.list) for (const item of kv[2].split(/\s*[,;|•]\s*/)) add(cat, cat.label, item, page);
        else if (cat) add(cat, cat.label, kv[2], page);
        else add(undefined, kv[1].trim().replace(/\b\w/g, (m) => m.toUpperCase()), kv[2], page);
        continue;
      }

      // 2. A list item or a sentence. Money, law and dates win over the section heading.
      const items = BULLET.test(line) || (inList && words(line).length <= 6) ? [line.replace(BULLET, "")] : splitSentences(line);
      for (const item of items) {
        const text = item.trim();
        if (!text || CONTACT.test(text)) continue;
        const heldCat = CATEGORIES.find((c) => c.held && c.content?.test(text));
        const specific = CATEGORIES.find((c) => !c.held && c.id !== "projectOverview" && c.content?.test(text));
        const shortItem = BULLET.test(line) || words(text).length <= 6;
        const sectionCat = section && !section.held ? section : undefined;
        // Money, law and dates win. Then what the sentence itself says. Then the section it sits under.
        const cat = heldCat ?? (sectionCat?.list && shortItem ? sectionCat : undefined) ?? specific ?? sectionCat ?? CATEGORIES.find((c) => c.id === "projectOverview" && c.content?.test(text));
        if (!cat) continue; // marketing words that state no fact are left out on purpose
        // A table row such as "2 BHK 650 sq ft Rs 1.45 Cr" gives one size fact and one held price fact.
        if (cat.id === "pricing" && /\b\d(?:\.5)?\s*(?:bhk|bed(?:room)?s?|rk)\b|\bsq\.?\s*(?:ft|feet)|sqft/i.test(text)) {
          const size = text.replace(new RegExp(MONEY.source, "gi"), "").replace(/\s+/g, " ").trim();
          if (size) add(CATEGORIES.find((c) => c.id === "configurations"), "Home sizes", size, page);
          add(cat, cat.label, text, page);
        } else if (cat.list && !BULLET.test(line) && /[,;]/.test(text) && words(text).length > 6) for (const part of text.split(/\s*[,;]\s*/)) add(cat, cat.label, part, page);
        else if (cat.id === "reraNumber") { const m = text.match(/\b([A-Z]{1,3}\d{8,})\b/); if (m) add(cat, cat.label, m[1], page); }
        else if (cat.id === "developer") { const m = text.match(/\bby\s+(.+)$/i); add(cat, cat.label, m ? m[1] : text, page); }
        else add(cat, cat.label, text, page);
      }
    }
  });
  return found;
}
