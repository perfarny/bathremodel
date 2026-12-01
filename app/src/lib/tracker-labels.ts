import type { DecisionStatus, Priority, TaskStatus } from "@/lib/tracker-types";

export type Tone = "green" | "amber" | "red" | "blue" | "gray" | "violet";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  suggested: "Suggested",
  todo: "To do",
  "in-progress": "In progress",
  blocked: "Blocked",
  done: "Done",
};
export const STATUS_TONE: Record<TaskStatus, Tone> = {
  suggested: "violet",
  todo: "gray",
  "in-progress": "blue",
  blocked: "red",
  done: "green",
};
export const PRIORITY_TONE: Record<Exclude<Priority, "">, Tone> = { high: "red", medium: "amber", low: "gray" };

export const DECISION_LABEL: Record<DecisionStatus, string> = {
  "unverified-topic": "Unverified topic",
  open: "Open question",
  reviewing: "Comparing options",
  confirmed: "Confirmed",
  dropped: "Dropped",
};
export const DECISION_TONE: Record<DecisionStatus, Tone> = {
  "unverified-topic": "amber",
  open: "gray",
  reviewing: "blue",
  confirmed: "green",
  dropped: "gray",
};
