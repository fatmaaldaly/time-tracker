import { MAX_SHIFT_HOURS, addDays, type Shift } from "@time-tracker/shared";
import { z } from "zod";
import { cairoDate, formatTime, fromCairoParts } from "./format.ts";

/*
 * The shift form works in Cairo dates and "HH:MM" times. An end time at or before the start
 * means the shift ends the next day (a night shift).
 */

export const shiftFormSchema = z
  .object({
    userId: z.uuid("Pick an employee"),
    date: z.iso.date("Pick a date"),
    start: z.iso.time({ precision: -1, error: "Enter a start time" }),
    end: z.iso.time({ precision: -1, error: "Enter an end time" }),
    location: z.string().trim().min(1, "Enter a location").max(120, "Keep the location under 120 characters"),
  })
  .transform((form, context) => {
    const times = shiftTimes(form.date, form.start, form.end);
    const minutes = (Date.parse(times.plannedEnd) - Date.parse(times.plannedStart)) / 60_000;
    if (minutes > MAX_SHIFT_HOURS * 60) {
      context.addIssue({ code: "custom", message: `A shift can last at most ${MAX_SHIFT_HOURS} hours`, path: ["end"] });
      return z.NEVER;
    }
    return { userId: form.userId, location: form.location, ...times };
  });

export type ShiftForm = z.input<typeof shiftFormSchema>;
export type ShiftFormResult = z.output<typeof shiftFormSchema>;

/** The instants of a shift from its Cairo date, start and end times. */
export function shiftTimes(date: string, start: string, end: string): { plannedStart: string; plannedEnd: string } {
  const endDate = end <= start ? addDays(date, 1) : date;
  return { plannedStart: fromCairoParts(date, start), plannedEnd: fromCairoParts(endDate, end) };
}

/** True when the end time falls on the next day. */
export function endsNextDay(start: string, end: string): boolean {
  return start !== "" && end !== "" && end <= start;
}

/** Form values for an existing shift. */
export function shiftToForm(shift: Shift): ShiftForm {
  return {
    userId: shift.userId,
    date: cairoDate(shift.plannedStart),
    start: formatTime(shift.plannedStart),
    end: formatTime(shift.plannedEnd),
    location: shift.location,
  };
}

/** The location used most often, so a new shift starts with the usual one. */
export function usualLocation(shifts: Shift[]): string {
  const counts = new Map<string, number>();
  for (const shift of shifts) counts.set(shift.location, (counts.get(shift.location) ?? 0) + 1);
  let best = "";
  let bestCount = 0;
  for (const [location, count] of counts) {
    if (count > bestCount) {
      best = location;
      bestCount = count;
    }
  }
  return best;
}
