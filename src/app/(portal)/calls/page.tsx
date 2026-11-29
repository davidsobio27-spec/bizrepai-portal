import Link from "next/link";
import { Suspense } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Clock, Download, PhoneCall, SearchX } from "lucide-react";
import { OutcomeBadge } from "@/components/dashboard/badges";
import { ClickableRow } from "@/components/dashboard/clickable-row";
import { EmptyState } from "@/components/dashboard/empty-state";
import { DashboardFilters } from "@/components/dashboard/filters";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { SearchInput } from "@/components/dashboard/search-input";
import { callListSelect, callWhere, getKpis, orderBy, parseSort, type SortKey } from "@/lib/analytics";
import { requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/timezone";
import { cn, formatCurrency, formatDuration, formatMinutes, formatNumber, formatPhone } from "@/lib/utils";
import { param, resolveView, type SearchParams } from "@/lib/view";

export const metadata = { title: "Calls" };
const PAGE_SIZE = 25;

export default async function CallsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = await resolveView(user, sp);
  const q = param(sp, "q") ?? "";
  const { sort, dir } = parseSort(param(sp, "sort"), param(sp, "dir"));
  const where = callWhere(user, view.clientId, view.range, q);
  const isAdmin = user.role === "ADMIN";

  const [kpis] = await Promise.all([getKpis(where)]);
  const pages = Math.max(1, Math.ceil(kpis.totalCalls / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(param(sp, "page") ?? "1", 10) || 1));
  const calls = await prisma.call.findMany({
    where,
    orderBy: orderBy(sort, dir),
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: callListSelect,
  });

  const baseParams = () => {
    const p = new URLSearchParams();
    p.set("range", view.preset);
    if (isAdmin && view.clientId) p.set("client", view.clientId);
    if (q) p.set("q", q);
    p.set("sort", sort);
    p.set("dir", dir);
    return p;
  };
  const sortHref = (key: SortKey) => {
    const p = baseParams();
    p.set("sort", key);
    p.set("dir", sort === key && dir === "desc" ? "asc" : "desc");
    return `/calls?${p}`;
  };
  const pageHref = (n: number) => {
    const p = baseParams();
    p.set("page", String(n));
    return `/calls?${p}`;
  };

  const columns: { key: SortKey; label: string; className?: string }[] = [
    { key: "when", label: "When" },
    { key: "from", label: "From" },
    { key: "agent", label: "Agent" },
    ...(isAdmin ? [{ key: "client" as SortKey, label: "Client" }] : []),
    { key: "duration", label: "Duration", className: "text-right" },
    { key: "revenue", label: "Revenue", className: "text-right" },
    { key: "outcome", label: "Outcome" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full lg:max-w-md">
          <Suspense>
            <SearchInput placeholder="Search summaries, transcripts or phone numbers" />
          </Suspense>
        </div>
        <Suspense>
          <DashboardFilters preset={view.preset} clientId={view.clientId} clients={view.clients} showClientFilter={isAdmin} />
        </Suspense>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label="Total minutes" value={formatMinutes(kpis.totalSeconds)} icon={Clock} />
        <KpiCard
          label="Total calls"
          value={formatNumber(kpis.totalCalls)}
          hint={`Avg duration ${formatDuration(kpis.avgDurationSeconds)}`}
          icon={PhoneCall}
        />
      </div>

      <section className="rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
          <span className="text-sm text-muted-foreground">
            {formatNumber(kpis.totalCalls)} call{kpis.totalCalls === 1 ? "" : "s"}
          </span>
          <a
            href={`/api/calls/export?${baseParams()}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm hover:bg-secondary"
          >
            <Download className="size-4" /> Export CSV
          </a>
        </div>

        {calls.length === 0 ? (
          q ? (
            <EmptyState icon={SearchX} title="No matching calls" description={`Nothing matched “${q}” in this period.`} />
          ) : (
            <EmptyState icon={PhoneCall} title="No calls in this period" description="Try a wider date range." />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  {columns.map((col) => (
                    <th key={col.key} className={cn("px-5 py-3 font-medium", col.className)}>
                      <Link
                        href={sortHref(col.key)}
                        className={cn("inline-flex items-center gap-1 hover:text-foreground", sort === col.key && "text-foreground")}
                        aria-sort={sort === col.key ? (dir === "asc" ? "ascending" : "descending") : undefined}
                      >
                        {col.label}
                        {sort === col.key ? (
                          dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
                        ) : null}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calls.map((call) => (
                  <ClickableRow key={call.id} href={`/calls/${call.id}`}>
                    <td className="whitespace-nowrap px-5 py-3">
                      {call.startedAt ? formatDateTime(call.startedAt, view.timeZone) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 tabular-nums">{formatPhone(call.fromNumber)}</td>
                    <td className="px-5 py-3">{call.agentName ?? "—"}</td>
                    {isAdmin ? (
                      <td className="px-5 py-3 text-muted-foreground">{call.client?.businessName ?? "Unassigned"}</td>
                    ) : null}
                    <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatDuration(call.durationSeconds)}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">
                      {call.revenue != null ? formatCurrency(call.revenue.toString()) : "—"}
                    </td>
                    <td className="px-5 py-3">
                      <OutcomeBadge outcome={call.outcome} />
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 ? (
          <nav className="flex items-center justify-between gap-2 border-t px-5 py-3 text-sm" aria-label="Pagination">
            <span className="text-muted-foreground">
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <PageLink href={pageHref(page - 1)} disabled={page <= 1} label="Previous">
                <ChevronLeft className="size-4" />
              </PageLink>
              <PageLink href={pageHref(page + 1)} disabled={page >= pages} label="Next">
                <ChevronRight className="size-4" />
              </PageLink>
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className="inline-flex size-8 items-center justify-center rounded-md border opacity-40" aria-disabled>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} className="inline-flex size-8 items-center justify-center rounded-md border hover:bg-secondary">
      {children}
    </Link>
  );
}
