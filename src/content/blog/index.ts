import type { Post } from "./types";
import { post as whatIsAiCalling } from "./what-is-ai-calling";
import { post as traiRules } from "./trai-rules-ai-calling";
import { post as admissionScript } from "./admission-enquiry-call-script";
import { post as loanQuestions } from "./loan-lead-qualification-questions";

/** Every published post. To publish one: add its file, import it here, add it to this list. */
const ALL: Post[] = [whatIsAiCalling, traiRules, admissionScript, loanQuestions];

/** Newest first. Posts dated in the future stay hidden until that day. */
export const POSTS: Post[] = ALL
  .filter((p) => p.published <= new Date().toISOString().slice(0, 10))
  .sort((a, b) => (a.published === b.published ? a.title.localeCompare(b.title) : b.published.localeCompare(a.published)));

export const postBySlug = (slug: string) => POSTS.find((p) => p.slug === slug);
export const postsForIndustry = (slug: string) => POSTS.filter((p) => p.industries?.includes(slug));
