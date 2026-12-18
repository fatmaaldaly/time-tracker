import { z } from "zod";
import { dateSchema, uuidSchema } from "./common.ts";

export const MAX_REPORT_DAYS = 366;

export const REPORT_GROUPS = ["day", "week", "month"] as const;
export const reportGroupSchema = z.enum(REPORT_GROUPS);
export type ReportGroup = z.infer<typeof reportGroupSchema>;

const reportRange = {
  from: dateSchema,
  to: dateSchema,
  groupBy: reportGroupSchema.default("week"),
};

function withRangeChecks<T extends z.ZodType<{ from: string; to: string }>>(schema: T) {
  return schema
    .refine((query) => query.from <= query.to, { message: "`from` must be on or before `to`", path: ["to"] })
    .refine((query) => (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000 < MAX_REPORT_DAYS, {
      message: `A report can cover at most ${MAX_REPORT_DAYS} days`,
      path: ["to"],
    });
}

/** GET /reports/summary and GET /reports/export. Dates are Cairo days, both inclusive. */
export const reportQuerySchema = withRangeChecks(z.object({ ...reportRange, userId: uuidSchema.optional() }));
export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** GET /reports/my: the signed-in employee's own hours, for the History screen. */
export const myReportQuerySchema = withRangeChecks(z.object(reportRange));
export type MyReportQuery = z.infer<typeof myReportQuerySchema>;

/** One employee in one period (day, week or month). All durations in whole minutes. */
export const reportRowSchema = z.object({
  /** First and last day of the period, clipped to the report range. */
  periodStart: dateSchema,
  periodEnd: dateSchema,
  userId: uuidSchema,
  name: z.string(),
  plannedMinutes: z.number().int(),
  workedMinutes: z.number().int(),
  breakMinutes: z.number().int(),
  /** Sum of daily overtime: worked time beyond the planned shifts of each day. */
  overtimeMinutes: z.number().int(),
  /**
   * Worked time beyond weekly_target_hours, counted on whole weeks. Null when grouping by day;
   * a month adds up the weeks that start in it.
   */
  weeklyOvertimeMinutes: z.number().int().nullable(),
  /** Shifts whose first clock-in came after the start plus the grace period. */
  lateArrivals: z.number().int(),
  /** Planned shifts with no time entry at all. */
  missedShifts: z.number().int(),
  entries: z.number().int(),
  /** Entries still open (clocked in now); their time is counted up to now. */
  openEntries: z.number().int(),
});
export type ReportRow = z.infer<typeof reportRowSchema>;

export const reportTotalsSchema = reportRowSchema.pick({
  plannedMinutes: true,
  workedMinutes: true,
  breakMinutes: true,
  overtimeMinutes: true,
  weeklyOvertimeMinutes: true,
  lateArrivals: true,
  missedShifts: true,
  entries: true,
  openEntries: true,
});
export type ReportTotals = z.infer<typeof reportTotalsSchema>;

export const reportSummarySchema = z.object({
  from: dateSchema,
  to: dateSchema,
  groupBy: reportGroupSchema,
  timeZone: z.string(),
  rows: z.array(reportRowSchema),
  totals: reportTotalsSchema,
});
export type ReportSummary = z.infer<typeof reportSummarySchema>;
