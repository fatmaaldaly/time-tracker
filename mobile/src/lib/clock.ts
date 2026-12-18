import type { Break, BreakRule, Shift, TimeEntry } from "@time-tracker/shared";

/*
 * Live timers for the clock screen. The server records every time and works out the stored
 * metrics (worked time, overtime, the break warning); this only counts the seconds on screen
 * between refreshes, measured on the server's clock rather than the phone's.
 */

export type ClockStatus = "off" | "working" | "on-break";

/** The open entry's running break, if any. */
export function runningBreak(entry: TimeEntry | null): Break | null {
  return entry?.breaks.find((item) => item.endAt === null) ?? null;
}

export function clockStatus(entry: TimeEntry | null): ClockStatus {
  if (entry === null || entry.clockOut !== null) return "off";
  return runningBreak(entry) === null ? "working" : "on-break";
}

/**
 * How far the phone's clock is behind the server's, in ms. `receivedAt` is the phone's time when
 * the response arrived. Add it to Date.now() to get the server's "now".
 */
export function serverOffsetMs(serverNow: string, receivedAt: number): number {
  return Date.parse(serverNow) - receivedAt;
}

export interface LiveTimes {
  /** Time on the clock minus breaks, in seconds. */
  workedSeconds: number;
  /** All breaks so far, in seconds. */
  breakSeconds: number;
  /** The running break so far, or 0. */
  currentBreakSeconds: number;
}

/** Worked and break time of an entry at `nowMs` (server time). Open entries and breaks count up to now. */
export function liveTimes(entry: TimeEntry, nowMs: number): LiveTimes {
  const end = entry.clockOut === null ? nowMs : Date.parse(entry.clockOut);
  let breakMs = 0;
  let currentBreakMs = 0;
  for (const item of entry.breaks) {
    const breakEnd = item.endAt === null ? end : Date.parse(item.endAt);
    const length = Math.max(0, breakEnd - Date.parse(item.startAt));
    breakMs += length;
    if (item.endAt === null) currentBreakMs = length;
  }
  const totalMs = Math.max(0, end - Date.parse(entry.clockIn));
  return {
    workedSeconds: Math.floor(Math.max(0, totalMs - breakMs) / 1000),
    breakSeconds: Math.floor(breakMs / 1000),
    currentBreakSeconds: Math.floor(currentBreakMs / 1000),
  };
}

export interface DaySummary {
  /** First clock-in of the day, or null before the first one. */
  firstIn: string | null;
  /** Last clock-out, or null while clocked in (or before the first clock-in). */
  lastOut: string | null;
  workedSeconds: number;
  breakSeconds: number;
  /** The entry linked to a planned shift that arrived late, if any. */
  late: TimeEntry | null;
  entries: TimeEntry[];
}

/**
 * Today at a glance: the finished entries from the list plus the open one, whose fresher copy comes
 * from the clock query (the list may not have caught up with a clock-in yet).
 */
export function summarizeDay(todayEntries: TimeEntry[], open: TimeEntry | null, nowMs: number): DaySummary {
  const entries = [...todayEntries.filter((entry) => entry.id !== open?.id && entry.clockOut !== null)];
  if (open !== null) entries.push(open);
  entries.sort((a, b) => Date.parse(a.clockIn) - Date.parse(b.clockIn));

  let workedSeconds = 0;
  let breakSeconds = 0;
  for (const entry of entries) {
    const times = liveTimes(entry, nowMs);
    workedSeconds += times.workedSeconds;
    breakSeconds += times.breakSeconds;
  }
  const last = entries[entries.length - 1];
  return {
    firstIn: entries[0]?.clockIn ?? null,
    lastOut: last === undefined || open !== null ? null : last.clockOut,
    workedSeconds,
    breakSeconds,
    late: entries.find((entry) => entry.metrics.isLate) ?? null,
    entries,
  };
}

/** How much of the planned shift has passed at `nowMs`, from 0 to 1. */
export function shiftProgress(shift: Pick<Shift, "plannedStart" | "plannedEnd">, nowMs: number): number {
  const start = Date.parse(shift.plannedStart);
  const end = Date.parse(shift.plannedEnd);
  if (end <= start) return 0;
  return Math.min(1, Math.max(0, (nowMs - start) / (end - start)));
}

/**
 * The break rule to show: the one that applies to the worked time so far, or else the first one
 * the employee will reach. Rules are matched the way the server does (highest threshold reached).
 */
export function ruleToShow(rules: BreakRule[], workedMinutes: number): BreakRule | null {
  const sorted = [...rules].sort((a, b) => a.minWorkMinutes - b.minWorkMinutes);
  const reached = sorted.filter((rule) => workedMinutes >= rule.minWorkMinutes);
  return reached[reached.length - 1] ?? sorted[0] ?? null;
}
