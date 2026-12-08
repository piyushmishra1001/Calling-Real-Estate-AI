import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/privacy", "/terms", "/acceptable-use", "/ai-calling", "/ai-voice-agents", "/real-estate", "/lead-qualification", "/appointment-booking"].map(path => ({ url: "https://callwale.com" + path }));
}
