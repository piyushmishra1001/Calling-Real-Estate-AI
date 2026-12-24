/** Simple labelled bar chart: the value sits on each bar, the label under it, so it reads without hovering. */
export function Bars({ items, max, single = false, format, empty = "No calls in this period." }: { items: { key: string; label: string; show: boolean; value: number; inner?: number; tip: string; highlight?: boolean }[]; max: number; single?: boolean; format?: (n: number) => string; empty?: string }) {
  const H = 96;
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="flex items-end gap-1" role="img" aria-label="Bar chart">
      {items.map((d) => {
        const h = d.value ? Math.max(4, Math.round((d.value / max) * H)) : 2;
        const ih = d.inner && d.value ? Math.round((d.inner / d.value) * h) : 0;
        return (
          <div key={d.key} className="flex min-w-0 flex-1 flex-col items-center" title={d.tip}>
            <div className="mb-0.5 text-[11px] font-medium leading-4 text-[var(--text-title)]">{d.value ? (format ? format(d.value) : d.value) : ""}</div>
            <div className="flex w-full max-w-9 flex-col justify-end" style={{ height: H }}>
              <div className={`flex w-full flex-col justify-end rounded-t ${single ? (d.highlight ? "bg-[var(--brand)]" : "bg-emerald-300") : "bg-slate-300"} ${d.value ? "" : "bg-slate-200"}`} style={{ height: h }}>
                {!single && ih > 0 && <div className="w-full rounded-t bg-[var(--brand)]" style={{ height: ih }} />}
              </div>
            </div>
            <div className="mt-1 h-4 whitespace-nowrap text-[11px] leading-4 text-slate-500">{d.show ? d.label : ""}</div>
          </div>
        );
      })}
    </div>
  );
}
