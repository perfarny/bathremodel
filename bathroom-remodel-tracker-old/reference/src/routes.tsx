import type { ReactElement } from "react";
import { ClipboardList, FileText, LayoutDashboard, ListChecks, Receipt, Share2, type LucideIcon } from "lucide-react";
import { HomePage } from "@/pages/home";
import { CostsPage } from "@/pages/costs";
import { PlanPage } from "@/pages/plan";
import { DecisionsPage } from "@/pages/decisions";
import { SourcesPage } from "@/pages/sources";
import { BackupPage } from "@/pages/backup";

export interface AppRoute {
  path: string;
  element: ReactElement;
  label?: string;
  icon?: LucideIcon;
}

export const routes: AppRoute[] = [
  { path: "/", element: <HomePage />, label: "Overview", icon: LayoutDashboard },
  { path: "/costs", element: <CostsPage />, label: "Costs", icon: Receipt },
  { path: "/plan", element: <PlanPage />, label: "Action plan", icon: ListChecks },
  { path: "/decisions", element: <DecisionsPage />, label: "Selections & decisions", icon: ClipboardList },
  { path: "/sources", element: <SourcesPage />, label: "Sources & notes", icon: FileText },
  { path: "/backup", element: <BackupPage />, label: "Share & backup", icon: Share2 },
];
