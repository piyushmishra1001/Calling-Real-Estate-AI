import { createHmac, timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processLeadEvent } from "@/lib/meta";

/** Meta calls this when someone submits a lead form. GET answers Meta's one-time check; POST carries the notifications. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = process.env.META_WEBHOOK_VERIFY_TOKEN;
  if (token && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === token) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

function signatureOk(raw: string, header: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = createHmac("sha256", secret).update(raw).digest();
  const got = Buffer.from(header.slice(7), "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

type Change = { field?: string; value?: { leadgen_id?: string; page_id?: string; form_id?: string } };

export async function POST(req: Request) {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  let body: { object?: string; entry?: { changes?: Change[] }[] };
  try { body = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  const rows = (body.entry ?? []).flatMap((e) => e.changes ?? [])
    .filter((c) => c.field === "leadgen" && c.value?.leadgen_id)
    .map((c) => ({ leadgen_id: c.value!.leadgen_id!, page_id: c.value!.page_id ?? null, form_id: c.value!.form_id ?? null, payload: c.value as object }));
  if (rows.length) await createAdminClient().from("meta_lead_events").upsert(rows, { onConflict: "leadgen_id", ignoreDuplicates: true });
  // Answer Meta straight away; fetching and saving each lead continues in the background.
  after(async () => { for (const r of rows) await processLeadEvent(r.leadgen_id); });
  return NextResponse.json({ received: rows.length });
}
