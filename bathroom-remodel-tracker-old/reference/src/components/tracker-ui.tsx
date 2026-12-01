import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { safeUrl } from "@/lib/safe-url";
import type { Verification } from "@/lib/tracker-types";
import { cn } from "@/lib/utils";

import type { Tone } from "@/lib/tracker-labels";
export type { Tone };

const TONE: Record<Tone, string> = {
  green: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  red: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  blue: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  gray: "bg-muted text-foreground",
  violet: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
};

const DOT: Record<Tone, string> = {
  green: "bg-green-700",
  amber: "bg-amber-600",
  red: "bg-red-700",
  blue: "bg-blue-700",
  gray: "bg-zinc-500",
  violet: "bg-violet-700",
};

export function ToneBadge({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", TONE[tone], className)}>
      <span className={cn("size-1.5 rounded-full", DOT[tone])} aria-hidden="true" />
      {children}
    </Badge>
  );
}

export function VerificationBadge({ value }: { value: Verification }) {
  return value === "confirmed" ? (
    <ToneBadge tone="green">Confirmed</ToneBadge>
  ) : (
    <ToneBadge tone="amber">Unverified</ToneBadge>
  );
}

export function SafeLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const url = safeUrl(href);
  if (!url) return <span className={cn("break-all text-muted-foreground", className)}>{children}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex items-center gap-1 break-all text-primary underline-offset-2 hover:underline", className)}
    >
      {children}
      <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function Field({ id, label, hint, children, className }: { id: string; label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

