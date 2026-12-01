import { useState, type FormEvent } from "react";
import { Check, ListChecks, Pencil, Plus, Trash2, X } from "lucide-react";
import { EmptyState } from "@/components/states";
import { Field, ToneBadge } from "@/components/tracker-ui";
import { PRIORITY_TONE, STATUS_LABEL, STATUS_TONE } from "@/lib/tracker-labels";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/use-confirm";
import { blockersOf, dependents, fmtDate, isBlocked, isOverdue, planOrder, todayISO } from "@/lib/tracker-calc";
import { newId, useTracker } from "@/lib/tracker-store";
import type { Priority, Task, TaskStatus } from "@/lib/tracker-types";

type FilterKey = "open" | "suggested" | "blocked" | "done" | "all";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "suggested", label: "Suggested" },
  { key: "blocked", label: "Blocked" },
  { key: "done", label: "Done" },
  { key: "all", label: "All" },
];

export function PlanPage() {
  const tasks = useTracker((s) => s.data.tasks);
  const upsert = useTracker((s) => s.upsert);
  const remove = useTracker((s) => s.remove);
  const confirm = useConfirm();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("open");
  const [editing, setEditing] = useState<Task | null>(null);
  const today = todayISO();

  const shown = planOrder(
    tasks.filter((t) =>
      filter === "all"
        ? true
        : filter === "open"
          ? t.status !== "done" && t.status !== "suggested"
          : filter === "blocked"
            ? isBlocked(t, tasks)
            : t.status === filter,
    ),
    tasks,
  );
  const suggestedCount = tasks.filter((t) => t.status === "suggested").length;
  const blank = (): Task => ({ id: "", title: "", status: "todo", priority: "", owner: "", due: "", dependsOn: [], blocker: "", notes: "", origin: "user", sourceId: "" });

  const del = async (t: Task) => {
    if (await confirm({ title: t.status === "suggested" ? `Dismiss suggestion "${t.title}"?` : `Delete "${t.title}"?`, confirmLabel: t.status === "suggested" ? "Dismiss" : "Delete", destructive: true })) remove("tasks", t.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Action plan</h1>
        <Button onClick={() => setEditing(blank())}><Plus aria-hidden="true" /> Add task</Button>
      </div>

      {suggestedCount > 0 && (
        <div className="rounded-lg border border-violet-300 bg-violet-50 p-4 text-sm text-violet-950 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-100">
          <p className="font-medium">{suggestedCount} suggested {suggestedCount === 1 ? "step is" : "steps are"} a generic starting workflow, not project status.</p>
          <p className="mt-1">Accept the ones that fit (they become To do), edit them, or dismiss them.</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tasks">
        {FILTERS.map((f) => (
          <Button key={f.key} size="sm" variant={filter === f.key ? "default" : "outline"} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label}
          </Button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">
        Listed in working order: a task always comes after the tasks it depends on, and a prerequisite moves up to match the most urgent task waiting on it. Then by priority and due date.
      </p>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed">
          <EmptyState icon={ListChecks} title={filter === "open" ? "No open tasks" : "No tasks here"} description={filter === "open" && suggestedCount ? "Accept a suggested step or add your own task." : undefined} />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <caption className="sr-only">Tasks, {FILTERS.find((f) => f.key === filter)?.label}</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-10">#</TableHead>
                <TableHead scope="col">Task</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col">Priority</TableHead>
                <TableHead scope="col">Owner</TableHead>
                <TableHead scope="col">Due</TableHead>
                <TableHead scope="col">Blocked by</TableHead>
                <TableHead scope="col"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((t, i) => {
                const { waitingOn, outside } = blockersOf(t, tasks);
                const overdue = isOverdue(t, today);
                return (
                  <TableRow key={t.id}>
                    <TableCell className="align-top text-muted-foreground tabular-nums">{i + 1}</TableCell>
                    <TableHead scope="row" className="min-w-64 py-3 align-top font-normal whitespace-normal">
                      <p className={t.status === "done" ? "font-medium line-through" : "font-medium"}>{t.title}</p>
                      {t.notes && <p className="mt-1 text-xs text-muted-foreground">{t.notes}</p>}
                    </TableHead>
                    <TableCell className="align-top"><ToneBadge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</ToneBadge></TableCell>
                    <TableCell className="align-top">{t.priority ? <ToneBadge tone={PRIORITY_TONE[t.priority]}>{t.priority[0].toUpperCase() + t.priority.slice(1)}</ToneBadge> : "—"}</TableCell>
                    <TableCell className="align-top">{t.owner || <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                    <TableCell className="align-top whitespace-nowrap">
                      {t.due ? fmtDate(t.due) : "—"}
                      {overdue && <span className="mt-1 block"><ToneBadge tone="red">Overdue</ToneBadge></span>}
                    </TableCell>
                    <TableCell className="max-w-56 align-top text-xs whitespace-normal">
                      {waitingOn.length === 0 && !outside ? (
                        "—"
                      ) : (
                        <ul className="space-y-1">
                          {waitingOn.map((w) => <li key={w.id}>{w.title}</li>)}
                          {outside && <li className="text-red-700 dark:text-red-300">Outside: {outside}</li>}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex justify-end gap-1">
                        {t.status === "suggested" ? (
                          <Button size="sm" variant="outline" onClick={() => upsert("tasks", { ...t, status: "todo" })}><Check aria-hidden="true" /> Accept</Button>
                        ) : t.status !== "done" ? (
                          <Button size="sm" variant="outline" onClick={() => upsert("tasks", { ...t, status: "done" })}><Check aria-hidden="true" /> Done</Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => upsert("tasks", { ...t, status: "todo" })}>Reopen</Button>
                        )}
                        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)}><Pencil aria-hidden="true" /></Button>
                        <Button size="icon-sm" variant="ghost" aria-label={t.status === "suggested" ? `Dismiss ${t.title}` : `Delete ${t.title}`} onClick={() => del(t)}>
                          {t.status === "suggested" ? <X aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {editing && <TaskDialog task={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const tasks = useTracker((s) => s.data.tasks);
  const sources = useTracker((s) => s.data.sources);
  const upsert = useTracker((s) => s.upsert);
  const [title, setTitle] = useState(task.title);
  const [deps, setDeps] = useState<string[]>(task.dependsOn);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const banned = task.id ? dependents(task.id, tasks) : new Set<string>();
  const candidates = tasks.filter((t) => t.id !== task.id && !banned.has(t.id));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (!title.trim()) return;
    const f = new FormData(e.currentTarget);
    setSaving(true);
    const ok = await upsert("tasks", {
      ...task,
      id: task.id || newId("task"),
      title: title.trim(),
      status: String(f.get("status")) as TaskStatus,
      priority: String(f.get("priority") ?? "") as Priority,
      owner: String(f.get("owner") ?? "").trim(),
      due: String(f.get("due") ?? ""),
      dependsOn: deps.filter((d) => candidates.some((c) => c.id === d)),
      blocker: String(f.get("blocker") ?? "").trim(),
      notes: String(f.get("notes") ?? ""),
      sourceId: String(f.get("sourceId") ?? ""),
    });
    setSaving(false);
    if (ok) onClose();
    else setError("This change wasn't saved to SharePoint. Your edits are still in this form; try again.");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{task.id ? "Edit task" : "Add task"}</DialogTitle>
          <DialogDescription>{task.origin === "suggested" ? "This started as a suggested step." : "Owner, due date and priority are optional."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="t-title" label="Task" className="sm:col-span-2" hint={title.trim() ? undefined : "A task name is required."}>
            <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} required aria-describedby={title.trim() ? undefined : "t-title-hint"} />
          </Field>
          <Field id="t-status" label="Status">
            <NativeSelect id="t-status" name="status" defaultValue={task.status} className="w-full">
              {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => <NativeSelectOption key={s} value={s}>{STATUS_LABEL[s]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field id="t-pri" label="Priority">
            <NativeSelect id="t-pri" name="priority" defaultValue={task.priority} className="w-full">
              <NativeSelectOption value="">Not set</NativeSelectOption>
              <NativeSelectOption value="high">High</NativeSelectOption>
              <NativeSelectOption value="medium">Medium</NativeSelectOption>
              <NativeSelectOption value="low">Low</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field id="t-owner" label="Owner">
            <Input id="t-owner" name="owner" defaultValue={task.owner} />
          </Field>
          <Field id="t-due" label="Due date">
            <Input id="t-due" name="due" type="date" defaultValue={task.due} />
          </Field>
          <Field id="t-blocker" label="Outside blocker" className="sm:col-span-2" hint="Only for something that isn't a task here, like a permit approval, a delivery or someone's answer. Tasks this needs go under Depends on.">
            <Input id="t-blocker" name="blocker" defaultValue={task.blocker} placeholder="Leave empty if nothing outside the plan is holding this up" aria-describedby="t-blocker-hint" />
          </Field>
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="text-sm font-medium">Depends on <span className="font-normal text-muted-foreground">(tasks that must be done first; they block this one until then)</span></legend>
            {candidates.length === 0 ? (
              <p className="text-sm text-muted-foreground">No other tasks available.</p>
            ) : (
              <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border p-2">
                {candidates.map((c) => (
                  <label key={c.id} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-[var(--primary)]"
                      checked={deps.includes(c.id)}
                      onChange={(e) => setDeps((d) => (e.target.checked ? [...d, c.id] : d.filter((x) => x !== c.id)))}
                    />
                    <span>{c.title} <span className="text-muted-foreground">({STATUS_LABEL[c.status]})</span></span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <Field id="t-src" label="Related source" className="sm:col-span-2">
            <NativeSelect id="t-src" name="sourceId" defaultValue={task.sourceId} className="w-full">
              <NativeSelectOption value="">None</NativeSelectOption>
              {sources.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.title}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field id="t-notes" label="Notes" className="sm:col-span-2">
            <Textarea id="t-notes" name="notes" rows={2} defaultValue={task.notes} />
          </Field>
          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 dark:text-red-300">{error}</p>}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!title.trim() || saving}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
