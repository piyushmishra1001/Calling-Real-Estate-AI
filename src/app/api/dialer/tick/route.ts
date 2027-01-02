import { NextResponse } from "next/server";
import { runDialerTick } from "@/lib/dialer";
import { syncDueSheets } from "@/lib/sheet-sync";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Called every minute by the scheduler with the CRON_SECRET. Nothing is dialled without it. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const report = await runDialerTick();
  const sheets = await syncDueSheets().catch(() => ({ sheets: 0, imported: 0 }));
  return NextResponse.json({ ...report, sheets });
}
