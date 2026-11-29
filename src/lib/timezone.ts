export const DEFAULT_TIME_ZONE = "America/New_York";

export type TimeZoneOption = {
  value: string;
  label: string;
  group: "common" | "other";
};

const COMMON_TIME_ZONES = new Map([
  ["America/New_York", "Eastern Time"],
  ["America/Chicago", "Central Time"],
  ["America/Denver", "Mountain Time"],
  ["America/Phoenix", "Arizona Time"],
  ["America/Los_Angeles", "Pacific Time"],
  ["America/Anchorage", "Alaska Time"],
  ["Pacific/Honolulu", "Hawaii Time"],
]);

const FORMATS = {
  parts: {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  },
  offset: { timeZoneName: "shortOffset" },
  time: { hour: "numeric", minute: "2-digit", timeZoneName: "short" },
  monthDayTime: {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
  dateTime: {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
  weekdayDateTime: {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(
  timeZone: string,
  format: keyof typeof FORMATS,
): Intl.DateTimeFormat {
  const key = `${format}:${timeZone}`;
  let cached = formatters.get(key);
  if (!cached) {
    cached = new Intl.DateTimeFormat("en-US", { ...FORMATS[format], timeZone });
    formatters.set(key, cached);
  }
  return cached;
}

function isSupported(timeZone: string): boolean {
  try {
    formatter(timeZone, "parts");
    return true;
  } catch {
    return false;
  }
}

/** Case-normalized zone name for storage, or null if it isn't a real zone. */
export function normalizeTimeZone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: trimmed }).resolvedOptions()
      .timeZone;
  } catch {
    return null;
  }
}

/** First usable zone, most specific first (e.g. client, then workspace). */
export function resolveTimeZone(
  ...candidates: (string | null | undefined)[]
): string {
  for (const candidate of candidates) {
    if (candidate && isSupported(candidate)) return candidate;
  }
  return DEFAULT_TIME_ZONE;
}

function zonedParts(date: Date, timeZone: string) {
  const parts: Record<string, number> = {};
  for (const part of formatter(timeZone, "parts").formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return parts as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

/** Calendar day of `date` in the zone, as YYYY-MM-DD. */
export function dateKey(date: Date, timeZone: string): string {
  const { year, month, day } = zonedParts(date, timeZone);
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

function previousDateKey(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

function offsetMs(date: Date, timeZone: string): number {
  const { year, month, day, hour, minute, second } = zonedParts(date, timeZone);
  const wallClock = Date.UTC(year, month - 1, day, hour, minute, second);
  return wallClock - (date.getTime() - date.getUTCMilliseconds());
}

/** The instant the zone's calendar day containing `date` began. */
export function startOfDayInTimeZone(date: Date, timeZone: string): Date {
  const { year, month, day } = zonedParts(date, timeZone);
  const midnight = Date.UTC(year, month - 1, day);
  const first = midnight - offsetMs(new Date(midnight), timeZone);
  const second = midnight - offsetMs(new Date(first), timeZone);
  // Near a DST change (some zones jump at midnight) one guess can land in the
  // previous day; keep the one that doesn't.
  const key = dateKey(date, timeZone);
  return new Date(dateKey(new Date(second), timeZone) === key ? second : first);
}

/** "Sep 22, 2026, 3:05 PM EDT" */
export function formatDateTime(
  date: Date,
  timeZone: string,
  options: { weekday?: boolean } = {},
): string {
  return formatter(
    timeZone,
    options.weekday ? "weekdayDateTime" : "dateTime",
  ).format(date);
}

/** "3:05 PM EDT", "Yesterday 3:05 PM EDT", or "Sep 20, 3:05 PM EDT". */
export function formatRelativeDateTime(
  date: Date,
  timeZone: string,
  now: Date = new Date(),
): string {
  const day = dateKey(date, timeZone);
  const today = dateKey(now, timeZone);
  if (day === today) return formatter(timeZone, "time").format(date);
  if (day === previousDateKey(today)) {
    return `Yesterday ${formatter(timeZone, "time").format(date)}`;
  }
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return formatter(timeZone, sameYear ? "monthDayTime" : "dateTime").format(date);
}

/** "Eastern Time" for common US zones, otherwise the zone name ("Europe/London"). */
export function timeZoneLabel(timeZone: string): string {
  return COMMON_TIME_ZONES.get(timeZone) ?? timeZone.replace(/_/g, " ");
}

function offsetLabel(timeZone: string, now: Date): string {
  return (
    formatter(timeZone, "offset")
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? ""
  );
}

let optionCache: { hour: string; options: TimeZoneOption[] } | null = null;

function buildTimeZoneOptions(now: Date): TimeZoneOption[] {
  const others = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);
  const option = (
    value: string,
    group: TimeZoneOption["group"],
  ): TimeZoneOption => ({
    value,
    group,
    label: `${timeZoneLabel(value)} (${offsetLabel(value, now)})`,
  });

  return [
    ...[...COMMON_TIME_ZONES.keys()].map((zone) => option(zone, "common")),
    ...[...others]
      .filter((zone) => !COMMON_TIME_ZONES.has(zone))
      .sort()
      .map((zone) => option(zone, "other")),
  ];
}

/**
 * Common US zones first, then every zone this runtime knows. `include` keeps
 * saved values selectable when the runtime lists them under another alias
 * (e.g. Asia/Kolkata vs Asia/Calcutta). The base list is cached for an hour;
 * offsets only change at a daylight-saving transition.
 */
export function timeZoneOptions(
  include: (string | null | undefined)[] = [],
): TimeZoneOption[] {
  const now = new Date();
  const hour = now.toISOString().slice(0, 13);
  if (!optionCache || optionCache.hour !== hour) {
    optionCache = { hour, options: buildTimeZoneOptions(now) };
  }

  const seen = new Set(optionCache.options.map((option) => option.value));
  const extras: string[] = [];
  for (const zone of include) {
    if (!zone || seen.has(zone) || !isSupported(zone)) continue;
    seen.add(zone);
    extras.push(zone);
  }
  if (extras.length === 0) return optionCache.options;

  return [
    ...optionCache.options,
    ...extras.map((value) => ({
      value,
      group: "other" as const,
      label: `${timeZoneLabel(value)} (${offsetLabel(value, now)})`,
    })),
  ];
}
