import { LATE_GRACE_MINUTES, type Shift, type TimeEntry } from "@time-tracker/shared";
import { cairoDate, minutesIntoCairoDay } from "./format.ts";

/*
 * "Today on the floor": one row per person with a shift or a time entry today, placed on a Cairo
 * day axis in minutes since midnight. Pure, so it can be tested without a browser.
 */

const DAY_MINUTES = 24 * 60;

export interface Span {
  start: number;
  end: number;
}

export type FloorState =
  /** Clocked in now. `since` is the clock-in. */
  | { kind: "working"; since: string }
  /** On a break now. `since` is the start of the break. */
  | { kind: "on-break"; since: string }
  /** Clocked out for the day. */
  | { kind: "done"; workedMinutes: number }
  /** The shift has not started yet. */
  | { kind: "upcoming"; at: string }
  /** The shift started more than the grace period ago and nobody clocked in. */
  | { kind: "not-in"; at: string }
  /** The shift is over and there was no clock-in at all. */
  | { kind: "missed" }
  /** Only cancelled shifts today. */
  | { kind: "cancelled" };

export interface FloorRow {
  userId: string;
  name: string;
  state: FloorState;
  /** Planned shifts, on the day axis. */
  planned: Array<Span & { cancelled: boolean; location: string }>;
  /** Worked time, one span per entry; an open entry runs to now. */
  worked: Array<Span & { open: boolean; late: boolean }>;
  breaks: Span[];
  /** Late arrival marker: the clock-in of a late entry. */
  lateAt: number | null;
  /** How late that clock-in was, in minutes. */
  lateMinutes: number | null;
}

/** Position of an instant on the axis of `today`, clamped to the day. */
export function dayPosition(iso: string, today: string): number {
  const date = cairoDate(iso);
  if (date < today) return 0;
  if (date > today) return DAY_MINUTES;
  return minutesIntoCairoDay(iso);
}

/** Sort order: on the floor first, then who is expected, then the rest. */
const ORDER: Record<FloorState["kind"], number> = {
  working: 0,
  "on-break": 1,
  "not-in": 2,
  upcoming: 3,
  done: 4,
  missed: 5,
  cancelled: 6,
};

export function buildFloorRows(input: {
  today: string;
  now: Date;
  shifts: Shift[];
  /** Today's entries plus anything still open (a night shift can start yesterday). */
  entries: TimeEntry[];
}): FloorRow[] {
  const { today, now } = input;
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const people = new Map<string, { name: string; shifts: Shift[]; entries: TimeEntry[] }>();

  const person = (userId: string, name: string | undefined) => {
    let found = people.get(userId);
    if (found === undefined) {
      found = { name: name ?? "Unknown", shifts: [], entries: [] };
      people.set(userId, found);
    } else if (found.name === "Unknown" && name !== undefined) {
      found.name = name;
    }
    return found;
  };

  for (const shift of input.shifts) {
    if (cairoDate(shift.plannedStart) !== today && cairoDate(shift.plannedEnd) !== today) continue;
    person(shift.userId, shift.employee?.name).shifts.push(shift);
  }
  const seen = new Set<string>();
  for (const entry of input.entries) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const end = entry.clockOut ?? nowIso;
    if (cairoDate(entry.clockIn) > today || cairoDate(end) < today) continue;
    person(entry.userId, entry.employee?.name).entries.push(entry);
  }

  const rows: FloorRow[] = [];
  for (const [userId, { name, shifts, entries }] of people) {
    entries.sort((a, b) => a.clockIn.localeCompare(b.clockIn));
    shifts.sort((a, b) => a.plannedStart.localeCompare(b.plannedStart));

    const planned = shifts.map((shift) => ({
      start: dayPosition(shift.plannedStart, today),
      end: dayPosition(shift.plannedEnd, today),
      cancelled: shift.cancelledAt !== null,
      location: shift.location,
    }));
    const worked = entries.map((entry) => ({
      start: dayPosition(entry.clockIn, today),
      end: dayPosition(entry.clockOut ?? nowIso, today),
      open: entry.clockOut === null,
      late: entry.metrics.isLate,
    }));
    const breaks = entries.flatMap((entry) =>
      entry.breaks.map((item) => ({
        start: dayPosition(item.startAt, today),
        end: dayPosition(item.endAt ?? nowIso, today),
      })),
    );
    const lateEntry = entries.find((entry) => entry.metrics.isLate);

    rows.push({
      userId,
      name,
      state: floorState(shifts, entries, nowMs),
      planned,
      worked,
      breaks,
      lateAt: lateEntry ? dayPosition(lateEntry.clockIn, today) : null,
      lateMinutes: lateEntry ? lateEntry.metrics.lateMinutes : null,
    });
  }

  return rows.sort((a, b) => ORDER[a.state.kind] - ORDER[b.state.kind] || a.name.localeCompare(b.name));
}

function floorState(shifts: Shift[], entries: TimeEntry[], nowMs: number): FloorState {
  const open = entries.find((entry) => entry.clockOut === null);
  if (open) {
    const running = open.breaks.find((item) => item.endAt === null);
    return running ? { kind: "on-break", since: running.startAt } : { kind: "working", since: open.clockIn };
  }
  if (entries.length > 0) {
    return { kind: "done", workedMinutes: entries.reduce((sum, entry) => sum + entry.metrics.workedMinutes, 0) };
  }

  const active = shifts.filter((shift) => shift.cancelledAt === null);
  if (active.length === 0) return { kind: "cancelled" };
  const next = active.find((shift) => Date.parse(shift.plannedEnd) > nowMs);
  if (next === undefined) return { kind: "missed" };
  const lateFrom = Date.parse(next.plannedStart) + LATE_GRACE_MINUTES * 60_000;
  return nowMs > lateFrom ? { kind: "not-in", at: next.plannedStart } : { kind: "upcoming", at: next.plannedStart };
}

/**
 * The stretch of the day to draw: whole hours around every shift, entry and now, at least eight
 * hours wide so a quiet morning still reads as a day.
 */
export function floorWindow(rows: FloorRow[], nowMinutes: number): Span {
  const points = [nowMinutes];
  for (const row of rows) {
    for (const span of [...row.planned, ...row.worked]) points.push(span.start, span.end);
  }
  let start = Math.max(0, Math.floor((Math.min(...points) - 30) / 60) * 60);
  let end = Math.min(DAY_MINUTES, Math.ceil((Math.max(...points) + 30) / 60) * 60);
  const MIN_WIDTH = 8 * 60;
  if (end - start < MIN_WIDTH) {
    const missing = MIN_WIDTH - (end - start);
    start = Math.max(0, start - Math.floor(missing / 2 / 60) * 60);
    end = Math.min(DAY_MINUTES, start + MIN_WIDTH);
    start = Math.max(0, end - MIN_WIDTH);
  }
  return { start, end };
}
