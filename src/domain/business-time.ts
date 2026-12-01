/**
 * Business calendar. "Today", "this month" and "this week" are all defined in
 * one time zone (the sales team is in India), not in the server's zone (UTC on
 * most hosts) and not in each viewer's browser zone. Otherwise a deal won at
 * 1 am IST on the 1st would count toward the previous month on a UTC server.
 */

export const BUSINESS_TIME_ZONE = "Asia/Kolkata";

/** A calendar date as "YYYY-MM-DD". */
export type DateOnly = string;

/** The calendar date in the business zone at instant `now`. */
export function businessDate(now: Date, tz: string = BUSINESS_TIME_ZONE): DateOnly {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Offset of `tz` from UTC at `instant`, in milliseconds (IST = +5h30m). */
function zoneOffsetMs(instant: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The UTC instant at which calendar date `date` begins in the business zone. */
export function startOfBusinessDay(date: DateOnly, tz: string = BUSINESS_TIME_ZONE): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  // Two passes so this stays correct even for zones with DST transitions.
  const first = guess - zoneOffsetMs(new Date(guess), tz);
  return new Date(guess - zoneOffsetMs(new Date(first), tz));
}

export function addDays(date: DateOnly, days: number): DateOnly {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Monday of the week containing `date` (ISO weeks start on Monday). */
export function startOfWeek(date: DateOnly): DateOnly {
  const [y, m, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

export function startOfMonth(date: DateOnly): DateOnly {
  return `${date.slice(0, 7)}-01`;
}

export function startOfNextMonth(date: DateOnly): DateOnly {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

/** DATE columns come back from Prisma as JS Dates at UTC midnight. */
export function dateOnlyFromDb(value: Date): DateOnly {
  return value.toISOString().slice(0, 10);
}

export function dateOnlyToDb(value: DateOnly): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = dateOnlyToDb(value);
  return !Number.isNaN(d.getTime()) && dateOnlyFromDb(d) === value;
}
