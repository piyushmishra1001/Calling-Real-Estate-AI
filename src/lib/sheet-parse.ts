/** Accepts a normal Google Sheets link (shared "anyone with the link can view") or a "Publish to web" CSV link. Returns the CSV address, or null. */
export function sheetCsvUrl(input: string): string | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== "docs.google.com") return null;
  if (/\/spreadsheets\/d\/e\//.test(u.pathname)) { u.searchParams.set("output", "csv"); return u.toString(); }
  const m = u.pathname.match(/\/spreadsheets\/d\/([\w-]+)/);
  if (!m) return null;
  const gid = u.searchParams.get("gid") ?? u.hash.match(/gid=(\d+)/)?.[1] ?? "0";
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
}

const pick = (row: Record<string, string>, keys: string[]) => { for (const k of keys) { const v = row[k]?.trim(); if (v) return v; } return ""; };

/** One sheet row to a lead. Understands Meta lead-form sheets (full_name, phone_number, "p:+91...") and plain name/phone/email sheets. */
export function rowToLead(raw: Record<string, string>, kind: "meta" | "other") {
  const row: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) row[k.trim().toLowerCase().replace(/[\s-]+/g, "_")] = String(v ?? "");
  const name = pick(row, ["full_name", "name", "customer_name"]) || [pick(row, ["first_name"]), pick(row, ["last_name"])].filter(Boolean).join(" ");
  const phone = pick(row, ["phone_number", "phone", "mobile", "mobile_number", "contact_number", "whatsapp_number"]).replace(/^p:/i, "").replace(/\s+/g, "");
  return { name, phone, email: pick(row, ["email", "email_address"]), source: kind === "meta" ? "meta_lead_ad" : "google_sheet", consent: kind === "meta" ? "granted" : "unknown" };
}

