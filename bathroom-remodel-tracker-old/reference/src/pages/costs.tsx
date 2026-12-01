import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Receipt, ScanText, Trash2, Wallet } from "lucide-react";
import { ReceiptImportDialog } from "@/components/receipt-import";
import { BudgetBar } from "@/components/budget-bar";
import { CategoryPie } from "@/components/category-pie";
import { EmptyState } from "@/components/states";
import { Field, SafeLink, ToneBadge, VerificationBadge, type Tone } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/use-confirm";
import { fmtDate, fmtMoney, parseAmount, splitLine, stageOf, todayISO, totalsOf, type LineStage } from "@/lib/tracker-calc";
import { newId, useTracker } from "@/lib/tracker-store";
import { COST_CATEGORIES, type CostLine, type Payment } from "@/lib/tracker-types";

const STAGE_TONE: Record<LineStage, Tone> = {
  "No amount": "gray",
  Estimate: "violet",
  Committed: "blue",
  "Partly paid": "amber",
  Paid: "green",
  Cancelled: "gray",
};

const blankLine = (): CostLine => ({
  id: "",
  description: "",
  category: "Other",
  vendor: "",
  estimate: null,
  committed: null,
  payments: [],
  cancelled: false,
  sourceUrl: "",
  sourceId: "",
  verification: "unverified",
  notes: "",
});

export function CostsPage() {
  const data = useTracker((s) => s.data);
  const remove = useTracker((s) => s.remove);
  const confirm = useConfirm();
  const [editing, setEditing] = useState<CostLine | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [cat, setCat] = useState("all");
  const cur = data.settings.currency;

  const totals = useMemo(() => totalsOf(data.costs), [data.costs]);
  const rows = data.costs.filter((l) => cat === "all" || l.category === cat);
  const shownTotals = totalsOf(rows);
  const usedCats = Array.from(new Set(data.costs.map((l) => l.category))).sort();
  const payLine = data.costs.find((l) => l.id === paying) ?? null;

  const del = async (l: CostLine) => {
    if (await confirm({ title: `Delete "${l.description || "cost line"}"?`, description: "Its payments are deleted too.", confirmLabel: "Delete", destructive: true })) {
      remove("costs", l.id);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Costs</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setBudgetOpen(true)}>
            <Wallet aria-hidden="true" /> Budget &amp; contingency
          </Button>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <ScanText aria-hidden="true" /> Add from receipt or cart
          </Button>
          <Button onClick={() => setEditing(blankLine())}>
            <Plus aria-hidden="true" /> Add cost line
          </Button>
        </div>
      </div>

      <section className="rounded-lg border bg-card p-5">
        <BudgetBar totals={totals} settings={data.settings} />
      </section>

      <CategoryPie costs={data.costs} currency={data.settings.currency} />

      <section aria-labelledby="ledger-h" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="ledger-h" className="text-lg font-semibold">Ledger</h2>
          {data.costs.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="cat-filter" className="text-sm">Category</label>
              <NativeSelect id="cat-filter" size="sm" value={cat} onChange={(e) => setCat(e.target.value)}>
                <NativeSelectOption value="all">All categories</NativeSelectOption>
                {usedCats.map((c) => (
                  <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          )}
        </div>
        {data.costs.length === 0 ? (
          <div className="rounded-lg border border-dashed">
            <EmptyState
              icon={Receipt}
              title="No costs entered"
              description="Add estimates, quotes you've accepted, and payments you've made. Totals stay blank until you do."
              action={<Button onClick={() => setEditing(blankLine())}><Plus aria-hidden="true" /> Add cost line</Button>}
            />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <caption className="sr-only">Cost ledger{cat !== "all" ? `, filtered to ${cat}` : ""}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Item</TableHead>
                  <TableHead scope="col">Stage</TableHead>
                  <TableHead scope="col" className="text-right">Estimate</TableHead>
                  <TableHead scope="col" className="text-right">Committed</TableHead>
                  <TableHead scope="col" className="text-right">Paid</TableHead>
                  <TableHead scope="col" className="text-right">Projected</TableHead>
                  <TableHead scope="col">Source</TableHead>
                  <TableHead scope="col"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((l) => {
                  const s = splitLine(l);
                  const stage = stageOf(l);
                  return (
                    <TableRow key={l.id}>
                      <TableHead scope="row" className="min-w-52 py-3 align-top font-normal whitespace-normal">
                        <p className={l.cancelled ? "font-medium line-through" : "font-medium"}>{l.description || "Untitled"}</p>
                        <p className="text-xs text-muted-foreground">{[l.category, l.vendor].filter(Boolean).join(" · ")}</p>
                        {s.overpaid && <p className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">Payments exceed the committed amount</p>}
                      </TableHead>
                      <TableCell className="align-top"><ToneBadge tone={STAGE_TONE[stage]}>{stage}</ToneBadge></TableCell>
                      <TableCell className="text-right align-top tabular-nums">{l.estimate === null ? "—" : fmtMoney(l.estimate, cur)}</TableCell>
                      <TableCell className="text-right align-top tabular-nums">{l.committed === null ? "—" : fmtMoney(l.committed, cur)}</TableCell>
                      <TableCell className="text-right align-top tabular-nums">
                        {l.payments.length === 0 ? "—" : fmtMoney(s.paid, cur)}
                        {l.payments.length > 0 && <span className="block text-xs text-muted-foreground">{l.payments.length} payment{l.payments.length > 1 ? "s" : ""}</span>}
                      </TableCell>
                      <TableCell className="text-right align-top font-medium tabular-nums">{s.projected === 0 && stage === "No amount" ? "—" : fmtMoney(s.projected, cur)}</TableCell>
                      <TableCell className="max-w-48 align-top whitespace-normal">
                        <div className="space-y-1">
                          <VerificationBadge value={l.verification} />
                          {l.sourceUrl && <SafeLink href={l.sourceUrl} className="text-xs">Quote or receipt</SafeLink>}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="outline" onClick={() => setPaying(l.id)}>Payments</Button>
                          <Button size="icon-sm" variant="ghost" aria-label={`Edit ${l.description || "cost line"}`} onClick={() => setEditing(l)}><Pencil aria-hidden="true" /></Button>
                          <Button size="icon-sm" variant="ghost" aria-label={`Delete ${l.description || "cost line"}`} onClick={() => del(l)}><Trash2 aria-hidden="true" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableHead scope="row" colSpan={4} className="font-semibold">
                    {cat === "all" ? "Total" : `${cat} total`}
                  </TableHead>
                  <TableCell className="text-right font-semibold tabular-nums">{fmtMoney(shownTotals.paid, cur)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{fmtMoney(shownTotals.projected, cur)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Projected = paid + what's still owed on a commitment, or the unpaid part of the estimate when nothing is committed. A commitment replaces its estimate, so nothing is counted twice.
        </p>
      </section>

      {importing && <ReceiptImportDialog onClose={() => setImporting(false)} />}
      {editing && <LineDialog line={editing} onClose={() => setEditing(null)} />}
      {payLine && <PaymentsDialog line={payLine} onClose={() => setPaying(null)} />}
      {budgetOpen && <BudgetDialog onClose={() => setBudgetOpen(false)} />}
    </div>
  );
}

function LineDialog({ line, onClose }: { line: CostLine; onClose: () => void }) {
  const upsert = useTracker((s) => s.upsert);
  const [saving, setSaving] = useState(false);
  const sources = useTracker((s) => s.data.sources);
  const [error, setError] = useState("");
  const [desc, setDesc] = useState(line.description);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    const f = new FormData(e.currentTarget);
    const estimate = parseAmount(f.get("estimate"));
    const committed = parseAmount(f.get("committed"));
    if (estimate === "invalid" || committed === "invalid") {
      setError("Amounts must be positive numbers, or left blank if not known.");
      return;
    }
    if (!desc.trim()) return;
    setSaving(true);
    const ok = await upsert("costs", {
      ...line,
      id: line.id || newId("cost"),
      description: desc.trim(),
      category: String(f.get("category") ?? "Other"),
      vendor: String(f.get("vendor") ?? "").trim(),
      estimate,
      committed,
      cancelled: f.get("cancelled") === "on",
      sourceUrl: String(f.get("sourceUrl") ?? "").trim(),
      sourceId: String(f.get("sourceId") ?? ""),
      verification: f.get("verification") === "confirmed" ? "confirmed" : "unverified",
      notes: String(f.get("notes") ?? ""),
    });
    setSaving(false);
    if (ok) onClose();
    else setError("This change wasn't saved to SharePoint. Your edits are still in this form; try again.");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{line.id ? "Edit cost line" : "Add cost line"}</DialogTitle>
          <DialogDescription>Leave an amount blank if it isn't known yet.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="c-desc" label="Description" className="sm:col-span-2" hint={desc.trim() ? undefined : "A description is required."}>
            <Input id="c-desc" value={desc} onChange={(e) => setDesc(e.target.value)} aria-describedby={desc.trim() ? undefined : "c-desc-hint"} required />
          </Field>
          <Field id="c-cat" label="Category">
            <NativeSelect id="c-cat" name="category" defaultValue={line.category} className="w-full">
              {(COST_CATEGORIES.includes(line.category) ? COST_CATEGORIES : [...COST_CATEGORIES, line.category]).map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field id="c-vendor" label="Vendor or payee">
            <Input id="c-vendor" name="vendor" defaultValue={line.vendor} />
          </Field>
          <Field id="c-est" label="Estimate" hint="A rough or quoted figure not yet agreed.">
            <Input id="c-est" name="estimate" inputMode="decimal" defaultValue={line.estimate ?? ""} aria-describedby="c-est-hint" />
          </Field>
          <Field id="c-com" label="Committed amount" hint="Agreed contract, order or deposit total.">
            <Input id="c-com" name="committed" inputMode="decimal" defaultValue={line.committed ?? ""} aria-describedby="c-com-hint" />
          </Field>
          <Field id="c-url" label="Quote, invoice or receipt link" className="sm:col-span-2">
            <Input id="c-url" name="sourceUrl" type="url" placeholder="https://" defaultValue={line.sourceUrl} />
          </Field>
          <Field id="c-src" label="Related source">
            <NativeSelect id="c-src" name="sourceId" defaultValue={line.sourceId} className="w-full">
              <NativeSelectOption value="">None</NativeSelectOption>
              {sources.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.title}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field id="c-ver" label="Verification">
            <NativeSelect id="c-ver" name="verification" defaultValue={line.verification} className="w-full">
              <NativeSelectOption value="unverified">Unverified</NativeSelectOption>
              <NativeSelectOption value="confirmed">Confirmed</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field id="c-notes" label="Notes" className="sm:col-span-2">
            <Textarea id="c-notes" name="notes" rows={2} defaultValue={line.notes} />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="cancelled" defaultChecked={line.cancelled} className="size-4 accent-[var(--primary)]" />
            Cancelled (only payments already made still count)
          </label>
          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 dark:text-red-300">{error}</p>}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!desc.trim() || saving}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentsDialog({ line, onClose }: { line: CostLine; onClose: () => void }) {
  const addPayment = useTracker((s) => s.addPayment);
  const removePayment = useTracker((s) => s.removePayment);
  const [saving, setSaving] = useState(false);
  const cur = useTracker((s) => s.data.settings.currency);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const s = splitLine(line);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const amt = parseAmount(amount);
    if (amt === null || amt === "invalid" || amt === 0) {
      setError("Enter the amount actually paid.");
      return;
    }
    const p: Payment = {
      id: newId("pay"),
      date: String(f.get("date") ?? ""),
      amount: amt,
      method: String(f.get("method") ?? "").trim(),
      receiptUrl: String(f.get("receiptUrl") ?? "").trim(),
      note: String(f.get("note") ?? "").trim(),
    };
    setSaving(true);
    const ok = await addPayment(line.id, p);
    setSaving(false);
    if (ok) {
      setAmount("");
      setError("");
      form.reset();
    } else setError("This payment wasn't saved to SharePoint. Try again.");
  };

  const removePay = (id: string) => removePayment(id);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Payments: {line.description || "Untitled"}</DialogTitle>
          <DialogDescription>
            Paid {fmtMoney(s.paid, cur)}
            {line.committed !== null ? ` of ${fmtMoney(line.committed, cur)} committed` : line.estimate !== null ? ` against an estimate of ${fmtMoney(line.estimate, cur)}` : ""}.
          </DialogDescription>
        </DialogHeader>
        {line.payments.length > 0 ? (
          <ul className="divide-y rounded-md border">
            {line.payments.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium tabular-nums">{fmtMoney(p.amount, cur)} <span className="font-normal text-muted-foreground">{p.date ? fmtDate(p.date) : "No date"}{p.method ? ` · ${p.method}` : ""}</span></p>
                  {p.note && <p className="text-muted-foreground">{p.note}</p>}
                  {p.receiptUrl ? <SafeLink href={p.receiptUrl} className="text-xs">Receipt</SafeLink> : <p className="text-xs text-muted-foreground">No receipt link</p>}
                </div>
                <Button size="icon-sm" variant="ghost" aria-label={`Delete payment of ${fmtMoney(p.amount, cur)}`} onClick={() => removePay(p.id)}><Trash2 aria-hidden="true" /></Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No payments recorded.</p>
        )}
        <form onSubmit={add} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <h3 className="text-sm font-semibold sm:col-span-2">Record a payment</h3>
          <Field id="p-amt" label="Amount paid">
            <Input id="p-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <Field id="p-date" label="Date">
            <Input id="p-date" name="date" type="date" defaultValue={todayISO()} />
          </Field>
          <Field id="p-method" label="Method">
            <Input id="p-method" name="method" placeholder="Card, check, transfer…" />
          </Field>
          <Field id="p-rec" label="Receipt link">
            <Input id="p-rec" name="receiptUrl" type="url" placeholder="https://" />
          </Field>
          <Field id="p-note" label="Note" className="sm:col-span-2">
            <Input id="p-note" name="note" />
          </Field>
          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 dark:text-red-300">{error}</p>}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Done</Button>
            <Button type="submit" disabled={!amount.trim() || saving}>{saving ? "Saving…" : "Add payment"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BudgetDialog({ onClose }: { onClose: () => void }) {
  const settings = useTracker((s) => s.data.settings);
  const updateSettings = useTracker((s) => s.updateSettings);
  const [mode, setMode] = useState(settings.contingencyMode);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    const f = new FormData(e.currentTarget);
    const budget = parseAmount(f.get("budget"));
    const cont = parseAmount(f.get("contingency"));
    const currency = String(f.get("currency") ?? "USD").toUpperCase().trim();
    if (budget === "invalid" || cont === "invalid") return setError("Use positive numbers, or leave blank.");
    if (mode === "percent" && cont !== null && cont > 100) return setError("A percentage can't be over 100.");
    if (!/^[A-Z]{3}$/.test(currency)) return setError("Currency must be a 3-letter code such as USD.");
    setSaving(true);
    const ok = await updateSettings({ budget, contingencyMode: mode, contingencyValue: cont, currency });
    setSaving(false);
    if (ok) onClose();
    else setError("This change wasn't saved to SharePoint. Try again.");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Budget &amp; contingency</DialogTitle>
          <DialogDescription>Contingency is held inside the total budget. Leave blank until decided.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field id="b-budget" label="Total budget">
            <Input id="b-budget" name="budget" inputMode="decimal" defaultValue={settings.budget ?? ""} />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Contingency as</legend>
            <div className="flex gap-2" role="group">
              {(["percent", "amount"] as const).map((m) => (
                <Button key={m} type="button" size="sm" variant={mode === m ? "default" : "outline"} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  {m === "percent" ? "% of budget" : "Fixed amount"}
                </Button>
              ))}
            </div>
            <label htmlFor="b-cont" className="sr-only">Contingency {mode === "percent" ? "percent" : "amount"}</label>
            <Input id="b-cont" name="contingency" inputMode="decimal" defaultValue={settings.contingencyValue ?? ""} placeholder={mode === "percent" ? "Percent" : "Amount"} />
          </fieldset>
          <Field id="b-cur" label="Currency code">
            <Input id="b-cur" name="currency" defaultValue={settings.currency} maxLength={3} className="w-24 uppercase" />
          </Field>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
