import { useState, type FormEvent } from "react";
import { ClipboardPaste, FileText, ListPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/states";
import { Field, SafeLink, ToneBadge, VerificationBadge } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/use-confirm";
import { DecisionDialog } from "@/pages/decisions";
import { TaskDialog } from "@/pages/plan";
import { fmtDate, todayISO } from "@/lib/tracker-calc";
import { newId, useTracker } from "@/lib/tracker-store";
import { blankDecision, SOURCE_TYPES, type Decision, type Source, type SourceType, type Task } from "@/lib/tracker-types";

const blankSource = (pasted: boolean): Source => ({
  id: "",
  title: "",
  type: pasted ? "Copilot chat" : "Note",
  url: "",
  date: "",
  verification: "unverified",
  contentStatus: pasted ? "Pasted by user; awaiting review" : "",
  excerpt: "",
  notes: "",
  addedOn: todayISO(),
});

export function SourcesPage() {
  const sources = useTracker((s) => s.data.sources);
  const decisions = useTracker((s) => s.data.decisions);
  const tasks = useTracker((s) => s.data.tasks);
  const upsert = useTracker((s) => s.upsert);
  const remove = useTracker((s) => s.remove);
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Source | null>(null);
  const [newDecision, setNewDecision] = useState<Decision | null>(null);
  const [newTask, setNewTask] = useState<Task | null>(null);
  const [view, setView] = useState<"all" | "unverified" | "confirmed">("all");

  const shown = sources
    .filter((s) => view === "all" || s.verification === view)
    .sort((a, b) => (b.date || b.addedOn).localeCompare(a.date || a.addedOn));

  const del = async (s: Source) => {
    if (await confirm({ title: `Delete "${s.title}"?`, description: "Links from decisions, tasks and costs to this source are removed.", confirmLabel: "Delete", destructive: true })) remove("sources", s.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Sources &amp; notes</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing(blankSource(false))}><Plus aria-hidden="true" /> Note or link</Button>
          <Button onClick={() => setEditing(blankSource(true))}><ClipboardPaste aria-hidden="true" /> Paste a discussion</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by verification">
        {([["all", "All"], ["unverified", "Unverified"], ["confirmed", "Confirmed"]] as const).map(([k, label]) => (
          <Button key={k} size="sm" variant={view === k ? "default" : "outline"} aria-pressed={view === k} onClick={() => setView(k)}>{label}</Button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed"><EmptyState icon={FileText} title="No sources here" /></div>
      ) : (
        <ol className="relative space-y-4 border-l pl-6">
          {shown.map((s) => {
            const linkedDecisions = decisions.filter((d) => d.sourceIds.includes(s.id)).length;
            const linkedTasks = tasks.filter((t) => t.sourceId === s.id).length;
            return (
              <li key={s.id} className="relative rounded-lg border bg-card p-4">
                <span className={s.verification === "confirmed" ? "absolute top-5 -left-[31px] size-3 rounded-full bg-green-700 ring-4 ring-background" : "absolute top-5 -left-[31px] size-3 rounded-full border-2 border-amber-600 bg-background ring-4 ring-background"} aria-hidden="true" />
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{s.type} · {s.date ? fmtDate(s.date) : "Date unknown"}{s.addedOn ? ` · added ${fmtDate(s.addedOn)}` : ""}</p>
                    <h2 className="font-semibold">{s.title}</h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <VerificationBadge value={s.verification} />
                    {s.contentStatus && <ToneBadge tone="gray">{s.contentStatus}</ToneBadge>}
                  </div>
                </div>
                {s.url && <SafeLink href={s.url} className="mt-1 text-sm">Open original</SafeLink>}
                {s.excerpt && (
                  <blockquote className="mt-3 max-h-48 overflow-y-auto border-l-2 pl-3 text-sm whitespace-pre-wrap">{s.excerpt}</blockquote>
                )}
                {s.notes && <p className="mt-2 text-sm">{s.notes}</p>}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Linked: {linkedDecisions} decision{linkedDecisions === 1 ? "" : "s"}, {linkedTasks} task{linkedTasks === 1 ? "" : "s"}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {s.verification === "unverified" ? (
                      <Button size="sm" variant="outline" onClick={() => upsert("sources", { ...s, verification: "confirmed" })}>Mark confirmed</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => upsert("sources", { ...s, verification: "unverified" })}>Mark unverified</Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setNewDecision(blankDecision("decision", [s.id]))}><ListPlus aria-hidden="true" /> Decision</Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setNewTask({ id: "", title: "", status: "todo", priority: "", owner: "", due: "", dependsOn: [], blocker: "", notes: "", origin: "source", sourceId: s.id })}
                    >
                      <ListPlus aria-hidden="true" /> Task
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Edit ${s.title}`} onClick={() => setEditing(s)}><Pencil aria-hidden="true" /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.title}`} onClick={() => del(s)}><Trash2 aria-hidden="true" /></Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {editing && <SourceDialog source={editing} onClose={() => setEditing(null)} />}
      {newDecision && <DecisionDialog decision={newDecision} onClose={() => setNewDecision(null)} />}
      {newTask && <TaskDialog task={newTask} onClose={() => setNewTask(null)} />}
    </div>
  );
}

function SourceDialog({ source, onClose }: { source: Source; onClose: () => void }) {
  const upsert = useTracker((s) => s.upsert);
  const [title, setTitle] = useState(source.title);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const pasted = !source.id && source.contentStatus.startsWith("Pasted");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (!title.trim()) return;
    const f = new FormData(e.currentTarget);
    setSaving(true);
    const ok = await upsert("sources", {
      ...source,
      id: source.id || newId("src"),
      title: title.trim(),
      type: String(f.get("type")) as SourceType,
      url: String(f.get("url") ?? "").trim(),
      date: String(f.get("date") ?? ""),
      verification: f.get("verification") === "confirmed" ? "confirmed" : "unverified",
      contentStatus: String(f.get("contentStatus") ?? "").trim(),
      excerpt: String(f.get("excerpt") ?? ""),
      notes: String(f.get("notes") ?? ""),
    });
    setSaving(false);
    if (ok) onClose();
    else setError("This change wasn't saved to SharePoint. Your edits are still in this form; try again.");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{source.id ? "Edit source" : pasted ? "Paste a discussion" : "Add note or link"}</DialogTitle>
          <DialogDescription>
            {pasted ? "Paste text from a Copilot or Cowork conversation. It is saved as unverified until you review it." : "Record where information came from."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="s-title" label="Title" className="sm:col-span-2" hint={title.trim() ? undefined : "Required."}>
            <Input id="s-title" value={title} onChange={(e) => setTitle(e.target.value)} required aria-describedby={title.trim() ? undefined : "s-title-hint"} />
          </Field>
          <Field id="s-type" label="Type">
            <NativeSelect id="s-type" name="type" defaultValue={source.type} className="w-full">
              {SOURCE_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field id="s-date" label="Date of original">
            <Input id="s-date" name="date" type="date" defaultValue={source.date} />
          </Field>
          <Field id="s-url" label="Link to original" className="sm:col-span-2">
            <Input id="s-url" name="url" type="url" placeholder="https://" defaultValue={source.url} />
          </Field>
          <Field id="s-excerpt" label={pasted ? "Discussion text" : "Excerpt"} className="sm:col-span-2">
            <Textarea id="s-excerpt" name="excerpt" rows={pasted ? 10 : 4} defaultValue={source.excerpt} className="font-mono text-xs" />
          </Field>
          <Field id="s-ver" label="Verification">
            <NativeSelect id="s-ver" name="verification" defaultValue={source.verification} className="w-full">
              <NativeSelectOption value="unverified">Unverified</NativeSelectOption>
              <NativeSelectOption value="confirmed">Confirmed</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field id="s-cs" label="Content status">
            <Input id="s-cs" name="contentStatus" defaultValue={source.contentStatus} />
          </Field>
          <Field id="s-notes" label="Notes" className="sm:col-span-2">
            <Textarea id="s-notes" name="notes" rows={2} defaultValue={source.notes} />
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
