import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Paths reachable without a session. Everything else requires sign-in. */
// /api/voice/events has no user session: the voice worker authenticates with an HMAC signature that the route verifies itself.
// /api/dialer/tick (CRON_SECRET bearer) and /api/telephony/status (per-call HMAC key) are called by machines and verify their own secret.
const SEO_PATHS = ["/sitemap.xml", "/robots.txt", "/manifest.webmanifest", "/icon.svg", "/opengraph-image", "/privacy", "/terms", "/data-deletion", "/acceptable-use", "/ai-calling", "/ai-voice-agents", "/real-estate", "/lead-qualification", "/appointment-booking", "/blog", "/feed.xml", "/llms.txt", "/favicon.ico", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/931a11ce69059b533a872bec2dc08864.txt", "/brochure.pdf"];
const PUBLIC = ["/api/v1", "/", "/login", "/forgot-password", "/auth/callback", "/auth/confirm", "/api/voice/events", "/api/voice/session", "/api/voice/inbound", "/api/dialer/tick", "/api/admin/vobiz-sync", "/api/telephony/status", "/api/seo/indexnow", "/api/site/call-status", "/api/meta/webhook"];

export async function proxy(request: NextRequest) {
  // The demo form is a server action that posts back to whichever public page it is on, so these paths allow any method.
  if (SEO_PATHS.includes(request.nextUrl.pathname) || request.nextUrl.pathname.startsWith("/industries/") || request.nextUrl.pathname.startsWith("/blog/") || request.nextUrl.pathname.startsWith("/voices/")) return NextResponse.next();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // The public marketing page is static and needs no session or database.
    // Permit only GET/HEAD for this exact route, never a form submission or CRM route.
    if (request.nextUrl.pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      return NextResponse.next();
    }
    return new NextResponse("Server is not configured: Supabase environment variables are missing.", { status: 503 });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims() verifies the token signature (and refreshes it when expired) without a network round-trip
  // on every request. Server code re-checks the profile in the database on each page load.
  const t0 = Date.now();
  const { data } = await supabase.auth.getClaims();
  console.info(`[perf] proxy claims=${Date.now() - t0}ms path=${request.nextUrl.pathname}`);
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((p) => (p === "/" ? path === "/" : path === p || path.startsWith(p + "/")));

  if (!data?.claims && !isPublic) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
