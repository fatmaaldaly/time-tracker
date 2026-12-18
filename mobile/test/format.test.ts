import { describe, expect, it } from "vitest";
import {
  cairoDate,
  dateParts,
  formatDayRange,
  formatLongDay,
  formatMinutes,
  formatRelativeDay,
  formatTime,
  formatTimeRange,
  formatTimer,
  greeting,
  initials,
} from "@/lib/format";

describe("times in Cairo", () => {
  it("shows Cairo wall-clock time whatever the phone's zone", () => {
    expect(formatTime("2026-12-18T07:05:00Z")).toBe("09:05"); // winter: UTC+2
    expect(formatTime("2026-07-18T07:05:00Z")).toBe("10:05"); // summer: UTC+3
  });

  it("shows an open range as running until now", () => {
    expect(formatTimeRange("2026-12-18T07:00:00Z", null)).toBe("09:00 – now");
    expect(formatTimeRange("2026-12-18T07:00:00Z", "2026-12-18T15:30:00Z")).toBe("09:00 – 17:30");
  });

  it("puts a late-evening UTC time on the next Cairo day", () => {
    expect(cairoDate("2026-12-17T22:30:00Z")).toBe("2026-12-18");
  });

  it("greets by the Cairo hour", () => {
    expect(greeting(new Date("2026-12-18T06:00:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-12-18T12:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-18T17:00:00Z"))).toBe("Good evening");
  });
});

describe("dates", () => {
  it("names days without shifting them", () => {
    expect(formatLongDay("2026-12-18")).toBe("Friday 18 December");
    expect(dateParts("2026-12-18")).toEqual({ weekday: "Fri", day: "18", month: "Dec" });
  });

  it("says today, yesterday and tomorrow", () => {
    expect(formatRelativeDay("2026-12-18", "2026-12-18")).toBe("Today");
    expect(formatRelativeDay("2026-12-17", "2026-12-18")).toBe("Yesterday");
    expect(formatRelativeDay("2026-12-19", "2026-12-18")).toBe("Tomorrow");
    expect(formatRelativeDay("2026-12-21", "2026-12-18")).toBe("Monday");
  });

  it("shortens ranges within a month", () => {
    expect(formatDayRange("2026-12-13", "2026-12-19")).toBe("13 – 19 Dec");
    expect(formatDayRange("2026-12-27", "2027-01-02")).toBe("27 Dec – 2 Jan");
  });
});

describe("durations", () => {
  it("reads like speech", () => {
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(25)).toBe("25 min");
    expect(formatMinutes(480)).toBe("8 h");
    expect(formatMinutes(465)).toBe("7 h 45 min");
    expect(formatMinutes(-5)).toBe("0 min");
  });

  it("runs a timer past an hour", () => {
    expect(formatTimer(0)).toBe("00:00:00");
    expect(formatTimer(15_157)).toBe("04:12:37");
  });
});

it("makes initials for the avatar", () => {
  expect(initials("Omar Farouk")).toBe("OF");
  expect(initials("  Nadia  ")).toBe("N");
  expect(initials("Karim El Mansour")).toBe("KM");
  expect(initials("")).toBe("?");
});
