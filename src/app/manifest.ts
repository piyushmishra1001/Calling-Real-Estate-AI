import type { MetadataRoute } from "next";
import { BRAND, DESCRIPTION } from "@/components/site/config";

export default function manifest(): MetadataRoute.Manifest {
  return { name: BRAND, short_name: BRAND, description: DESCRIPTION, start_url: "/", display: "standalone", background_color: "#FBF9F5", theme_color: "#3A2FD0", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}
