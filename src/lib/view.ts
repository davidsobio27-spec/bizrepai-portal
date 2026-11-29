import "server-only";
import { prisma } from "@/lib/prisma";
import { agencyTimezone } from "@/lib/agency";
import type { CurrentUser } from "@/lib/auth/session";
import { parseRangePreset, rangeFromPreset, type DateRange, type RangePreset } from "@/lib/date-range";
import { resolveTimeZone } from "@/lib/timezone";

export type SearchParams = Record<string, string | string[] | undefined>;

export function param(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

export type ViewContext = {
  preset: RangePreset;
  range: DateRange | null;
  /** Client the view is narrowed to (always set for CLIENT users). */
  clientId: string | null;
  timeZone: string;
  clients: { id: string; businessName: string }[];
};

/**
 * Resolve range, client filter and timezone for a page. Clients can never
 * widen their scope: their clientId comes from the session, not the URL.
 */
export async function resolveView(user: CurrentUser, sp: SearchParams): Promise<ViewContext> {
  const preset = parseRangePreset(param(sp, "range"));
  const defaultTz = await agencyTimezone();

  if (user.role === "CLIENT") {
    const timeZone = resolveTimeZone(user.client?.timezone, defaultTz);
    return {
      preset,
      range: rangeFromPreset(preset, timeZone),
      clientId: user.clientId,
      timeZone,
      clients: [],
    };
  }

  const clients = await prisma.client.findMany({
    orderBy: { businessName: "asc" },
    select: { id: true, businessName: true, timezone: true },
  });
  const requested = param(sp, "client");
  const selected = clients.find((c) => c.id === requested) ?? null;
  const timeZone = resolveTimeZone(selected?.timezone, defaultTz);
  return {
    preset,
    range: rangeFromPreset(preset, timeZone),
    clientId: selected?.id ?? null,
    timeZone,
    clients: clients.map(({ id, businessName }) => ({ id, businessName })),
  };
}
