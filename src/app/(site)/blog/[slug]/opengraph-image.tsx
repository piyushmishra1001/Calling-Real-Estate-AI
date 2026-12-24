import { ImageResponse } from "next/og";
import { POSTS, postBySlug } from "@/content/blog";
import { BRAND } from "@/components/site/config";

export const alt = `${BRAND} blog`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export function generateStaticParams() { return POSTS.map((p) => ({ slug: p.slug })); }

const LOGO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#F2A516"/><path d="M16 32v-6m10 14V22m10 28V12m10 26V26" stroke="#0F5C45" stroke-width="5.5" stroke-linecap="round" fill="none"/></svg>').toString("base64")}`;

/** Share image for one post: its category and title on the brand green. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const p = postBySlug((await params).slug);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#0A2B22,#12402F)", color: "#F4F3FF" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 36, fontWeight: 700 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} width={52} height={52} alt="" />
          {BRAND}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", fontSize: 26, color: "#F2A516", textTransform: "uppercase", letterSpacing: 2 }}>{p?.category ?? "Blog"}</div>
          <div style={{ fontSize: 64, lineHeight: 1.08, fontWeight: 700, maxWidth: 1040 }}>{p?.title ?? `${BRAND} blog`}</div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#A8CDBC" }}>callwale.com/blog</div>
      </div>
    ),
    size,
  );
}
