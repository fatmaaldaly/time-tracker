import type { BreakRule, Shift, TimeEntry } from "@time-tracker/shared";
import { liveTimes, runningBreak } from "./clock";
import { formatMinutes, formatTimeRange } from "./format";

/** How long before a shift starts, or before a break becomes due, the phone reminds you. */
export const REMINDER_LEAD_MINUTES = 15;

/** Identifiers of the phone's scheduled reminders: one per shift, and at most one break reminder. */
export const SHIFT_REMINDER_PREFIX = "shift-";
export const BREAK_REMINDER_ID = "break-due";

export interface Reminder {
  id: string;
  /** Phone time (ms) to show it at. */
  fireAt: number;
  title: string;
  body: string;
}

/** A reminder before each upcoming shift that isn't cancelled and hasn't passed its reminder time. */
export function shiftReminders(shifts: Shift[], nowMs: number, leadMinutes = REMINDER_LEAD_MINUTES): Reminder[] {
  return shifts
    .filter((shift) => shift.cancelledAt === null)
    .map((shift) => ({ shift, fireAt: Date.parse(shift.plannedStart) - leadMinutes * 60_000 }))
    .filter(({ fireAt }) => fireAt > nowMs)
    .map(({ shift, fireAt }) => ({
      id: `${SHIFT_REMINDER_PREFIX}${shift.id}`,
      fireAt,
      title: `Your shift starts in ${leadMinutes} min`,
      body: `${formatTimeRange(shift.plannedStart, shift.plannedEnd)} at ${shift.location}. Clock in when you arrive.`,
    }));
}

/**
 * When to remind someone on the clock to take a break: shortly before their worked time reaches a
 * break rule they haven't met yet (so the break warning at clock-out can still be avoided).
 * Null when off the clock, already on a break, or every rule is met.
 *
 * Worked time only grows while working, so the time is worked out for someone who keeps working; a
 * new break or a clock-out changes the entry, and the reminder is worked out again.
 */
export function breakReminder(
  entry: TimeEntry | null,
  rules: BreakRule[],
  nowMs: number,
  leadMinutes = REMINDER_LEAD_MINUTES,
): Reminder | null {
  if (entry === null || entry.clockOut !== null || runningBreak(entry) !== null) return null;
  const { workedSeconds, breakSeconds } = liveTimes(entry, nowMs);

  const next = [...rules]
    .sort((a, b) => a.minWorkMinutes - b.minWorkMinutes)
    .find((rule) => breakSeconds < rule.requiredBreakMinutes * 60 && workedSeconds < rule.minWorkMinutes * 60);
  if (next === undefined) return null;

  const secondsUntilDue = next.minWorkMinutes * 60 - workedSeconds;
  const missing = Math.ceil((next.requiredBreakMinutes * 60 - breakSeconds) / 60);
  return {
    id: BREAK_REMINDER_ID,
    // Already inside the lead time: remind right away rather than not at all.
    fireAt: nowMs + Math.max(5, secondsUntilDue - leadMinutes * 60) * 1000,
    title: "Time for your break",
    body: `After ${formatMinutes(next.minWorkMinutes)} of work you need a ${next.requiredBreakMinutes}-minute break. ${formatMinutes(missing)} still to take.`,
  };
}
