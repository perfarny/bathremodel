# Bathroom Remodel Tracker: handoff kit

This kit moves the Bathroom Remodel Tracker off its first home (a Microsoft
App Builder app storing data in SharePoint lists) so it can be rebuilt and
hosted on GitHub. **The SharePoint dependency is intentionally left behind.**
The new version should run on its own and be usable by Per and his wife on
their own devices.

| Folder / file | What it is |
|---|---|
| `COPILOT_PROMPT.md` | The prompt to paste into GitHub Copilot to start the rebuild. |
| `docs/APPROACH.md` | Requirements, data model, business rules and lessons learned. Read this first. |
| `data/tracker-data.json` | **All project data** as of Dec 1, 2026, in the app's backup format. This is the migration source of truth. |
| `data/costs.csv` | The cost ledger as a spreadsheet, for a quick look. Derived from the JSON. |
| `reference/src/` | The original app's code. Domain logic is reusable as-is; the UI is reference. Its storage layer was SharePoint and is not included. |

## Checks done on the data before handoff

- `tracker-data.json` loads through the app's own validator (`tracker-parse.ts`) with no changes.
- Totals computed with the app's own math (`tracker-calc.ts`) match the live app:
  paid **$2,828.13**, open commitments **$0.00**, open estimates **$1,680.88**,
  projected **$4,509.01**; budget **$10,000** with **$1,500** contingency.
- Counts: 36 cost lines, 22 payments, 16 tasks, 10 decisions, 12 sources.
- Every source link and task dependency points at a record that exists.

## Privacy

The data holds household purchases and notes. Card numbers, shipping addresses
and order numbers were deliberately never stored. Keep the repository
**private**, or keep `data/` out of the repository and import it once into the
new app's storage.
