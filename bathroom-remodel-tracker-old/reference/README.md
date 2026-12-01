# Reference code from the original app

Copied from the original App Builder app on Dec 1, 2026. It is **reference, not a buildable project**.

**Reuse directly (pure TypeScript, no platform dependencies):**

| File | What it does |
|---|---|
| `src/lib/tracker-types.ts` | Data model, enums, categories and seed records. |
| `src/lib/tracker-calc.ts` | Money math, totals, CSV export, plan ordering and blocked logic. |
| `src/lib/tracker-parse.ts` | Validates and normalizes imported backup JSON. |
| `src/lib/tracker-labels.ts` | Status and priority labels and colors. |
| `src/lib/safe-url.ts` | Only allows http/https links. |

**Use as UI reference:** `src/pages/*`, `src/components/*`, `src/routes.tsx`, `src/index.css` (theme).

**Not included:**

- The storage layer (`tracker-store.ts` and `sp-data.ts`), which was SharePoint-specific. The UI calls it as `useTracker(selector)`, which returns `{ data, upsert(collection, record), remove(collection, id), updateSettings(patch), replaceAll(data), addPayment(costId, payment), addReceipt(source, lines), removePayment(id) }`. Each write returns `Promise<boolean>`, and new records arrive with a placeholder id ending in `-new`. A new storage layer can implement the same contract, or the UI can be adapted.
- Microsoft platform files (agent runtime, preview bridges, generated connector clients).

UI text still mentions "SharePoint" in a few places; update it in the rebuild.
