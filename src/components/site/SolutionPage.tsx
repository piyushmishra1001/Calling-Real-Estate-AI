import type { Metadata } from "next";
import { DocPage } from "./DocPage";
import { JsonLd } from "./JsonLd";
import { BRAND, SITE_URL } from "./config";
import { pageMetadata } from "./metadata";

export type Solution = {
  path: string; title: string; metaTitle: string; description: string; lead: string; serviceType: string;
  sections: { h: string; p?: string; items?: [string, string][] }[];
  qa: [string, string][];
  related: [string, string][];
};

export function solutionMetadata(s: Solution): Metadata {
  return pageMetadata({ path: s.path, title: s.metaTitle, description: s.description });
}

/** Template for the public solution pages. Keeps copy in the page files and markup in one place. */
export function SolutionPage({ s }: { s: Solution }) {
  return (
    <DocPage path={s.path} title={s.title} lead={s.lead} aside>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "Service", name: `${BRAND}: ${s.title}`, serviceType: s.serviceType, areaServed: "IN", provider: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: BRAND, url: SITE_URL }, url: `${SITE_URL}${s.path}` },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: s.qa.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
      ]} />
      {s.sections.map((x) => (
        <div key={x.h}>
          <h2>{x.h}</h2>
          {x.p && <p>{x.p}</p>}
          {x.items && <ul className="points">{x.items.map(([b, t]) => <li key={b}><strong>{b}</strong> {t}</li>)}</ul>}
        </div>
      ))}
      <h2>Common questions</h2>
      <div className="faq-list">{s.qa.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<span aria-hidden="true" /></summary><p>{a}</p></details>)}</div>
      <h2>Related</h2>
      <ul className="related-grid">{s.related.filter(([href]) => href !== "/" && href !== s.path).map(([href, label]) => <li key={href}><a className="box-link" href={href}><span>{label}</span><span aria-hidden="true">→</span></a></li>)}</ul>
    </DocPage>
  );
}
