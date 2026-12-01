import type { CostLine, ProjectSettings, Task, TrackerData } from "@/lib/tracker-types";

export function fmtMoney(n: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
  } catch {
    return n.toFixed(2);
  }
}

export function paidOf(line: CostLine): number {
  return line.payments.reduce((s, p) => s + p.amount, 0);
}

export type LineStage = "Estimate" | "No amount" | "Committed" | "Partly paid" | "Paid" | "Cancelled";

/** Stage is derived from the amounts, so it can never disagree with the totals. */
export function stageOf(line: CostLine): LineStage {
  const paid = paidOf(line);
  if (line.cancelled) return "Cancelled";
  if (line.committed !== null) {
    if (paid <= 0) return "Committed";
    return paid >= line.committed ? "Paid" : "Partly paid";
  }
  if (paid > 0) return "Paid";
  return line.estimate !== null ? "Estimate" : "No amount";
}

export interface LineSplit {
  paid: number;
  committedOpen: number;
  estimateOpen: number;
  projected: number;
  overpaid: boolean;
}

/**
 * Each line contributes once: money already paid, plus what is still owed on a
 * commitment, or (if nothing is committed yet) the unpaid part of the estimate.
 * A commitment replaces its estimate; payments reduce what remains open.
 */
export function splitLine(line: CostLine): LineSplit {
  const paid = paidOf(line);
  if (line.cancelled) {
    return { paid, committedOpen: 0, estimateOpen: 0, projected: paid, overpaid: false };
  }
  if (line.committed !== null) {
    const open = Math.max(0, line.committed - paid);
    return { paid, committedOpen: open, estimateOpen: 0, projected: paid + open, overpaid: paid > line.committed };
  }
  const open = line.estimate !== null ? Math.max(0, line.estimate - paid) : 0;
  return { paid, committedOpen: 0, estimateOpen: open, projected: paid + open, overpaid: false };
}

export interface Totals {
  lineCount: number;
  paid: number;
  committedOpen: number;
  estimateOpen: number;
  projected: number;
  linesWithoutAmount: number;
}

export function totalsOf(lines: CostLine[]): Totals {
  const t: Totals = { lineCount: lines.length, paid: 0, committedOpen: 0, estimateOpen: 0, projected: 0, linesWithoutAmount: 0 };
  for (const l of lines) {
    const s = splitLine(l);
    t.paid += s.paid;
    t.committedOpen += s.committedOpen;
    t.estimateOpen += s.estimateOpen;
    t.projected += s.projected;
    if (!l.cancelled && l.estimate === null && l.committed === null && s.paid === 0) t.linesWithoutAmount += 1;
  }
  return t;
}

export function contingencyAmount(s: ProjectSettings): number | null {
  if (s.contingencyValue === null) return null;
  if (s.contingencyMode === "amount") return s.contingencyValue;
  if (s.budget === null) return null;
  return (s.budget * s.contingencyValue) / 100;
}

export function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function fmtDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function unmetDeps(task: Task, tasks: Task[]): Task[] {
  return task.dependsOn
    .map((id) => tasks.find((t) => t.id === id))
    .filter((t): t is Task => !!t && t.status !== "done");
}

/** Every task that (directly or indirectly) depends on `id` — not allowed as its prerequisite. */
export function dependents(id: string, tasks: Task[]): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const t of tasks) {
      if (t.dependsOn.includes(cur) && !out.has(t.id)) {
        out.add(t.id);
        stack.push(t.id);
      }
    }
  }
  return out;
}

const PRI_RANK: Record<Task["priority"], number> = { high: 0, medium: 1, low: 2, "": 3 };

/**
 * Order tasks so every prerequisite comes before the tasks that need it, then by priority and due date.
 * A prerequisite takes on the urgency of the most urgent open task waiting on it, so a medium task that
 * unblocks a high one is scheduled with the high ones. Done tasks go last. Cycles cannot break the order.
 */
export function planOrder(list: Task[], all: Task[] = list): Task[] {
  const byId = new Map(all.map((t) => [t.id, t]));
  const open = (t: Task | undefined) => !!t && t.status !== "done";
  const eff = new Map<string, number>();
  const effRank = (t: Task, seen = new Set<string>()): number => {
    const known = eff.get(t.id);
    if (known !== undefined) return known;
    if (seen.has(t.id)) return PRI_RANK[t.priority];
    seen.add(t.id);
    let r = PRI_RANK[t.priority];
    for (const d of all) if (open(d) && d.dependsOn.includes(t.id)) r = Math.min(r, effRank(d, seen));
    eff.set(t.id, r);
    return r;
  };
  const idx = new Map(list.map((t, i) => [t.id, i]));
  const key = (a: Task, b: Task) =>
    Number(a.status === "done") - Number(b.status === "done") ||
    effRank(a) - effRank(b) ||
    PRI_RANK[a.priority] - PRI_RANK[b.priority] ||
    (a.due || "9999").localeCompare(b.due || "9999") ||
    (idx.get(a.id) ?? 0) - (idx.get(b.id) ?? 0);
  const inList = new Set(list.map((t) => t.id));
  const placed = new Set<string>();
  const visiting = new Set<string>();
  const out: Task[] = [];
  const visit = (t: Task) => {
    if (placed.has(t.id) || visiting.has(t.id)) return;
    visiting.add(t.id);
    const pre = t.dependsOn
      .map((id) => byId.get(id))
      .filter((p): p is Task => !!p && inList.has(p.id) && (p.status !== "done" || t.status === "done"))
      .sort(key);
    for (const p of pre) visit(p);
    visiting.delete(t.id);
    placed.add(t.id);
    out.push(t);
  };
  for (const t of [...list].sort(key)) visit(t);
  return out;
}

/** What is holding a task up: unfinished prerequisite tasks, plus anything outside the plan the user wrote down. */
export function blockersOf(task: Task, tasks: Task[]): { waitingOn: Task[]; outside: string } {
  return { waitingOn: task.status === "done" ? [] : unmetDeps(task, tasks), outside: task.status === "done" ? "" : task.blocker };
}

export function isBlocked(task: Task, tasks: Task[]): boolean {
  if (task.status === "done" || task.status === "suggested") return false;
  return task.status === "blocked" || !!task.blocker || unmetDeps(task, tasks).length > 0;
}

export function isOverdue(task: Task, today: string): boolean {
  return !!task.due && task.status !== "done" && task.status !== "suggested" && task.due < today;
}

export function costsToCsv(data: TrackerData): string {
  const esc = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [
    ["Description", "Category", "Vendor", "Stage", "Estimate", "Committed", "Paid", "Projected", "Verification", "Source link", "Notes"],
  ];
  for (const l of data.costs) {
    const s = splitLine(l);
    rows.push([
      l.description, l.category, l.vendor, stageOf(l),
      l.estimate === null ? "" : String(l.estimate),
      l.committed === null ? "" : String(l.committed),
      String(s.paid), String(s.projected), l.verification, l.sourceUrl, l.notes,
    ]);
  }
  rows.push([]);
  rows.push(["Payment for", "Date", "Amount", "Method", "Receipt link", "Note"]);
  for (const l of data.costs) for (const p of l.payments) {
    rows.push([l.description, p.date, String(p.amount), p.method, p.receiptUrl, p.note]);
  }
  return rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

/** Parse a typed amount. Blank means "not entered" (null), never zero. */
export function parseAmount(v: FormDataEntryValue | null): number | null | "invalid" {
  const s = typeof v === "string" ? v.replace(/[,$\s]/g, "") : "";
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : "invalid";
}

