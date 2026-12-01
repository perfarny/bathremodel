# Prompt for GitHub Copilot

Copy everything between the lines into GitHub Copilot (agent mode / coding
agent) in the new repository, after you upload this kit.

---

I'm rebuilding my Bathroom Remodel Tracker as a standalone web app hosted from this GitHub repository. Before writing any code, read these files in this repo:

- `README.md`: what's in this kit and the data checks already done
- `docs/APPROACH.md`: requirements, data model, money rules, task-ordering rules and design notes. Treat its "Ground rules" as requirements.
- `reference/README.md` and `reference/src/`: the original app's code. Reuse `tracker-types.ts`, `tracker-calc.ts`, `tracker-parse.ts`, `tracker-labels.ts` and `safe-url.ts` as they are where you can, and use the pages and components as the UI reference.
- `data/tracker-data.json`: all my real project data, which must be migrated.

**Goal:** the same app (Overview, Costs, Action plan, Selections & decisions, Sources & notes, Backup), usable by me and my wife on our own phones and laptops, with data shared between us. The original stored data in SharePoint lists. **Do not use SharePoint or any Microsoft 365 service.** I want GitHub to host as much of this as is sensible.

**Constraints:**

1. Shared, persistent data. Browser localStorage alone doesn't count, because we each need to see the other's changes.
2. Private. Only the two of us can read or change data, not anyone who finds the URL. Recommend how we sign in.
3. No secrets in the repository. Anything sensitive goes in GitHub Actions secrets or the hosting provider's settings, and you tell me exactly where to enter it.
4. Low cost (free tiers are fine) and low maintenance for a non-developer.
5. Keep the money rules exactly as `docs/APPROACH.md` describes: estimate, committed and paid are separate, nothing is double counted, null means "not entered", and contingency is part of the budget.
6. Keep the task ordering rules: prerequisites first, and inherited urgency.

**Step 1: propose, don't build yet.** GitHub Pages only serves static files, so shared private data needs something more. Give me 2–3 options (for example GitHub Pages plus a hosted database with auth, or another approach you think is better). For each option: how it works, how sign-in and access control work, cost, setup steps I'd do myself, and trade-offs. Recommend one and wait for my answer.

**Step 2: after I choose, build it.**

- Set up the project. React + TypeScript + Vite + Tailwind is fine unless you have a strong reason otherwise.
- Implement the storage layer, sign-in and access rules.
- Build all six sections, matching the reference behavior and palette.
- Add a one-time import of `data/tracker-data.json` (the Backup page's restore can do this), plus JSON export and CSV export.
- Add GitHub Actions to build and deploy on every push to `main`.
- Write a `SETUP.md` with step-by-step instructions for me: accounts to create, where to paste settings, how to add my wife, and how to import the data.

**Acceptance checks.** Show me these passing:

- After importing `data/tracker-data.json`: 36 cost lines, 22 payments, 16 tasks, 10 decisions and 12 sources.
- Totals: paid $2,828.13, open commitments $0.00, open estimates $1,680.88, projected $4,509.01. Budget $10,000 with $1,500 contingency.
- Plan order starts: 1. Move electrical in bump out, 2. Remove bump out wall (blocked), 3. Cut out all flooring (blocked), 4. Reroute plumbing, 5. Sister joists (blocked).
- A signed-out visitor, or a signed-in account that isn't one of ours, can't read any data.
- Unit tests for the money math and plan ordering, using this data.

The AI helpers in the reference ("Help me decide" and receipt-screenshot import) are optional. Leave them out of the first version, and tell me what it would take to add them later.

---
