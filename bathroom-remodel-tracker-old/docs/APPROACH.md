# How the tracker works: approach, data model and rules

## Purpose

A shared tracker for one bathroom remodel (a guest bathroom in a 1910 house),
used by Per and his wife. It covers:

1. **Overview**: progress, budget usage, blockers, next actions, room and shower layout.
2. **Costs**: a ledger that keeps estimates, commitments and payments separate.
3. **Action plan**: tasks with owners, due dates, priorities and dependencies.
4. **Selections & decisions**: the decision log, with alternatives, the chosen option, product and vendor links, and open questions.
5. **Sources & notes**: where each fact came from, marked confirmed or unverified.
6. **Backup**: full JSON export and import, plus a costs CSV export.

## Ground rules (these matter more than any implementation choice)

- **Never invent facts.** No made-up budget, purchases, contractors, schedule or completed work. Suggestions must be labelled as suggestions (task `origin: "suggested"`, decision status `unverified-topic`).
- **Not entered is not zero.** Money fields are `null` until someone enters them, and the UI says "not entered". `budget: null` is different from `budget: 0`.
- **No double counting.** See the money model below.
- **Provenance.** Facts link to a Source. Sources and cost lines carry `verification: "unverified" | "confirmed"`. Shopping-list prices read from websites stay `unverified` until bought.
- **Privacy.** Never store card numbers, shipping addresses or order numbers. Receipt excerpts keep only items, prices, tax and totals.
- **Only the household gets in.** Data must be readable and writable by the two household members only, not by anyone who has the URL.

## Data model (TypeScript types: `reference/src/lib/tracker-types.ts`)

```
TrackerData { version: 1, settings, costs[], tasks[], decisions[], sources[] }

ProjectSettings  name, currency, budget|null, contingencyMode "percent"|"amount",
                 contingencyValue|null, notes, room size fields (free text, e.g. "86in"),
                 shower length/width/height, showerWalls {back,left,right,entry}, showerNotes
CostLine         id, description, category, vendor, estimate|null, committed|null,
                 payments[], cancelled, sourceUrl, sourceId, verification, notes
Payment          id, date, amount, method, receiptUrl, note      (belongs to one CostLine)
Task             id, title, status, priority, owner, due, dependsOn[taskId], blocker,
                 notes, origin "suggested"|"user"|"source", sourceId
Decision         id, kind "decision"|"product", topic, question, status, alternatives,
                 choice, product, vendor, productUrl, rationale, decidedBy, decidedOn, sourceIds[]
Source           id, title, type, url, date, verification, contentStatus, excerpt, notes, addedOn
```

Relationships: Payment → CostLine (many-to-one). CostLine, Task → Source (optional).
Decision → Sources (many-to-many). Task → Tasks via `dependsOn` (a dependency
graph). When a record is deleted, references to it must be cleaned up: deleting
a task removes it from others' `dependsOn`, deleting a source clears links to
it, and deleting a cost line deletes its payments.

Enumerations:

- **Task status:** suggested, todo, in-progress, blocked, done.
- **Priority:** high, medium, low, or empty.
- **Decision status:** unverified-topic, open, reviewing, confirmed, dropped.
- **Source types:** Cowork task, Copilot chat, Email, Quote, Receipt, Web page, Note, Other.
- **Cost categories** (`COST_CATEGORIES`): Demolition, Structure & subfloor, Plumbing, Electrical, Ventilation, Insulation, Drywall, Waterproofing, Tile & surfaces, Fixtures, Vanity & storage, Lighting, Audio, Finishes & paint, Labor, Tools, Permits & fees, Other. Unknown categories from data must still display.

## Money model (`splitLine` and `totalsOf` in `tracker-calc.ts`)

Each cost line is in exactly one stage, so its money is counted once:

- **Paid** = sum of its payments.
- **Committed, still owed** = max(committed − paid, 0), when `committed` is set.
- **Estimate, not yet committed** = max(estimate − paid, 0), used only when `committed` is null.
- **Projected** = paid + still owed + open estimate. Cancelled lines count only what was already paid.

Tax is folded into each line, split across an order's items in proportion to
price, so line totals add up to the receipt total.

The budget bar shows paid, committed, estimate and remaining against the
budget. **Contingency is part of the budget, not added on top.** It is entered
as an amount or a percent and shown as the reserved end of the bar.

The spend-by-category pie has three views: Paid (default), Paid + owed, and
Projected. It shows the top 7 categories and groups the rest. Each view has an
accessible table next to it.

## Action plan ordering (`planOrder`, `blockersOf` and `isBlocked` in `tracker-calc.ts`)

- A prerequisite is always listed before the tasks that depend on it, regardless of priority.
- A prerequisite inherits the urgency of the most urgent open task waiting on it.
- Within that order, tasks sort by priority, then due date, then original position. Done tasks go last. A dependency cycle must not break the sort.
- A task is **blocked** when it has unfinished prerequisites, or when its free-text "outside blocker" is set (for example "waiting on inspector").
- The Overview's "Next actions" shows only unblocked tasks, in plan order. Its Blockers card lists each blocked task and what is blocking it.

## UI and design notes

- React + TypeScript + Tailwind, shadcn/ui components, recharts for charts, lucide icons.
- **Palette:** soft steel blue as the main color, with cool grays and near-black text. Status colors keep their meaning: red for blocked/overdue, amber for unverified/contingency, green for done/confirmed, violet for suggested. Light and dark themes. The variables are in `reference/src/index.css`.
- Responsive and keyboard accessible: labelled form fields, live announcements on save, tables with headers.
- The Room & shower card holds room dimensions and a top-down diagram of the four shower sides (solid, glass panel, door, and so on).

## AI features in the original (optional, provider-specific)

The original had two AI helpers that ran on Microsoft's built-in agent:

- **"Help me decide"** (`decision-helper.ts`/`.tsx`): compares options for a decision, using the project's records as context.
- **Receipt or cart screenshot import** (`receipt-reader.ts`, `receipt-import.tsx`): reads line items, tax and total from an image, then splits the tax across lines. The user reviews everything before saving.

Their prompts and parsing are reusable, but `invokeInlineAgent` must be
replaced with whatever AI provider the new app uses, or the features dropped.
The rest of the app works without them.

## What was learned

- SharePoint lists capped single-line text at 255 characters. Long text belongs in multi-line fields. A real database removes this limit.
- Receipts often omit some item prices. The app derives them from the order subtotal and says so in the notes.
- Online store prices (Home Depot, Lowe's) change and vary by store, so shopping-list lines stay `unverified` estimates until purchased.
