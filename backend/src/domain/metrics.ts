/**
 * Business rules for one time entry: worked time, breaks, the break rule, lateness and daily
 * overtime. Pure functions, so they are easy to test and the same everywhere.
 */

export interface BreakTimes {
  startAt: Date;
  /** Null while the break is running. */
  endAt: Date | null;
}

export interface EntryTimes {
  clockIn: Date;
  /** Null while clocked in. */
  clockOut: Date | null;
  breaks: readonly BreakTimes[];
}

export interface ShiftTimes {
  plannedStart: Date;
  plannedEnd: Date;
}

export interface BreakRule {
  id: string;
  minWorkMinutes: number;
  requiredBreakMinutes: number;
}

export interface EntryMetrics {
  workedMinutes: number;
  breakMinutes: number;
  plannedMinutes: number | null;
  overtimeMinutes: number;
  lateMinutes: number;
  isLate: boolean;
  breakRule: BreakRule | null;
  breakWarning: boolean;
  breakShortfallMinutes: number;
}

const MS_PER_MINUTE = 60_000;

function minutesBetween(start: Date, end: Date): number {
  return Math.max(0, (end.getTime() - start.getTime()) / MS_PER_MINUTE);
}

/** Where an entry ends for counting: its clock-out, or `now` while it is open. */
export function entryEnd(entry: EntryTimes, now: Date): Date {
  return entry.clockOut ?? now;
}

/** Total break time in (fractional) minutes; a running break counts up to the entry's end. */
export function breakMinutes(entry: EntryTimes, now: Date): number {
  const end = entryEnd(entry, now);
  return entry.breaks.reduce((total, item) => {
    const breakEnd = item.endAt === null || item.endAt > end ? end : item.endAt;
    return total + minutesBetween(item.startAt, breakEnd);
  }, 0);
}

/** Worked time = (clock-out − clock-in) − total break time, in (fractional) minutes. */
export function workedMinutes(entry: EntryTimes, now: Date): number {
  return Math.max(0, minutesBetween(entry.clockIn, entryEnd(entry, now)) - breakMinutes(entry, now));
}

export function plannedMinutes(shift: ShiftTimes): number {
  return minutesBetween(shift.plannedStart, shift.plannedEnd);
}

/** The rule with the highest threshold that the worked time reaches, or null. */
export function applicableBreakRule(rules: readonly BreakRule[], worked: number): BreakRule | null {
  let best: BreakRule | null = null;
  for (const rule of rules) {
    if (worked >= rule.minWorkMinutes && (best === null || rule.minWorkMinutes > best.minWorkMinutes)) {
      best = rule;
    }
  }
  return best;
}

/** Warning when the applicable rule asks for more break than was taken. */
export function checkBreakRule(
  rules: readonly BreakRule[],
  worked: number,
  taken: number,
): { rule: BreakRule | null; warning: boolean; shortfallMinutes: number } {
  const rule = applicableBreakRule(rules, worked);
  const shortfall = rule === null ? 0 : Math.max(0, rule.requiredBreakMinutes - taken);
  return { rule, warning: shortfall > 0, shortfallMinutes: shortfall };
}

/** Minutes after the planned start (0 when early or on time), and whether that's beyond the grace period. */
export function lateness(clockIn: Date, shift: ShiftTimes | null, graceMinutes: number): { lateMinutes: number; isLate: boolean } {
  if (shift === null) return { lateMinutes: 0, isLate: false };
  const late = minutesBetween(shift.plannedStart, clockIn);
  return { lateMinutes: late, isLate: late > graceMinutes };
}

/** Daily overtime: worked time beyond the planned shift. Without a shift it counts toward weekly overtime only. */
export function dailyOvertime(worked: number, planned: number | null): number {
  return planned === null ? 0 : Math.max(0, worked - planned);
}

const whole = (minutes: number): number => Math.round(minutes);

/** Everything the apps show about one entry, in whole minutes. */
export function entryMetrics(
  entry: EntryTimes,
  shift: ShiftTimes | null,
  rules: readonly BreakRule[],
  now: Date,
  graceMinutes: number,
): EntryMetrics {
  const worked = workedMinutes(entry, now);
  const taken = breakMinutes(entry, now);
  const planned = shift === null ? null : plannedMinutes(shift);
  const late = lateness(entry.clockIn, shift, graceMinutes);
  const breakCheck = checkBreakRule(rules, worked, taken);

  return {
    workedMinutes: whole(worked),
    breakMinutes: whole(taken),
    plannedMinutes: planned === null ? null : whole(planned),
    overtimeMinutes: whole(dailyOvertime(worked, planned)),
    lateMinutes: whole(late.lateMinutes),
    isLate: late.isLate,
    breakRule: breakCheck.rule,
    // Judged on whole minutes, so a 29 min 50 s break doesn't warn about a "0 minute" shortfall.
    breakWarning: whole(breakCheck.shortfallMinutes) > 0,
    breakShortfallMinutes: whole(breakCheck.shortfallMinutes),
  };
}
