import { KpiSkeleton } from "@/components/dashboard/kpi-card";

export default function Loading() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="h-8 w-48 animate-pulse rounded bg-secondary" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl border bg-card lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl border bg-card" />
      </div>
      <div className="h-72 animate-pulse rounded-xl border bg-card" />
    </div>
  );
}
