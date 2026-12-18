import { describe, expect, it } from "vitest";
import { shiftForClockIn } from "../../src/domain/shift-match.ts";
import { date } from "./helpers.ts";

// The calendar helpers themselves (Cairo days, weeks, months) are tested in packages/shared.

const CAIRO = "Africa/Cairo";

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
