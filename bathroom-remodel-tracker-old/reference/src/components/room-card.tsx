import { useState, type FormEvent } from "react";
import { Ruler } from "lucide-react";
import { ShowerDiagram, WallLegend } from "@/components/shower-diagram";
import { Field } from "@/components/tracker-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useTracker } from "@/lib/tracker-store";
import { SHOWER_SIDE_LABEL, SHOWER_SIDES, WALL_LABEL, WALL_TYPES, type ShowerWalls, type WallType } from "@/lib/tracker-types";

/** Overview card for the room's and shower's base dimensions. Sizes are free text so "7 ft 6 in" works. */
export function RoomCard() {
  const s = useTracker((x) => x.data.settings);
  const [editing, setEditing] = useState(false);
  const roomAny = s.roomLength || s.roomWidth || s.ceilingHeight || s.roomNotes;
  const wallsAny = SHOWER_SIDES.some((k) => s.showerWalls[k]);
  const showerAny = s.showerLength || s.showerWidth || s.showerHeight || s.showerNotes || wallsAny;
  const show = (v: string) => v || "Not entered";
  return (
    <section aria-labelledby="room-h" className="rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="room-h" className="flex items-center gap-2 font-semibold">
          <Ruler className="size-4 text-primary" aria-hidden="true" /> Room &amp; shower
        </h2>
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>{roomAny || showerAny ? "Edit" : "Add dimensions"}</Button>
      </div>
      {roomAny ? (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div><dt className="text-muted-foreground">Length</dt><dd className="font-medium">{show(s.roomLength)}</dd></div>
            <div><dt className="text-muted-foreground">Width</dt><dd className="font-medium">{show(s.roomWidth)}</dd></div>
            <div><dt className="text-muted-foreground">Ceiling</dt><dd className="font-medium">{show(s.ceilingHeight)}</dd></div>
          </dl>
          {s.roomNotes && <p className="mt-2 whitespace-pre-line text-sm">{s.roomNotes}</p>}
        </>
      ) : (
        <p className="mt-2 text-sm">Room dimensions not entered.</p>
      )}
      <div className="mt-4 border-t pt-3">
        <h3 className="text-sm font-semibold">Shower</h3>
        {showerAny ? (
          <div className="mt-2 space-y-2">
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <div><dt className="text-muted-foreground">Back wall</dt><dd className="font-medium">{show(s.showerLength)}</dd></div>
              <div><dt className="text-muted-foreground">Depth</dt><dd className="font-medium">{show(s.showerWidth)}</dd></div>
              <div><dt className="text-muted-foreground">Height</dt><dd className="font-medium">{show(s.showerHeight)}</dd></div>
            </dl>
            <ShowerDiagram walls={s.showerWalls} className="mx-auto h-28 w-full max-w-48" />
            <WallLegend />
            {s.showerNotes && <p className="whitespace-pre-line text-sm">{s.showerNotes}</p>}
          </div>
        ) : (
          <p className="mt-1 text-sm">Shower size and wall types not entered.</p>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">The decision helper uses these for quantities.</p>
      {editing && <RoomDialog onClose={() => setEditing(false)} />}
    </section>
  );
}

function RoomDialog({ onClose }: { onClose: () => void }) {
  const s = useTracker((x) => x.data.settings);
  const updateSettings = useTracker((x) => x.updateSettings);
  const [walls, setWalls] = useState<ShowerWalls>(s.showerWalls);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    setSaving(true);
    const ok = await updateSettings({
      roomLength: v("len"),
      roomWidth: v("wid"),
      ceilingHeight: v("ceil"),
      roomNotes: v("notes"),
      showerLength: v("sLen"),
      showerWidth: v("sDep"),
      showerHeight: v("sHt"),
      showerWalls: walls,
      showerNotes: v("sNotes"),
    });
    setSaving(false);
    if (ok) onClose();
    else setError("This change wasn't saved to SharePoint. Your entries are still here; try again.");
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Room &amp; shower dimensions</DialogTitle>
          <DialogDescription>Type sizes the way you measure them, for example 7 ft 6 in. Leave blank until measured.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <fieldset className="grid gap-3">
            <legend className="mb-1 text-sm font-semibold">Room</legend>
            <div className="grid grid-cols-3 gap-3">
              <Field id="r-len" label="Length"><Input id="r-len" name="len" defaultValue={s.roomLength} maxLength={60} /></Field>
              <Field id="r-wid" label="Width"><Input id="r-wid" name="wid" defaultValue={s.roomWidth} maxLength={60} /></Field>
              <Field id="r-ceil" label="Ceiling"><Input id="r-ceil" name="ceil" defaultValue={s.ceilingHeight} maxLength={60} /></Field>
            </div>
            <Field id="r-notes" label="Layout notes" hint="Door and window positions, joist direction, anything a quantity estimate needs.">
              <Textarea id="r-notes" name="notes" rows={3} defaultValue={s.roomNotes} aria-describedby="r-notes-hint" />
            </Field>
          </fieldset>

          <fieldset className="grid gap-3 border-t pt-4">
            <legend className="mb-1 text-sm font-semibold">Shower</legend>
            <div className="grid grid-cols-3 gap-3">
              <Field id="s-len" label="Back wall length"><Input id="s-len" name="sLen" defaultValue={s.showerLength} maxLength={60} /></Field>
              <Field id="s-dep" label="Depth (back to entry)"><Input id="s-dep" name="sDep" defaultValue={s.showerWidth} maxLength={60} /></Field>
              <Field id="s-ht" label="Height (tile/glass)"><Input id="s-ht" name="sHt" defaultValue={s.showerHeight} maxLength={60} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center">
              <div className="grid grid-cols-2 gap-3">
                {SHOWER_SIDES.map((k) => (
                  <Field key={k} id={`w-${k}`} label={SHOWER_SIDE_LABEL[k]}>
                    <NativeSelect id={`w-${k}`} value={walls[k]} onChange={(e) => setWalls((w) => ({ ...w, [k]: e.target.value as WallType }))} className="w-full">
                      {WALL_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{WALL_LABEL[t]}</NativeSelectOption>)}
                    </NativeSelect>
                  </Field>
                ))}
              </div>
              <div className="space-y-1">
                <ShowerDiagram walls={walls} className="mx-auto h-28 w-full max-w-40" />
                <p className="text-center text-xs text-muted-foreground">Top view, back wall at top</p>
              </div>
            </div>
            <WallLegend />
            <Field id="s-notes" label="Shower notes" hint="Curb or curbless, door swing, niche, bench, drain location.">
              <Textarea id="s-notes" name="sNotes" rows={3} defaultValue={s.showerNotes} aria-describedby="s-notes-hint" />
            </Field>
          </fieldset>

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
