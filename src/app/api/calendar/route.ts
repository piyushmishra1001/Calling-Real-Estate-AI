import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** A calendar file (.ics) for one callback or visit. Opens in Google Calendar, Apple Calendar and Outlook, with a reminder 15 minutes before. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || !(s.role === "partner_admin" || s.role === "partner_employee")) return new Response("Not allowed", { status: 403 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const id = url.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || (kind !== "callback" && kind !== "visit")) return new Response("Bad request", { status: 400 });
  const supabase = await createClient();
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  let title = ""; let when: string | null = null; let desc = "";
  if (kind === "callback") {
    const { data } = await supabase.from("callback_tasks").select("due_at, notes, leads(name, phone)").eq("id", id).maybeSingle();
    const l = data ? one(data.leads) : null;
    if (!data || !data.due_at) return new Response("Not found", { status: 404 });
    title = `Call back ${l?.name ?? "lead"}`; when = data.due_at; desc = [l?.phone, data.notes].filter(Boolean).join(" - ");
  } else {
    const { data } = await supabase.from("site_visits").select("scheduled_at, leads(name, phone), projects(name)").eq("id", id).maybeSingle();
    const l = data ? one(data.leads) : null; const p = data ? one(data.projects) : null;
    if (!data || !data.scheduled_at) return new Response("Not found", { status: 404 });
    title = `Visit: ${l?.name ?? "lead"}${p?.name ? ` (${p.name})` : ""}`; when = data.scheduled_at; desc = l?.phone ?? "";
  }
  const start = new Date(when!);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CallWale AI//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${kind}-${id}@callwale.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + 30 * 60_000))}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:-PT15M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${kind}-${id.slice(0, 8)}.ics"`, "cache-control": "no-store" } });
}
