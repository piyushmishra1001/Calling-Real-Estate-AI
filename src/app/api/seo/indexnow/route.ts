import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Public IndexNow key (also served at /931a11ce69059b533a872bec2dc08864.txt). Not a secret: search engines read it to verify the site. */
const INDEXNOW_KEY = "931a11ce69059b533a872bec2dc08864";
const HOST = "callwale.com";

/**
 * Daily (Vercel cron, CRON_SECRET bearer): tells Bing and other IndexNow engines about every public page in the sitemap,
 * so new blog posts and page changes are picked up within hours. ChatGPT search and Copilot draw on Bing's index.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const xml = await fetch(`https://${HOST}/sitemap.xml`, { cache: "no-store" }).then((r) => r.text());
  const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u.startsWith(`https://${HOST}`));
  if (!urlList.length) return NextResponse.json({ ok: false, error: "sitemap empty" }, { status: 502 });
  const r = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`, urlList }),
  });
  return NextResponse.json({ ok: r.ok, status: r.status, submitted: urlList.length });
}
