import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { ImageUp, RotateCcw, ScanText } from "lucide-react";
import { Field } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { AgentNodeError, invokeInlineAgent } from "@/connectors/inline-agent";
import { dedupeAnswer } from "@/lib/decision-helper";
import { allocate, MAX_IMAGE_BYTES, parseReceipt, prepareImage, RECEIPT_PROMPT, receiptTotal, stripDigits, type ReceiptDraft, type ReceiptItem } from "@/lib/receipt-reader";
import { fmtMoney, todayISO } from "@/lib/tracker-calc";
import { newId, useTracker } from "@/lib/tracker-store";
import { COST_CATEGORIES, type CostLine, type Payment, type Source } from "@/lib/tracker-types";

type Img = Awaited<ReturnType<typeof prepareImage>>;

const money = (v: string): number | null => {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100;
};
const asText = (n: number | null) => (n == null ? "" : String(n));

export function ReceiptImportDialog({ onClose }: { onClose: () => void }) {
  const cur = useTracker((s) => s.data.settings.currency);
  const addReceipt = useTracker((s) => s.addReceipt);
  const [img, setImg] = useState<Img | null>(null);
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (img) URL.revokeObjectURL(img.previewUrl); }, [img]);

  const take = async (file: File | undefined | null) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      setError("Choose an image (PNG, JPG or a screenshot). For a PDF, take a screenshot of it first.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("That image is over 5 MB. Crop it or take a smaller screenshot.");
      return;
    }
    try {
      setError("");
      setDraft(null);
      setChecked(false);
      setImg(await prepareImage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "That image couldn't be opened.");
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
    if (f) {
      e.preventDefault();
      void take(f);
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    void take(e.dataTransfer.files[0]);
  };

  const read = async () => {
    if (!img || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await invokeInlineAgent(RECEIPT_PROMPT, { files: [{ name: img.name, content: img.content, contentType: img.contentType }] });
      const parsed = parseReceipt(dedupeAnswer(res.message ?? ""));
      if (parsed) setDraft(parsed);
      else setError("No items could be read from that image. Try a clearer or tighter screenshot, then read it again.");
    } catch (e) {
      setError(e instanceof AgentNodeError ? e.message : "The receipt couldn't be read just now. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const setItem = (idx: number, patch: Partial<ReceiptItem>) =>
    setDraft((d) => (d ? { ...d, items: d.items.map((it, i) => (i === idx ? { ...it, ...patch, derived: patch.price !== undefined ? false : it.derived } : it)) } : d));
  const setField = <K extends keyof ReceiptDraft>(k: K, v: ReceiptDraft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const alloc = draft ? allocate(draft) : null;
  const included = draft?.items.filter((i) => i.include) ?? [];
  const missingPrice = included.some((i) => i.price == null);
  const itemSum = draft ? Math.round(draft.items.reduce((a, i) => a + (i.price ?? 0), 0) * 100) / 100 : 0;
  const subtotalOff = draft?.subtotal != null && Math.abs(itemSum - draft.subtotal) > 0.02;
  const allIncluded = draft ? draft.items.every((i) => i.include) : false;
  const rTotal = draft ? receiptTotal(draft) : null;
  const totalOff = allIncluded && rTotal != null && alloc != null && !missingPrice && Math.abs(alloc.orderTotal - rTotal) > 0.05;
  const canSave = !!draft && included.length > 0 && !missingPrice && draft.status !== "unknown" && checked && !saving;

  const save = async () => {
    if (!draft || !alloc || !canSave) return;
    setSaving(true);
    const date = draft.date || todayISO();
    const vendor = draft.vendor || "Unknown store";
    const method = stripDigits(draft.paymentMethod) + (draft.credits > 0 ? `${draft.paymentMethod ? " + " : ""}points/gift card ${fmtMoney(draft.credits, cur)}` : "");
    const isEstimate = draft.status === "estimate";
    const kind = isEstimate ? "cart" : "receipt";
    const source: Source = {
      id: newId("src"),
      title: `${vendor} ${kind} ${date}`,
      type: isEstimate ? "Quote" : "Receipt",
      url: "",
      date,
      verification: isEstimate ? "unverified" : "confirmed",
      contentStatus: isEstimate
        ? "Store cart or product screenshot read and checked by the user; prices can change before ordering; the image isn't stored"
        : "Read from an uploaded screenshot and checked by the user; the image itself isn't stored",
      excerpt: included.map((i) => `${i.description}${i.price != null ? ` ${fmtMoney(i.price, cur)}` : ""}`).join("; ").slice(0, 1500),
      notes: [purpose && `Purpose: ${purpose}`, draft.tax != null && `Tax ${fmtMoney(draft.tax, cur)}`, rTotal != null && `Receipt total ${fmtMoney(rTotal, cur)}`].filter(Boolean).join(". "),
      addedOn: todayISO(),
    };
    const lines = draft.items.flatMap((it, idx) => {
      const total = alloc.totals[idx];
      if (!it.include || total == null) return [];
      const line: CostLine = {
        id: newId("cost"),
        description: it.quantity && it.quantity > 1 ? `${it.description} (x${it.quantity})` : it.description,
        category: it.category,
        vendor,
        estimate: isEstimate ? total : null,
        committed: isEstimate ? null : total,
        payments: [],
        cancelled: false,
        sourceUrl: "",
        sourceId: "",
        verification: isEstimate ? "unverified" : "confirmed",
        notes: [
          isEstimate && `Estimate from a ${vendor} cart screenshot on ${date}; not ordered. Prices can change.`,
          `${vendor} ${kind} ${date}: price ${fmtMoney(it.price ?? 0, cur)}; amount includes its share of tax/shipping/discounts, split in proportion to price.`,
          it.derived && "Price wasn't shown on the receipt; worked out from the subtotal.",
          purpose && `Purpose: ${purpose}`,
        ].filter(Boolean).join(" "),
      };
      const payment: Payment | null = draft.status === "paid" ? { id: newId("pay"), date, amount: total, method, receiptUrl: "", note: `${vendor} receipt ${date}` } : null;
      return [{ line, payment }];
    });
    const ok = await addReceipt(source, lines);
    setSaving(false);
    if (ok) onClose();
    else setError("The receipt wasn't fully saved. Check Costs and Sources, then try again for anything missing.");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl" onPaste={onPaste}>
        <DialogHeader>
          <DialogTitle>Add costs from a receipt or cart</DialogTitle>
          <DialogDescription>
            Upload or paste a screenshot of a receipt, order, or a store cart you haven't ordered yet. The helper reads the items; you check them before anything is saved. The image isn't stored, and addresses and card numbers are left out.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="space-y-3">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-4 text-center text-sm text-muted-foreground"
            >
              {img ? (
                <img src={img.previewUrl} alt="Receipt to read" className="max-h-80 w-full rounded object-contain" />
              ) : (
                <>
                  <ImageUp className="size-8" aria-hidden="true" />
                  <p>Drop a screenshot here, paste it (Ctrl+V), or choose a file.</p>
                </>
              )}
              <input ref={fileRef} id="receipt-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>{img ? "Choose a different image" : "Choose image"}</Button>
            </div>
            <Field id="receipt-purpose" label="What's it for? (optional)">
              <Input id="receipt-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. shower waterproofing" />
            </Field>
            <Button type="button" onClick={read} disabled={!img || busy} className="w-full">
              <ScanText aria-hidden="true" /> {busy ? "Reading receipt…" : draft ? "Read again" : "Read receipt"}
            </Button>
            <div aria-live="polite" className="text-sm">
              {busy && <p className="text-muted-foreground">Reading the receipt. This can take up to a minute.</p>}
              {error && (
                <p role="alert" className="flex flex-wrap items-center gap-2 text-red-700 dark:text-red-300">
                  {error}
                  {img && !busy && <Button size="sm" variant="outline" onClick={read}><RotateCcw aria-hidden="true" /> Retry</Button>}
                </p>
              )}
            </div>
            <p className="text-xs text-muted-foreground">This uses AI, and each read uses AI credits.</p>
          </div>

          <div className="min-w-0 space-y-3" aria-busy={busy}>
            {!draft ? (
              <p className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">The items will appear here to check and edit.</p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="r-vendor" label="Store"><Input id="r-vendor" value={draft.vendor} onChange={(e) => setField("vendor", e.target.value)} /></Field>
                  <Field id="r-date" label="Date"><Input id="r-date" type="date" value={draft.date} onChange={(e) => setField("date", e.target.value)} /></Field>
                  <Field id="r-status" label="Status">
                    <NativeSelect id="r-status" value={draft.status} onChange={(e) => setField("status", e.target.value as ReceiptDraft["status"])} className="w-full">
                      <NativeSelectOption value="unknown">Choose…</NativeSelectOption>
                      <NativeSelectOption value="paid">Paid (adds payments)</NativeSelectOption>
                      <NativeSelectOption value="ordered">Ordered, not paid yet</NativeSelectOption>
                      <NativeSelectOption value="estimate">Estimate (cart, not ordered)</NativeSelectOption>
                    </NativeSelect>
                  </Field>
                  <Field id="r-method" label="Paid with"><Input id="r-method" value={draft.paymentMethod} onChange={(e) => setField("paymentMethod", e.target.value)} placeholder="e.g. Visa" /></Field>
                  <Field id="r-tax" label="Tax"><Input id="r-tax" inputMode="decimal" value={asText(draft.tax)} onChange={(e) => setField("tax", money(e.target.value))} /></Field>
                  <Field id="r-ship" label="Shipping / fees"><Input id="r-ship" inputMode="decimal" value={asText(draft.shipping)} onChange={(e) => setField("shipping", money(e.target.value))} /></Field>
                  <Field id="r-disc" label="Discounts"><Input id="r-disc" inputMode="decimal" value={asText(draft.discount)} onChange={(e) => setField("discount", money(e.target.value))} /></Field>
                  <Field id="r-credits" label="Points / gift card used"><Input id="r-credits" inputMode="decimal" value={asText(draft.credits)} onChange={(e) => setField("credits", money(e.target.value) ?? 0)} /></Field>
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Items (untick anything that isn't for the remodel)</legend>
                  <ul className="divide-y rounded-lg border">
                    {draft.items.map((it, i) => (
                      <li key={i} className="grid gap-2 p-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)_9rem_6rem] sm:items-center">
                        <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={it.include} onChange={(e) => setItem(i, { include: e.target.checked })} aria-label={`Include ${it.description}`} />
                        <Input value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} aria-label={`Item ${i + 1} description`} />
                        <NativeSelect value={it.category} onChange={(e) => setItem(i, { category: e.target.value })} aria-label={`Item ${i + 1} category`} className="w-full">
                          {COST_CATEGORIES.map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}
                        </NativeSelect>
                        <div>
                          <Input inputMode="decimal" value={asText(it.price)} onChange={(e) => setItem(i, { price: money(e.target.value) })} aria-label={`Item ${i + 1} price before tax`} aria-invalid={it.include && it.price == null} placeholder="Price" />
                          {it.derived && <span className="text-xs text-muted-foreground">from subtotal</span>}
                          {it.include && alloc?.totals[i] != null && <span className="block text-xs text-muted-foreground tabular-nums">{fmtMoney(alloc.totals[i]!, cur)} incl. tax</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </fieldset>

                <div className="space-y-1 rounded-lg border bg-muted/40 p-3 text-sm" aria-live="polite">
                  <p>Items total: <span className="tabular-nums">{fmtMoney(itemSum, cur)}</span>{draft.subtotal != null && <> · receipt subtotal <span className="tabular-nums">{fmtMoney(draft.subtotal, cur)}</span></>}</p>
                  {alloc && !missingPrice && <p className="font-medium">Will add: <span className="tabular-nums">{fmtMoney(alloc.orderTotal, cur)}</span> across {included.length} line{included.length === 1 ? "" : "s"}{draft.status === "paid" ? ", marked paid" : draft.status === "ordered" ? ", committed but not paid" : draft.status === "estimate" ? ", as estimates (not ordered)" : ""}{rTotal != null && <> · receipt total {fmtMoney(rTotal, cur)}</>}</p>}
                  {missingPrice && <p className="text-amber-800 dark:text-amber-200">Enter a price for each ticked item, or untick it.</p>}
                  {subtotalOff && <p className="text-amber-800 dark:text-amber-200">The item prices don't add up to the subtotal. Check for a missed or misread item.</p>}
                  {totalOff && <p className="text-amber-800 dark:text-amber-200">This doesn't match the receipt total. Check tax, shipping, discounts and points.</p>}
                  {draft.status === "unknown" && <p className="text-amber-800 dark:text-amber-200">Choose whether this was paid, ordered, or is just a cart estimate.</p>}
                </div>

                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                  <span>I checked these against the screenshot.</span>
                </label>
              </>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={!canSave}>{saving ? "Saving…" : "Save to Costs"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
