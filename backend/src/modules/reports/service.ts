import {
  APP_TIME_ZONE,
  LATE_GRACE_MINUTES,
  WEEK_STARTS_ON,
  type ReportQuery,
  type ReportRow,
  type ReportSummary,
} from "@time-tracker/shared";
import { buildReport, reportDataRange, type ReportEntry, type ReportShift } from "../../domain/report.ts";
import { localDayRange } from "../../domain/time.ts";
import { toCsv, type CsvValue } from "../../lib/csv.ts";
import { fromDbError } from "../../lib/db-errors.ts";
import { AppError } from "../../lib/errors.ts";
import { EXPORTS_BUCKET } from "../../lib/storage.ts";
import { fetchAll, type Db } from "../../lib/supabase.ts";

/** Loads what the report needs (as the manager, so RLS applies) and builds it. */
export async function buildSummary(db: Db, query: ReportQuery, now: Date): Promise<ReportSummary> {
  const range = reportDataRange(query.from, query.to, query.groupBy, WEEK_STARTS_ON);
  const { start, end } = localDayRange(range.from, range.to, APP_TIME_ZONE);
  const failure = (message: string) => (error: { code?: string; message: string }) => fromDbError(error, message);

  const [profiles, shifts, entries] = await Promise.all([
    fetchAll(
      (from, to) => db.from("profiles").select("id, name, weekly_target_hours").order("id").range(from, to),
      failure("Could not load employees"),
    ),
    fetchAll((from, to) => {
      let request = db
        .from("shifts")
        .select("id, user_id, planned_start, planned_end")
        .is("cancelled_at", null)
        .gte("planned_start", start.toISOString())
        .lt("planned_start", end.toISOString());
      if (query.userId !== undefined) request = request.eq("user_id", query.userId);
      return request.order("planned_start").order("id").range(from, to);
    }, failure("Could not load shifts")),
    fetchAll((from, to) => {
      let request = db
        .from("time_entries")
        .select("id, user_id, shift_id, clock_in, clock_out, breaks(start_at, end_at)")
        .gte("clock_in", start.toISOString())
        .lt("clock_in", end.toISOString());
      if (query.userId !== undefined) request = request.eq("user_id", query.userId);
      return request.order("clock_in").order("id").range(from, to);
    }, failure("Could not load time entries")),
  ]);

  return buildReport({
    from: query.from,
    to: query.to,
    groupBy: query.groupBy,
    timeZone: APP_TIME_ZONE,
    weekStartsOn: WEEK_STARTS_ON,
    graceMinutes: LATE_GRACE_MINUTES,
    now,
    userId: query.userId,
    employees: profiles.map((row) => ({ id: row.id, name: row.name, weeklyTargetHours: Number(row.weekly_target_hours) })),
    shifts: shifts.map(
      (row): ReportShift => ({
        id: row.id,
        userId: row.user_id,
        plannedStart: new Date(row.planned_start),
        plannedEnd: new Date(row.planned_end),
      }),
    ),
    entries: entries.map(
      (row): ReportEntry => ({
        id: row.id,
        userId: row.user_id,
        shiftId: row.shift_id,
        clockIn: new Date(row.clock_in),
        clockOut: row.clock_out === null ? null : new Date(row.clock_out),
        breaks: row.breaks.map((item) => ({
          startAt: new Date(item.start_at),
          endAt: item.end_at === null ? null : new Date(item.end_at),
        })),
      }),
    ),
  });
}

const hours = (minutes: number): number => Math.round((minutes / 60) * 100) / 100;

const CSV_HEADER = [
  "Period start",
  "Period end",
  "Employee",
  "Planned hours",
  "Worked hours",
  "Break hours",
  "Overtime hours (daily)",
  "Overtime hours (weekly)",
  "Late arrivals",
  "Missed shifts",
  "Entries",
  "Still clocked in",
] as const;

function csvRow(row: ReportRow): CsvValue[] {
  return [
    row.periodStart,
    row.periodEnd,
    row.name,
    hours(row.plannedMinutes),
    hours(row.workedMinutes),
    hours(row.breakMinutes),
    hours(row.overtimeMinutes),
    row.weeklyOvertimeMinutes === null ? null : hours(row.weeklyOvertimeMinutes),
    row.lateArrivals,
    row.missedShifts,
    row.entries,
    row.openEntries,
  ];
}

export function reportToCsv(summary: ReportSummary): string {
  const { totals } = summary;
  const totalRow: CsvValue[] = [
    summary.from,
    summary.to,
    "Total",
    hours(totals.plannedMinutes),
    hours(totals.workedMinutes),
    hours(totals.breakMinutes),
    hours(totals.overtimeMinutes),
    totals.weeklyOvertimeMinutes === null ? null : hours(totals.weeklyOvertimeMinutes),
    totals.lateArrivals,
    totals.missedShifts,
    totals.entries,
    totals.openEntries,
  ];
  return toCsv(CSV_HEADER, [...summary.rows.map(csvRow), totalRow]);
}

export function exportFileName(query: ReportQuery, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15); // 20261218T174830
  return `time-report_${query.from}_${query.to}_by-${query.groupBy}_${stamp}.csv`;
}

/** Saves the CSV in the private exports bucket, in the manager's own folder. Returns its path. */
export async function storeExport(service: Db, userId: string, fileName: string, csv: string): Promise<string> {
  const path = `${userId}/${fileName}`;
  const { error } = await service.storage
    .from(EXPORTS_BUCKET)
    .upload(path, Buffer.from(csv, "utf8"), { contentType: "text/csv", upsert: false });
  if (error !== null) throw new AppError(502, "Could not save the export", { cause: error });
  return path;
}
