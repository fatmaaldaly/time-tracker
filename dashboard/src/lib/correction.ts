import { correctTimeEntryBodySchema } from "@time-tracker/shared";
import { z } from "zod";
import { fromCairoParts } from "./format.ts";

/** What the manager types: Cairo dates and times, turned into instants on submit. */
export const correctionFormSchema = z
  .object({
    clockInDate: z.iso.date("Pick a date"),
    clockInTime: z.iso.time({ precision: -1, error: "Enter a time" }),
    clockOutDate: z.iso.date("Pick a date"),
    clockOutTime: z.iso.time({ precision: -1, error: "Enter a time" }),
    note: z.string().trim().min(1, "Say why the times changed").max(500, "Keep the note under 500 characters"),
  })
  .transform((form, context) => {
    const body = {
      clockIn: fromCairoParts(form.clockInDate, form.clockInTime),
      clockOut: fromCairoParts(form.clockOutDate, form.clockOutTime),
      note: form.note,
    };
    const parsed = correctTimeEntryBodySchema.safeParse(body);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const path = issue.path[0] === "clockOut" ? ["clockOutTime"] : issue.path[0] === "note" ? ["note"] : ["clockInTime"];
        context.addIssue({ code: "custom", message: issue.message, path });
      }
      return z.NEVER;
    }
    if (Date.parse(parsed.data.clockOut) > Date.now()) {
      context.addIssue({ code: "custom", message: "Clock-out can't be in the future", path: ["clockOutTime"] });
      return z.NEVER;
    }
    return parsed.data;
  });

/**
 * The form works in whole minutes. When a time is left at its original minute, send the original
 * instant: truncating 18:06:41 to 18:06:00 could put a break that ended at clock-out outside the entry.
 */
export function keepSeconds(edited: string, original: string | null): string {
  if (original === null) return edited;
  const originalMinute = Math.floor(Date.parse(original) / 60_000) * 60_000;
  return Date.parse(edited) === originalMinute ? original : edited;
}

export type CorrectionForm = z.input<typeof correctionFormSchema>;
export type CorrectionBody = z.output<typeof correctionFormSchema>;
