import { dateKey, startOfDayInTimeZone } from "@/lib/timezone";

export type RangePreset = "today" | "7d" | "30d" | "lifetime";
export type DateRange = { from: Date; to: Date };

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "lifetime", label: "Lifetime" },
];

export function parseRangePreset(value?: string | null): RangePreset {
  return value === "today" || value === "7d" || value === "30d" || value === "lifetime"
    ? value
    : "7d";
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Calendar-day ranges in `timeZone`: "Today" starts at local midnight,
 * "Last 7 days" is today plus the 6 previous local days. Lifetime -> null.
 */
export function rangeFromPreset(preset: RangePreset, timeZone: string): DateRange | null {
  if (preset === "lifetime") return null;
  const now = new Date();
  const daysBack = preset === "today" ? 0 : preset === "7d" ? 6 : 29;
  // Step back from local noon so DST shifts never skip a calendar day.
  const todayStart = startOfDayInTimeZone(now, timeZone);
  const anchor = new Date(todayStart.getTime() + 12 * 60 * 60 * 1000 - daysBack * DAY_MS);
  return { from: startOfDayInTimeZone(anchor, timeZone), to: now };
}

export function rangeLabel(preset: RangePreset): string {
  return RANGE_PRESETS.find((p) => p.value === preset)?.label ?? "Last 7 days";
}

/** Every local calendar day (YYYY-MM-DD) between two instants, inclusive. */
export function dayKeysBetween(from: Date, to: Date, timeZone: string, maxDays = 366): string[] {
  const keys: string[] = [];
  const last = dateKey(to, timeZone);
  let cursor = dateKey(from, timeZone);
  while (keys.length < maxDays) {
    keys.push(cursor);
    if (cursor === last) break;
    const [y, m, d] = cursor.split("-").map(Number);
    cursor = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  }
  return keys.length >= maxDays ? keys.slice(-maxDays) : keys;
}
