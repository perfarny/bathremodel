import { useRef, useState } from "react";
import { Copy, ExternalLink, Lightbulb, RotateCcw, ShoppingCart, Sparkles } from "lucide-react";
import { AgentChat } from "@/components/agent-chat";
import { MarkdownText } from "@/components/markdown-text";
import { ToneBadge } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { AgentNodeError, invokeInlineAgent } from "@/connectors/inline-agent";
import {
  askPrompt,
  dedupeAnswer,
  itemEstimate,
  optionsPrompt,
  parseOptions,
  parseShopping,
  shoppingPrompt,
  STORE_LABEL,
  storeLinks,
  type ShoppingItem,
  type Store,
} from "@/lib/decision-helper";
import { safeUrl } from "@/lib/safe-url";
import { fmtMoney, todayISO } from "@/lib/tracker-calc";
import { DECISION_LABEL, DECISION_TONE } from "@/lib/tracker-labels";
import { newId, useTracker } from "@/lib/tracker-store";
import type { CostLine, Decision } from "@/lib/tracker-types";

const errorText = (e: unknown) =>
  e instanceof AgentNodeError ? e.message : "The helper couldn't answer just now. Try again.";

/** One single-flight AI request with a truthful status. */
function useAsk() {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const run = async (prompt: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await invokeInlineAgent(prompt);
      if (res.message?.trim()) setAnswer(dedupeAnswer(res.message));
      else setError("The helper returned an empty answer. Try again.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return { busy, answer, error, run };
}

function Status({ busy, error, onRetry, label }: { busy: boolean; error: string; onRetry: () => void; label: string }) {
  return (
    <div aria-live="polite" className="text-sm">
      {busy && <p className="text-muted-foreground">Thinking… this can take up to a minute.</p>}
      {!busy && error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-red-700 dark:text-red-300">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={onRetry}><RotateCcw aria-hidden="true" /> Retry {label}</Button>
        </div>
      )}
    </div>
  );
}

export function DecisionHelper({ decision, onClose }: { decision: Decision; onClose: () => void }) {
  const data = useTracker((s) => s.data);
  // Always work on the latest saved copy of this topic.
  const d = data.decisions.find((x) => x.id === decision.id) ?? decision;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="border-b">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" aria-hidden="true" /> Help me decide: {d.topic}</SheetTitle>
            <ToneBadge tone={DECISION_TONE[d.status]}>{DECISION_LABEL[d.status]}</ToneBadge>
          </div>
          <SheetDescription>
            AI suggestions based on this tracker's records and your room dimensions. They are unverified: check them, and nothing is saved unless you choose to.
          </SheetDescription>
        </SheetHeader>
        <Tabs defaultValue="options" className="flex min-h-0 flex-1 flex-col p-4">
          <TabsList className="w-full">
            <TabsTrigger value="options"><Lightbulb aria-hidden="true" /> Options</TabsTrigger>
            <TabsTrigger value="ask">Ask</TabsTrigger>
            <TabsTrigger value="shop"><ShoppingCart aria-hidden="true" /> Shopping list</TabsTrigger>
          </TabsList>
          <TabsContent value="options" className="mt-4"><OptionsTab d={d} /></TabsContent>
          <TabsContent value="ask" className="mt-4"><AskTab d={d} /></TabsContent>
          <TabsContent value="shop" className="mt-4"><ShopTab d={d} /></TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

function OptionsTab({ d }: { d: Decision }) {
  const data = useTracker((s) => s.data);
  const upsert = useTracker((s) => s.upsert);
  const ask = useAsk();
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const { options, rest } = parseOptions(ask.answer);
  const go = () => {
    setSaved("");
    void ask.run(optionsPrompt(data, d));
  };
  const addOptions = async () => {
    if (saving || options.length === 0) return;
    const have = new Set(d.alternatives.split("\n").map((l) => l.trim().toLowerCase()));
    const fresh = options.filter((o) => !have.has(o.toLowerCase()) && !have.has(`${o} (ai suggestion)`.toLowerCase()));
    if (fresh.length === 0) return setSaved("Those options are already listed.");
    setSaving(true);
    const alternatives = [d.alternatives.trim(), ...fresh.map((o) => `${o} (AI suggestion)`)].filter(Boolean).join("\n");
    const ok = await upsert("decisions", { ...d, alternatives, status: d.status === "unverified-topic" ? "open" : d.status });
    setSaving(false);
    setSaved(ok ? `Added ${fresh.length} option${fresh.length === 1 ? "" : "s"} to "Options considered".` : "Not saved. Try again.");
  };
  return (
    <div className="space-y-4" aria-busy={ask.busy}>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={go} disabled={ask.busy}>{ask.answer ? "Draft again" : "Draft options"}</Button>
        <p className="text-xs text-muted-foreground">Uses this topic, linked sources, purchases and room dimensions.</p>
      </div>
      <Status busy={ask.busy} error={ask.error} onRetry={go} label="options" />
      {ask.answer && (
        <div className="space-y-3">
          <div className="rounded-lg border bg-muted/40 p-4"><MarkdownText>{rest}</MarkdownText></div>
          {options.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={addOptions} disabled={saving}>{saving ? "Saving…" : `Add ${options.length} options to this topic`}</Button>
              <p className="text-xs text-muted-foreground">Saved marked "(AI suggestion)". {d.status === "unverified-topic" ? "The topic moves to Open." : ""}</p>
            </div>
          )}
          {saved && <p role="status" className="text-sm">{saved}</p>}
        </div>
      )}
    </div>
  );
}

function AskTab({ d }: { d: Decision }) {
  const data = useTracker((s) => s.data);
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Each question is answered on its own with this topic's context; the helper doesn't remember earlier questions, so include what matters.</p>
      <div className="flex h-[min(32rem,calc(100dvh-16rem))] min-h-72 flex-col rounded-lg border">
        <AgentChat
          key={d.id}
          send={(m) => invokeInlineAgent(askPrompt(data, d, m))}
          placeholder={`Ask about ${d.topic.toLowerCase()}…`}
          emptyTitle={`Ask anything about ${d.topic}`}
          starters={[
            `What should I measure before deciding on ${d.topic.toLowerCase()}?`,
            `What questions should I ask a contractor about ${d.topic.toLowerCase()}?`,
            `How do the options compare on cost?`,
          ]}
        />
      </div>
    </div>
  );
}

function ShopTab({ d }: { d: Decision }) {
  const data = useTracker((s) => s.data);
  const upsert = useTracker((s) => s.upsert);
  const ask = useAsk();
  const [extra, setExtra] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [store, setStore] = useState<Store>("either");
  const [copied, setCopied] = useState("");
  const [found, setFound] = useState<Record<number, { url: string; price: string }>>({});
  const { items, rest } = parseShopping(ask.answer);
  // What the homeowner found on the store page wins over the AI's guess.
  const foundPrice = (i: number): number | null => {
    const raw = found[i]?.price?.replace(/[$,\s]/g, "") ?? "";
    const n = Number(raw);
    return raw !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  const priceBad = (i: number) => (found[i]?.price ?? "").trim() !== "" && foundPrice(i) === null;
  const foundUrl = (i: number): string | null => {
    const raw = (found[i]?.url ?? "").trim();
    if (!raw) return null;
    const ok = safeUrl(raw);
    return ok && /^https?:\/\//i.test(ok) ? ok : null;
  };
  const urlBad = (i: number) => (found[i]?.url ?? "").trim() !== "" && foundUrl(i) === null;
  const lineEstimate = (i: number): number | null => {
    const p = foundPrice(i);
    if (p == null) return itemEstimate(items[i]);
    return Math.round(p * (items[i].quantity ?? 1) * 100) / 100;
  };
  const setFoundField = (i: number, k: "url" | "price", v: string) => setFound((f) => ({ ...f, [i]: { url: f[i]?.url ?? "", price: f[i]?.price ?? "", [k]: v } }));
  const pickedBad = [...picked].some((i) => urlBad(i) || priceBad(i));
  const priced = items.map((_, i) => lineEstimate(i)).filter((x): x is number => x != null);
  const total = priced.reduce((a, b) => a + b, 0);
  const cur = data.settings.currency;
  const go = () => {
    setSaved("");
    setPicked(new Set());
    setCopied("");
    setFound({});
    void ask.run(shoppingPrompt(data, d, extra, store));
  };
  const noDims = !data.settings.roomLength && !data.settings.roomWidth;
  const toggle = (i: number) => setPicked((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n; });

  const addSelected = async () => {
    if (saving || picked.size === 0 || pickedBad) return;
    setSaving(true);
    let ok = 0;
    for (const idx of [...picked].sort((a, b) => a - b)) {
      const it: ShoppingItem = items[idx];
      const qty = it.quantity != null ? `${it.quantity}${it.unit ? ` ${it.unit}` : ""}` : "";
      const line: CostLine = {
        id: newId("cost"),
        description: qty ? `${it.item} (${qty})` : it.item,
        category: it.category,
        vendor: "",
        estimate: lineEstimate(idx),
        committed: null,
        payments: [],
        cancelled: false,
        sourceUrl: foundUrl(idx) ?? storeLinks(it, store)[0].href,
        sourceId: "",
        verification: "unverified",
        notes: [
          `AI-drafted shopping list for "${d.topic}" on ${todayISO()}.`,
          foundPrice(idx) != null ? `Price ${fmtMoney(foundPrice(idx)!, cur)} each entered from the store page on ${todayISO()}.` : "Price is the AI's rough estimate.",
          foundUrl(idx) ? "Link is the product page you chose." : "Link is a store search, not a specific product.",
          "Check before ordering.",
          it.note,
        ].filter(Boolean).join(" "),
      };
      if (await upsert("costs", line)) ok++;
    }
    setSaving(false);
    setSaved(ok === picked.size ? `Added ${ok} estimate line${ok === 1 ? "" : "s"} to Costs.` : `Added ${ok} of ${picked.size}. Try the rest again.`);
    if (ok === picked.size) setPicked(new Set());
  };

  const copyList = async () => {
    const lines = items.map((it, i) => {
      const qty = it.quantity != null ? `${it.quantity}${it.unit ? ` ${it.unit}` : ""}` : "";
      const est = lineEstimate(i);
      return `- [ ] ${it.item}${qty ? ` x ${qty}` : ""}${est != null ? ` (~${fmtMoney(est, cur)})` : ""} ${foundUrl(i) ?? storeLinks(it, store)[0].href}`;
    });
    const text = `Shopping list: ${d.topic} (${STORE_LABEL[store]}; AI draft, estimates only)\n${lines.join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied to clipboard.");
    } catch {
      setCopied("Couldn't copy here. Select the list and copy it instead.");
    }
  };

  return (
    <div className="space-y-4" aria-busy={ask.busy}>
      {noDims && <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">Room dimensions aren't entered yet (Overview → Room), so quantities will be guesses.</p>}
      <div className="grid gap-1.5">
        <label htmlFor="shop-extra" className="text-sm font-medium">Anything to include or avoid? (optional)</label>
        <Textarea id="shop-extra" rows={3} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. mineral wool, sound damping, prefer Home Depot" />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5">
          <label htmlFor="shop-store" className="text-sm font-medium">Store</label>
          <NativeSelect id="shop-store" value={store} onChange={(e) => setStore(e.target.value as Store)}>
            {(Object.keys(STORE_LABEL) as Store[]).map((k) => <NativeSelectOption key={k} value={k}>{STORE_LABEL[k]}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <Button onClick={go} disabled={ask.busy}>{ask.answer ? "Draft again" : "Draft shopping list"}</Button>
      </div>
      <Status busy={ask.busy} error={ask.error} onRetry={go} label="shopping list" />
      {ask.answer && (
        <div className="space-y-3">
          {rest && <div className="rounded-lg border bg-muted/40 p-4"><MarkdownText>{rest}</MarkdownText></div>}
          {items.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Pick items to add to Costs as estimates (not purchases)</legend>
              <p className="text-xs text-muted-foreground">{items.length} items · rough total ~{fmtMoney(total, cur)}{priced.length < items.length ? ` (${items.length - priced.length} without a price)` : ""}. Store links open a search. Found the product? Paste its link and price so Costs gets the real ones.</p>
              <ul className="divide-y rounded-lg border">
                {items.map((it, i) => {
                  const est = lineEstimate(i);
                  const mine = foundPrice(i) != null;
                  return (
                    <li key={i} className="space-y-2 p-3 text-sm">
                      <div className="flex items-start gap-3">
                        <input id={`shop-${i}`} type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={picked.has(i)} onChange={() => toggle(i)} />
                        <label htmlFor={`shop-${i}`} className="min-w-0 flex-1">
                          <span className="font-medium">{it.item}</span>
                          {it.quantity != null && <span className="text-muted-foreground"> · {it.quantity}{it.unit ? ` ${it.unit}` : ""}</span>}
                          <span className="block text-xs text-muted-foreground">{it.category}{it.note ? ` · ${it.note}` : ""}</span>
                        </label>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="tabular-nums">{est != null ? `${mine ? "" : "~"}${fmtMoney(est, cur)}` : "No price"}</span>
                          <span className="text-xs text-muted-foreground">{mine ? "your price" : est != null ? "AI guess" : ""}</span>
                          <span className="flex flex-wrap justify-end gap-2 text-xs">
                            {storeLinks(it, store).slice(0, store === "either" ? 2 : 1).map((l) => (
                              <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-primary underline-offset-2 hover:underline">
                                {l.label}<ExternalLink className="size-3" aria-hidden="true" /><span className="sr-only"> search for {it.item} (opens in a new tab)</span>
                              </a>
                            ))}
                          </span>
                        </div>
                      </div>
                      <div className="grid gap-2 pl-7 sm:grid-cols-[minmax(0,1fr)_8rem]">
                        <div className="grid gap-1">
                          <label htmlFor={`shop-url-${i}`} className="text-xs text-muted-foreground">Product link (paste from the store page)</label>
                          <Input id={`shop-url-${i}`} type="url" inputMode="url" placeholder="https://www.homedepot.com/p/…" value={found[i]?.url ?? ""} onChange={(e) => setFoundField(i, "url", e.target.value)} aria-invalid={urlBad(i)} aria-describedby={urlBad(i) ? `shop-url-err-${i}` : undefined} className="h-8" />
                          {urlBad(i) && <span id={`shop-url-err-${i}`} className="text-xs text-red-700 dark:text-red-300">Paste a full web address starting with https://</span>}
                        </div>
                        <div className="grid gap-1">
                          <label htmlFor={`shop-price-${i}`} className="text-xs text-muted-foreground">Price each</label>
                          <Input id={`shop-price-${i}`} inputMode="decimal" placeholder={it.estUnitPrice != null ? String(it.estUnitPrice) : "0.00"} value={found[i]?.price ?? ""} onChange={(e) => setFoundField(i, "price", e.target.value)} aria-invalid={priceBad(i)} aria-describedby={priceBad(i) ? `shop-price-err-${i}` : undefined} className="h-8 tabular-nums" />
                          {priceBad(i) && <span id={`shop-price-err-${i}`} className="text-xs text-red-700 dark:text-red-300">Enter a number</span>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={addSelected} disabled={saving || picked.size === 0 || pickedBad}>{saving ? "Saving…" : `Add ${picked.size || ""} to Costs as estimates`}</Button>
                <Button variant="ghost" onClick={copyList}><Copy aria-hidden="true" /> Copy list</Button>
                <p className="text-xs text-muted-foreground">Saved as unverified estimates; nothing is ordered.</p>
              </div>
            </fieldset>
          ) : (
            <p className="text-sm text-muted-foreground">The item list in this answer couldn't be read. Draft again to get a list you can check off and add to Costs.</p>
          )}
          {saved && <p role="status" className="text-sm">{saved}</p>}
          {copied && <p role="status" className="text-sm">{copied}</p>}
        </div>
      )}
    </div>
  );
}
