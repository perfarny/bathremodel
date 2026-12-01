import {
  SOURCE_TYPES,
  EMPTY_WALLS,
  SHOWER_SIDES,
  WALL_TYPES,
  type ShowerWalls,
  type CostLine,
  type Decision,
  type Payment,
  type ProjectSettings,
  type Source,
  type Task,
  type TrackerData,
} from "@/lib/tracker-types";

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const strArr = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const oneOf = <T extends string>(v: unknown, options: readonly T[], d: T): T =>
  options.includes(v as T) ? (v as T) : d;
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function normPayment(raw: unknown): Payment | null {
  const r = obj(raw);
  const amount = num(r.amount);
  if (!str(r.id) || amount === null) return null;
  return {
    id: str(r.id),
    date: str(r.date),
    amount,
    method: str(r.method),
    receiptUrl: str(r.receiptUrl),
    note: str(r.note),
  };
}

function normCost(raw: unknown): CostLine | null {
  const r = obj(raw);
  if (!str(r.id)) return null;
  return {
    id: str(r.id),
    description: str(r.description),
    category: str(r.category, "Other"),
    vendor: str(r.vendor),
    estimate: num(r.estimate),
    committed: num(r.committed),
    payments: Array.isArray(r.payments)
      ? r.payments.map(normPayment).filter((p): p is Payment => p !== null)
      : [],
    cancelled: r.cancelled === true,
    sourceUrl: str(r.sourceUrl),
    sourceId: str(r.sourceId),
    verification: oneOf(r.verification, ["unverified", "confirmed"] as const, "unverified"),
    notes: str(r.notes),
  };
}

function normTask(raw: unknown): Task | null {
  const r = obj(raw);
  if (!str(r.id)) return null;
  return {
    id: str(r.id),
    title: str(r.title),
    status: oneOf(r.status, ["suggested", "todo", "in-progress", "blocked", "done"] as const, "todo"),
    priority: oneOf(r.priority, ["high", "medium", "low", ""] as const, ""),
    owner: str(r.owner),
    due: str(r.due),
    dependsOn: strArr(r.dependsOn),
    blocker: str(r.blocker),
    notes: str(r.notes),
    origin: oneOf(r.origin, ["suggested", "user", "source"] as const, "user"),
    sourceId: str(r.sourceId),
  };
}

function normDecision(raw: unknown): Decision | null {
  const r = obj(raw);
  if (!str(r.id)) return null;
  return {
    id: str(r.id),
    kind: oneOf(r.kind, ["decision", "product"] as const, "decision"),
    topic: str(r.topic),
    question: str(r.question),
    status: oneOf(
      r.status,
      ["unverified-topic", "open", "reviewing", "confirmed", "dropped"] as const,
      "open",
    ),
    alternatives: str(r.alternatives),
    choice: str(r.choice),
    product: str(r.product),
    vendor: str(r.vendor),
    productUrl: str(r.productUrl),
    rationale: str(r.rationale),
    decidedBy: str(r.decidedBy),
    decidedOn: str(r.decidedOn),
    sourceIds: strArr(r.sourceIds),
  };
}

function normSource(raw: unknown): Source | null {
  const r = obj(raw);
  if (!str(r.id)) return null;
  return {
    id: str(r.id),
    title: str(r.title),
    type: oneOf(r.type, SOURCE_TYPES, "Other"),
    url: str(r.url),
    date: str(r.date),
    verification: oneOf(r.verification, ["unverified", "confirmed"] as const, "unverified"),
    contentStatus: str(r.contentStatus),
    excerpt: str(r.excerpt),
    notes: str(r.notes),
    addedOn: str(r.addedOn),
  };
}

function normWalls(raw: unknown): ShowerWalls {
  const r = obj(raw);
  const out: ShowerWalls = { ...EMPTY_WALLS };
  for (const k of SHOWER_SIDES) out[k] = oneOf(r[k], WALL_TYPES, "");
  return out;
}

function normSettings(raw: unknown): ProjectSettings {
  const r = obj(raw);
  return {
    name: str(r.name, "Bathroom remodel") || "Bathroom remodel",
    currency: /^[A-Z]{3}$/.test(str(r.currency)) ? str(r.currency) : "USD",
    budget: num(r.budget),
    contingencyMode: oneOf(r.contingencyMode, ["percent", "amount"] as const, "percent"),
    contingencyValue: num(r.contingencyValue),
    notes: str(r.notes),
    roomLength: str(r.roomLength),
    roomWidth: str(r.roomWidth),
    ceilingHeight: str(r.ceilingHeight),
    roomNotes: str(r.roomNotes),
    showerLength: str(r.showerLength),
    showerWidth: str(r.showerWidth),
    showerHeight: str(r.showerHeight),
    showerWalls: normWalls(r.showerWalls),
    showerNotes: str(r.showerNotes),
  };
}

function list<T>(v: unknown, fn: (x: unknown) => T | null): T[] {
  return Array.isArray(v) ? v.map(fn).filter((x): x is T => x !== null) : [];
}

/** Validate and upgrade any saved or imported payload. Returns null if unusable. */
export function parseTrackerData(raw: unknown): TrackerData | null {
  const r = obj(raw);
  // Version 1 is the only shape so far; an unversioned object is read as v1.
  if (r.version !== undefined && r.version !== 1) return null;
  if (!("settings" in r) && !("costs" in r) && !("tasks" in r)) return null;
  return {
    version: 1,
    settings: normSettings(r.settings),
    costs: list(r.costs, normCost),
    tasks: list(r.tasks, normTask),
    decisions: list(r.decisions, normDecision),
    sources: list(r.sources, normSource),
  };
}

