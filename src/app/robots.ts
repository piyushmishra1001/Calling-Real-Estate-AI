import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/", "/privacy", "/terms", "/acceptable-use", "/ai-calling", "/ai-voice-agents", "/real-estate", "/lead-qualification", "/appointment-booking"], disallow: ["/api/", "/admin/", "/auth/", "/dashboard", "/leads", "/visits", "/tasks", "/approvals", "/insights", "/projects", "/campaigns", "/team", "/clients", "/branding", "/usage", "/wallet", "/portal"] }, sitemap: "https://callwale.com/sitemap.xml" };
}
