import { describe, expect, it } from "vitest";
import {
  applicableBreakRule,
  breakMinutes,
  checkBreakRule,
  dailyOvertime,
  entryMetrics,
  lateness,
  workedMinutes,
  type BreakRule,
} from "../../src/domain/metrics.ts";
import { date } from "./helpers.ts";

const RULES: BreakRule[] = [
  { id: "r6", minWorkMinutes: 360, requiredBreakMinutes: 30 },
  { id: "r9", minWorkMinutes: 540, requiredBreakMinutes: 45 },
];
const shift = { plannedStart: date("2026-12-14T07:00:00Z"), plannedEnd: date("2026-12-14T15:00:00Z") }; // 09:00–17:00 Cairo

describe("worked time", () => {
  it("is clock-out minus clock-in minus breaks", () => {
    const entry = {
      clockIn: date("2026-12-14T07:00:00Z"),
      clockOut: date("2026-12-14T15:00:00Z"),
      breaks: [{ startAt: date("2026-12-14T11:00:00Z"), endAt: date("2026-12-14T11:30:00Z") }],
    };
    expect(breakMinutes(entry, new Date())).toBe(30);
    expect(workedMinutes(entry, new Date())).toBe(450);
  });

  it("counts an open entry and a running break up to now", () => {
    const now = date("2026-12-14T12:00:00Z");
    const entry = {
      clockIn: date("2026-12-14T07:00:00Z"),
      clockOut: null,
      breaks: [{ startAt: date("2026-12-14T11:45:00Z"), endAt: null }],
    };
    expect(breakMinutes(entry, now)).toBe(15);
    expect(workedMinutes(entry, now)).toBe(285);
  });
});

describe("break rules", () => {
  it("applies the highest rule the worked time reaches", () => {
    expect(applicableBreakRule(RULES, 359)).toBeNull();
    expect(applicableBreakRule(RULES, 360)?.id).toBe("r6");
    expect(applicableBreakRule(RULES, 600)?.id).toBe("r9");
  });

  it("warns when the break is too short, with the shortfall", () => {
    expect(checkBreakRule(RULES, 420, 15)).toMatchObject({ warning: true, shortfallMinutes: 15 });
    expect(checkBreakRule(RULES, 420, 30)).toMatchObject({ warning: false, shortfallMinutes: 0 });
    expect(checkBreakRule(RULES, 300, 0)).toMatchObject({ rule: null, warning: false });
  });
});

describe("lateness", () => {
  it("allows the grace period", () => {
    expect(lateness(date("2026-12-14T07:05:00Z"), shift, 5)).toEqual({ lateMinutes: 5, isLate: false });
    expect(lateness(date("2026-12-14T07:12:00Z"), shift, 5)).toEqual({ lateMinutes: 12, isLate: true });
  });

  it("is never late when early or without a shift", () => {
    expect(lateness(date("2026-12-14T06:50:00Z"), shift, 5)).toEqual({ lateMinutes: 0, isLate: false });
    expect(lateness(date("2026-12-14T09:00:00Z"), null, 5)).toEqual({ lateMinutes: 0, isLate: false });
  });
});

describe("daily overtime", () => {
  it("is worked time beyond the planned shift", () => {
    expect(dailyOvertime(510, 480)).toBe(30);
    expect(dailyOvertime(450, 480)).toBe(0);
  });

  it("is zero without a shift (unplanned work counts toward weekly overtime only)", () => {
    expect(dailyOvertime(300, null)).toBe(0);
  });
});

describe("entryMetrics", () => {
  it("combines everything for a late day with a short break and overtime", () => {
    const metrics = entryMetrics(
      {
        clockIn: date("2026-12-14T07:20:00Z"),
        clockOut: date("2026-12-14T16:50:00Z"),
        breaks: [{ startAt: date("2026-12-14T11:00:00Z"), endAt: date("2026-12-14T11:15:00Z") }],
      },
      shift,
      RULES,
      new Date(),
      5,
    );
    expect(metrics).toEqual({
      workedMinutes: 555,
      breakMinutes: 15,
      plannedMinutes: 480,
      overtimeMinutes: 75,
      lateMinutes: 20,
      isLate: true,
      breakRule: RULES[1],
      breakWarning: true,
      breakShortfallMinutes: 30,
    });
  });

  it("doesn't warn about a shortfall that rounds to zero", () => {
    const metrics = entryMetrics(
      {
        clockIn: date("2026-12-14T07:00:00Z"),
        clockOut: date("2026-12-14T15:00:00Z"),
        breaks: [{ startAt: date("2026-12-14T11:00:00Z"), endAt: date("2026-12-14T11:29:50Z") }],
      },
      shift,
      RULES,
      new Date(),
      5,
    );
    expect(metrics.breakWarning).toBe(false);
  });
});
