import { dateInZone } from "@time-tracker/shared";

/** How long before its start a shift can be clocked into (covers night shifts across midnight). */
export const EARLY_CLOCK_IN_HOURS = 3;

export interface CandidateShift {
  plannedStart: Date;
  plannedEnd: Date;
  cancelledAt: Date | null;
}

/**
 * The shift a clock-in at `at` belongs to. Mirrors private.shift_for_clock_in() in the clock
 * functions migration, which makes the actual link: a shift on the same calendar day, or one whose
 * window (from EARLY_CLOCK_IN_HOURS before its start until its end) contains `at`. The closest
 * planned start wins; cancelled shifts never match.
 */
export function shiftForClockIn<T extends CandidateShift>(shifts: readonly T[], at: Date, timeZone: string): T | null {
  const today = dateInZone(at, timeZone);
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const shift of shifts) {
    if (shift.cancelledAt !== null) continue;
    const sameDay = dateInZone(shift.plannedStart, timeZone) === today;
    const windowStart = shift.plannedStart.getTime() - EARLY_CLOCK_IN_HOURS * 3_600_000;
    const inWindow = at.getTime() >= windowStart && at.getTime() <= shift.plannedEnd.getTime();
    if (!sameDay && !inWindow) continue;

    const distance = Math.abs(shift.plannedStart.getTime() - at.getTime());
    if (distance < bestDistance) {
      best = shift;
      bestDistance = distance;
    }
  }
  return best;
}
