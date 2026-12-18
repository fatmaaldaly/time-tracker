/**
 * Builds the hours report: one row per employee per day, week or month, in the app time zone.
 * Pure: the caller loads the data (see reportDataRange) and passes it in.
 *
 *   worked time      = (clock-out − clock-in) − breaks, counted on the Cairo day of the clock-in;
 *                      open entries count up to `now`.
 *   daily overtime   = per day, worked time beyond that day's planned shifts (0 on a day without a shift).
 *   weekly overtime  = per whole week, worked time beyond weekly_target_hours. Grouped by week: that week;
 *                      by month: the weeks that start in it; by day: not shown (null).
 *   late arrival     = a shift whose first clock-in is after its start plus the grace period.
 *   missed shift     = a shift that has ended with no clock-in at all.
 */
import {
  addDays,
  dateInZone,
  eachDay,
  endOfMonth,
  startOfMonth,
  startOfWeek,
  type ReportGroup,
  type ReportRow,
  type ReportSummary,
  type ReportTotals,
} from "@time-tracker/shared";
import { breakMinutes, dailyOvertime, plannedMinutes, workedMinutes, type EntryTimes } from "./metrics.ts";

export interface ReportEmployee {
  id: string;
  name: string;
  weeklyTargetHours: number;
}

/** A planned, not cancelled, shift. */
export interface ReportShift {
  id: string;
  userId: string;
  plannedStart: Date;
  plannedEnd: Date;
}

export interface ReportEntry extends EntryTimes {
  id: string;
  userId: string;
  shiftId: string | null;
}

export interface ReportInput {
  from: string;
  to: string;
  groupBy: ReportGroup;
  timeZone: string;
  weekStartsOn: number;
  graceMinutes: number;
  now: Date;
  /** Only this employee, when set. */
  userId?: string | undefined;
  employees: readonly ReportEmployee[];
  /** Must cover reportDataRange(), by planned start. */
  shifts: readonly ReportShift[];
  /** Must cover reportDataRange(), by clock-in. */
  entries: readonly ReportEntry[];
}

/**
 * The days the input data must cover. Larger than the report range when grouping by week or
 * month, because weekly overtime is always counted on whole weeks.
 */
export function reportDataRange(
  from: string,
  to: string,
  groupBy: ReportGroup,
  weekStartsOn: number,
): { from: string; to: string } {
  if (groupBy === "day") return { from, to };
  return {
    from: groupBy === "week" ? startOfWeek(from, weekStartsOn) : from,
    to: addDays(startOfWeek(to, weekStartsOn), 6),
  };
}

interface DayStats {
  planned: number;
  worked: number;
  breaks: number;
  entries: number;
  open: number;
  late: number;
  missed: number;
}

const emptyDay = (): DayStats => ({ planned: 0, worked: 0, breaks: 0, entries: 0, open: 0, late: 0, missed: 0 });

function periodStartOf(day: string, groupBy: ReportGroup, weekStartsOn: number): string {
  if (groupBy === "day") return day;
  if (groupBy === "week") return startOfWeek(day, weekStartsOn);
  return startOfMonth(day);
}

function periodEndOf(periodStart: string, groupBy: ReportGroup): string {
  if (groupBy === "day") return periodStart;
  if (groupBy === "week") return addDays(periodStart, 6);
  return endOfMonth(periodStart);
}

export function buildReport(input: ReportInput): ReportSummary {
  const { timeZone, weekStartsOn, groupBy, now } = input;
  const key = (userId: string, day: string): string => `${userId}|${day}`;
  const includes = (userId: string): boolean => input.userId === undefined || input.userId === userId;

  // 1. Per employee per day ------------------------------------------------------------
  const days = new Map<string, DayStats>();
  const statsFor = (userId: string, day: string): DayStats => {
    let stats = days.get(key(userId, day));
    if (stats === undefined) {
      stats = emptyDay();
      days.set(key(userId, day), stats);
    }
    return stats;
  };

  const firstClockIn = new Map<string, Date>();
  for (const entry of input.entries) {
    if (!includes(entry.userId)) continue;
    const stats = statsFor(entry.userId, dateInZone(entry.clockIn, timeZone));
    stats.worked += workedMinutes(entry, now);
    stats.breaks += breakMinutes(entry, now);
    stats.entries += 1;
    if (entry.clockOut === null) stats.open += 1;

    if (entry.shiftId !== null) {
      const first = firstClockIn.get(entry.shiftId);
      if (first === undefined || entry.clockIn < first) firstClockIn.set(entry.shiftId, entry.clockIn);
    }
  }

  for (const shift of input.shifts) {
    if (!includes(shift.userId)) continue;
    const stats = statsFor(shift.userId, dateInZone(shift.plannedStart, timeZone));
    stats.planned += plannedMinutes(shift);

    const first = firstClockIn.get(shift.id);
    if (first === undefined) {
      if (shift.plannedEnd <= now) stats.missed += 1;
    } else if (first.getTime() - shift.plannedStart.getTime() > input.graceMinutes * 60_000) {
      stats.late += 1;
    }
  }

  // 2. Weekly overtime, on whole weeks --------------------------------------------------
  const targets = new Map(input.employees.map((employee) => [employee.id, employee.weeklyTargetHours * 60]));
  const weekWorked = new Map<string, number>();
  for (const [dayKey, stats] of days) {
    const [userId = "", day = ""] = dayKey.split("|");
    const weekKey = key(userId, startOfWeek(day, weekStartsOn));
    weekWorked.set(weekKey, (weekWorked.get(weekKey) ?? 0) + stats.worked);
  }
  const weeklyOvertime = (userId: string, weekStart: string): number =>
    Math.max(0, (weekWorked.get(key(userId, weekStart)) ?? 0) - (targets.get(userId) ?? Number.POSITIVE_INFINITY));

  // 3. Rows: report days only, grouped into periods -------------------------------------
  const names = new Map(input.employees.map((employee) => [employee.id, employee.name]));
  const rows = new Map<string, ReportRow & { raw: DayStats & { overtime: number } }>();

  for (const day of eachDay(input.from, input.to)) {
    const periodKey = periodStartOf(day, groupBy, weekStartsOn);
    for (const employee of input.employees) {
      const stats = days.get(key(employee.id, day));
      if (stats === undefined || (stats.planned === 0 && stats.entries === 0)) continue;

      const rowKey = key(employee.id, periodKey);
      let row = rows.get(rowKey);
      if (row === undefined) {
        row = {
          periodStart: periodKey < input.from ? input.from : periodKey,
          periodEnd: periodEndOf(periodKey, groupBy) > input.to ? input.to : periodEndOf(periodKey, groupBy),
          userId: employee.id,
          name: names.get(employee.id) ?? "Unknown",
          plannedMinutes: 0,
          workedMinutes: 0,
          breakMinutes: 0,
          overtimeMinutes: 0,
          weeklyOvertimeMinutes: null,
          lateArrivals: 0,
          missedShifts: 0,
          entries: 0,
          openEntries: 0,
          raw: { ...emptyDay(), overtime: 0 },
        };
        rows.set(rowKey, row);
      }
      row.raw.planned += stats.planned;
      row.raw.worked += stats.worked;
      row.raw.breaks += stats.breaks;
      row.raw.overtime += stats.planned > 0 ? dailyOvertime(stats.worked, stats.planned) : 0;
      row.lateArrivals += stats.late;
      row.missedShifts += stats.missed;
      row.entries += stats.entries;
      row.openEntries += stats.open;
    }
  }

  const result: ReportRow[] = [];
  for (const { raw, ...row } of rows.values()) {
    let weekly: number | null = null;
    if (groupBy === "week") {
      weekly = weeklyOvertime(row.userId, startOfWeek(row.periodStart, weekStartsOn));
    } else if (groupBy === "month") {
      weekly = 0;
      for (const day of eachDay(row.periodStart, row.periodEnd)) {
        if (startOfWeek(day, weekStartsOn) === day) weekly += weeklyOvertime(row.userId, day);
      }
    }
    result.push({
      ...row,
      plannedMinutes: Math.round(raw.planned),
      workedMinutes: Math.round(raw.worked),
      breakMinutes: Math.round(raw.breaks),
      overtimeMinutes: Math.round(raw.overtime),
      weeklyOvertimeMinutes: weekly === null ? null : Math.round(weekly),
    });
  }
  result.sort((a, b) => a.periodStart.localeCompare(b.periodStart) || a.name.localeCompare(b.name));

  return {
    from: input.from,
    to: input.to,
    groupBy,
    timeZone,
    rows: result,
    totals: totalsOf(result, groupBy),
  };
}

function totalsOf(rows: readonly ReportRow[], groupBy: ReportGroup): ReportTotals {
  const sum = (pick: (row: ReportRow) => number): number => rows.reduce((total, row) => total + pick(row), 0);
  return {
    plannedMinutes: sum((row) => row.plannedMinutes),
    workedMinutes: sum((row) => row.workedMinutes),
    breakMinutes: sum((row) => row.breakMinutes),
    overtimeMinutes: sum((row) => row.overtimeMinutes),
    weeklyOvertimeMinutes: groupBy === "day" ? null : sum((row) => row.weeklyOvertimeMinutes ?? 0),
    lateArrivals: sum((row) => row.lateArrivals),
    missedShifts: sum((row) => row.missedShifts),
    entries: sum((row) => row.entries),
    openEntries: sum((row) => row.openEntries),
  };
}
