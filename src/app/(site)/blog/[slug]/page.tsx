import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { POSTS, postBySlug } from "@/content/blog";
import { BookDemo } from "@/components/site/DemoProvider";
import { JsonLd } from "@/components/site/JsonLd";
import { Inline, PostBody, plainText, slugify } from "@/components/site/blog/PostBody";
import { BRAND, SITE_URL } from "@/components/site/config";
import { pageMetadata } from "@/components/site/metadata";

export const dynamicParams = false;
export function generateStaticParams() { return POSTS.map((p) => ({ slug: p.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = postBySlug((await params).slug);
  if (!p) return {};
  const base = pageMetadata({ path: `/blog/${p.slug}`, title: p.metaTitle ?? p.title, description: p.description });
  return { ...base, openGraph: { ...base.openGraph, type: "article", publishedTime: p.published, modifiedTime: p.updated, authors: [BRAND] } };
}

const fmt = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = postBySlug((await params).slug);
  if (!p) notFound();
  const url = `${SITE_URL}/blog/${p.slug}`;
  const words = plainText(p.blocks).split(/\s+/).length + p.faq.flat().join(" ").split(/\s+/).length;
  const minutes = Math.max(2, Math.round(words / 200));
  const toc = p.blocks.filter((b) => b.type === "h2").map((b) => ("text" in b ? b.text : ""));
  const more = POSTS.filter((x) => x.slug !== p.slug).slice(0, 3);
  const strip = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  return (
    <>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "BlogPosting", "@id": `${url}#article`, headline: p.title, description: p.description, abstract: p.summary, url, mainEntityOfPage: url,
          datePublished: p.published, dateModified: p.updated, inLanguage: "en-IN", wordCount: words, about: p.topic, image: `${SITE_URL}/opengraph-image`,
          author: { "@id": `${SITE_URL}/#organization` }, publisher: { "@id": `${SITE_URL}/#organization` },
          ...(p.sources?.length ? { citation: p.sources.map((s) => s.url) } : {}) },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: strip(a) } })) },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: BRAND, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
          { "@type": "ListItem", position: 3, name: p.title, item: url },
        ] },
      ]} />
      <section className="doc-hero"><div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/blog">Blog</Link><span aria-hidden="true">/</span><span>{p.topic}</span></nav>
        <h1>{p.title}</h1>
        <p className="post-meta">By the {BRAND} team · Updated <time dateTime={p.updated}>{fmt(p.updated)}</time> · {minutes} min read</p>
      </div></section>
      <section className="doc"><div className="wrap"><article className="prose">
        <div className="answer-box"><strong>Short answer</strong><p>{p.summary}</p></div>
        {toc.length > 3 && (
          <nav className="toc" aria-label="On this page"><strong>On this page</strong><ul>{toc.map((t) => <li key={t}><a href={`#${slugify(t)}`}>{t}</a></li>)}</ul></nav>
        )}
        <PostBody blocks={p.blocks} />
        <h2 id="faq">Frequently asked questions</h2>
        {p.faq.map(([q, a]) => <div key={q} className="faq-item"><h3>{q}</h3><p><Inline text={a} /></p></div>)}
        {p.sources?.length ? (<><h2 id="sources">Sources</h2><ul>{p.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener">{s.title}</a></li>)}</ul></>) : null}
        <div className="article-cta"><div><h2>See AI calling on your own leads.</h2><p>Book a short, personal demo. No payment needed.</p></div><BookDemo where="article" /></div>
        {more.length > 0 && (<><h2>More guides</h2><ul>{more.map((m) => <li key={m.slug}><Link href={`/blog/${m.slug}`}>{m.title}</Link></li>)}</ul></>)}
      </article></div></section>
    </>
  );
}
