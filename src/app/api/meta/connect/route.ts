import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { META_SCOPES, metaConfigured } from "@/lib/meta";

/** Starts "Connect Facebook": sends the signed-in client admin to Facebook's own login screen. */
export async function GET(req: Request) {
  await requireRole("partner_admin");
  const origin = new URL(req.url).origin;
  if (!metaConfigured()) return NextResponse.redirect(`${origin}/integrations?meta=unavailable`);
  const state = randomBytes(16).toString("hex");
  const q = new URLSearchParams({ client_id: process.env.META_APP_ID!, redirect_uri: `${origin}/api/meta/callback`, state, response_type: "code" });
  // Apps that use Facebook Login for Business sign in with a saved configuration; plain Facebook Login asks for permissions directly.
  if (process.env.META_LOGIN_CONFIG_ID) q.set("config_id", process.env.META_LOGIN_CONFIG_ID); else q.set("scope", META_SCOPES.join(","));
  const res = NextResponse.redirect(`https://www.facebook.com/v27.0/dialog/oauth?${q}`);
  res.cookies.set("meta_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/meta" });
  return res;
}
