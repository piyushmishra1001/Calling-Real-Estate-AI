import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type Err = { code: string; message: string };

/** A tiny in-memory stand-in for the parts of the Supabase client these tests use. `missing` lists tables or columns that do not exist yet. */
export function fakeDb(tables: Record<string, Row[]>, opts: { missing?: string[]; failInsert?: Set<string> } = {}) {
  let n = 0;
  const from = (table: string) => {
    const rows = (tables[table] ??= []);
    const where: ((r: Row) => boolean)[] = [];
    let op: "select" | "insert" | "update" | "upsert" = "select", cols = "", values: Row = {}, conflict = "", ignore = false;
    const run = (): { data: Row[] | null; error: Err | null } => {
      const gone = (opts.missing ?? []).find((m) => m === table || cols.includes(m) || m in values);
      if (gone) return { data: null, error: { code: "42703", message: `${gone} does not exist` } };
      if (op === "insert" || op === "upsert") {
        if (opts.failInsert?.has(table)) return { data: null, error: { code: "XX000", message: "insert failed" } };
        const old = op === "upsert" ? rows.find((r) => conflict.split(",").every((k) => r[k] === values[k])) : undefined;
        if (old) { if (ignore) return { data: [], error: null }; Object.assign(old, values); return { data: [old], error: null }; }
        const row = { id: `row-${++n}`, ...values }; rows.push(row); return { data: [row], error: null };
      }
      const hit = rows.filter((r) => where.every((w) => w(r)));
      if (op === "update") hit.forEach((r) => Object.assign(r, values));
      const only = /^[\w, ]+$/.test(cols) ? cols.split(",").map((c) => c.trim()) : null; // plain column lists return just those columns
      return { data: only ? hit.map((r) => Object.fromEntries(only.filter((c) => c in r).map((c) => [c, r[c]]))) : hit, error: null };
    };
    const like = (p: string) => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`);
    const q = {
      select(c = "") { cols = c; return q; },
      insert(v: Row) { op = "insert"; values = v; return q; },
      update(v: Row) { op = "update"; values = v; return q; },
      upsert(v: Row, o: { onConflict: string; ignoreDuplicates?: boolean }) { op = "upsert"; values = v; conflict = o.onConflict; ignore = !!o.ignoreDuplicates; return q; },
      eq(k: string, v: unknown) { where.push((r) => r[k] === v); return q; },
      like(k: string, p: string) { where.push((r) => like(p).test(String(r[k]))); return q; },
      in(k: string, v: unknown[]) { where.push((r) => v.includes(r[k])); return q; },
      gte(k: string, v: string) { where.push((r) => String(r[k]) >= v); return q; },
      limit() { return q; },
      async maybeSingle() { const r = run(); return { data: r.data?.[0] ?? null, error: r.error }; },
      then<T>(ok: (r: ReturnType<typeof run>) => T) { return Promise.resolve(run()).then(ok); },
    };
    return q;
  };
  return { from, tables } as unknown as SupabaseClient & { tables: Record<string, Row[]> };
}
