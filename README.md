# Bathroom Remodel Tracker

The tracker is hosted on GitHub Pages. See [SETUP.md](SETUP.md) to configure
shared storage and passwordless email sign-in.

The Costs tab includes category spending views, category/stage/search filters,
item links, budget editing, and payment management. Historical shopping-list
links are preserved (some lead to category pages); missing product URLs are
shown as missing rather than guessed. Receipt-image import is not enabled.
The category spending view opens on Projected, with Paid and Paid + owed
available as alternatives.

The Action plan includes ready/blocked/completed views, search and owner filters,
linked prerequisites, quick start/complete/reopen actions, and task editing with
a cycle-safe prerequisite checklist. Working order stays automatic: prerequisites
first, then inherited urgency, priority and due date. Suggested tasks stay separate
until accepted. Failed saves keep the task editor and its entries open.

Selections & decisions uses a searchable topic list and a focused detail view.
**Help me decide** prepares prompts for your existing AI app: compare options,
ask a question, or draft a shopping list. Copy the prompt, paste the response
back, and review it before saving. There is no automatic AI request or API key.
Comparisons and answers remain labeled unverified; shopping items are added to
Costs only when selected, as estimates (never purchases or payments). Unknown
quantities or prices keep the estimate blank. Store searches are not verified
product pages. Shopping JSON may include an optional `productUrl` for each
item. A single labeled product URL or search link in an item note is also
prefilled for review; check links before saving.

The Sources & notes tab has been removed. Historical source records are retained
for existing cost links, decision references, and complete JSON backups.