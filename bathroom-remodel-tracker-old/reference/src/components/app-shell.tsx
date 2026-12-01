import type React from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { Toaster } from "@/components/ui/sonner";
import { LiveStatus } from "@/components/live-status";
import { ConnectorErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { routes } from "@/routes";
import { useTracker, useTrackerQuery, useTrackerUi } from "@/lib/tracker-store";
import { cn } from "@/lib/utils";

function SaveAnnouncer() {
  const count = useTrackerUi((s) => s.saveCount);
  const label = useTrackerUi((s) => s.lastAction);
  return <LiveStatus>{count > 0 ? `${label}. Change ${count} saved to SharePoint.` : ""}</LiveStatus>;
}

function LoadGate({ children }: { children: React.ReactNode }) {
  const q = useTrackerQuery();
  const loadMore = useTrackerUi((s) => s.loadMore);
  if (q.isPending) return <LoadingState rows={4} />;
  if (!q.data) {
    return (
      <ConnectorErrorState
        error={q.error}
        connector="SharePoint"
        action={<Button variant="outline" onClick={() => void q.refetch()}>Retry</Button>}
      />
    );
  }
  return (
    <>
      {q.isError && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          Couldn't refresh from SharePoint. Showing the last loaded records.
          <Button size="sm" variant="outline" onClick={() => void q.refetch()}>Retry</Button>
        </div>
      )}
      {(q.data.more || q.data.invalidContinuation) && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          {q.data.invalidContinuation
            ? "SharePoint returned an unreadable page marker, so some records may be missing and totals may be incomplete."
            : "Not every record is loaded yet, so totals and counts may be incomplete."}
          <Button size="sm" variant="outline" disabled={q.isFetching} onClick={() => (q.data?.invalidContinuation ? void q.refetch() : loadMore())}>
            {q.isFetching ? "Loading…" : q.data.invalidContinuation ? "Retry" : "Load more"}
          </Button>
        </div>
      )}
      {children}
    </>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  const name = useTracker((s) => s.data.settings.name);
  const nav = routes.filter((r) => r.label);
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#work"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:outline-2 focus:outline-ring"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden="true">
              <rect x="2" y="2" width="28" height="28" rx="6" className="fill-primary" />
              <path d="M8 17h16v3a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5z" fill="none" stroke="white" strokeWidth="2" />
              <path d="M11 17V9a2.5 2.5 0 0 1 5 0" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="text-xs text-muted-foreground">Remodel tracker</p>
            </div>
          </div>
          <nav aria-label="Sections" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
            {nav.map((r) => {
              const Icon = r.icon;
              return (
                <NavLink
                  key={r.path}
                  to={r.path}
                  end={r.path === "/"}
                  className={({ isActive }) =>
                    cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      isActive ? "bg-primary text-primary-foreground hover:bg-primary" : "text-foreground",
                    )
                  }
                >
                  {Icon && <Icon className="size-4" aria-hidden="true" />}
                  {r.label}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="flex flex-1 flex-col">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="flex-1"
        >
          <div id="work" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 outline-none">
            <LoadGate>
              <Outlet />
            </LoadGate>
          </div>
        </motion.div>
      </main>
      <SaveAnnouncer />
      <Toaster />
    </div>
  );
}

export default AppShell;
