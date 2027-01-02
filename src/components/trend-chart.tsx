"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** One day (or hour) of the chart: `main` is the highlighted part (e.g. answered), `rest` stacks on top (e.g. not answered). */
export type TrendPoint = { key: string; label: string; main: number; rest?: number; highlight?: boolean };

type Props = {
  data: TrendPoint[];
  /** Names for the two parts, shown in the legend and the hover card. Leave `rest` out for a single series. */
  names: { main: string; rest?: string };
  height?: number;
  empty?: string;
};

/**
 * Calls over time: stacked bars with a light grid, a y-axis and a hover card. One chart style for Home and Analytics,
 * so numbers read the same everywhere. Brand green = the part that matters (answered), grey = the rest.
 */
export function TrendChart({ data, names, height = 220, empty = "No calls in this period yet." }: Props) {
  const stacked = names.rest !== undefined;
  const total = data.reduce((s, d) => s + d.main + (d.rest ?? 0), 0);
  if (total === 0) return <div className="flex items-center justify-center rounded-xl bg-[var(--surface-sunken)] text-sm text-[var(--text-body)]" style={{ height }}>{empty}</div>;
  const every = Math.max(1, Math.ceil(data.length / 6));
  return (
    <div>
      <div style={{ height }} className="w-full" role="img" aria-label={`Bar chart. ${data.filter((d) => d.main || d.rest).map((d) => `${d.label}: ${d.main} ${names.main.toLowerCase()}${stacked ? `, ${d.rest ?? 0} ${names.rest!.toLowerCase()}` : ""}`).join(". ")}`}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 560, height }}>
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap="22%" accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
            <XAxis dataKey="key" tickFormatter={(k, i) => (i % every === 0 ? data.find((d) => d.key === k)?.label ?? "" : "")} interval={0} tickLine={false} axisLine={false} height={24} tick={{ fontSize: 12, fill: "var(--text-body)" }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} tick={{ fontSize: 12, fill: "var(--text-body)" }} />
            <Tooltip
              cursor={{ fill: "var(--surface-sunken)" }} isAnimationActive={false} wrapperStyle={{ outline: "none", zIndex: 20 }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as TrendPoint | undefined;
                if (!active || !d) return null;
                return (
                  <div className="min-w-36 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2 text-[13px] leading-5 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.2)]">
                    <p className="mb-1 font-medium text-[var(--text-title)]">{d.label}</p>
                    <Line color="var(--brand)" name={names.main} value={d.main} />
                    {stacked && <Line color="var(--color-slate-300)" name={names.rest!} value={d.rest ?? 0} />}
                  </div>
                );
              }}
            />
            <Bar dataKey="main" stackId="s" maxBarSize={32} isAnimationActive={false} fill="var(--brand)" radius={stacked ? [0, 0, 0, 0] : [4, 4, 0, 0]}
              shape={stacked ? undefined : (p: { x?: number; y?: number; width?: number; height?: number; payload?: TrendPoint }) => <rect x={p.x} y={p.y} width={p.width} height={Math.max(0, p.height ?? 0)} rx={3} fill={p.payload?.highlight === false ? "var(--color-indigo-200)" : "var(--brand)"} />} />
            {stacked && <Bar dataKey="rest" stackId="s" maxBarSize={32} isAnimationActive={false} fill="var(--color-slate-200)" radius={[4, 4, 0, 0]} />}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--text-body)]">
        <Key color="var(--brand)">{names.main}</Key>
        {stacked && <Key color="var(--color-slate-200)">{names.rest}</Key>}
      </div>
    </div>
  );
}

function Line({ color, name, value }: { color: string; name: string; value: number }) {
  return (
    <p className="flex items-center justify-between gap-4 text-[var(--text-body)]">
      <span className="flex items-center gap-2"><i className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />{name}</span>
      <span className="font-medium tabular-nums text-[var(--text-title)]">{value.toLocaleString("en-IN")}</span>
    </p>
  );
}

function Key({ color, children }: { color: string; children: React.ReactNode }) {
  return <span className="flex items-center gap-2"><i className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />{children}</span>;
}
