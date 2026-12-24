import type { Metadata } from "next";
import Link from "next/link";
import { POSTS } from "@/content/blog";
import { BlogGrid } from "@/components/site/blog/BlogGrid";
import { fmtDate, readMinutes } from "@/components/site/blog/PostBody";
import { JsonLd } from "@/components/site/JsonLd";
import { BRAND, SITE_URL } from "@/components/site/config";
import { pageMetadata } from "@/components/site/metadata";

const LEAD = "Practical guides on AI calling, call scripts and TRAI rules, for education institutes, lenders, insurers and sales teams.";

export const metadata: Metadata = {
  ...pageMetadata({ path: "/blog", title: "Blog: AI calling guides and call scripts", description: `${LEAD} From the ${BRAND} team.` }),
  alternates: { canonical: "/blog", types: { "application/rss+xml": `${SITE_URL}/feed.xml` } },
};

export default function Blog() {
  const cards = POSTS.map((p) => ({ slug: p.slug, title: p.title, category: p.category, date: p.updated, dateLabel: fmtDate(p.updated), minutes: readMinutes(p).minutes }));
  return (
    <section className="blog"><div className="wrap">
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "Blog", name: `${BRAND} blog`, url: `${SITE_URL}/blog`, publisher: { "@id": `${SITE_URL}/#organization` },
          blogPost: POSTS.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: `${SITE_URL}/blog/${p.slug}`, datePublished: p.published, dateModified: p.updated })) },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: BRAND, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
        ] },
      ]} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span>Blog</span></nav>
      <h1 className="blog-h1">AI calling guides, <em>made practical.</em></h1>
      <p className="blog-sub">{LEAD}</p>
      <BlogGrid cards={cards} />
    </div></section>
  );
}
