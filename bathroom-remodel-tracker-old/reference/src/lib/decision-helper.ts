// Builds the bounded project context sent to the AI decision helper, and parses
// the structured parts of its answers. Everything the helper returns is shown
// as an unverified suggestion; nothing is saved without the user choosing to.
import { COST_CATEGORIES, wallsToText, type Decision, type TrackerData } from "@/lib/tracker-types";

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

const GROUND_RULES = `You are the planning helper inside a household bathroom remodel tracker.
Rules:
- Use only the project facts below plus general product knowledge. Say plainly when something is an assumption or when you need a measurement.
- Present options and trade-offs; the homeowner decides. Do not claim anything is already decided unless the facts say "confirmed".
- For building code, structural, electrical, gas, or plumbing compliance questions, say what to check with the local permit office or a licensed professional instead of giving step-by-step construction or safety instructions.
- Prices are rough estimates; say so.
- Be concise and use Markdown headings and bullet lists.`;

/** Project facts, bounded so a long ledger can't blow up the request. */
export function projectFacts(data: TrackerData, focus?: Decision): string {
  const s = data.settings;
  const room = [
    `Length: ${s.roomLength || "not entered"}`,
    `Width: ${s.roomWidth || "not entered"}`,
    `Ceiling height: ${s.ceilingHeight || "not entered"}`,
    s.roomNotes ? `Layout notes: ${clip(s.roomNotes, 800)}` : "",
  ].filter(Boolean);
  const walls = wallsToText(s.showerWalls);
  const shower = [
    `Back wall length: ${s.showerLength || "not entered"}`,
    `Depth (back wall to entry): ${s.showerWidth || "not entered"}`,
    `Tile/glass height: ${s.showerHeight || "not entered"}`,
    `Sides (standing at the entry facing the back wall): ${walls || "not entered"}`,
    s.showerNotes ? `Shower notes: ${clip(s.showerNotes, 800)}` : "",
  ].filter(Boolean);
  const bought = data.costs
    .filter((c) => !c.cancelled)
    .slice(0, 60)
    .map((c) => {
      const amt = c.committed ?? c.estimate;
      const kind = c.committed != null ? "bought/committed" : "estimate only";
      return `- ${clip(c.description, 120)} [${c.category}; ${kind}${amt != null ? `; ${s.currency} ${amt.toFixed(2)}` : ""}]`;
    });
  const decisions = data.decisions
    .filter((d) => d.id !== focus?.id && d.status !== "dropped")
    .slice(0, 30)
    .map((d) => `- ${d.topic}: ${d.status === "confirmed" ? `confirmed: ${clip([d.choice, d.product].filter(Boolean).join(" — "), 160)}` : d.status === "unverified-topic" ? "unverified topic (not a decision)" : "open"}`);
  const parts = [
    `Project: ${s.name}`,
    `Room:\n${room.join("\n")}`,
    `Shower:\n${shower.join("\n")}`,
    `Items already bought or committed (do not suggest buying these again):\n${bought.join("\n") || "- none recorded"}`,
    `Other topics:\n${decisions.join("\n") || "- none"}`,
  ];
  if (focus) {
    const srcs = focus.sourceIds
      .map((id) => data.sources.find((x) => x.id === id))
      .filter((x): x is NonNullable<typeof x> => !!x)
      .slice(0, 5)
      .map((x) => `- ${x.title} (${x.verification})${x.excerpt ? `: ${clip(x.excerpt, 600)}` : ""}`);
    parts.push(
      [
        `TOPIC IN FOCUS: ${focus.topic} (status: ${focus.status})`,
        focus.question && `Open question: ${clip(focus.question, 600)}`,
        focus.alternatives && `Options already listed:\n${clip(focus.alternatives, 1200)}`,
        (focus.choice || focus.product) && `Current leaning/choice: ${clip([focus.choice, focus.product].filter(Boolean).join(" — "), 300)}`,
        focus.rationale && `Rationale so far: ${clip(focus.rationale, 600)}`,
        srcs.length ? `Linked sources:\n${srcs.join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  return parts.join("\n\n");
}

export function optionsPrompt(data: TrackerData, d: Decision): string {
  return `${GROUND_RULES}

${projectFacts(data, d)}

TASK: Help the homeowner decide "${d.topic}". Give 2 to 4 realistic options, each with pros, cons and a rough cost range. Then list the questions or measurements that would settle the choice.
Finish with a fenced code block tagged \`options\` containing one short option name per line, nothing else.`;
}

export function askPrompt(data: TrackerData, d: Decision, question: string): string {
  return `${GROUND_RULES}

${projectFacts(data, d)}

The homeowner asks about "${d.topic}":
${clip(question, 4000)}`;
}

export type Store = "homedepot" | "lowes" | "either";
export const STORE_LABEL: Record<Store, string> = { homedepot: "Home Depot", lowes: "Lowe's", either: "Home Depot or Lowe's" };

export function shoppingPrompt(data: TrackerData, d: Decision, extra: string, store: Store = "either"): string {
  return `${GROUND_RULES}

${projectFacts(data, d)}

TASK: Draft a shopping list for "${d.topic}"${d.choice || d.product ? ` based on the current choice` : ""}. Use the room and shower dimensions for quantities; if a dimension is missing, state the assumption. Skip anything already bought.
Preferred store: ${STORE_LABEL[store]}. Prefer items that store normally carries; flag likely special orders in the note. Do not invent product URLs, SKUs or live prices.${extra.trim() ? `\nHomeowner notes: ${clip(extra.trim(), 2000)}` : ""}
First explain the list in at most 6 short Markdown bullets (assumptions and cautions only; do not repeat the items). Then finish with ONE fenced code block that starts with \`\`\`json on its own line and ends with \`\`\` on its own line, holding valid JSON (no comments, no trailing commas): an array of at most 30 objects with keys "item" (string), "search" (short store search phrase: brand + product + size, e.g. "Schluter KERDI-BOARD 1/2 in"), "quantity" (number), "unit" (string), "category" (one of: ${COST_CATEGORIES.join(", ")}), "estUnitPrice" (number or null), "note" (string, one sentence).`;
}

/** Store search links (searches, not specific product pages, so they can't be wrong about a SKU). */
export function storeLinks(i: { item: string; search: string }, store: Store): { label: string; href: string }[] {
  const q = encodeURIComponent((i.search || i.item).slice(0, 120));
  const hd = { label: "Home Depot", href: `https://www.homedepot.com/s/${q}` };
  const lw = { label: "Lowe's", href: `https://www.lowes.com/search?searchTerm=${q}` };
  return store === "homedepot" ? [hd, lw] : store === "lowes" ? [lw, hd] : [hd, lw];
}

/**
 * The service sometimes returns a cut-off copy of the answer followed by the full one.
 * When the answer's opening reappears later, keep only the last (complete) copy.
 */
export function dedupeAnswer(answer: string): string {
  const text = answer.trim();
  const head = text.slice(0, 80);
  if (head.length < 30) return text;
  const again = text.lastIndexOf(head);
  return again > 0 ? text.slice(again).trim() : text;
}

/** The last fenced block with the given tag, plus the answer with that block removed. */
function lastFence(answer: string, tag: string): { body: string | null; rest: string } {
  const re = new RegExp("```" + tag + "[^\\n]*\\n([\\s\\S]*?)```", "gi");
  let m: RegExpExecArray | null;
  let last: RegExpExecArray | null = null;
  while ((m = re.exec(answer))) last = m;
  if (!last) return { body: null, rest: answer };
  return { body: last[1], rest: (answer.slice(0, last.index) + answer.slice(last.index + last[0].length)).trim() };
}

export function parseOptions(answer: string): { options: string[]; rest: string } {
  const { body, rest } = lastFence(answer, "options");
  const options = (body ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((l) => clip(l, 160));
  return { options, rest };
}

export interface ShoppingItem {
  item: string;
  search: string;
  quantity: number | null;
  unit: string;
  category: string;
  estUnitPrice: number | null;
  note: string;
}

/** Lenient JSON: smart quotes, comments and trailing commas are common in model output. */
function parseLenient(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/,\s*([\]}])/g, "$1");
    try {
      return JSON.parse(cleaned);
    } catch {
      return undefined;
    }
  }
}

/** Removes any leftover json fence (and the half-written list inside it) from the prose. */
function dropDanglingFence(text: string): string {
  return text.replace(/(```|~~~)[^\S\n]*json\b[\s\S]*?(?:\1|$)/gi, "").replace(/(```|~~~)\s*$/g, "").trim();
}

/** Finds the item array: a json fence (closed or not, newline or not), else the last bare [...] holding "item". */
function findItemArray(answer: string): { raw: unknown; rest: string } {
  // Start at the LAST json fence opening, so an earlier cut-off block can't swallow it.
  const opens = [...answer.matchAll(/(```|~~~)[^\S\n]*json\b/gi)];
  const open = opens.at(-1);
  if (open && open.index !== undefined) {
    const bodyStart = open.index + open[0].length;
    const close = answer.indexOf(open[1], bodyStart);
    const end = close >= 0 ? close + open[1].length : answer.length;
    const raw = parseLenient(answer.slice(bodyStart, close >= 0 ? close : answer.length).trim());
    if (Array.isArray(raw)) return { raw, rest: dropDanglingFence(answer.slice(0, open.index) + answer.slice(end)) };
  }
  // Bare array fallback: from the last '[' that starts an object list, to its matching ']'.
  for (let start = answer.lastIndexOf("["); start >= 0; start = answer.lastIndexOf("[", start - 1)) {
    if (!/^\[\s*\{/.test(answer.slice(start, start + 40))) continue;
    let depth = 0;
    let inStr = false;
    for (let i = start; i < answer.length; i++) {
      const c = answer[i];
      if (inStr) {
        if (c === "\\") i++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === "[" || c === "{") depth++;
      else if (c === "]" || c === "}") {
        depth--;
        if (depth === 0) {
          const raw = parseLenient(answer.slice(start, i + 1));
          if (Array.isArray(raw) && raw.some((r) => r && typeof r === "object" && "item" in r)) {
            const rest = dropDanglingFence(answer.slice(0, start) + answer.slice(i + 1)).replace(/\bjson\s*$/i, "").trim();
            return { raw, rest };
          }
          break;
        }
      }
    }
  }
  return { raw: undefined, rest: answer };
}

export function parseShopping(answer: string): { items: ShoppingItem[]; rest: string } {
  const { raw, rest } = findItemArray(answer);
  if (!Array.isArray(raw)) return { items: [], rest };
  const pos = (v: unknown) => {
    const n = typeof v === "string" ? Number(v.replace(/[$,]/g, "")) : v;
    return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
  };
  const str = (v: unknown, n: number) => (typeof v === "string" ? clip(v.trim(), n) : "");
  const items = raw
    .slice(0, 40)
    .map((r): ShoppingItem | null => {
      if (!r || typeof r !== "object") return null;
      const o = r as Record<string, unknown>;
      const item = str(o.item, 200);
      if (!item) return null;
      const cat = str(o.category, 40);
      return {
        item,
        search: str(o.search, 120),
        quantity: pos(o.quantity),
        unit: str(o.unit, 30),
        category: (COST_CATEGORIES as readonly string[]).includes(cat) ? cat : "Other",
        estUnitPrice: pos(o.estUnitPrice),
        note: str(o.note, 400),
      };
    })
    .filter((x): x is ShoppingItem => x !== null);
  return { items, rest };
}

export function itemEstimate(i: ShoppingItem): number | null {
  if (i.estUnitPrice == null) return null;
  return Math.round(i.estUnitPrice * (i.quantity ?? 1) * 100) / 100;
}
