import { z } from "zod";
import {
  dateSchema,
  isoDateTimeSchema,
  paginatedSchema,
  paginationQuerySchema,
  personRefSchema,
  queryBooleanSchema,
  uuidSchema,
} from "./common.ts";
import { entryStatusSchema } from "./domain.ts";
import { shiftSchema } from "./shifts.ts";

export const breakRuleSchema = z.object({
  id: uuidSchema,
  minWorkMinutes: z.number().int(),
  requiredBreakMinutes: z.number().int(),
});
export type BreakRule = z.infer<typeof breakRuleSchema>;

export const breakSchema = z.object({
  id: uuidSchema,
  startAt: isoDateTimeSchema,
  /** Null while the break is running. */
  endAt: isoDateTimeSchema.nullable(),
  /** Length so far, in whole minutes. */
  minutes: z.number().int(),
});
export type Break = z.infer<typeof breakSchema>;

/**
 * Derived from the times by the API, never stored. For an open entry they are counted up to
 * the server's current time.
 */
export const entryMetricsSchema = z.object({
  /** (clock-out − clock-in) − breaks. */
  workedMinutes: z.number().int(),
  breakMinutes: z.number().int(),
  /** Length of the linked planned shift, or null when there is none. */
  plannedMinutes: z.number().int().nullable(),
  /** Worked time beyond the planned shift (0 without a shift: that counts toward weekly overtime only). */
  overtimeMinutes: z.number().int(),
  /** Minutes after the planned start; 0 when on time or without a shift. */
  lateMinutes: z.number().int(),
  /** Late beyond the grace period. */
  isLate: z.boolean(),
  /** The break rule that applies to the worked time so far, if any. */
  breakRule: breakRuleSchema.nullable(),
  /** The applicable break rule is not met. */
  breakWarning: z.boolean(),
  breakShortfallMinutes: z.number().int(),
});
export type EntryMetrics = z.infer<typeof entryMetricsSchema>;

export const entryShiftSchema = shiftSchema.pick({
  id: true,
  plannedStart: true,
  plannedEnd: true,
  plannedMinutes: true,
  location: true,
});

export const timeEntrySchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  /** Null when the caller may not see the employee's profile. */
  employee: personRefSchema.nullable(),
  shift: entryShiftSchema.nullable(),
  clockIn: isoDateTimeSchema,
  /** Null while clocked in. */
  clockOut: isoDateTimeSchema.nullable(),
  status: entryStatusSchema,
  breaks: z.array(breakSchema),
  correction: z
    .object({
      /** Null for employees, who can't see other people's profiles. */
      by: personRefSchema.nullable(),
      at: isoDateTimeSchema,
      note: z.string(),
    })
    .nullable(),
  approval: z
    .object({
      by: personRefSchema.nullable(),
      at: isoDateTimeSchema,
    })
    .nullable(),
  metrics: entryMetricsSchema,
});
export type TimeEntry = z.infer<typeof timeEntrySchema>;

export const timeEntryPageSchema = paginatedSchema(timeEntrySchema);
export type TimeEntryPage = z.infer<typeof timeEntryPageSchema>;

/** Clock-in, clock-out, start and end break, correct and approve all answer with this. */
export const timeEntryResponseSchema = z.object({
  entry: timeEntrySchema,
  serverNow: isoDateTimeSchema,
});
export type TimeEntryResponse = z.infer<typeof timeEntryResponseSchema>;

/** GET /time-entries/current: everything the clock screen needs in one call. */
export const currentClockResponseSchema = z.object({
  /** The open entry, or null when not clocked in. */
  entry: timeEntrySchema.nullable(),
  /** Today's planned shift (the one a clock-in now would link to), or null. */
  shift: shiftSchema.nullable(),
  breakRules: z.array(breakRuleSchema),
  serverNow: isoDateTimeSchema,
});
export type CurrentClockResponse = z.infer<typeof currentClockResponseSchema>;

const dateRange = {
  /** Cairo days, by clock-in. */
  from: dateSchema.optional(),
  to: dateSchema.optional(),
};

function rangeIsOrdered(query: { from?: string | undefined; to?: string | undefined }): boolean {
  return query.from === undefined || query.to === undefined || query.from <= query.to;
}

/** GET /time-entries/my */
export const myTimeEntriesQuerySchema = paginationQuerySchema
  .extend(dateRange)
  .refine(rangeIsOrdered, { message: "`from` must be on or before `to`", path: ["to"] });
export type MyTimeEntriesQuery = z.infer<typeof myTimeEntriesQuerySchema>;

/** GET /time-entries (managers and admins) */
export const timeEntriesQuerySchema = paginationQuerySchema
  .extend({
    ...dateRange,
    userId: uuidSchema.optional(),
    status: entryStatusSchema.optional(),
    /** true: only people clocked in now; false: only finished entries. */
    open: queryBooleanSchema.optional(),
  })
  .refine(rangeIsOrdered, { message: "`from` must be on or before `to`", path: ["to"] });
export type TimeEntriesQuery = z.infer<typeof timeEntriesQuerySchema>;

/** PATCH /time-entries/:id: a correction always needs a note. */
export const correctTimeEntryBodySchema = z
  .object({
    clockIn: isoDateTimeSchema,
    clockOut: isoDateTimeSchema,
    note: z.string().trim().min(1, "A correction needs a note").max(500),
  })
  .refine((body) => Date.parse(body.clockOut) > Date.parse(body.clockIn), {
    message: "Clock-out must be after clock-in",
    path: ["clockOut"],
  });
export type CorrectTimeEntryBody = z.infer<typeof correctTimeEntryBodySchema>;
