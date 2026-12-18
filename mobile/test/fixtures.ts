import type { ReportRow, TimeEntry } from "@time-tracker/shared";

let counter = 0;
const id = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

/** A time entry with sensible defaults; override what the test is about. */
export function entry(overrides: Partial<TimeEntry> = {}): TimeEntry {
  return {
    id: id(),
    userId: "00000000-0000-4000-8000-000000000001",
    employee: null,
    shift: null,
    clockIn: "2026-12-17T07:00:00.000Z",
    clockOut: "2026-12-17T15:00:00.000Z",
    status: "pending",
    breaks: [],
    correction: null,
    approval: null,
    metrics: {
      workedMinutes: 480,
      breakMinutes: 0,
      plannedMinutes: null,
      overtimeMinutes: 0,
      lateMinutes: 0,
      isLate: false,
      breakRule: null,
      breakWarning: false,
      breakShortfallMinutes: 0,
    },
    ...overrides,
  };
}

export function breakItem(startAt: string, endAt: string | null) {
  return { id: id(), startAt, endAt, minutes: 0 };
}

export function row(periodStart: string, periodEnd: string, overrides: Partial<ReportRow> = {}): ReportRow {
  return {
    periodStart,
    periodEnd,
    userId: "00000000-0000-4000-8000-000000000001",
    name: "Omar Farouk",
    plannedMinutes: 480,
    workedMinutes: 480,
    breakMinutes: 0,
    overtimeMinutes: 0,
    weeklyOvertimeMinutes: null,
    lateArrivals: 0,
    missedShifts: 0,
    entries: 1,
    openEntries: 0,
    ...overrides,
  };
}
