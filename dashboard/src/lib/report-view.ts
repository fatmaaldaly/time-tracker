import {
  MAX_REPORT_DAYS,
  WEEK_STARTS_ON,
  addDays,
  endOfMonth,
  startOfMonth,
  startOfWeek,
  type ReportGroup,
  type ReportRow,
} from "@time-tracker/shared";
import { dateParts, formatDayRange, formatLongDay, formatShortDay } from "./format.ts";

/*
 * Helpers for the reports page: quick ranges, period labels and the per-period chart series.
 */

export interface DateRange {
  from: string;
  to: string;
}

export const RANGE_PRESETS = ["this-week", "last-week", "this-month", "last-month"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const PRESET_LABELS: Record<RangePreset, string> = {
  "this-week": "This week",
  "last-week": "Last week",
  "this-month": "This month",
  "last-month": "Last month",
};

export function presetRange(preset: RangePreset, today: string): DateRange {
  switch (preset) {
    case "this-week": {
      const from = startOfWeek(today, WEEK_STARTS_ON);
      return { from, to: addDays(from, 6) };
    }
    case "last-week": {
      const from = addDays(startOfWeek(today, WEEK_STARTS_ON), -7);
      return { from, to: addDays(from, 6) };
    }
    case "this-month":
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case "last-month": {
      const lastMonth = addDays(startOfMonth(today), -1);
      return { from: startOfMonth(lastMonth), to: endOfMonth(lastMonth) };
    }
  }
}

/** Which preset a range matches, if any. */
export function matchingPreset(range: DateRange, today: string): RangePreset | null {
  return RANGE_PRESETS.find((preset) => {
    const candidate = presetRange(preset, today);
    return candidate.from === range.from && candidate.to === range.to;
  }) ?? null;
}

/** Why a range can't be reported on, or null when it is fine. */
export function rangeProblem(range: DateRange): string | null {
  if (range.from > range.to) return "The end date is before the start date.";
  const days = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000;
  if (days >= MAX_REPORT_DAYS) return `A report can cover at most ${MAX_REPORT_DAYS} days.`;
  return null;
}

const monthFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });

/** "Thu 18 Dec", "14 – 20 Dec" or "December 2026". */
export function periodLabel(groupBy: ReportGroup, periodStart: string, periodEnd: string): string {
  if (groupBy === "day") return formatShortDay(periodStart);
  if (groupBy === "week") return formatDayRange(periodStart, periodEnd);
  return monthFormat.format(new Date(`${periodStart}T12:00:00Z`));
}

/** Short axis label for a period: "Thu 18", "14 – 20 Dec" or "Dec". */
function axisLabel(groupBy: ReportGroup, periodStart: string, periodEnd: string): string {
  const parts = dateParts(periodStart);
  if (groupBy === "day") return `${parts.weekday} ${parts.day}`;
  if (groupBy === "week") return formatDayRange(periodStart, periodEnd);
  return parts.month;
}

export interface PeriodTotal {
  label: string;
  title: string;
  periodStart: string;
  plannedMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
}

/** The report rows (one per employee and period) added up per period, in date order. */
export function totalsByPeriod(rows: ReportRow[], groupBy: ReportGroup): PeriodTotal[] {
  const periods = new Map<string, PeriodTotal>();
  for (const row of rows) {
    let period = periods.get(row.periodStart);
    if (period === undefined) {
      period = {
        label: axisLabel(groupBy, row.periodStart, row.periodEnd),
        title: groupBy === "day" ? formatLongDay(row.periodStart) : periodLabel(groupBy, row.periodStart, row.periodEnd),
        periodStart: row.periodStart,
        plannedMinutes: 0,
        workedMinutes: 0,
        overtimeMinutes: 0,
      };
      periods.set(row.periodStart, period);
    }
    period.plannedMinutes += row.plannedMinutes;
    period.workedMinutes += row.workedMinutes;
    period.overtimeMinutes += row.overtimeMinutes;
  }
  return [...periods.values()].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
}
