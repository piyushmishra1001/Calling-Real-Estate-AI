"use client";

import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis } from "recharts";

/** Stacked bars with a hover card. Adapted from Tremor's BarChart (Apache-2.0, see THIRD_PARTY_NOTICES.md). */
export type BarRow = { key: string; label: string; total: number; main: number; rest: number; text: string; title: string; lines: string[]; tone: "brand" | "soft" };

const FILL = { brand: "var(--brand)", soft: "var(--color-indigo-200)", rest: "var(--color-slate-300)" };
type Shape = { x?: number; y?: number; width?: number; height?: number; payload?: BarRow };

/** Only the top of the stack is rounded. */
function Rect({ x = 0, y = 0, width = 0, height = 0, fill, top }: Shape & { fill: string; top: boolean }) {
  if (height <= 0) return null;
  const r = top ? Math.min(3, height, width / 2) : 0;
  return <path fill={fill} d={`M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`} />;
}

export function TremorBars({ rows, label }: { rows: BarRow[]; label: string }) {
  return (
    <div className="h-36 w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height: 144 }}>
        <BarChart data={rows} margin={{ top: 18, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%" accessibilityLayer={false}>
          <XAxis dataKey="key" tickFormatter={(k) => rows.find((r) => r.key === k)?.label ?? ""} interval={0} tickLine={false} axisLine={{ stroke: "var(--border-subtle)" }} padding={{ left: 6, right: 6 }} height={22} tick={{ fontSize: 11, fill: "var(--text-body)" }} />
          <Tooltip
            cursor={{ fill: "var(--color-slate-200)", opacity: 0.45 }} isAnimationActive={false} wrapperStyle={{ outline: "none", zIndex: 20 }}
            content={({ active, payload }) => {
              const r = payload?.[0]?.payload as BarRow | undefined;
              return active && r ? (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                  <p className="font-medium text-[var(--text-title)]">{r.title}</p>
                  {r.lines.map((l) => <p key={l} className="mt-0.5 text-[var(--text-body)]">{l}</p>)}
                </div>
              ) : null;
            }}
          />
          <Bar dataKey="main" stackId="s" maxBarSize={36} isAnimationActive={false} shape={(p: Shape) => <Rect {...p} fill={FILL[p.payload?.tone ?? "brand"]} top={!p.payload?.rest} />} />
          <Bar dataKey="rest" stackId="s" maxBarSize={36} isAnimationActive={false} shape={(p: Shape) => <Rect {...p} fill={FILL.rest} top />}>
            <LabelList dataKey="text" position="top" offset={5} fontSize={11} fontWeight={500} fill="var(--text-title)" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
