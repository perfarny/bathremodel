import { useRef, useState } from "react";
import { Copy, Download, FileUp, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/use-confirm";
import { costsToCsv, todayISO } from "@/lib/tracker-calc";
import { parseTrackerData, useTracker } from "@/lib/tracker-store";
import { seedData, type TrackerData } from "@/lib/tracker-types";

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BackupPage() {
  const data = useTracker((s) => s.data);
  const replaceAll = useTracker((s) => s.replaceAll);
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const json = JSON.stringify(data, null, 2);
  const slug = data.settings.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "remodel";

  const restore = async (text: string) => {
    let parsed: TrackerData | null = null;
    try {
      parsed = parseTrackerData(JSON.parse(text));
    } catch {
      parsed = null;
    }
    if (!parsed) {
      setMsg({ tone: "err", text: "That isn't a backup from this tracker. Nothing was changed." });
      return;
    }
    const ok = await confirm({
      title: "Replace everything with this backup?",
      description: `The backup has ${parsed.costs.length} cost lines, ${parsed.tasks.length} tasks, ${parsed.decisions.length} decisions and ${parsed.sources.length} sources. Everything now in the SharePoint lists will be deleted and replaced, for everyone using the tracker.`,
      confirmLabel: "Replace",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    const done = await replaceAll(parsed, setProgress);
    setBusy(false);
    setProgress("");
    setMsg(done ? { tone: "ok", text: "Backup restored." } : { tone: "err", text: "The restore stopped partway. Check the records, then restore again if needed." });
    if (done) setPasted("");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setMsg({ tone: "ok", text: "Backup copied to the clipboard." });
    } catch {
      setMsg({ tone: "err", text: "Copy isn't allowed here. Use Download instead." });
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-8">
        <h1 className="text-2xl font-semibold tracking-tight">Share &amp; backup</h1>

        <section aria-labelledby="exp-h" className="space-y-3">
          <h2 id="exp-h" className="text-lg font-semibold">Export</h2>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download(`${slug}-backup-${todayISO()}.json`, json, "application/json")}><Download aria-hidden="true" /> Full backup (.json)</Button>
            <Button variant="outline" onClick={copy}><Copy aria-hidden="true" /> Copy backup</Button>
            <Button variant="outline" onClick={() => download(`${slug}-costs-${todayISO()}.csv`, costsToCsv(data), "text/csv")} disabled={data.costs.length === 0}>
              <Download aria-hidden="true" /> Costs (.csv)
            </Button>
          </div>
          <p className="text-sm">The backup holds everything: budget, costs and payments, tasks, decisions and sources, including any pasted discussion text. Store it somewhere private. Restoring it here replaces what's in SharePoint.</p>
        </section>

        <section aria-labelledby="imp-h" className="space-y-3">
          <h2 id="imp-h" className="text-lg font-semibold">Restore or receive a copy</h2>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            id="restore-file"
            tabIndex={-1}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) await restore(await file.text());
            }}
          />
          <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}><FileUp aria-hidden="true" /> Choose backup file</Button>
          <div className="grid gap-1.5">
            <Label htmlFor="paste-backup">Or paste backup text</Label>
            <Textarea id="paste-backup" rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} className="font-mono text-xs" />
          </div>
          <Button onClick={() => restore(pasted)} disabled={!pasted.trim() || busy}><Upload aria-hidden="true" /> Restore pasted backup</Button>
          {progress && <p role="status" className="text-sm">{progress}</p>}
          {msg && (
            <p role={msg.tone === "err" ? "alert" : "status"} className={msg.tone === "err" ? "text-sm text-red-700 dark:text-red-300" : "text-sm text-green-800 dark:text-green-300"}>
              {msg.text}
            </p>
          )}
        </section>

        <section aria-labelledby="reset-h" className="space-y-3">
          <h2 id="reset-h" className="text-lg font-semibold">Start over</h2>
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              if (await confirm({ title: "Reset the tracker?", description: "Everything in the SharePoint lists is deleted and replaced with the starting records (unverified sources, their topics and the suggested steps), for everyone using the tracker. Export a backup first if you might need it.", confirmLabel: "Reset", destructive: true })) {
                setBusy(true);
                const done = await replaceAll(seedData(), setProgress);
                setBusy(false);
                setProgress("");
                setMsg(done ? { tone: "ok", text: "Tracker reset." } : { tone: "err", text: "The reset stopped partway. Check the records, then try again." });
              }
            }}
          >
            <RotateCcw aria-hidden="true" /> Reset to starting records
          </Button>
        </section>
      </div>

      <section aria-labelledby="how-h" className="space-y-4 rounded-lg border bg-card p-5 text-sm leading-relaxed">
        <h2 id="how-h" className="text-lg font-semibold">Who can see and edit this</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Records are saved in SharePoint lists on the site "Bathroom Remodel Tracker 2330cd". Everyone using the tracker sees the same records, and changes appear after a reload or when you return to the tab.</li>
          <li>Opening the app doesn't grant access to the records. A person also needs access to that SharePoint site. Add only people you want to see household costs and notes.</li>
          <li>Site members can also open and edit the lists directly in SharePoint, and their names appear on items they change.</li>
          <li>Records live in your organization's Microsoft 365 tenant and follow its policies. People outside the organization can only take part if your organization allows guest access to the site.</li>
          <li>Export a backup now and then. A restore or reset replaces everything for everyone.</li>
        </ul>
        <h3 className="pt-2 font-semibold">Getting the original discussions in</h3>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Open each Cowork source on Sources &amp; notes and copy the parts that matter.</li>
          <li>Use Paste a discussion to save the text with its date and link.</li>
          <li>Review each unverified topic on Selections &amp; decisions: confirm, edit or drop it, and link it to the pasted source.</li>
          <li>Mark a source Confirmed once you've checked it against the original.</li>
        </ol>
      </section>
    </div>
  );
}
