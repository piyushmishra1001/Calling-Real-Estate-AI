import { NextResponse } from "next/server";
import { audit, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptJson } from "@/lib/telephony/crypto";
import { graph } from "@/lib/meta";

/** Facebook sends the client back here after they choose their Pages. We keep each Page's access token encrypted. */
export async function GET(req: Request) {
  const s = await requireRole("partner_admin");
  const url = new URL(req.url);
  const back = (flag: string) => { const r = NextResponse.redirect(`${url.origin}/integrations?meta=${flag}`); r.cookies.delete({ name: "meta_oauth_state", path: "/api/meta" }); return r; };
  const cookie = req.headers.get("cookie")?.match(/meta_oauth_state=([0-9a-f]+)/)?.[1];
  const code = url.searchParams.get("code");
  if (!code || !cookie || cookie !== url.searchParams.get("state")) return back(url.searchParams.get("error") ? "cancelled" : "failed");
  try {
    const app = { client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET! };
    const short = await graph<{ access_token: string }>("oauth/access_token", { params: { ...app, redirect_uri: `${url.origin}/api/meta/callback`, code } });
    const long = await graph<{ access_token: string }>("oauth/access_token", { params: { ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token } });
    // Page tokens obtained from a long-lived user token do not expire.
    const pages = await graph<{ data: { id: string; name: string; access_token: string }[] }>("me/accounts", { token: long.access_token, params: { fields: "id,name,access_token", limit: "100" } });
    const admin = createAdminClient();
    for (const p of pages.data) {
      const { data: other } = await admin.from("meta_connections").select("org_id").eq("page_id", p.id).maybeSingle();
      if (other && other.org_id !== s.orgId) continue; // a Page belongs to one organisation only
      await admin.from("meta_connections").upsert({ org_id: s.orgId!, page_id: p.id, page_name: p.name, token_enc: encryptJson({ token: p.access_token }), connected_by: s.userId, last_error: null }, { onConflict: "page_id" });
    }
    await audit(s, "meta.connect", "meta_page", String(pages.data.length), {});
    return back(pages.data.length ? "connected" : "nopages");
  } catch {
    return back("failed");
  }
}
