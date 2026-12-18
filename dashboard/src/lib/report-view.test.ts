import type { ReportRow } from "@time-tracker/shared";
import { describe, expect, it } from "vitest";
import { fileNameFrom } from "./api.ts";
import { matchingPreset, periodLabel, presetRange, rangeProblem, totalsByPeriod } from "./report-view.ts";

const TODAY = "2026-12-17"; // a Thursday

describe("presetRange", () => {
  it("uses Sunday-to-Saturday weeks", () => {
    expect(presetRange("this-week", TODAY)).toEqual({ from: "2026-12-13", to: "2026-12-19" });
    expect(presetRange("last-week", TODAY)).toEqual({ from: "2026-12-06", to: "2026-12-12" });
  });

  it("covers whole months", () => {
    expect(presetRange("this-month", TODAY)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(presetRange("last-month", "2026-03-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("recognises a preset range, and nothing else", () => {
    expect(matchingPreset({ from: "2026-12-01", to: "2026-12-31" }, TODAY)).toBe("this-month");
    expect(matchingPreset({ from: "2026-12-02", to: "2026-12-31" }, TODAY)).toBeNull();
  });
});

describe("rangeProblem", () => {
  it("accepts a normal range", () => {
    expect(rangeProblem({ from: "2026-12-01", to: "2026-12-31" })).toBeNull();
  });

  it("explains a reversed or too long range", () => {
    expect(rangeProblem({ from: "2026-12-31", to: "2026-12-01" })).toMatch(/before the start/);
    expect(rangeProblem({ from: "2025-01-01", to: "2026-12-31" })).toMatch(/at most 366 days/);
  });
});

describe("periodLabel", () => {
  it("names days, weeks and months", () => {
    expect(periodLabel("day", "2026-12-17", "2026-12-17")).toBe("Thu 17 Dec");
    expect(periodLabel("week", "2026-12-13", "2026-12-19")).toBe("13 – 19 Dec");
    expect(periodLabel("month", "2026-12-01", "2026-12-31")).toBe("December 2026");
  });
});

describe("totalsByPeriod", () => {
  const row = (periodStart: string, name: string, worked: number): ReportRow => ({
    periodStart,
    periodEnd: periodStart,
    userId: crypto.randomUUID(),
    name,
    plannedMinutes: 480,
    workedMinutes: worked,
    breakMinutes: 30,
    overtimeMinutes: Math.max(0, worked - 480),
    weeklyOvertimeMinutes: null,
    lateArrivals: 0,
    missedShifts: 0,
    entries: 1,
    openEntries: 0,
  });

  it("adds up every employee per period, in date order", () => {
    const totals = totalsByPeriod(
      [row("2026-12-15", "Amira", 500), row("2026-12-14", "Amira", 480), row("2026-12-15", "Basma", 470)],
      "day",
    );
    expect(totals.map((period) => [period.periodStart, period.label, period.plannedMinutes, period.workedMinutes, period.overtimeMinutes])).toEqual([
      ["2026-12-14", "Mon 14", 480, 480, 0],
      ["2026-12-15", "Tue 15", 960, 970, 20],
    ]);
    expect(totals[1]?.title).toBe("Tuesday 15 December");
  });
});

describe("fileNameFrom", () => {
  it("reads the file name from Content-Disposition", () => {
    expect(fileNameFrom('attachment; filename="time-report_2026-12-13.csv"')).toBe("time-report_2026-12-13.csv");
    expect(fileNameFrom("attachment")).toBeNull();
    expect(fileNameFrom(null)).toBeNull();
  });
});
