import { ImageResponse } from "next/og";
import { BRAND, TAGLINE } from "@/components/site/config";

export const alt = `${BRAND}: ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#14123A,#2A2580)", color: "#F4F3FF" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: "#F2A516", display: "flex" }} />
          {BRAND}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 76, lineHeight: 1.05, fontWeight: 700, maxWidth: 980 }}>Call every lead while they are still interested.</div>
          <div style={{ fontSize: 32, color: "#B9B6E3" }}>AI voice agent for sales teams · Hindi and English · callwale.com</div>
        </div>
      </div>
    ),
    size,
  );
}
