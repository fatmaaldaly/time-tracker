import { describe, expect, it } from "vitest";
import {
  addDays,
  dateInZone,
  eachDay,
  endOfMonth,
  localDayRange,
  startOfMonth,
  startOfWeek,
  zonedTimeToUtc,
} from "../src/time.ts";

const CAIRO = "Africa/Cairo";

describe("Cairo days", () => {
  it("puts late-evening UTC times on the next Cairo day", () => {
    expect(dateInZone(new Date("2026-12-14T21:30:00Z"), CAIRO)).toBe("2026-12-14");
    expect(dateInZone(new Date("2026-12-14T22:30:00Z"), CAIRO)).toBe("2026-12-15");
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
