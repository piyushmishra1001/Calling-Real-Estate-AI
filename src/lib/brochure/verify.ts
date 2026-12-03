/**
 * Brochure facts are only trusted when the brochure itself backs them up.
 * The model must return a word-for-word quote for every fact. We check that the quote really appears in the PDF text.
 * Anything that fails the check is dropped. Money, legal and date facts are never read out automatically.
 */
export type RawFact = { key: string; value: string; quote: string };
export type RawFaq = { q: string; a: string; quote: string };
export type Extraction = { facts: RawFact[]; faqs: RawFaq[] };

// Said by Riya on their own once the quote is verified.
export const SAFE_KEYS = ["developer", "projectType", "location", "configurations", "amenities", "connectivity", "siteVisitAddress"] as const;
// Held back: a wrong price, date or legal number said on a call is a real problem. Riya says a colleague will share these on the visit.
export const HELD_KEYS = ["pricing", "paymentPlans", "offers", "reraNumber", "possession", "loanAndLegal"] as const;

export const KEY_LABEL: Record<string, string> = {
  developer: "Developer", projectType: "Type of project", location: "Location", configurations: "Home sizes",
  amenities: "Amenities", connectivity: "Connectivity", siteVisitAddress: "Site visit address",
  pricing: "Prices", paymentPlans: "Payment plans", offers: "Offers", reraNumber: "RERA number", possession: "Possession date", loanAndLegal: "Loans and legal",
};

export const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s ]+/g, " ").replace(/[“”"'‘’`´]/g, "").replace(/[^\p{L}\p{N} ]/gu, "").replace(/ +/g, " ").trim();

/** True when the quote (ignoring case, spacing and quote marks) appears in the document text. */
export function quoteInText(quote: string, text: string): boolean {
  const q = norm(quote);
  if (q.length < 6) return false;
  return norm(text).includes(q);
}

export type Verified = {
  facts: Record<string, string>;
  faqs: { q: string; a: string }[];
  held: Record<string, string>;
  dropped: number;
};

export function verifyExtraction(raw: Extraction, text: string): Verified {
  const out: Verified = { facts: {}, faqs: [], held: {}, dropped: 0 };
  const safe = new Set<string>(SAFE_KEYS);
  const held = new Set<string>(HELD_KEYS);
  for (const f of raw.facts ?? []) {
    const value = String(f?.value ?? "").trim().slice(0, 600);
    if (!value || !f?.key || !quoteInText(String(f.quote ?? ""), text)) { out.dropped++; continue; }
    if (held.has(f.key)) out.held[f.key] = value;
    else if (safe.has(f.key)) out.facts[f.key] = out.facts[f.key] ? `${out.facts[f.key]}; ${value}`.slice(0, 900) : value;
    else out.dropped++; // an invented category
  }
  for (const q of raw.faqs ?? []) {
    const question = String(q?.q ?? "").trim().slice(0, 200);
    const answer = String(q?.a ?? "").trim().slice(0, 500);
    if (!question || !answer || !quoteInText(String(q.quote ?? ""), text)) { out.dropped++; continue; }
    // A question about money, law or dates is answered by a colleague, not read from the brochure.
    if (/price|cost|rate|emi|loan|discount|offer|rera|possession|handover|payment|gst|tax|legal|₹|rs\.?/i.test(question + " " + answer)) { out.dropped++; continue; }
    out.faqs.push({ q: question, a: answer });
  }
  out.faqs = out.faqs.slice(0, 10);
  return out;
}
