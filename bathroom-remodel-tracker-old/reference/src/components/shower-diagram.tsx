import { SHOWER_SIDE_LABEL, SHOWER_SIDES, WALL_LABEL, type ShowerSide, type ShowerWalls, type WallType } from "@/lib/tracker-types";

// Top-down sketch: back wall at the top, entry at the bottom.
const SEG: Record<ShowerSide, [number, number, number, number]> = {
  back: [20, 16, 140, 16],
  right: [140, 16, 140, 104],
  entry: [140, 104, 20, 104],
  left: [20, 104, 20, 16],
};

const STYLE: Record<WallType, { cls: string; width: number; dash?: string }> = {
  "": { cls: "stroke-muted-foreground/50", width: 2, dash: "2 4" },
  solid: { cls: "stroke-foreground", width: 7 },
  "glass-panel": { cls: "stroke-sky-500", width: 4 },
  "glass-door": { cls: "stroke-sky-500", width: 4, dash: "10 5" },
  "glass-panel-door": { cls: "stroke-sky-500", width: 4 },
  open: { cls: "stroke-transparent", width: 1 },
};

export function ShowerDiagram({ walls, className }: { walls: ShowerWalls; className?: string }) {
  const desc = SHOWER_SIDES.map((k) => `${SHOWER_SIDE_LABEL[k]}: ${WALL_LABEL[walls[k]]}`).join(". ");
  return (
    <svg viewBox="0 0 160 124" className={className} role="img" aria-labelledby="sd-t sd-d">
      <title id="sd-t">Shower layout, top view</title>
      <desc id="sd-d">{desc}</desc>
      <rect x="20" y="16" width="120" height="88" className="fill-sky-500/10" />
      {SHOWER_SIDES.map((k) => {
        const [x1, y1, x2, y2] = SEG[k];
        const st = STYLE[walls[k]];
        if (walls[k] === "glass-panel-door") {
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          return (
            <g key={k}>
              <line x1={x1} y1={y1} x2={mx} y2={my} strokeWidth={4} strokeLinecap="square" className="stroke-sky-500" />
              <line x1={mx} y1={my} x2={x2} y2={y2} strokeWidth={4} strokeDasharray="10 5" className="stroke-sky-500" />
            </g>
          );
        }
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={st.width} strokeDasharray={st.dash} strokeLinecap="square" className={st.cls} />;
      })}
      <text x="80" y="10" textAnchor="middle" className="fill-muted-foreground text-[8px]">Back</text>
      <text x="80" y="119" textAnchor="middle" className="fill-muted-foreground text-[8px]">Entry</text>
      <text x="10" y="62" textAnchor="middle" className="fill-muted-foreground text-[8px]" transform="rotate(-90 10 62)">Left</text>
      <text x="150" y="62" textAnchor="middle" className="fill-muted-foreground text-[8px]" transform="rotate(90 150 62)">Right</text>
    </svg>
  );
}

export function WallLegend() {
  const items: WallType[] = ["solid", "glass-panel", "glass-door", "glass-panel-door", "open"];
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
      {items.map((t) => (
        <li key={t} className="flex items-center gap-1">
          <svg width="18" height="6">
            {t === "glass-panel-door" ? (
              <>
                <line x1="0" y1="3" x2="9" y2="3" strokeWidth={3} className="stroke-sky-500" />
                <line x1="9" y1="3" x2="18" y2="3" strokeWidth={3} strokeDasharray="4 2" className="stroke-sky-500" />
              </>
            ) : (
              <line x1="0" y1="3" x2="18" y2="3" strokeWidth={STYLE[t].width > 4 ? 5 : 3} strokeDasharray={t === "open" ? "1 3" : STYLE[t].dash} className={t === "open" ? "stroke-muted-foreground" : STYLE[t].cls} />
            )}
          </svg>
          {WALL_LABEL[t]}
        </li>
      ))}
    </ul>
  );
}
