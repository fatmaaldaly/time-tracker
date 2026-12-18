import { describe, expect, it } from "vitest";
import { shiftForClockIn } from "../../src/domain/shift-match.ts";
import {
  addDays,
  dateInZone,
  eachDay,
  endOfMonth,
  localDayRange,
  startOfMonth,
  startOfWeek,
  zonedTimeToUtc,
} from "../../src/domain/time.ts";
import { date } from "./helpers.ts";

const CAIRO = "Africa/Cairo";

describe("Cairo days", () => {
  it("puts late-evening UTC times on the next Cairo day", () => {
    expect(dateInZone(date("2026-12-14T21:30:00Z"), CAIRO)).toBe("2026-12-14");
    expect(dateInZone(date("2026-12-14T22:30:00Z"), CAIRO)).toBe("2026-12-15");
  });

  it("converts local midnight to UTC, also in summer time", () => {
    expect(zonedTimeToUtc("2026-12-15", "00:00", CAIRO).toISOString()).toBe("2026-12-14T22:00:00.000Z");
    expect(zonedTimeToUtc("2026-07-15", "00:00", CAIRO).toISOString()).toBe("2026-07-14T21:00:00.000Z");
  });

  it("covers whole local days", () => {
    const { start, end } = localDayRange("2026-12-14", "2026-12-14", CAIRO);
    expect(start.toISOString()).toBe("2026-12-13T22:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-14T22:00:00.000Z");
  });
});

describe("calendar helpers", () => {
  it("starts weeks on Sunday", () => {
    expect(startOfWeek("2026-12-18", 0)).toBe("2026-12-13"); // Friday → Sunday
    expect(startOfWeek("2026-12-13", 0)).toBe("2026-12-13");
    expect(startOfWeek("2026-12-19", 0)).toBe("2026-12-13"); // Saturday ends the week
  });

  it("knows month boundaries and leap years", () => {
    expect(startOfMonth("2026-12-18")).toBe("2026-12-01");
    expect(endOfMonth("2028-02-10")).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(eachDay("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("shiftForClockIn", () => {
  const shift = (start: string, end: string, cancelled = false) => ({
    plannedStart: date(start),
    plannedEnd: date(end),
    cancelledAt: cancelled ? date("2026-12-01T00:00:00Z") : null,
  });

  it("links today's shift, even when clocking in after it ended", () => {
    const today = shift("2026-12-14T07:00:00Z", "2026-12-14T15:00:00Z");
    expect(shiftForClockIn([today], date("2026-12-14T16:00:00Z"), CAIRO)).toBe(today);
  });

  it("links a night shift that starts after midnight from up to 3 hours before", () => {
    const night = shift("2026-12-14T22:00:00Z", "2026-12-15T06:00:00Z"); // 00:00 Cairo on the 15th
    expect(shiftForClockIn([night], date("2026-12-14T21:50:00Z"), CAIRO)).toBe(night);
  });

  it("picks the closest start and skips cancelled shifts", () => {
    const morning = shift("2026-12-14T06:00:00Z", "2026-12-14T10:00:00Z");
    const evening = shift("2026-12-14T14:00:00Z", "2026-12-14T18:00:00Z");
    expect(shiftForClockIn([morning, evening], date("2026-12-14T13:50:00Z"), CAIRO)).toBe(evening);

    const cancelled = shift("2026-12-14T07:00:00Z", "2026-12-14T15:00:00Z", true);
    expect(shiftForClockIn([cancelled], date("2026-12-14T07:00:00Z"), CAIRO)).toBeNull();
  });

  it("does not link a shift on another day", () => {
    const tomorrow = shift("2026-12-15T07:00:00Z", "2026-12-15T15:00:00Z");
    expect(shiftForClockIn([tomorrow], date("2026-12-14T07:00:00Z"), CAIRO)).toBeNull();
  });
});
