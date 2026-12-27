import { ImageResponse } from "next/og";
import { BRAND, TAGLINE } from "@/components/site/config";

export const alt = `${BRAND}: ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const LOGO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#F2A516"/><path d="M16 32v-6m10 14V22m10 28V12m10 26V26" stroke="#0F5C45" stroke-width="5.5" stroke-linecap="round" fill="none"/></svg>').toString("base64")}`;

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#0A2B22,#12402F)", color: "#F4F3FF" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}>
          <img src={LOGO} width={56} height={56} alt="" />
          {BRAND}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 76, lineHeight: 1.05, fontWeight: 700, maxWidth: 980 }}>Call every lead while they are still interested.</div>
          <div style={{ fontSize: 32, color: "#A8CDBC" }}>AI voice agent for sales teams · 11 Indian languages · callwale.com</div>
        </div>
      </div>
    ),
    size,
  );
}
