import { getCurrentUser } from "@/lib/auth/session";
import { callListSelect, callWhere, orderBy, parseSort } from "@/lib/analytics";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/timezone";
import { resolveView, type SearchParams } from "@/lib/view";

export const dynamic = "force-dynamic";
const MAX_ROWS = 10_000;

function csvCell(value: unknown): string {
  let s = value == null ? "" : String(value);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(request.url);
  const sp: SearchParams = Object.fromEntries(url.searchParams.entries());
  const view = await resolveView(user, sp);
  const { sort, dir } = parseSort(url.searchParams.get("sort") ?? undefined, url.searchParams.get("dir") ?? undefined);

  const calls = await prisma.call.findMany({
    where: callWhere(user, view.clientId, view.range, url.searchParams.get("q") ?? undefined),
    orderBy: orderBy(sort, dir),
    take: MAX_ROWS,
    select: { ...callListSelect, disconnectionReason: true, retellCallId: true },
  });

  const header = [
    "When",
    "From",
    "To",
    "Agent",
    ...(user.role === "ADMIN" ? ["Client"] : []),
    "Duration (s)",
    "Revenue",
    "Outcome",
    "Sentiment",
    "Disconnection reason",
    "Summary",
    "Retell call ID",
  ];
  const lines = [header.map(csvCell).join(",")];
  for (const c of calls) {
    lines.push(
      [
        c.startedAt ? formatDateTime(c.startedAt, view.timeZone) : "",
        c.fromNumber,
        c.toNumber,
        c.agentName,
        ...(user.role === "ADMIN" ? [c.client?.businessName ?? "Unassigned"] : []),
        c.durationSeconds,
        c.revenue?.toString() ?? "",
        c.outcome ?? "",
        c.sentiment,
        c.disconnectionReason,
        c.summary,
        c.retellCallId,
      ]
        .map(csvCell)
        .join(","),
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="calls-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
