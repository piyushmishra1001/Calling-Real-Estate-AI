import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { POSTS, postBySlug } from "@/content/blog";
import { BookDemo } from "@/components/site/DemoProvider";
import { JsonLd } from "@/components/site/JsonLd";
import { Inline, PostBody, fmtDate, readMinutes, slugify } from "@/components/site/blog/PostBody";
import { BRAND, SITE_URL } from "@/components/site/config";
import { pageMetadata } from "@/components/site/metadata";

export const dynamicParams = false;
export function generateStaticParams() { return POSTS.map((p) => ({ slug: p.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = postBySlug((await params).slug);
  if (!p) return {};
  const base = pageMetadata({ path: `/blog/${p.slug}`, title: p.metaTitle ?? p.title, description: p.description });
  // The share image comes from ./opengraph-image.tsx; file-based images override these fields.
  const { images: _og, ...og } = base.openGraph ?? {};
  const { images: _tw, ...tw } = base.twitter ?? {};
  void _og; void _tw;
  return { ...base, openGraph: { ...og, type: "article", publishedTime: p.published, modifiedTime: p.updated, authors: [BRAND] }, twitter: tw };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = postBySlug((await params).slug);
  if (!p) notFound();
  const url = `${SITE_URL}/blog/${p.slug}`;
  const { words, minutes } = readMinutes(p);
  const toc = p.blocks.filter((b) => b.type === "h2").map((b) => ("text" in b ? b.text : ""));
  const related = [...POSTS.filter((x) => x.slug !== p.slug && x.category === p.category), ...POSTS.filter((x) => x.slug !== p.slug && x.category !== p.category)].slice(0, 4);
  const strip = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  return (
    <section className="blog post"><div className="wrap">
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "BlogPosting", "@id": `${url}#article`, headline: p.title, description: p.description, abstract: p.summary, url, mainEntityOfPage: url,
          datePublished: p.published, dateModified: p.updated, inLanguage: "en-IN", wordCount: words, about: p.topic, articleSection: p.category, image: `${SITE_URL}/opengraph-image`,
          author: { "@id": `${SITE_URL}/#organization` }, publisher: { "@id": `${SITE_URL}/#organization` },
          ...(p.sources?.length ? { citation: p.sources.map((s) => s.url) } : {}) },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: strip(a) } })) },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: BRAND, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
          { "@type": "ListItem", position: 3, name: p.title, item: url },
        ] },
      ]} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/blog">Blog</Link><span aria-hidden="true">/</span><span>{p.category}</span></nav>
      <div className="post-layout">
        <article className="post-main">
          <h1 className="post-h1">{p.title}</h1>
          <p className="post-meta"><span className="blog-tag">{p.category}</span><span>By the {BRAND} team</span><span aria-hidden="true">·</span><span>{minutes} min read</span><span aria-hidden="true">·</span><time dateTime={p.updated}>{fmtDate(p.updated)}</time></p>
          <div className="prose">
            <div className="answer-box"><strong>Summary</strong><p>{p.summary}</p></div>
            {toc.length > 3 && (
              <nav className="toc" aria-label="On this page"><strong>On this page</strong><ul>{toc.map((t) => <li key={t}><a href={`#${slugify(t)}`}>{t}</a></li>)}</ul></nav>
            )}
            <PostBody blocks={p.blocks} />
            <h2 id="faq">Frequently asked questions</h2>
            {p.faq.map(([q, a]) => <div key={q} className="faq-item"><h3>{q}</h3><p><Inline text={a} /></p></div>)}
            {p.sources?.length ? (<><h2 id="sources">Sources</h2><ul>{p.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener">{s.title}</a></li>)}</ul></>) : null}
          </div>
        </article>
        <aside className="post-side">
          <div className="side-cta">
            <strong>Try AI calling on your own leads</strong>
            <p>Riya, Arjun and Meera call your enquiries in 11 Indian languages and hand warm leads to your team.</p>
            <BookDemo className="btn btn-primary" where="blog-sidebar" />
          </div>
          {related.length > 0 && (
            <div className="side-list">
              <strong>Related guides</strong>
              <ul>{related.map((r) => (
                <li key={r.slug}><Link className="box-link" href={`/blog/${r.slug}`}><span>{r.title}</span><small>{readMinutes(r).minutes} min read · {fmtDate(r.updated)}</small></Link></li>
              ))}</ul>
            </div>
          )}
        </aside>
      </div>
    </div></section>
  );
}
