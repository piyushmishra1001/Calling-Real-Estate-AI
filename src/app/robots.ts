import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/site/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*", allow: "/",
      // The product itself is private. Search engines only need the public marketing pages.
      disallow: ["/api/", "/auth/", "/login", "/forgot-password", "/reset-password", "/dashboard", "/leads", "/projects", "/campaigns", "/clients", "/team", "/usage", "/wallet", "/visits", "/tasks", "/insights", "/approvals", "/branding", "/portal", "/admin"],
    }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
