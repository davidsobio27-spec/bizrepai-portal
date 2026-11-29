"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import { RANGE_PRESETS, type RangePreset } from "@/lib/date-range";
import { cn } from "@/lib/utils";

function useUpdateParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v == null || v === "") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page");
    const qs = next.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { update, pending, params };
}

export function DashboardFilters({
  preset,
  clientId,
  clients,
  showClientFilter,
}: {
  preset: RangePreset;
  clientId: string | null;
  clients: { id: string; businessName: string }[];
  showClientFilter: boolean;
}) {
  const { update, pending } = useUpdateParams();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div
        role="tablist"
        aria-label="Date range"
        className="inline-flex w-full overflow-x-auto rounded-lg border bg-card p-1 sm:w-auto"
      >
        {RANGE_PRESETS.map((p) => (
          <button
            key={p.value}
            role="tab"
            aria-selected={preset === p.value}
            onClick={() => update({ range: p.value })}
            className={cn(
              "flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:flex-none",
              preset === p.value && "bg-secondary text-foreground shadow-sm",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      {showClientFilter ? (
        <select
          aria-label="Client"
          value={clientId ?? ""}
          onChange={(e) => update({ client: e.target.value || null })}
          className="field sm:w-56"
        >
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.businessName}
            </option>
          ))}
        </select>
      ) : null}
      {pending ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
    </div>
  );
}
