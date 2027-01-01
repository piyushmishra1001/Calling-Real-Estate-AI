import type { ReactNode } from "react";
import { AgentPanel } from "./AgentPanel";
import { PRICE_FACTS } from "./facts";
import { BookDemo } from "./DemoProvider";
import { JsonLd } from "./JsonLd";
import { BRAND, SITE_URL } from "./config";

/** Shared frame for the smaller public pages: breadcrumb, title, readable column, and a closing call to action. */
export function DocPage({ path, title, lead, children, cta = true, aside = false }: { path: string; title: string; lead?: string; children: ReactNode; cta?: boolean; aside?: boolean }) {
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: BRAND, item: SITE_URL },
        { "@type": "ListItem", position: 2, name: title, item: `${SITE_URL}${path}` },
      ] }} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "WebPage", name: title, url: `${SITE_URL}${path}`, ...(lead ? { description: lead } : {}), isPartOf: { "@type": "WebSite", name: BRAND, url: SITE_URL }, publisher: { "@type": "Organization", name: BRAND, url: SITE_URL } }} />
      <section className="doc-hero"><div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>{title}</span></nav>
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div></section>
      <section className="doc"><div className={`wrap ${aside ? "doc-grid" : ""}`}><div className="prose">
        {children}
        {cta && <div className="article-cta"><div><h2>See it on your own leads.</h2><p>Book a short, personal demo. No payment needed.</p></div><BookDemo where="article" /></div>}
      </div>
      {aside && <aside className="doc-side" aria-label="Hear the agents and see the price">
        <div className="side-box"><h2>Hear the agents</h2><AgentPanel /></div>
        <div className="side-box"><h2>Pay only for talk time</h2><dl className="facts">{PRICE_FACTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><BookDemo className="btn btn-primary btn-block" where="aside" /></div>
      </aside>}
      </div></section>
    </>
  );
}
