import { KpiSkeleton } from "@/components/dashboard/kpi-card";

export default function Loading() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="h-10 w-full max-w-md animate-pulse rounded-md bg-secondary" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiSkeleton />
        <KpiSkeleton />
      </div>
      <div className="rounded-xl border bg-card p-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="mb-3 h-8 animate-pulse rounded bg-secondary last:mb-0" />
        ))}
      </div>
    </div>
  );
}
