import Link from "next/link";
import type { Metadata } from "next";
import { POSTS } from "@/content/blog";
import { DocPage } from "@/components/site/DocPage";
import { JsonLd } from "@/components/site/JsonLd";
import { BRAND, SITE_URL } from "@/components/site/config";
import { pageMetadata } from "@/components/site/metadata";

const TITLE = "AI calling guides for Indian businesses";
const LEAD = "Practical guides on AI calling, call scripts and TRAI rules, for education institutes, lenders, insurers and sales teams.";

export const metadata: Metadata = {
  ...pageMetadata({ path: "/blog", title: "Blog: AI calling guides and call scripts", description: `${LEAD} From the ${BRAND} team.` }),
  alternates: { canonical: "/blog", types: { "application/rss+xml": `${SITE_URL}/feed.xml` } },
};

const fmt = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default function Blog() {
  return (
    <DocPage path="/blog" title={TITLE} lead={LEAD}>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Blog", name: `${BRAND} blog`, url: `${SITE_URL}/blog`, publisher: { "@id": `${SITE_URL}/#organization` },
        blogPost: POSTS.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: `${SITE_URL}/blog/${p.slug}`, datePublished: p.published, dateModified: p.updated })) }} />
      <ul className="post-list">
        {POSTS.map((p) => (
          <li key={p.slug}>
            <Link href={`/blog/${p.slug}`}>
              <h2>{p.title}</h2>
              <p>{p.description}</p>
              <time dateTime={p.updated}>{fmt(p.updated)}</time>
            </Link>
          </li>
        ))}
      </ul>
    </DocPage>
  );
}
