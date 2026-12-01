import { useMemo, useState } from "react";
import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import { fmtMoney, splitLine } from "@/lib/tracker-calc";
import type { CostLine } from "@/lib/tracker-types";

type Basis = "paid" | "owed" | "projected";

const BASES: { key: Basis; label: string; help: string }[] = [
  { key: "paid", label: "Paid", help: "Money actually paid so far." },
  { key: "owed", label: "Paid + owed", help: "Paid so far plus what is still owed on committed costs. Estimates are left out." },
  { key: "projected", label: "Projected", help: "Paid + owed, plus open estimates. Each line counts once, so estimates and commitments are never added together." },
];

// Eight distinguishable slice colors; anything past the seventh category is grouped.
const COLORS = [
  "oklch(0.48 0.09 245)", // steel blue
  "oklch(0.74 0.07 235)", // soft blue
  "oklch(0.3 0.01 250)", // near black
  "oklch(0.62 0.015 250)", // slate gray
  "oklch(0.62 0.07 195)", // muted teal
  "oklch(0.72 0.09 75)", // muted sand
  "oklch(0.58 0.07 300)", // dusty violet
  "oklch(0.84 0.01 250)", // light gray
];
const MAX_SLICES = 7;

function amountFor(line: CostLine, basis: Basis): number {
  const s = splitLine(line);
  if (basis === "paid") return s.paid;
  if (basis === "owed") return s.paid + s.committedOpen;
  return s.projected;
}

export function CategoryPie({ costs, currency }: { costs: CostLine[]; currency: string }) {
  const [basis, setBasis] = useState<Basis>("paid");

  const { slices, total } = useMemo(() => {
    const by = new Map<string, number>();
    for (const l of costs) {
      const v = amountFor(l, basis);
      if (v > 0) by.set(l.category || "Uncategorized", (by.get(l.category || "Uncategorized") ?? 0) + v);
    }
    const sorted = [...by.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, MAX_SLICES);
    const rest = sorted.slice(MAX_SLICES);
    const restSum = rest.reduce((s, [, v]) => s + v, 0);
    const list = top.map(([name, value]) => ({ name, value, detail: "" }));
    if (restSum > 0) list.push({ name: `${rest.length} more categories`, value: restSum, detail: rest.map(([n]) => n).join(", ") });
    return { slices: list.map((s, i) => ({ ...s, color: COLORS[i % COLORS.length] })), total: sorted.reduce((s, [, v]) => s + v, 0) };
  }, [costs, basis]);

  const config: ChartConfig = Object.fromEntries(slices.map((s) => [s.name, { label: s.name, color: s.color }]));
  const pct = (v: number) => (total > 0 ? `${Math.round((v / total) * 100)}%` : "");
  const current = BASES.find((b) => b.key === basis)!;

  return (
    <section aria-labelledby="cat-pie-h" className="rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="cat-pie-h" className="text-lg font-semibold">Spend by category</h2>
          <p className="text-sm text-muted-foreground">{current.help}</p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="What to count">
          {BASES.map((b) => (
            <Button key={b.key} size="sm" variant={basis === b.key ? "default" : "outline"} aria-pressed={basis === b.key} onClick={() => setBasis(b.key)}>
              {b.label}
            </Button>
          ))}
        </div>
      </div>

      {slices.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm">
          {basis === "paid" ? "No payments recorded yet." : basis === "owed" ? "No payments or committed costs recorded yet." : "No cost amounts entered yet."}
        </p>
      ) : (
        <div className="mt-4 grid items-center gap-6 md:grid-cols-[minmax(0,18rem)_1fr]">
          <ChartContainer config={config} className="mx-auto aspect-square w-full max-w-72" aria-hidden="true">
            <PieChart>
              <ChartTooltip
                content={({ active, payload }) => {
                  const p = active && payload?.[0] ? (payload[0].payload as (typeof slices)[number]) : null;
                  if (!p) return null;
                  return (
                    <div className="rounded-md border bg-background px-2.5 py-1.5 text-xs shadow-md">
                      <p className="font-medium">{p.name}</p>
                      <p className="tabular-nums">{fmtMoney(p.value, currency)} · {pct(p.value)}</p>
                      {p.detail && <p className="max-w-56 text-muted-foreground">{p.detail}</p>}
                    </div>
                  );
                }}
              />
              <Pie data={slices} dataKey="value" nameKey="name" innerRadius="45%" outerRadius="90%" paddingAngle={slices.length > 1 ? 1 : 0} strokeWidth={1} isAnimationActive={false}>
                {slices.map((s) => <Cell key={s.name} fill={s.color} className="stroke-background" />)}
              </Pie>
            </PieChart>
          </ChartContainer>

          <table className="w-full text-sm">
            <caption className="sr-only">Spend by category, {current.label}, total {fmtMoney(total, currency)}</caption>
            <thead className="sr-only">
              <tr><th scope="col">Category</th><th scope="col">Amount</th><th scope="col">Share</th></tr>
            </thead>
            <tbody>
              {slices.map((s) => (
                <tr key={s.name} className="border-b last:border-0">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                    <span className="flex items-start gap-2">
                      <span className="mt-1 size-3 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                      <span>
                        {s.name}
                        {s.detail && <span className="block text-xs text-muted-foreground">{s.detail}</span>}
                      </span>
                    </span>
                  </th>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{fmtMoney(s.value, currency)}</td>
                  <td className="w-12 py-1.5 text-right text-muted-foreground tabular-nums">{pct(s.value)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <th scope="row" className="pt-2 pr-3 text-left">Total</th>
                <td className="pt-2 pr-3 text-right tabular-nums">{fmtMoney(total, currency)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
