import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, ArrowRight, Pencil } from "lucide-react";
import { BudgetBar } from "@/components/budget-bar";
import { RoomCard } from "@/components/room-card";
import { Field, ToneBadge } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { blockersOf, fmtDate, isBlocked, isOverdue, planOrder, todayISO, totalsOf } from "@/lib/tracker-calc";
import { PRIORITY_TONE, STATUS_LABEL, STATUS_TONE } from "@/lib/tracker-labels";
import { useTracker } from "@/lib/tracker-store";
import type { Task, TaskStatus } from "@/lib/tracker-types";

const STRIP: { st: TaskStatus; cls: string }[] = [
  { st: "done", cls: "fill-green-700" },
  { st: "in-progress", cls: "fill-primary" },
  { st: "blocked", cls: "fill-red-700" },
  { st: "todo", cls: "fill-slate-300 dark:fill-slate-600" },
];

export function HomePage() {
  const data = useTracker((s) => s.data);
  const [renaming, setRenaming] = useState(false);
  const today = todayISO();
  const totals = useMemo(() => totalsOf(data.costs), [data.costs]);
  const { tasks, decisions, sources } = data;

  const accepted = tasks.filter((t) => t.status !== "suggested");
  const done = accepted.filter((t) => t.status === "done").length;
  const suggested = tasks.filter((t) => t.status === "suggested");
  const counts = Object.fromEntries(STRIP.map((s) => [s.st, accepted.filter((t) => t.status === s.st).length])) as Record<TaskStatus, number>;

  const ordered = planOrder(accepted.filter((t) => t.status !== "done"), tasks);
  const ready = ordered.filter((t) => !isBlocked(t, tasks)).slice(0, 6);
  const blocked = ordered.filter((t) => isBlocked(t, tasks));
  const overdue = ordered.filter((t) => isOverdue(t, today));
  const unverifiedTopics = decisions.filter((d) => d.status === "unverified-topic").length;
  const openQs = decisions.filter((d) => d.status === "open" || d.status === "reviewing").length;
  const confirmed = decisions.filter((d) => d.status === "confirmed").length;
  const unverifiedSources = sources.filter((s) => s.verification === "unverified").length;

  let acc = 0;
  const W = 1000;
  const total = accepted.length;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-8">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{data.settings.name}</h1>
          <Button size="icon-sm" variant="ghost" aria-label="Rename project" onClick={() => setRenaming(true)}><Pencil aria-hidden="true" /></Button>
        </div>

        <section className="rounded-lg border bg-card p-5">
          <BudgetBar totals={totals} settings={data.settings} />
          <div className="mt-4 flex justify-end">
            <Button asChild variant="outline" size="sm"><Link to="/costs">Open costs <ArrowRight aria-hidden="true" /></Link></Button>
          </div>
        </section>

        <section className="rounded-lg border bg-card p-5" aria-labelledby="prog-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="prog-h" className="text-sm font-medium">Plan progress</h2>
            <p className="text-sm tabular-nums">{total === 0 ? "No accepted tasks yet" : `${done} of ${total} tasks done (${Math.round((done / total) * 100)}%)`}</p>
          </div>
          <figure className="mt-3" aria-labelledby="prog-cap">
            <svg viewBox={`0 0 ${W} 20`} className="h-5 w-full" preserveAspectRatio="none" role="img" aria-labelledby="prog-t prog-d">
              <title id="prog-t">Plan progress</title>
              <desc id="prog-d">{total === 0 ? "No accepted tasks." : STRIP.map((s) => `${STATUS_LABEL[s.st]} ${counts[s.st]}`).join(", ")}</desc>
              <rect width={W} height="20" rx="4" className="fill-muted" />
              {total > 0 &&
                STRIP.map((s) => {
                  const w = (counts[s.st] / total) * W;
                  const x = acc;
                  acc += w;
                  return w > 0 ? <rect key={s.st} x={x} width={w} height="20" className={s.cls} /> : null;
                })}
            </svg>
            <figcaption id="prog-cap" className="sr-only">Tasks by status</figcaption>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {STRIP.map((s) => (
                <li key={s.st} className="flex items-center gap-1.5">
                  <ToneBadge tone={STATUS_TONE[s.st]}>{STATUS_LABEL[s.st]}</ToneBadge>
                  <span className="tabular-nums">{counts[s.st]}</span>
                </li>
              ))}
              {suggested.length > 0 && (
                <li className="flex items-center gap-1.5">
                  <ToneBadge tone="violet">Suggested, not accepted</ToneBadge>
                  <span className="tabular-nums">{suggested.length}</span>
                </li>
              )}
            </ul>
          </figure>
        </section>

        <section aria-labelledby="next-h" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="next-h" className="text-lg font-semibold">Next actions</h2>
            <Button asChild variant="ghost" size="sm"><Link to="/plan">Action plan <ArrowRight aria-hidden="true" /></Link></Button>
          </div>
          {ready.length > 0 ? (
            <ul className="divide-y rounded-lg border">
              {ready.map((t) => (
                <TaskRow key={t.id} task={t} today={today} />
              ))}
            </ul>
          ) : suggested.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm">Nothing accepted yet. Suggested starting steps (not project status):</p>
              <ul className="divide-y rounded-lg border border-violet-300 dark:border-violet-800">
                {planOrder(suggested, tasks).filter((t) => blockersOf(t, tasks).waitingOn.length === 0).slice(0, 4).map((t) => (
                  <TaskRow key={t.id} task={t} today={today} />
                ))}
              </ul>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm">No open tasks.</p>
          )}
        </section>
      </div>

      <aside className="space-y-6" aria-label="Attention">
        <RoomCard />
        <section aria-labelledby="blk-h" className="rounded-lg border bg-card p-4">
          <h2 id="blk-h" className="flex items-center gap-2 font-semibold">
            <AlertOctagon className="size-4 text-red-700 dark:text-red-300" aria-hidden="true" /> Blockers
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">Tasks waiting on an unfinished task they depend on, or on something outside the plan.</p>
          {blocked.length === 0 ? (
            <p className="mt-2 text-sm">Nothing is blocked.</p>
          ) : (
            <ul className="mt-2 space-y-3 text-sm">
              {blocked.map((t) => {
                const { waitingOn, outside } = blockersOf(t, tasks);
                return (
                  <li key={t.id}>
                    <p className="font-medium">{t.title}</p>
                    {waitingOn.length > 0 && <p>Waiting on {waitingOn.map((d) => d.title).join("; ")}</p>}
                    {outside && <p className="text-red-700 dark:text-red-300">Outside: {outside}</p>}
                    {t.status === "blocked" && !outside && waitingOn.length === 0 && <p className="text-red-700 dark:text-red-300">Marked blocked</p>}
                  </li>
                );
              })}
            </ul>
          )}
          {overdue.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">Overdue</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {overdue.map((t) => <li key={t.id}>{t.title} <span className="text-red-700 dark:text-red-300">since {fmtDate(t.due)}</span></li>)}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="rev-h" className="rounded-lg border bg-card p-4">
          <h2 id="rev-h" className="font-semibold">Needs your review</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted-foreground">Unverified topics</dt><dd className="text-xl font-semibold tabular-nums">{unverifiedTopics}</dd></div>
            <div><dt className="text-muted-foreground">Unverified sources</dt><dd className="text-xl font-semibold tabular-nums">{unverifiedSources}</dd></div>
            <div><dt className="text-muted-foreground">Open questions</dt><dd className="text-xl font-semibold tabular-nums">{openQs}</dd></div>
            <div><dt className="text-muted-foreground">Confirmed decisions</dt><dd className="text-xl font-semibold tabular-nums">{confirmed}</dd></div>
          </dl>
          <div className="mt-4 flex flex-col gap-2">
            <Button asChild variant="outline" size="sm"><Link to="/decisions">Review decisions</Link></Button>
            <Button asChild variant="outline" size="sm"><Link to="/sources">Review sources</Link></Button>
          </div>
        </section>
      </aside>

      {renaming && <RenameDialog onClose={() => setRenaming(false)} />}
    </div>
  );
}

function TaskRow({ task, today }: { task: Task; today: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{task.title}</p>
        <p className="text-xs text-muted-foreground">
          {task.owner || "Unassigned"}
          {task.due ? ` · due ${fmtDate(task.due)}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ToneBadge tone={STATUS_TONE[task.status]}>{STATUS_LABEL[task.status]}</ToneBadge>
        {task.priority && <ToneBadge tone={PRIORITY_TONE[task.priority]}>{task.priority[0].toUpperCase() + task.priority.slice(1)} priority</ToneBadge>}
        {isOverdue(task, today) && <ToneBadge tone="red">Overdue</ToneBadge>}
      </div>
    </li>
  );
}

function RenameDialog({ onClose }: { onClose: () => void }) {
  const name = useTracker((s) => s.data.settings.name);
  const updateSettings = useTracker((s) => s.updateSettings);
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || saving) return;
    setSaving(true);
    const ok = await updateSettings({ name: value.trim() });
    setSaving(false);
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Project name</DialogTitle>
          <DialogDescription className="sr-only">Rename the project</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field id="p-name" label="Name"><Input id="p-name" value={value} onChange={(e) => setValue(e.target.value)} required /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!value.trim() || saving}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
