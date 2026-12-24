import type { ReactNode } from "react";
import type { Block } from "@/content/blog/types";

/** Renders **bold** and [text](href) inside a line of text. Everything else is plain text. */
export function Inline({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={m.index}>{m[1]}</strong>);
    else {
      const href = m[3];
      const external = /^https?:\/\//.test(href);
      out.push(<a key={m.index} href={href} {...(external ? { target: "_blank", rel: "noopener" } : {})}>{m[2]}</a>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export function PostBody({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.type) {
          case "p": return <p key={i}><Inline text={b.text} /></p>;
          case "h2": return <h2 key={i} id={slugify(b.text)}>{b.text}</h2>;
          case "h3": return <h3 key={i}>{b.text}</h3>;
          case "ul": return <ul key={i}>{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ul>;
          case "ol": return <ol key={i} className="steps-list">{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ol>;
          case "note": return <p key={i} className="note"><Inline text={b.text} /></p>;
          case "table": return (
            <div key={i} className="table-wrap"><table>
              <thead><tr>{b.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => k === 0 ? <th key={k} scope="row"><Inline text={c} /></th> : <td key={k}><Inline text={c} /></td>)}</tr>)}</tbody>
            </table></div>
          );
          case "script": return (
            <dl key={i} className="script">{b.lines.map(([who, said], j) => <div key={j}><dt>{who}</dt><dd><Inline text={said} /></dd></div>)}</dl>
          );
        }
      })}
    </>
  );
}

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Plain text of a post, for word counts. */
export function plainText(blocks: Block[]) {
  return blocks.map((b) => ("text" in b ? b.text : "items" in b ? b.items.join(" ") : b.type === "table" ? b.rows.flat().join(" ") : b.lines.map((l) => l[1]).join(" "))).join(" ");
}

/** Reading time in minutes, at about 200 words a minute. */
export function readMinutes(p: { blocks: Block[]; faq: [string, string][] }) {
  const words = plainText(p.blocks).split(/\s+/).length + p.faq.flat().join(" ").split(/\s+/).length;
  return { words, minutes: Math.max(2, Math.round(words / 200)) };
}

export const fmtDate = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
