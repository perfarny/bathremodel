import { useId } from "react";
import { contingencyAmount, fmtMoney, type Totals } from "@/lib/tracker-calc";
import type { ProjectSettings } from "@/lib/tracker-types";

/** Horizontal budget picture: paid → still owed on commitments → open estimates, against budget and contingency. */
export function BudgetBar({ totals, settings }: { totals: Totals; settings: ProjectSettings }) {
  const uid = useId().replace(/:/g, "");
  const cur = settings.currency;
  const budget = settings.budget;
  const cont = contingencyAmount(settings);
  const hasCosts = totals.lineCount > 0;
  const scale = Math.max(budget ?? 0, totals.projected, 1);
  const W = 1000;
  const x = (v: number) => (v / scale) * W;
  const segs = [
    { key: "paid", v: totals.paid, cls: "fill-primary", fill: undefined as string | undefined },
    { key: "committed", v: totals.committedOpen, cls: "fill-sky-300 dark:fill-sky-800", fill: undefined },
    { key: "estimate", v: totals.estimateOpen, cls: "", fill: `url(#hatch-${uid})` },
  ];
  let acc = 0;
  const remaining = budget !== null && hasCosts ? budget - totals.projected : null;

  const summary = !hasCosts && budget === null
    ? "No budget or costs entered yet."
    : `${budget === null ? "Budget not entered" : `Budget ${fmtMoney(budget, cur)}`}. ${
        hasCosts
          ? `Paid ${fmtMoney(totals.paid, cur)}, still owed on commitments ${fmtMoney(totals.committedOpen, cur)}, open estimates ${fmtMoney(totals.estimateOpen, cur)}, projected ${fmtMoney(totals.projected, cur)}.`
          : "No costs entered."
      }`;

  return (
    <figure className="space-y-3" aria-labelledby={`bb-title-${uid}`}>
      <figcaption id={`bb-title-${uid}`} className="text-sm font-medium">
        Budget picture
      </figcaption>
      <svg viewBox={`0 0 ${W} 56`} className="h-14 w-full" role="img" aria-labelledby={`bb-t-${uid} bb-d-${uid}`} preserveAspectRatio="none">
        <title id={`bb-t-${uid}`}>Budget picture</title>
        <desc id={`bb-d-${uid}`}>{summary}</desc>
        <defs>
          <pattern id={`hatch-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" className="fill-slate-100 dark:fill-slate-900" />
            <line x1="0" y1="0" x2="0" y2="8" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="2" />
          </pattern>
        </defs>
        <rect x="0" y="12" width={W} height="32" rx="4" className="fill-muted" />
        {budget !== null && cont !== null && cont > 0 && cont <= budget && (
          <rect x={x(budget - cont)} y="12" width={x(cont)} height="32" className="fill-amber-100 dark:fill-amber-950" />
        )}
        {hasCosts &&
          segs.map((s) => {
            const start = acc;
            acc += s.v;
            return s.v > 0 ? <rect key={s.key} x={x(start)} y="12" width={x(s.v)} height="32" className={s.cls || undefined} fill={s.fill} /> : null;
          })}
        {budget !== null && (
          <line x1={x(budget) - 1} x2={x(budget) - 1} y1="4" y2="52" className="stroke-foreground" strokeWidth="3" />
        )}
      </svg>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Budget" swatch="line" value={budget === null ? "Not entered" : fmtMoney(budget, cur)} />
        <Stat
          label="Contingency"
          swatch="contingency"
          value={cont === null ? "Not entered" : fmtMoney(cont, cur)}
          extra={settings.contingencyMode === "percent" && settings.contingencyValue !== null ? `${settings.contingencyValue}% of budget` : undefined}
        />
        <Stat label="Paid" swatch="paid" value={hasCosts ? fmtMoney(totals.paid, cur) : "No costs entered"} />
        <Stat label="Owed on commitments" swatch="committed" value={hasCosts ? fmtMoney(totals.committedOpen, cur) : "—"} />
        <Stat label="Open estimates" swatch="estimate" value={hasCosts ? fmtMoney(totals.estimateOpen, cur) : "—"} />
        <Stat
          label={remaining !== null && remaining < 0 ? "Over budget by" : "Left after projected"}
          value={remaining === null ? "—" : fmtMoney(Math.abs(remaining), cur)}
          emphasis={remaining !== null && remaining < 0}
        />
      </dl>
      {totals.linesWithoutAmount > 0 && (
        <p className="text-xs text-foreground">
          {totals.linesWithoutAmount} cost {totals.linesWithoutAmount === 1 ? "line has" : "lines have"} no amount yet and {totals.linesWithoutAmount === 1 ? "is" : "are"} not in the totals.
        </p>
      )}
    </figure>
  );
}

function Stat({ label, value, swatch, extra, emphasis }: { label: string; value: string; swatch?: string; extra?: string; emphasis?: boolean }) {
  const sw: Record<string, string> = {
    line: "h-3 w-0.5 bg-foreground",
    contingency: "size-3 rounded-sm bg-amber-100 ring-1 ring-amber-600 dark:bg-amber-950",
    paid: "size-3 rounded-sm bg-primary",
    committed: "size-3 rounded-sm bg-sky-300 dark:bg-sky-800",
    estimate: "size-3 rounded-sm bg-slate-100 ring-1 ring-slate-500 dark:bg-slate-900",
  };
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {swatch && <span className={sw[swatch]} aria-hidden="true" />}
        {label}
      </dt>
      <dd className={emphasis ? "font-semibold text-red-700 tabular-nums dark:text-red-300" : "font-semibold tabular-nums"}>{value}</dd>
      {extra && <dd className="text-xs text-muted-foreground">{extra}</dd>}
    </div>
  );
}
