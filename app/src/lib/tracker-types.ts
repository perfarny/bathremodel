// Record shapes for the remodel tracker. Amounts are numbers in the project
// currency, or null when nobody has entered a value yet (never 0 by default).

export type Verification = "unverified" | "confirmed";

export interface ProjectSettings {
  name: string;
  currency: string;
  budget: number | null;
  contingencyMode: "percent" | "amount";
  contingencyValue: number | null;
  notes: string;
  /** Room size as the user typed it (e.g. "7 ft 6 in"); empty means not entered. */
  roomLength: string;
  roomWidth: string;
  ceilingHeight: string;
  roomNotes: string;
  showerLength: string;
  showerWidth: string;
  showerHeight: string;
  showerWalls: ShowerWalls;
  showerNotes: string;
}

export const SHOWER_SIDES = ["back", "left", "right", "entry"] as const;
export type ShowerSide = (typeof SHOWER_SIDES)[number];
export const SHOWER_SIDE_LABEL: Record<ShowerSide, string> = {
  back: "Back wall",
  left: "Left side",
  right: "Right side",
  entry: "Entry side",
};
export const WALL_TYPES = ["", "solid", "glass-panel", "glass-door", "glass-panel-door", "open"] as const;
export type WallType = (typeof WALL_TYPES)[number];
export const WALL_LABEL: Record<WallType, string> = {
  "": "Not set",
  solid: "Solid wall",
  "glass-panel": "Glass panel",
  "glass-door": "Glass door",
  "glass-panel-door": "Glass panel + door",
  open: "Open (no wall)",
};
export type ShowerWalls = Record<ShowerSide, WallType>;
export const EMPTY_WALLS: ShowerWalls = { back: "", left: "", right: "", entry: "" };

/** Stored in SharePoint as readable text: "Back wall: Solid wall; Left side: Glass panel; …". */
export function wallsToText(w: ShowerWalls): string {
  return SHOWER_SIDES.filter((k) => w[k]).map((k) => `${SHOWER_SIDE_LABEL[k]}: ${WALL_LABEL[w[k]]}`).join("; ");
}
export function wallsFromText(t: string): ShowerWalls {
  const out: ShowerWalls = { ...EMPTY_WALLS };
  for (const part of t.split(";")) {
    const [side, type] = part.split(":").map((x) => x.trim().toLowerCase());
    const k = SHOWER_SIDES.find((s) => SHOWER_SIDE_LABEL[s].toLowerCase() === side);
    const v = WALL_TYPES.find((x) => x && WALL_LABEL[x].toLowerCase() === type);
    if (k && v) out[k] = v;
  }
  return out;
}

export const EMPTY_ROOM = {
  roomLength: "",
  roomWidth: "",
  ceilingHeight: "",
  roomNotes: "",
  showerLength: "",
  showerWidth: "",
  showerHeight: "",
  showerWalls: EMPTY_WALLS,
  showerNotes: "",
};

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
  receiptUrl: string;
  note: string;
}

export interface CostLine {
  id: string;
  description: string;
  category: string;
  vendor: string;
  estimate: number | null;
  committed: number | null;
  payments: Payment[];
  cancelled: boolean;
  sourceUrl: string;
  sourceId: string;
  verification: Verification;
  notes: string;
}

export type TaskStatus = "suggested" | "todo" | "in-progress" | "blocked" | "done";
export type Priority = "high" | "medium" | "low" | "";

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  owner: string;
  due: string;
  dependsOn: string[];
  blocker: string;
  notes: string;
  origin: "suggested" | "user" | "source";
  sourceId: string;
}

export type DecisionStatus = "unverified-topic" | "open" | "reviewing" | "confirmed" | "dropped";

export interface Decision {
  id: string;
  kind: "decision" | "product";
  topic: string;
  question: string;
  status: DecisionStatus;
  alternatives: string;
  choice: string;
  product: string;
  vendor: string;
  productUrl: string;
  rationale: string;
  decidedBy: string;
  decidedOn: string;
  sourceIds: string[];
}

export type SourceType =
  | "Cowork task"
  | "Copilot chat"
  | "Email"
  | "Quote"
  | "Receipt"
  | "Web page"
  | "Note"
  | "Other";

export interface Source {
  id: string;
  title: string;
  type: SourceType;
  url: string;
  date: string;
  verification: Verification;
  contentStatus: string;
  excerpt: string;
  notes: string;
  addedOn: string;
}

export interface TrackerData {
  version: 1;
  settings: ProjectSettings;
  costs: CostLine[];
  tasks: Task[];
  decisions: Decision[];
  sources: Source[];
}

export const SOURCE_TYPES: SourceType[] = [
  "Cowork task",
  "Copilot chat",
  "Email",
  "Quote",
  "Receipt",
  "Web page",
  "Note",
  "Other",
];

export const COST_CATEGORIES = [
  "Demolition",
  "Structure & subfloor",
  "Plumbing",
  "Electrical",
  "Ventilation",
  "Insulation",
  "Drywall",
  "Waterproofing",
  "Tile & surfaces",
  "Fixtures",
  "Vanity & storage",
  "Lighting",
  "Audio",
  "Finishes & paint",
  "Labor",
  "Tools",
  "Permits & fees",
  "Other",
];

// Initial records. Only facts available at build time: two discovered Cowork
// task artifacts whose text could not be read, and the topics search summaries
// hinted at, all marked unverified. Suggested tasks are labelled as suggestions.
const SRC_DESIGN = "src-cowork-design-2026-11-20";
const SRC_FLOOR = "src-cowork-floor-2026-11-28";

export const seedSources: Source[] = [
  {
    id: SRC_DESIGN,
    title: "Cowork task: Modern guest bathroom remodel",
    type: "Cowork task",
    url: "https://microsoft-my.sharepoint-df.com/personal/perfarny_microsoft_com/Documents/Documents/Cowork/Tasks/modern-guest-bathroom-remodel-2026-11-20?web=1",
    date: "2026-11-20",
    verification: "unverified",
    contentStatus: "Task folder checked; conversation text not found",
    excerpt: "",
    notes:
      "The task folder holds 7 uploaded inputs (5 photos and 2 pasted images) and 17 generated concept images. Image file names mention palette variations (dusty blue, forest green, sage with black, brass or nickel, terracotta), a niche and a vessel sink. Search summaries also hinted at shower configuration, waterproofing, plumbing/vent routing, fixtures, insulation and audio. None of this has been checked against the conversation, and none of it is a confirmed choice.",
    addedOn: "2026-11-30",
  },
  {
    id: SRC_FLOOR,
    title: "Cowork task: Leveling an uneven 1910 bathroom floor",
    type: "Cowork task",
    url: "https://microsoft-my.sharepoint-df.com/personal/perfarny_microsoft_com/Documents/Documents/Cowork/Tasks/leveling-an-uneven-1910-bathroom-floor-2026-11-28?web=1",
    date: "2026-11-28",
    verification: "unverified",
    contentStatus: "Task folder checked; conversation text not found",
    excerpt: "",
    notes:
      "The task folder holds 3 uploaded photos (Nov 28–29). The title suggests a discussion about leveling the floor in a 1910 house; any approach or recommendation in it has not been reviewed here.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-1",
    title: "Cowork conversation (link 1 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3A4dfa8a8e-e8a9-4215-9c18-139ab24a9474",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-2",
    title: "Cowork conversation (link 2 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3A53b9b41d-0374-4045-961b-6bbd27730d33",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-3",
    title: "Cowork conversation (link 3 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3Ad452eadf-cdbd-460c-b6e0-4712dd81777b",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-4",
    title: "Cowork conversation (link 4 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3Afc1ad0a9-2d71-4cad-ae7c-1313cae26595",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-5",
    title: "Cowork conversation (link 5 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3A6e7c8a3f-19de-4f73-b97e-aaf012e4fa8c",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-6",
    title: "Cowork conversation (link 6 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3Ac598e06e-b694-4557-a7ce-84ac600ae6f3",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-7",
    title: "Cowork conversation (link 7 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3A6e756e3a-9cb6-4dfb-8ff0-0ec80d31bfab",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
  {
    id: "src-cowork-link-8",
    title: "Cowork conversation (link 8 of 8)",
    type: "Cowork task",
    url: "https://copilot.cloud.microsoft/cowork/#/task/72f988bf-86f1-41af-91ab-2d7cd011db47%3A09126176-7207-4d63-884b-7e694cb6a30e%3A84335099-42ff-42b5-a09f-9003ca5c39d3",
    date: "",
    verification: "unverified",
    contentStatus: "Link provided Nov 30; could not be opened for import",
    excerpt: "",
    notes: "One of the remodel conversations you linked. Its topic hasn't been reviewed. Open it, paste the key parts with Paste a discussion, then delete this placeholder or mark it confirmed.",
    addedOn: "2026-11-30",
  },
];

function topic(id: string, t: string, q: string, sourceIds: string[]): Decision {
  return {
    id,
    kind: "decision",
    topic: t,
    question: q,
    status: "unverified-topic",
    alternatives: "",
    choice: "",
    product: "",
    vendor: "",
    productUrl: "",
    rationale: "",
    decidedBy: "",
    decidedOn: "",
    sourceIds,
  };
}

export const seedDecisions: Decision[] = [
  topic("dec-floor", "Floor leveling (1910 structure)", "Was an approach discussed or chosen for the uneven floor?", [SRC_FLOOR]),
  topic("dec-palette", "Color and finish palette", "Concept images explored several palettes (dusty blue, forest green, sage with black, brass or nickel, terracotta). Was one chosen?", [SRC_DESIGN]),
  topic("dec-shower", "Shower configuration", "What shower layout was discussed, and is it decided?", [SRC_DESIGN]),
  topic("dec-waterproof", "Waterproofing system", "A Schluter system was mentioned in a search summary. Was it chosen, or only considered?", [SRC_DESIGN]),
  topic("dec-plumbing", "Plumbing and vent routing", "What was discussed about plumbing or vent routing?", [SRC_DESIGN]),
  topic("dec-fixtures", "Fixtures", "Which fixtures, if any, were discussed or selected?", [SRC_DESIGN]),
  topic("dec-insulation", "Insulation", "What was discussed about insulation?", [SRC_DESIGN]),
  topic("dec-audio", "Audio", "What was discussed about audio in the bathroom?", [SRC_DESIGN]),
];

function suggestion(id: string, title: string, priority: Priority, dependsOn: string[], notes = ""): Task {
  return {
    id,
    title,
    status: "suggested",
    priority,
    owner: "",
    due: "",
    dependsOn,
    blocker: "",
    notes,
    origin: "suggested",
    sourceId: "",
  };
}

export const seedTasks: Task[] = [
  suggestion("t-review", "Review the Cowork discussions and confirm or reject each topic", "high", [], "Open each source, paste key excerpts into Sources, then confirm, edit or drop the related decision topics."),
  suggestion("t-budget", "Enter the overall budget and contingency", "high", []),
  suggestion("t-scope", "Write down the agreed scope and goals", "high", ["t-review"]),
  suggestion("t-who", "Decide who will do which parts of the work", "medium", ["t-scope"]),
  suggestion("t-quotes", "Collect and compare quotes", "medium", ["t-scope", "t-who"]),
  suggestion("t-permits", "Check with the local building department whether permits are needed", "medium", ["t-scope"]),
  suggestion("t-selections", "Finalize product selections", "medium", ["t-scope"]),
  suggestion("t-schedule", "Agree a schedule with whoever is doing the work", "low", ["t-quotes"]),
];

export function seedData(): TrackerData {
  return {
    version: 1,
    settings: {
      name: "Bathroom remodel",
      currency: "USD",
      budget: null,
      contingencyMode: "percent",
      contingencyValue: null,
      notes: "",
      ...EMPTY_ROOM,
    },
    costs: [],
    tasks: seedTasks.map((t) => ({ ...t, dependsOn: [...t.dependsOn] })),
    decisions: seedDecisions.map((d) => ({ ...d, sourceIds: [...d.sourceIds] })),
    sources: seedSources.map((s) => ({ ...s })),
  };
}

export function blankDecision(kind: Decision["kind"], sourceIds: string[] = []): Decision {
  return { id: "", kind, topic: "", question: "", status: "open", alternatives: "", choice: "", product: "", vendor: "", productUrl: "", rationale: "", decidedBy: "", decidedOn: "", sourceIds };
}

