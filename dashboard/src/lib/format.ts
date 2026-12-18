import { APP_TIME_ZONE, addDays, dateInZone, zonedTimeToUtc } from "@time-tracker/shared";

/*
 * Display formatting (the same helpers as the mobile app). Every time is shown in Cairo time, whatever
 * the browser's own time zone, so the app, the dashboard and the reports always agree on what "today"
 * and "09:00" mean.
 */

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Calendar dates ("YYYY-MM-DD") are formatted at noon UTC in UTC, so no time zone can move them.
const longDayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const shortDayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const dayMonthFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const weekdayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long" });
const shortWeekdayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });
const shortMonthFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" });

const atNoon = (date: string): Date => new Date(`${date}T12:00:00Z`);

/** "09:05" in Cairo time. */
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

/** "09:05 – 17:30", or "09:05 – now" while still open. */
export function formatTimeRange(start: string, end: string | null): string {
  return `${formatTime(start)} – ${end === null ? "now" : formatTime(end)}`;
}

/** The Cairo calendar date of an instant: "2026-12-18". */
export function cairoDate(instant: Date | string): string {
  return dateInZone(typeof instant === "string" ? new Date(instant) : instant, APP_TIME_ZONE);
}

/** "Thursday 18 December". */
export function formatLongDay(date: string): string {
  return longDayFormat.format(atNoon(date));
}

/** "Thu 18 Dec". */
export function formatShortDay(date: string): string {
  return shortDayFormat.format(atNoon(date));
}

/** The pieces of a date for a calendar tile: { weekday: "Thu", day: "18", month: "Dec" }. */
export function dateParts(date: string): { weekday: string; day: string; month: string } {
  const noon = atNoon(date);
  return {
    weekday: shortWeekdayFormat.format(noon),
    day: String(Number(date.slice(8, 10))),
    month: shortMonthFormat.format(noon),
  };
}

/** "Today", "Yesterday", "Tomorrow" or the weekday name, relative to `today`. */
export function formatRelativeDay(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  if (date === addDays(today, 1)) return "Tomorrow";
  return weekdayFormat.format(atNoon(date));
}

/** "13 – 19 Dec", or "28 Dec – 3 Jan" across months. */
export function formatDayRange(from: string, to: string): string {
  if (from === to) return dayMonthFormat.format(atNoon(from));
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const start = sameMonth ? String(Number(from.slice(8, 10))) : dayMonthFormat.format(atNoon(from));
  return `${start} – ${dayMonthFormat.format(atNoon(to))}`;
}

/** Whole minutes as "7 h 45 min", "8 h" or "25 min". */
export function formatMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

/** Shorter form for tight columns: "7:45". */
export function formatHoursClock(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** A running timer: "04:12:37". */
export function formatTimer(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

/** "Good morning" / "Good afternoon" / "Good evening" for the Cairo hour. */
export function greeting(now: Date): string {
  const hour = Number(formatTime(now.toISOString()).slice(0, 2));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "OF" for "Omar Farouk": the avatar fallback. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

/** "Thu 18 Dec, 09:05" in Cairo time. */
export function formatDayTime(iso: string): string {
  return `${formatShortDay(cairoDate(iso))}, ${formatTime(iso)}`;
}

/** Signed hours for overtime columns: "+1:15", or "–" for none. */
export function formatOvertime(totalMinutes: number | null): string {
  if (totalMinutes === null || totalMinutes <= 0) return "–";
  return `+${formatHoursClock(totalMinutes)}`;
}

/** An instant as the Cairo date and time a manager types into the form: { date, time: "HH:MM" }. */
export function toCairoParts(iso: string): { date: string; time: string } {
  return { date: cairoDate(iso), time: formatTime(iso) };
}

/** A Cairo date and "HH:MM" back to an ISO instant for the API. */
export function fromCairoParts(date: string, time: string): string {
  return zonedTimeToUtc(date, time, APP_TIME_ZONE).toISOString();
}

/** Minutes since Cairo midnight of an instant, for placing it on a day timeline. */
export function minutesIntoCairoDay(iso: string): number {
  const [hours = 0, minutes = 0] = formatTime(iso).split(":").map(Number);
  return hours * 60 + minutes;
}
