import Link from "next/link";
import { Pop } from "./pop";
import { btn, btnGhost, input, label } from "./ui";

export type FilterField = {
  name: string; label: string; value: string;
  /** Choices as [value, text]. Leave out for a date field. */
  options?: [string, string][];
  /** The value that means "not filtered". Its tag stays visible but cannot be removed when `pinned`. */
  none?: string; pinned?: boolean;
  /** Show this field only while another field has a given choice. */
  onlyWhen?: string;
};

/** One row for every list that can be filtered: a search box, one Filters button, and a tag for each filter that is on. */
export function FilterBar({ path, search, fields }: { path: string; search?: { name: string; value: string; placeholder: string }; fields: FilterField[] }) {
  const on = fields.filter((f) => f.value !== (f.none ?? ""));
  const text = (f: FilterField) => f.options?.find(([v]) => v === f.value)?.[1] ?? `${f.label}: ${f.value}`;
  const without = (name: string) => {
    const q = new URLSearchParams();
    if (search?.value) q.set(search.name, search.value);
    for (const f of on) if (f.name !== name && f.onlyWhen !== name) q.set(f.name, f.value);
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  };
  const tags = fields.filter((f) => on.includes(f) || f.pinned);
  return (
    <form method="get" action={path} className="mb-4 flex flex-wrap items-center gap-2">
      {search && (
        <div className="relative min-w-0 flex-1 sm:max-w-xs sm:flex-none sm:basis-80">
          <i className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-body)]" aria-hidden="true" />
          <input type="search" name={search.name} defaultValue={search.value} placeholder={search.placeholder} aria-label={search.placeholder} enterKeyHint="search" className={input + " !pl-9"} />
        </div>
      )}
      <Pop label={on.length ? `Filters (${on.length})` : "Filters"} title="Filters" icon="ri-equalizer-line" className={btnGhost}>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.name} className={f.onlyWhen ? "only-custom" : undefined}>
              <label className={label} htmlFor={`f-${f.name}`}>{f.label}</label>
              {f.options
                ? <select id={`f-${f.name}`} name={f.name} defaultValue={f.value} className={input}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                : <input id={`f-${f.name}`} type="date" name={f.name} defaultValue={f.value} className={input} />}
            </div>
          ))}
        </div>
        <div className="mt-5 flex gap-2"><button className={btn + " flex-1 sm:flex-none"}>Show results</button><Link href={path} className={btnGhost}>Clear all</Link></div>
      </Pop>
      {tags.length > 0 && (
        <ul className={`flex flex-wrap gap-2 sm:basis-auto ${search ? "basis-full" : ""}`} aria-label="Filters that are on">
          {tags.map((f) => (
            <li key={f.name} className="inline-flex h-8 items-center rounded-full bg-[var(--brand-soft)] pl-3 pr-3 text-sm text-[var(--text-title)] has-[a]:pr-1">
              {text(f)}
              {on.includes(f) && <Link href={without(f.name)} aria-label={`Remove filter: ${text(f)}`} className="ml-1 inline-flex size-6 items-center justify-center rounded-full text-[var(--brand)] hover:!bg-white"><i className="ri-close-line" aria-hidden="true" /></Link>}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
