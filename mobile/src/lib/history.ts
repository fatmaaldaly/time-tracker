import { APP_TIME_ZONE, WEEK_STARTS_ON, addDays, dateInZone, startOfWeek, type ReportRow, type TimeEntry } from "@time-tracker/shared";

/** One page of history covers this many whole weeks, so a week never splits across pages. */
const WEEKS_PER_PAGE = 4;
/** Stop offering older pages after a year. */
export const MAX_HISTORY_PAGES = 13;

export interface HistoryPeriod {
  row: ReportRow;
  /** Newest first. */
  entries: TimeEntry[];
}

export interface HistoryPage {
  from: string;
  to: string;
  /** Newest first. */
  periods: HistoryPeriod[];
}

/** The date range of history page `index` (0 = the latest weeks, up to today). */
export function historyPageRange(today: string, index: number): { from: string; to: string } {
  const thisWeek = startOfWeek(today, WEEK_STARTS_ON);
  const lastWeekStart = addDays(thisWeek, -7 * WEEKS_PER_PAGE * index);
  const from = addDays(lastWeekStart, -7 * (WEEKS_PER_PAGE - 1));
  const to = index === 0 ? today : addDays(lastWeekStart, 6);
  return { from, to };
}

/** Puts each entry under the report period (day or week) of its Cairo clock-in day. */
export function groupHistory(rows: ReportRow[], entries: TimeEntry[]): HistoryPeriod[] {
  const sortedRows = [...rows].sort((a, b) => b.periodStart.localeCompare(a.periodStart));
  const periods = sortedRows.map((row) => ({ row, entries: [] as TimeEntry[] }));
  const newestFirst = [...entries].sort((a, b) => Date.parse(b.clockIn) - Date.parse(a.clockIn));
  for (const entry of newestFirst) {
    const day = dateInZone(new Date(entry.clockIn), APP_TIME_ZONE);
    const period = periods.find(({ row }) => row.periodStart <= day && day <= row.periodEnd);
    period?.entries.push(entry);
  }
  return periods;
}
