import "server-only";
import { Prisma, type CallOutcome } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { callScope } from "@/lib/auth/guard";
import type { CurrentUser } from "@/lib/auth/session";
import { dayKeysBetween, type DateRange } from "@/lib/date-range";

export function callWhere(
  user: CurrentUser,
  clientId: string | null,
  range: DateRange | null,
  search?: string,
): Prisma.CallWhereInput {
  const and: Prisma.CallWhereInput[] = [callScope(user, clientId)];
  if (range) and.push({ startedAt: { gte: range.from, lte: range.to } });
  const q = search?.trim().slice(0, 100);
  if (q) {
    const digits = q.replace(/\D/g, "");
    and.push({
      OR: [
        { summary: { contains: q, mode: "insensitive" } },
        { transcriptText: { contains: q, mode: "insensitive" } },
        { fromNumber: { contains: digits.length >= 3 ? digits : q } },
        { toNumber: { contains: digits.length >= 3 ? digits : q } },
        { agentName: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  return { AND: and };
}

export const OUTCOMES: { key: CallOutcome; label: string }[] = [
  { key: "SUCCESSFUL", label: "Successful" },
  { key: "TRANSFERRED", label: "Transferred" },
  { key: "VOICEMAIL", label: "Voicemail" },
  { key: "UNSUCCESSFUL", label: "Unsuccessful" },
];

export async function getKpis(where: Prisma.CallWhereInput) {
  const [agg, transfers] = await Promise.all([
    prisma.call.aggregate({
      where,
      _count: { _all: true },
      _sum: { durationSeconds: true },
      _avg: { durationSeconds: true },
    }),
    prisma.call.count({ where: { AND: [where, { transferred: true }] } }),
  ]);
  const total = agg._count._all;
  return {
    totalCalls: total,
    transfers,
    transferRate: total ? transfers / total : 0,
    avgDurationSeconds: agg._avg.durationSeconds ?? 0,
    totalSeconds: agg._sum.durationSeconds ?? 0,
  };
}

export async function getOutcomes(where: Prisma.CallWhereInput) {
  const groups = await prisma.call.groupBy({ by: ["outcome"], where, _count: { _all: true } });
  const counts = new Map(groups.map((g) => [g.outcome, g._count._all]));
  const total = OUTCOMES.reduce((sum, o) => sum + (counts.get(o.key) ?? 0), 0);
  return OUTCOMES.map((o) => {
    const count = counts.get(o.key) ?? 0;
    return { ...o, count, ratio: total ? count / total : 0 };
  });
}

/** Daily call counts bucketed by local calendar day in `timeZone`. */
export async function getDailyVolume(
  user: CurrentUser,
  clientId: string | null,
  range: DateRange | null,
  timeZone: string,
): Promise<{ date: string; calls: number }[]> {
  const scope = callScope(user, clientId);
  // Same tenant rule as callScope(), expressed for raw SQL.
  const scopedClient = user.role === "CLIENT" ? user.clientId : clientId;

  let from = range?.from ?? null;
  const to = range?.to ?? new Date();
  if (!from) {
    const first = await prisma.call.findFirst({
      where: scope,
      orderBy: { startedAt: "asc" },
      select: { startedAt: true },
    });
    from = first?.startedAt ?? to;
  }

  const rows = await prisma.$queryRaw<{ day: string; calls: bigint }[]>`
    SELECT to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
           COUNT(*) AS calls
    FROM "Call"
    WHERE "startedAt" IS NOT NULL
      AND "startedAt" >= ${from}
      AND "startedAt" <= ${to}
      ${scopedClient ? Prisma.sql`AND "clientId" = ${scopedClient}` : Prisma.empty}
    GROUP BY 1
    ORDER BY 1`;

  const byDay = new Map(rows.map((r) => [r.day, Number(r.calls)]));
  return dayKeysBetween(from, to, timeZone).map((date) => ({ date, calls: byDay.get(date) ?? 0 }));
}

export const SORTABLE = {
  when: "startedAt",
  from: "fromNumber",
  agent: "agentName",
  client: "client",
  duration: "durationSeconds",
  revenue: "revenue",
  outcome: "outcome",
} as const;
export type SortKey = keyof typeof SORTABLE;

export function parseSort(sort?: string, dir?: string): { sort: SortKey; dir: "asc" | "desc" } {
  const key = (sort && sort in SORTABLE ? sort : "when") as SortKey;
  return { sort: key, dir: dir === "asc" ? "asc" : "desc" };
}

export function orderBy(sort: SortKey, dir: "asc" | "desc"): Prisma.CallOrderByWithRelationInput[] {
  const nulls = { sort: dir, nulls: "last" } as const;
  const primary: Prisma.CallOrderByWithRelationInput =
    sort === "client"
      ? { client: { businessName: dir } }
      : sort === "duration"
        ? { durationSeconds: dir }
        : sort === "when"
          ? { startedAt: nulls }
          : ({ [SORTABLE[sort]]: nulls } as Prisma.CallOrderByWithRelationInput);
  return [primary, { createdAt: "desc" }];
}

export const callListSelect = {
  id: true,
  startedAt: true,
  createdAt: true,
  fromNumber: true,
  toNumber: true,
  agentName: true,
  agentId: true,
  durationSeconds: true,
  revenue: true,
  outcome: true,
  summary: true,
  sentiment: true,
  client: { select: { id: true, businessName: true } },
} satisfies Prisma.CallSelect;
