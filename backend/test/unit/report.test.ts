import { describe, expect, it } from "vitest";
import { buildReport, reportDataRange, type ReportEntry, type ReportInput, type ReportShift } from "../../src/domain/report.ts";
import { reportToCsv } from "../../src/modules/reports/service.ts";
import { date } from "./helpers.ts";

const OMAR = "00000000-0000-4000-8000-000000000001";
const MONA = "00000000-0000-4000-8000-000000000002";

// Week of Sunday 2026-12-13. Shifts 09:00–17:00 Cairo (07:00–15:00 UTC).
const day = (d: string) => `2026-12-${d}`;
const shift = (id: string, userId: string, d: string): ReportShift => ({
  id,
  userId,
  plannedStart: date(`${day(d)}T07:00:00Z`),
  plannedEnd: date(`${day(d)}T15:00:00Z`),
});
const entry = (id: string, userId: string, shiftId: string | null, d: string, inAt: string, outAt: string | null): ReportEntry => ({
  id,
  userId,
  shiftId,
  clockIn: date(`${day(d)}T${inAt}:00Z`),
  clockOut: outAt === null ? null : date(`${day(d)}T${outAt}:00Z`),
  breaks: [{ startAt: date(`${day(d)}T11:00:00Z`), endAt: date(`${day(d)}T11:30:00Z`) }],
});

function input(overrides: Partial<ReportInput> = {}): ReportInput {
  return {
    from: "2026-12-13",
    to: "2026-12-19",
    groupBy: "week",
    timeZone: "Africa/Cairo",
    weekStartsOn: 0,
    graceMinutes: 5,
    now: date("2026-12-19T12:00:00Z"),
    employees: [
      { id: OMAR, name: "Omar Farouk", weeklyTargetHours: 30 },
      { id: MONA, name: "Mona Adel", weeklyTargetHours: 37.5 },
    ],
    shifts: [
      shift("s1", OMAR, "13"),
      shift("s2", OMAR, "14"),
      shift("s3", OMAR, "15"),
      shift("s4", OMAR, "16"),
      shift("m1", MONA, "13"),
      shift("m2", MONA, "14"), // missed: no entry
    ],
    entries: [
      entry("e1", OMAR, "s1", "13", "07:00", "15:00"), // 7.5 h worked
      entry("e2", OMAR, "s2", "14", "07:20", "16:20"), // late, 8.5 h worked → 30 min daily overtime
      entry("e3", OMAR, "s3", "15", "06:58", "15:02"),
      entry("e4", OMAR, "s4", "16", "07:03", "15:00"),
      entry("e5", OMAR, null, "17", "07:00", "11:30"), // unplanned: 4 h, weekly overtime only (break 11:00–11:30)
      entry("e6", MONA, "m1", "13", "07:00", "15:00"),
    ],
    ...overrides,
  };
}

describe("buildReport", () => {
  it("adds up a week per employee", () => {
    const report = buildReport(input());
    const omar = report.rows.find((row) => row.userId === OMAR);
    expect(omar).toMatchObject({
      periodStart: "2026-12-13",
      periodEnd: "2026-12-19",
      plannedMinutes: 4 * 480,
      breakMinutes: 5 * 30,
      lateArrivals: 1,
      missedShifts: 0,
      entries: 5,
      openEntries: 0,
    });
    expect(omar?.workedMinutes).toBe(450 + 510 + 454 + 447 + 240);
    // Only the 14th goes past the planned 480 minutes; breaks don't count as work.
    expect(omar?.overtimeMinutes).toBe(30);
    // 2101 minutes worked against a 30 h (1800 min) target.
    expect(omar?.weeklyOvertimeMinutes).toBe(2101 - 1800);
  });

  it("counts a shift that ended without any clock-in as missed", () => {
    const mona = buildReport(input()).rows.find((row) => row.userId === MONA);
    expect(mona).toMatchObject({ missedShifts: 1, entries: 1, weeklyOvertimeMinutes: 0 });
  });

  it("groups by Cairo day, without weekly overtime", () => {
    const report = buildReport(input({ groupBy: "day", from: "2026-12-14", to: "2026-12-14" }));
    expect(report.rows.map((row) => [row.periodStart, row.name])).toEqual([
      ["2026-12-14", "Mona Adel"],
      ["2026-12-14", "Omar Farouk"],
    ]);
    expect(report.rows.every((row) => row.weeklyOvertimeMinutes === null)).toBe(true);
    expect(report.totals.weeklyOvertimeMinutes).toBeNull();
    expect(report.totals.lateArrivals).toBe(1);
  });

  it("counts an open entry up to now", () => {
    const now = date("2026-12-19T09:00:00Z");
    const open: ReportEntry = { ...entry("e7", MONA, null, "19", "07:00", null), breaks: [] };
    const report = buildReport(input({ groupBy: "day", from: "2026-12-19", to: "2026-12-19", now, entries: [open] }));
    expect(report.rows[0]).toMatchObject({ workedMinutes: 120, openEntries: 1 });
  });

  it("filters to one employee", () => {
    const report = buildReport(input({ userId: MONA }));
    expect(report.rows.map((row) => row.userId)).toEqual([MONA]);
  });

  it("clips periods to the report range and adds up totals", () => {
    const report = buildReport(input({ groupBy: "month", from: "2026-12-14", to: "2026-12-15" }));
    expect(report.rows[0]).toMatchObject({ periodStart: "2026-12-14", periodEnd: "2026-12-15" });
    expect(report.totals.plannedMinutes).toBe(report.rows.reduce((sum, row) => sum + row.plannedMinutes, 0));
  });
});

describe("reportDataRange", () => {
  it("widens to whole weeks so weekly overtime is complete", () => {
    expect(reportDataRange("2026-12-16", "2026-12-16", "day", 0)).toEqual({ from: "2026-12-16", to: "2026-12-16" });
    expect(reportDataRange("2026-12-16", "2026-12-23", "week", 0)).toEqual({ from: "2026-12-13", to: "2026-12-26" });
  });
});

describe("reportToCsv", () => {
  it("writes hours with a total row, safe from formula injection", () => {
    const report = buildReport(input());
    const csv = reportToCsv({ ...report, rows: report.rows.map((row) => ({ ...row, name: `=${row.name}` })) });
    const lines = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(lines[0]).toMatch(/^Period start,Period end,Employee,Planned hours,Worked hours/);
    expect(lines).toHaveLength(report.rows.length + 2);
    expect(lines.at(-1)).toMatch(/^2026-12-13,2026-12-19,Total,/);
    expect(lines[1]).toContain(",'=");
  });
});
