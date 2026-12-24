import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { INDUSTRY_PAGES, bySlug } from "@/components/site/industry-pages";
import { postsForIndustry } from "@/content/blog";
import { SolutionPage, solutionMetadata, type Solution } from "@/components/site/SolutionPage";

export const dynamicParams = false;
export function generateStaticParams() {
  return INDUSTRY_PAGES.filter((i) => i.slug !== "real-estate").map((i) => ({ slug: i.slug }));
}

function toSolution(slug: string): Solution | null {
  const i = bySlug(slug);
  if (!i) return null;
  return {
    path: `/industries/${i.slug}`, title: i.title, metaTitle: i.metaTitle ?? i.title, description: i.description, lead: i.lead, serviceType: i.title,
    sections: [
      { h: "What the agent does", items: i.does },
      { h: "A typical result", p: `${i.outcome}. Your team sees the outcome and the full conversation beside the lead, and confirms the next step.` },
      { h: "What it will not do", p: i.limits },
    ],
    qa: i.qa,
    related: [...postsForIndustry(i.slug).map((p): [string, string] => [`/blog/${p.slug}`, p.title]), ["/", "Home"], ["/ai-voice-agents", "AI voice agents"], ["/lead-qualification", "AI lead qualification"], ["/appointment-booking", "AI appointment requests"], ...INDUSTRY_PAGES.filter((x) => x.slug !== slug).slice(0, 4).map((x): [string, string] => [x.slug === "real-estate" ? "/real-estate" : `/industries/${x.slug}`, x.name])],
  };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = toSolution((await params).slug);
  return s ? solutionMetadata(s) : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const s = toSolution((await params).slug);
  if (!s) notFound();
  return <SolutionPage s={s} />;
}
