/**
 * Blog posts are plain data, so adding one is a new file plus one line in ./index.ts.
 * Inline text supports **bold** and [link text](/path or https://url).
 */
export type Block =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "note"; text: string }
  /** A script or dialogue: each line is [speaker, words]. */
  | { type: "script"; lines: [string, string][] };

export type Post = {
  slug: string;
  /** Page heading. */
  title: string;
  /** Search title, under about 60 characters including " | CallWale AI". Defaults to title. */
  metaTitle?: string;
  /** Search description, 120 to 160 characters. */
  description: string;
  /** Two or three sentences that answer the post's main question directly. Shown first, and the part AI search quotes. */
  summary: string;
  /** ISO dates. */
  published: string;
  updated: string;
  /** Shown as the card tag and used for the category filter. Keep to the existing set where possible: AI calling, Compliance, Education, Lending, Insurance. */
  category: string;
  /** Main search phrase, used for internal linking and llms.txt. */
  topic: string;
  /** Industry page slugs this post supports (see industry-pages.ts). */
  industries?: string[];
  blocks: Block[];
  faq: [string, string][];
  sources?: { title: string; url: string }[];
};
