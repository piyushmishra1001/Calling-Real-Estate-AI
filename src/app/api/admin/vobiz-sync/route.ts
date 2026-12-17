import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { syncVobiz } from "@/lib/telephony/vobiz-api";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Machine endpoint (same secret as the dialer tick): pulls Vobiz's own call records into our calls. Returns counts and field names only. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  return NextResponse.json(await syncVobiz());
}
