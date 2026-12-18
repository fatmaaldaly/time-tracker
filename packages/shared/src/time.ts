/**
 * Time-zone helpers built on Intl, so days follow Cairo wall-clock time (including daylight
 * saving) without a date library. Calendar dates are "YYYY-MM-DD" strings.
 */

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(instant: Date, timeZone: string): WallClock {
  const values: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const part of partsFormatter(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

const pad = (value: number, length = 2): string => String(value).padStart(length, "0");

/** Local calendar date of an instant in a time zone. */
export function dateInZone(instant: Date, timeZone: string): string {
  const { year, month, day } = wallClock(instant, timeZone);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** Local "YYYY-MM-DD HH:MM" of an instant, for exports. */
export function dateTimeInZone(instant: Date, timeZone: string): string {
  const { hour, minute } = wallClock(instant, timeZone);
  return `${dateInZone(instant, timeZone)} ${pad(hour)}:${pad(minute)}`;
}

/** Adds whole days to a date. */
export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Day of the week of a date: 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** First day of the week that contains `date`. */
export function startOfWeek(date: string, weekStartsOn: number): string {
  return addDays(date, -((dayOfWeek(date) - weekStartsOn + 7) % 7));
}

/** First day of the month that contains `date`. */
export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Last day of the month that contains `date`. */
export function endOfMonth(date: string): string {
  const [year = 0, month = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** Every date from `from` to `to`, both inclusive. */
export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Offset of a time zone from UTC at an instant, in milliseconds (Cairo in winter: +2h). */
function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const local = wallClock(new Date(utcMs), timeZone);
  const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  return localAsUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * The instant at which a local date and time ("YYYY-MM-DD", "HH:MM") happens in a time zone.
 * Checked twice so it stays correct across daylight-saving changes.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const naive = Date.UTC(year, month - 1, day, hour, minute);

  let utc = naive - zoneOffsetMs(naive, timeZone);
  const corrected = zoneOffsetMs(utc, timeZone);
  if (naive - corrected !== utc) utc = naive - corrected;
  return new Date(utc);
}

/** UTC range [start, end) covering whole local days `from`..`to` inclusive. */
export function localDayRange(from: string, to: string, timeZone: string): { start: Date; end: Date } {
  return {
    start: zonedTimeToUtc(from, "00:00", timeZone),
    end: zonedTimeToUtc(addDays(to, 1), "00:00", timeZone),
  };
}
