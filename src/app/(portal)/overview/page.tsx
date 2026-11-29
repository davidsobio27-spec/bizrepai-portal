import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowRightLeft, Clock, PhoneCall, PhoneOff, Timer } from "lucide-react";
import { OutcomeBadge, OUTCOME_BAR } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { DashboardFilters } from "@/components/dashboard/filters";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { VolumeChart } from "@/components/dashboard/volume-chart";
import { callListSelect, callWhere, getDailyVolume, getKpis, getOutcomes } from "@/lib/analytics";
import { requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/prisma";
import { formatRelativeDateTime, timeZoneLabel } from "@/lib/timezone";
import { formatDuration, formatMinutes, formatNumber, formatPercent } from "@/lib/utils";
import { resolveView, type SearchParams } from "@/lib/view";

export const metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = await resolveView(user, sp);
  const where = callWhere(user, view.clientId, view.range);

  const [kpis, outcomes, series, recent] = await Promise.all([
    getKpis(where),
    getOutcomes(where),
    getDailyVolume(user, view.clientId, view.range, view.timeZone),
    prisma.call.findMany({
      where,
      orderBy: [{ startedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 6,
      select: callListSelect,
    }),
  ]);

  const isAdmin = user.role === "ADMIN";
  const callsHref = `/calls?${new URLSearchParams({
    range: view.preset,
    ...(isAdmin && view.clientId ? { client: view.clientId } : {}),
  })}`;
  const selectedClient = view.clients.find((c) => c.id === view.clientId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {isAdmin ? (selectedClient?.businessName ?? "All clients") : (user.client?.businessName ?? "Overview")}
          </h2>
          <p className="text-sm text-muted-foreground">How your AI receptionist is performing.</p>
        </div>
        <Suspense>
          <DashboardFilters
            preset={view.preset}
            clientId={view.clientId}
            clients={view.clients}
            showClientFilter={isAdmin}
          />
        </Suspense>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total calls" value={formatNumber(kpis.totalCalls)} icon={PhoneCall} />
        <KpiCard
          label="Transfers"
          value={formatNumber(kpis.transfers)}
          hint={`${formatPercent(kpis.transferRate)} of calls`}
          icon={ArrowRightLeft}
        />
        <KpiCard label="Avg duration" value={formatDuration(kpis.avgDurationSeconds)} icon={Timer} />
        <KpiCard label="Total minutes" value={formatMinutes(kpis.totalSeconds)} icon={Clock} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-medium">Call volume</h3>
            <span className="text-xs text-muted-foreground">Daily · {timeZoneLabel(view.timeZone)}</span>
          </div>
          {kpis.totalCalls === 0 ? (
            <EmptyState icon={PhoneOff} title="No calls in this period" description="Try a wider date range." />
          ) : (
            <VolumeChart data={series} />
          )}
        </section>

        <section className="rounded-xl border bg-card p-5">
          <h3 className="mb-4 text-sm font-medium">Outcomes</h3>
          <ul className="space-y-4">
            {outcomes.map((o) => (
              <li key={o.key}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span>{o.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatNumber(o.count)} · {formatPercent(o.ratio)}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div className={`h-full rounded-full ${OUTCOME_BAR[o.key]}`} style={{ width: `${o.ratio * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h3 className="text-sm font-medium">Recent calls</h3>
          <Link href={callsHref} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            View all <ArrowRight className="size-3.5" />
          </Link>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            icon={PhoneCall}
            title="No calls yet"
            description={
              isAdmin
                ? "Connect Retell in Settings and map agents to clients to start syncing calls."
                : "Calls handled by your receptionist will appear here."
            }
          />
        ) : (
          <ul className="divide-y">
            {recent.map((call) => (
              <li key={call.id}>
                <Link href={`/calls/${call.id}`} className="flex flex-col gap-2 px-5 py-4 hover:bg-secondary/40 sm:flex-row sm:gap-4">
                  <div className="flex shrink-0 items-start sm:w-28">
                    <OutcomeBadge outcome={call.outcome} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="font-medium">{call.agentName ?? "Agent"}</span>
                      {isAdmin ? (
                        <span className="text-muted-foreground">· {call.client?.businessName ?? "Unassigned"}</span>
                      ) : null}
                      <span className="text-muted-foreground">
                        · {call.startedAt ? formatRelativeDateTime(call.startedAt, view.timeZone) : "—"}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {call.summary ?? "Summary will appear once Retell finishes analysing the call."}
                    </p>
                  </div>
                  <div className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    {formatDuration(call.durationSeconds)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
