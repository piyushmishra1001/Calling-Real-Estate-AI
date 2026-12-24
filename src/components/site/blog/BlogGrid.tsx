"use client";

import Link from "next/link";
import { useState } from "react";
import { Cover } from "./Cover";

export type Card = { slug: string; title: string; category: string; date: string; dateLabel: string; minutes: number };

/** Category pills and an even three-column grid. Every post is in the HTML; the pills only hide cards. */
export function BlogGrid({ cards }: { cards: Card[] }) {
  const cats = ["Latest", ...Array.from(new Set(cards.map((c) => c.category)))];
  const [cat, setCat] = useState("Latest");
  const shown = cat === "Latest" ? cards : cards.filter((c) => c.category === cat);
  return (
    <>
      <div className="blog-pills" role="tablist" aria-label="Filter by topic">
        {cats.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={c === cat} className={c === cat ? "on" : ""} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      <ul className="blog-grid">
        {shown.map((c) => (
          <li key={c.slug}>
            <Link href={`/blog/${c.slug}`} className="blog-card box-link">
              <span className="blog-tag">{c.category}</span>
              <Cover />
              <h2>{c.title}</h2>
              <p className="blog-card-meta"><time dateTime={c.date}>{c.dateLabel}</time><span aria-hidden="true">·</span>{c.minutes} min read</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
