import type { CallOutcome } from "@prisma/client";
import { cn } from "@/lib/utils";

const OUTCOME_STYLES: Record<CallOutcome, { label: string; className: string }> = {
  SUCCESSFUL: { label: "Successful", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
  TRANSFERRED: { label: "Transferred", className: "border-amber-500/30 bg-amber-500/10 text-amber-300" },
  VOICEMAIL: { label: "Voicemail", className: "border-sky-500/30 bg-sky-500/10 text-sky-300" },
  UNSUCCESSFUL: { label: "Unsuccessful", className: "border-red-500/30 bg-red-500/10 text-red-300" },
};

export const OUTCOME_BAR: Record<CallOutcome, string> = {
  SUCCESSFUL: "bg-emerald-400",
  TRANSFERRED: "bg-amber-400",
  VOICEMAIL: "bg-sky-400",
  UNSUCCESSFUL: "bg-red-400",
};

const pill = "inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium";

export function OutcomeBadge({ outcome }: { outcome: CallOutcome | null }) {
  if (!outcome) {
    return <span className={cn(pill, "border-border bg-secondary text-muted-foreground")}>Pending</span>;
  }
  const s = OUTCOME_STYLES[outcome];
  return <span className={cn(pill, s.className)}>{s.label}</span>;
}

export function SentimentBadge({ sentiment }: { sentiment: string | null }) {
  const value = sentiment ?? "Unknown";
  const className =
    value === "Positive"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
      : value === "Negative"
        ? "border-red-500/30 bg-red-500/10 text-red-300"
        : value === "Neutral"
          ? "border-zinc-500/30 bg-zinc-500/10 text-zinc-300"
          : "border-border bg-secondary text-muted-foreground";
  return <span className={cn(pill, className)}>{value}</span>;
}
