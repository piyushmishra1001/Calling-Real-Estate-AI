import type { MetadataRoute } from "next";
import { BRAND, DESCRIPTION } from "@/components/site/config";

export default function manifest(): MetadataRoute.Manifest {
  return { name: BRAND, short_name: BRAND, description: DESCRIPTION, start_url: "/", display: "standalone", background_color: "#FAF9F4", theme_color: "#0F5C45", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
