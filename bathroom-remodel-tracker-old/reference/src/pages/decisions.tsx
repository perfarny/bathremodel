import { useState, type FormEvent } from "react";
import { ClipboardList, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { DecisionHelper } from "@/components/decision-helper";
import { EmptyState } from "@/components/states";
import { Field, SafeLink, ToneBadge } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/use-confirm";
import { fmtDate, todayISO } from "@/lib/tracker-calc";
import { DECISION_LABEL, DECISION_TONE } from "@/lib/tracker-labels";
import { newId, useTracker } from "@/lib/tracker-store";
import { blankDecision, type Decision, type DecisionStatus } from "@/lib/tracker-types";

const ORDER: DecisionStatus[] = ["unverified-topic", "open", "reviewing", "confirmed", "dropped"];

export function DecisionsPage() {
  const decisions = useTracker((s) => s.data.decisions);
  const sources = useTracker((s) => s.data.sources);
  const remove = useTracker((s) => s.remove);
  const confirm = useConfirm();
  const [kind, setKind] = useState<"all" | Decision["kind"]>("all");
  const [editing, setEditing] = useState<Decision | null>(null);
  const [helping, setHelping] = useState<Decision | null>(null);

  const shown = decisions.filter((d) => kind === "all" || d.kind === kind);
  const groups = ORDER.map((st) => ({ st, items: shown.filter((d) => d.status === st) })).filter((g) => g.items.length);

  const del = async (d: Decision) => {
    if (await confirm({ title: `Delete "${d.topic}"?`, confirmLabel: "Delete", destructive: true })) remove("decisions", d.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Selections &amp; decisions</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing(blankDecision("product"))}><Plus aria-hidden="true" /> Product selection</Button>
          <Button onClick={() => setEditing(blankDecision("decision"))}><Plus aria-hidden="true" /> Decision</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {([["all", "All"], ["decision", "Decisions"], ["product", "Product selections"]] as const).map(([k, label]) => (
          <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} aria-pressed={kind === k} onClick={() => setKind(k)}>{label}</Button>
        ))}
      </div>

      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed"><EmptyState icon={ClipboardList} title="Nothing recorded yet" /></div>
      ) : (
        groups.map((g) => (
          <section key={g.st} aria-labelledby={`dg-${g.st}`} className="space-y-3">
            <h2 id={`dg-${g.st}`} className="flex items-center gap-2 text-base font-semibold">
              {DECISION_LABEL[g.st]} <span className="text-sm font-normal text-muted-foreground">({g.items.length})</span>
            </h2>
            {g.st === "unverified-topic" && (
              <p className="text-sm">These topics came from search summaries of your Cowork discussions. They are not decisions or purchases until you confirm them against the original.</p>
            )}
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {g.items.map((d) => (
                <li key={d.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{d.kind === "product" ? "Product selection" : "Decision"}</p>
                      <h3 className="font-semibold">{d.topic}</h3>
                    </div>
                    <ToneBadge tone={DECISION_TONE[d.status]}>{DECISION_LABEL[d.status]}</ToneBadge>
                  </div>
                  {d.question && <p className="text-sm">{d.question}</p>}
                  {d.alternatives && (
                    <div className="text-sm">
                      <p className="text-xs font-medium text-muted-foreground">Options considered</p>
                      <p className="whitespace-pre-line">{d.alternatives}</p>
                    </div>
                  )}
                  {(d.choice || d.product) && (
                    <div className="rounded-md bg-muted p-2 text-sm">
                      <p className="text-xs font-medium">{d.status === "confirmed" ? "Chosen" : "Leaning toward"}</p>
                      <p>{[d.choice, d.product].filter(Boolean).join(" — ")}{d.vendor ? ` (${d.vendor})` : ""}</p>
                      {d.productUrl && <SafeLink href={d.productUrl} className="text-xs">Product page</SafeLink>}
                    </div>
                  )}
                  {d.rationale && <p className="text-sm"><span className="font-medium">Why: </span>{d.rationale}</p>}
                  {(d.decidedBy || d.decidedOn) && (
                    <p className="text-xs text-muted-foreground">Decided{d.decidedBy ? ` by ${d.decidedBy}` : ""}{d.decidedOn ? ` on ${fmtDate(d.decidedOn)}` : ""}</p>
                  )}
                  {d.sourceIds.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Source: {d.sourceIds.map((id) => sources.find((s) => s.id === id)?.title ?? "removed source").join("; ")}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap justify-end gap-1">
                    {d.status !== "dropped" && (
                      <Button size="sm" variant="secondary" onClick={() => setHelping(d)}><Sparkles aria-hidden="true" /> Help me decide</Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setEditing(d)}><Pencil aria-hidden="true" /> {d.status === "unverified-topic" ? "Review" : "Edit"}</Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${d.topic}`} onClick={() => del(d)}><Trash2 aria-hidden="true" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {editing && <DecisionDialog decision={editing} onClose={() => setEditing(null)} />}
      {helping && <DecisionHelper decision={helping} onClose={() => setHelping(null)} />}
    </div>
  );
}

export function DecisionDialog({ decision, onClose }: { decision: Decision; onClose: () => void }) {
  const upsert = useTracker((s) => s.upsert);
  const sources = useTracker((s) => s.data.sources);
  const [topic, setTopic] = useState(decision.topic);
  const [status, setStatus] = useState<DecisionStatus>(decision.status);
  const [srcIds, setSrcIds] = useState<string[]>(decision.sourceIds);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isProduct = decision.kind === "product";

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (!topic.trim()) return;
    const f = new FormData(e.currentTarget);
    const decidedOn = String(f.get("decidedOn") ?? "");
    setSaving(true);
    const ok = await upsert("decisions", {
      ...decision,
      id: decision.id || newId("dec"),
      topic: topic.trim(),
      status,
      question: String(f.get("question") ?? ""),
      alternatives: String(f.get("alternatives") ?? ""),
      choice: String(f.get("choice") ?? "").trim(),
      product: String(f.get("product") ?? "").trim(),
      vendor: String(f.get("vendor") ?? "").trim(),
      productUrl: String(f.get("productUrl") ?? "").trim(),
      rationale: String(f.get("rationale") ?? ""),
      decidedBy: String(f.get("decidedBy") ?? "").trim(),
      decidedOn: status === "confirmed" && !decidedOn ? todayISO() : decidedOn,
      sourceIds: srcIds,
    });
    setSaving(false);
    if (ok) onClose();
    else setError("This change wasn't saved to SharePoint. Your edits are still in this form; try again.");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{decision.id ? `Edit ${isProduct ? "product selection" : "decision"}` : `Add ${isProduct ? "product selection" : "decision"}`}</DialogTitle>
          <DialogDescription>Set status to Confirmed only once it's actually agreed.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="d-topic" label={isProduct ? "Item (e.g. vanity, faucet)" : "Topic"} className="sm:col-span-2" hint={topic.trim() ? undefined : "Required."}>
            <Input id="d-topic" value={topic} onChange={(e) => setTopic(e.target.value)} required aria-describedby={topic.trim() ? undefined : "d-topic-hint"} />
          </Field>
          <Field id="d-status" label="Status" className="sm:col-span-2">
            <NativeSelect id="d-status" value={status} onChange={(e) => setStatus(e.target.value as DecisionStatus)} className="w-full">
              {ORDER.map((s) => <NativeSelectOption key={s} value={s}>{DECISION_LABEL[s]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field id="d-q" label="Open question" className="sm:col-span-2">
            <Textarea id="d-q" name="question" rows={2} defaultValue={decision.question} />
          </Field>
          <Field id="d-alt" label="Options considered (one per line)" className="sm:col-span-2">
            <Textarea id="d-alt" name="alternatives" rows={3} defaultValue={decision.alternatives} />
          </Field>
          <Field id="d-choice" label={status === "confirmed" ? "Chosen option" : "Leaning toward"} className={isProduct ? "" : "sm:col-span-2"}>
            <Input id="d-choice" name="choice" defaultValue={decision.choice} />
          </Field>
          {isProduct && (
            <>
              <Field id="d-prod" label="Model / SKU">
                <Input id="d-prod" name="product" defaultValue={decision.product} />
              </Field>
              <Field id="d-vendor" label="Vendor">
                <Input id="d-vendor" name="vendor" defaultValue={decision.vendor} />
              </Field>
              <Field id="d-url" label="Product link">
                <Input id="d-url" name="productUrl" type="url" placeholder="https://" defaultValue={decision.productUrl} />
              </Field>
            </>
          )}
          <Field id="d-why" label="Rationale" className="sm:col-span-2">
            <Textarea id="d-why" name="rationale" rows={2} defaultValue={decision.rationale} />
          </Field>
          <Field id="d-by" label="Decided by">
            <Input id="d-by" name="decidedBy" defaultValue={decision.decidedBy} />
          </Field>
          <Field id="d-on" label="Decided on">
            <Input id="d-on" name="decidedOn" type="date" defaultValue={decision.decidedOn} />
          </Field>
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="text-sm font-medium">Sources</legend>
            {sources.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sources recorded.</p>
            ) : (
              <div className="grid max-h-32 gap-1.5 overflow-y-auto rounded-md border p-2">
                {sources.map((s) => (
                  <label key={s.id} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={srcIds.includes(s.id)} onChange={(e) => setSrcIds((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((x) => x !== s.id)))} />
                    {s.title}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 dark:text-red-300">{error}</p>}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!topic.trim() || saving}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
