import { TremorBars } from "@/components/tremor-bars";

type Item = { key: string; label: string; show: boolean; value: number; inner?: number; tip: string; highlight?: boolean };

/** Labelled bar chart: the value sits on each bar, so it reads without hovering; hovering shows the detail. */
export function Bars({ items, single = false, format, empty = "No calls in this period." }: { items: Item[]; single?: boolean; format?: (n: number) => string; empty?: string }) {
  if (!items.some((d) => d.value > 0)) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  const rows = items.map((d) => {
    const main = single ? d.value : d.inner ?? 0;
    const [title, detail = ""] = d.tip.split(": ");
    return { key: d.key, label: d.show ? d.label : "", total: d.value, main, rest: d.value - main, text: d.value ? (format ? format(d.value) : String(d.value)) : "", title, lines: detail.split(", ").filter(Boolean), tone: single && !d.highlight ? "soft" as const : "brand" as const };
  });
  return <TremorBars rows={rows} label={`Bar chart. ${items.filter((d) => d.value).map((d) => d.tip).join(". ")}`} />;
}

/** Ranked horizontal bars, adapted from Tremor's BarList (Apache-2.0, see THIRD_PARTY_NOTICES.md). */
export function BarList({ items }: { items: { key: string; name: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-1.5 text-sm">
      {[...items].sort((a, b) => b.value - a.value).map((i) => (
        <li key={i.key} className="flex items-center gap-3">
          <span className="relative flex h-7 min-w-0 flex-1 items-center">
            <span className="absolute inset-y-0 left-0 rounded bg-[var(--v-brand-soft)]" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} aria-hidden="true" />
            <span className="relative truncate px-2 text-[var(--text-title)]">{i.name}</span>
          </span>
          <span className="w-10 text-right font-medium tabular-nums text-[var(--text-title)]">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}
