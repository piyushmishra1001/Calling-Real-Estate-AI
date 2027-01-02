/** Plain-language agent training: validation, and the shape sent to the voice worker. Pure, so it is unit tested. */

export const AGENTS = ["riya", "arjun", "meera"] as const;
export type Agent = (typeof AGENTS)[number];
export const LANGS = [["en-IN", "English"], ["hi-IN", "Hindi"], ["mr-IN", "Marathi"], ["kn-IN", "Kannada"], ["gu-IN", "Gujarati"], ["bn-IN", "Bengali"], ["ta-IN", "Tamil"], ["te-IN", "Telugu"], ["ml-IN", "Malayalam"], ["pa-IN", "Punjabi"], ["od-IN", "Odia"], ["as-IN", "Assamese"], ["ne-IN", "Nepali"]] as const;
export type Lang = (typeof LANGS)[number][0];

export type Example = { customer: string; riya: string };
export type Training = {
  intro_line: string; tone_notes: string; dos: string; donts: string; pricing_reply: string; handover_line: string;
  meeting_options: string; agent: Agent; language: Lang; hours_start: number; hours_end: number; cutoff_minutes: number; examples: Example[];
};

export const LIMITS = { intro_line: 300, tone_notes: 600, dos: 900, donts: 900, pricing_reply: 600, handover_line: 600, meeting_options: 80, customer: 200, riya: 300, examples: 8 } as const;
export const DEFAULTS: Training = {
  intro_line: "", tone_notes: "", dos: "", donts: "", pricing_reply: "", handover_line: "",
  meeting_options: "a Google Meet or a phone call", agent: "riya", language: "en-IN", hours_start: 10, hours_end: 19, cutoff_minutes: 17 * 60 + 30, examples: [],
};
const PLACEHOLDERS = new Set(["name", "company", "project"]);

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** "17:30" -> 1050 minutes. */
export function timeToMinutes(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}
export const minutesToTime = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

export type Parsed = { ok: true; value: Training } | { ok: false; error: string };

export function parseTraining(form: FormData): Parsed {
  const intro = clean(form.get("intro_line"), LIMITS.intro_line);
  const bad = [...intro.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((k) => !PLACEHOLDERS.has(k));
  if (bad.length) return { ok: false, error: `The first line can only use {name}, {company} and {project}. Please remove {${bad[0]}}.` };
  const start = Number(form.get("hours_start")), end = Number(form.get("hours_end"));
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > 23 || end < 1 || end > 24 || end <= start) {
    return { ok: false, error: "Working hours: the finish time must be after the start time." };
  }
  const cutoff = timeToMinutes(String(form.get("cutoff_time") ?? ""));
  if (cutoff === null) return { ok: false, error: "Enter the 'offer tomorrow after' time like 17:30." };
  const agent = String(form.get("agent") ?? "riya");
  const language = String(form.get("language") ?? "en-IN");
  if (!(AGENTS as readonly string[]).includes(agent)) return { ok: false, error: "Choose one of the listed voices." };
  if (!LANGS.some(([c]) => c === language)) return { ok: false, error: "Choose one of the listed languages." };
  const examples: Example[] = [];
  for (let i = 0; i < LIMITS.examples; i++) {
    const customer = clean(form.get(`ex_customer_${i}`), LIMITS.customer), riya = clean(form.get(`ex_riya_${i}`), LIMITS.riya);
    if (customer && riya) examples.push({ customer, riya });
    else if (customer || riya) return { ok: false, error: `Example ${i + 1}: fill in both what the customer says and what Riya should reply, or clear both.` };
  }
  return {
    ok: true,
    value: {
      intro_line: intro, tone_notes: clean(form.get("tone_notes"), LIMITS.tone_notes), dos: clean(form.get("dos"), LIMITS.dos), donts: clean(form.get("donts"), LIMITS.donts),
      pricing_reply: clean(form.get("pricing_reply"), LIMITS.pricing_reply), handover_line: clean(form.get("handover_line"), LIMITS.handover_line),
      meeting_options: clean(form.get("meeting_options"), LIMITS.meeting_options) || DEFAULTS.meeting_options,
      agent: agent as Agent, language: language as Lang, hours_start: start, hours_end: end, cutoff_minutes: cutoff, examples,
    },
  };
}

/** What the voice worker receives. Empty fields are dropped so defaults apply. */
export function toWorker(t: Partial<Training> | null | undefined): Partial<Training> {
  if (!t) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(t)) {
    if (k === "agent" || k === "language") continue; // sent as top-level call settings, not as training text
    if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    out[k] = v;
  }
  return out as Partial<Training>;
}

// --- Closer: an agent that may offer up to three approved plans and ask for the decision ---

export const ROLES = ["validator", "closer"] as const;
export type Role = (typeof ROLES)[number];
/** `price` is the exact wording to say aloud, for example "five rupees per minute". */
export type Plan = { name: string; price: string; description: string };
export const PLAN_LIMITS = { plans: 3, name: 40, price: 80, description: 200 } as const;
export type Closer = { agent_role: Role; closer_plans: Plan[] };

export function parseCloser(form: FormData): { ok: true; value: Closer } | { ok: false; error: string } {
  const role = String(form.get("agent_role") ?? "validator");
  if (!(ROLES as readonly string[]).includes(role)) return { ok: false, error: "Choose Validator or Closer." };
  const plans: Plan[] = [];
  for (let i = 0; i < PLAN_LIMITS.plans; i++) {
    const p = { name: clean(form.get(`plan_name_${i}`), PLAN_LIMITS.name), price: clean(form.get(`plan_price_${i}`), PLAN_LIMITS.price), description: clean(form.get(`plan_description_${i}`), PLAN_LIMITS.description) };
    if (!p.name && !p.price && !p.description) continue;
    if (!p.name || !p.price || !p.description) return { ok: false, error: `Plan ${i + 1}: fill in the name, the price and the description, or clear all three.` };
    if (plans.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) return { ok: false, error: `Two plans are called "${p.name}". Give each plan its own name.` };
    plans.push(p);
  }
  return { ok: true, value: { agent_role: role as Role, closer_plans: plans } };
}

/** Saved plans, keeping only complete ones. Anything unexpected in the database is dropped, never guessed. */
export function savedPlans(v: unknown): Plan[] {
  if (!Array.isArray(v)) return [];
  const out: Plan[] = [];
  for (const x of v as Record<string, unknown>[]) {
    const p = { name: clean(x?.name, PLAN_LIMITS.name), price: clean(x?.price, PLAN_LIMITS.price), description: clean(x?.description, PLAN_LIMITS.description) };
    if (p.name && p.price && p.description && !out.some((y) => y.name.toLowerCase() === p.name.toLowerCase())) out.push(p);
  }
  return out.slice(0, PLAN_LIMITS.plans);
}

/** Call settings for the worker. Empty (a validator) unless the role is closer AND at least one plan is saved; also when the columns do not exist yet. */
export function closerForWorker(row: { agent_role?: unknown; closer_plans?: unknown } | null | undefined): { agent_role: "closer"; plans: Plan[] } | Record<string, never> {
  const plans = savedPlans(row?.closer_plans);
  return row?.agent_role === "closer" && plans.length ? { agent_role: "closer", plans } : {};
}

/** True when a save or read failed only because the database update has not been run yet. */
export const isMissingColumnOrTable = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (["42703", "42P01", "PGRST204", "PGRST205"].includes(String(e.code)) || /schema cache|does not exist/i.test(String(e.message ?? "")));

// --- Wording suggestions from the nightly practice run ---

export const TUNABLE = ["tone_notes", "dos", "donts", "handover_line", "examples"] as const;
export type Wording = Pick<Training, (typeof TUNABLE)[number]>;
const TUNABLE_LABELS: Record<(typeof TUNABLE)[number], string> = { tone_notes: "How she sounds", dos: "Always do", donts: "Never do", handover_line: "When the customer is interested", examples: "Examples" };

/** Only the five style fields, cleaned and within the same limits as the form. Anything else in a proposal is ignored. */
export function wordingOf(v: unknown): Wording {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const examples = (Array.isArray(o.examples) ? (o.examples as Record<string, unknown>[]) : [])
    .map((e) => ({ customer: clean(e?.customer, LIMITS.customer), riya: clean(e?.riya, LIMITS.riya) })).filter((e) => e.customer && e.riya).slice(0, LIMITS.examples);
  return { tone_notes: clean(o.tone_notes, LIMITS.tone_notes), dos: clean(o.dos, LIMITS.dos), donts: clean(o.donts, LIMITS.donts), handover_line: clean(o.handover_line, LIMITS.handover_line), examples };
}
export const sameWording = (a: unknown, b: unknown) => JSON.stringify(wordingOf(a)) === JSON.stringify(wordingOf(b));

const shown = (v: Wording[keyof Wording]) => (typeof v === "string" ? v : v.map((e) => `"${e.customer}" → "${e.riya}"`).join(" · ")) || "(empty)";
/** What would change, in words for the screen. */
export function wordingChanges(before: unknown, after: unknown): { label: string; from: string; to: string }[] {
  const a = wordingOf(before), b = wordingOf(after);
  return TUNABLE.filter((k) => shown(a[k]) !== shown(b[k])).map((k) => ({ label: TUNABLE_LABELS[k], from: shown(a[k]), to: shown(b[k]) }));
}
