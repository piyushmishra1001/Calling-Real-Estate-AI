import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/site/config";
import { INDUSTRY_PAGES } from "@/components/site/industry-pages";
import { POSTS } from "@/content/blog";

// Update `lastModified` whenever a page's content really changes. Only public pages belong here.
const PAGES: { path: string; changeFrequency: "weekly" | "monthly" | "yearly"; priority: number; lastModified: string }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1, lastModified: "2026-12-15" },
  { path: "/ai-calling", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-15" },
  { path: "/ai-voice-agents", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-09" },
  { path: "/lead-qualification", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-09" },
  { path: "/appointment-booking", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-09" },
  { path: "/real-estate", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-15" },
  { path: "/blog", changeFrequency: "weekly", priority: 0.7, lastModified: POSTS[0]?.updated ?? "2026-12-24" },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3, lastModified: "2026-12-09" },
  { path: "/acceptable-use", changeFrequency: "yearly", priority: 0.3, lastModified: "2026-12-09" },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3, lastModified: "2026-12-09" },
  { path: "/data-deletion", changeFrequency: "yearly", priority: 0.3, lastModified: "2027-01-02" },
];

const INDUSTRIES = INDUSTRY_PAGES.filter((i) => i.slug !== "real-estate").map((i) => ({ path: `/industries/${i.slug}`, changeFrequency: "monthly" as const, priority: 0.7, lastModified: ["education", "banking-finance", "insurance"].includes(i.slug) ? "2026-12-15" : "2026-12-10" }));

export default function sitemap(): MetadataRoute.Sitemap {
  const BLOG = POSTS.map((p) => ({ path: `/blog/${p.slug}`, changeFrequency: "monthly" as const, priority: 0.6, lastModified: p.updated }));
  return [...PAGES, ...INDUSTRIES, ...BLOG].map((p) => ({ url: `${SITE_URL}${p.path === "/" ? "" : p.path}`, lastModified: new Date(p.lastModified), changeFrequency: p.changeFrequency, priority: p.priority }));
}
