import { z } from "zod";
import { dateSchema, isoDateTimeSchema, personRefSchema, uuidSchema } from "./common.ts";

export const MAX_SHIFT_HOURS = 16;

export const shiftSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  /** Null when the caller may not see the employee's profile. */
  employee: personRefSchema.nullable(),
  plannedStart: isoDateTimeSchema,
  plannedEnd: isoDateTimeSchema,
  plannedMinutes: z.number().int(),
  location: z.string(),
  cancelledAt: isoDateTimeSchema.nullable(),
});
export type Shift = z.infer<typeof shiftSchema>;

export const shiftListSchema = z.array(shiftSchema);

const dateRange = {
  from: dateSchema.optional(),
  to: dateSchema.optional(),
};

function rangeIsOrdered(query: { from?: string | undefined; to?: string | undefined }): boolean {
  return query.from === undefined || query.to === undefined || query.from <= query.to;
}

/** GET /shifts/my. Dates are Cairo days; defaults: today to 14 days ahead. */
export const myShiftsQuerySchema = z
  .object(dateRange)
  .refine(rangeIsOrdered, { message: "`from` must be on or before `to`", path: ["to"] });
export type MyShiftsQuery = z.infer<typeof myShiftsQuerySchema>;

/** GET /shifts. `week` is any day of the week to show; otherwise from/to (default: this week). */
export const shiftsQuerySchema = z
  .object({
    userId: uuidSchema.optional(),
    week: dateSchema.optional(),
    ...dateRange,
  })
  .refine(rangeIsOrdered, { message: "`from` must be on or before `to`", path: ["to"] })
  .refine((query) => query.week === undefined || (query.from === undefined && query.to === undefined), {
    message: "Use either `week` or `from`/`to`, not both",
    path: ["week"],
  });
export type ShiftsQuery = z.infer<typeof shiftsQuerySchema>;

const locationSchema = z.string().trim().min(1, "Location is required").max(120);

function shiftLengthIsValid(shift: { plannedStart?: string | undefined; plannedEnd?: string | undefined }): boolean {
  if (shift.plannedStart === undefined || shift.plannedEnd === undefined) return true;
  const minutes = (Date.parse(shift.plannedEnd) - Date.parse(shift.plannedStart)) / 60_000;
  return minutes > 0 && minutes <= MAX_SHIFT_HOURS * 60;
}

const shiftLengthMessage = {
  message: `The shift must end after it starts and last at most ${MAX_SHIFT_HOURS} hours`,
  path: ["plannedEnd"],
};

export const createShiftBodySchema = z
  .object({
    userId: uuidSchema,
    plannedStart: isoDateTimeSchema,
    plannedEnd: isoDateTimeSchema,
    location: locationSchema,
  })
  .refine(shiftLengthIsValid, shiftLengthMessage);
export type CreateShiftBody = z.infer<typeof createShiftBodySchema>;

/** PATCH /shifts/:id. `cancelled: true` cancels the shift; `false` restores it. */
export const updateShiftBodySchema = z
  .object({
    plannedStart: isoDateTimeSchema.optional(),
    plannedEnd: isoDateTimeSchema.optional(),
    location: locationSchema.optional(),
    cancelled: z.boolean().optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "Send at least one field to change",
  })
  .refine(shiftLengthIsValid, shiftLengthMessage);
export type UpdateShiftBody = z.infer<typeof updateShiftBodySchema>;
