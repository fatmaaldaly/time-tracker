import { describe, expect, it } from "vitest";
import { clockStatus, liveTimes, ruleToShow, serverOffsetMs, shiftProgress, summarizeDay } from "@/lib/clock";
import { breakItem, entry } from "./fixtures";

const at = (iso: string) => Date.parse(iso);

describe("clockStatus", () => {
  it("follows the open entry and its running break", () => {
    expect(clockStatus(null)).toBe("off");
    expect(clockStatus(entry())).toBe("off");
    expect(clockStatus(entry({ clockOut: null }))).toBe("working");
    expect(
      clockStatus(entry({ clockOut: null, breaks: [breakItem("2026-12-17T10:00:00Z", null)] })),
    ).toBe("on-break");
  });
});

describe("liveTimes", () => {
  it("counts an open entry and its running break up to now", () => {
    const open = entry({
      clockIn: "2026-12-17T07:00:00Z",
      clockOut: null,
      breaks: [breakItem("2026-12-17T09:00:00Z", "2026-12-17T09:15:00Z"), breakItem("2026-12-17T10:50:00Z", null)],
    });
    expect(liveTimes(open, at("2026-12-17T11:00:00Z"))).toEqual({
      workedSeconds: (4 * 60 - 25) * 60,
      breakSeconds: 25 * 60,
      currentBreakSeconds: 10 * 60,
    });
  });

  it("stops at clock-out", () => {
    const done = entry({ breaks: [breakItem("2026-12-17T11:00:00Z", "2026-12-17T11:30:00Z")] });
    expect(liveTimes(done, at("2026-12-18T00:00:00Z")).workedSeconds).toBe(7.5 * 3600);
  });
});

it("measures the phone's clock against the server's", () => {
  expect(serverOffsetMs("2026-12-17T10:00:05.000Z", at("2026-12-17T10:00:00Z"))).toBe(5000);
});

it("fills the ring as the planned shift passes", () => {
  const shift = { plannedStart: "2026-12-17T07:00:00Z", plannedEnd: "2026-12-17T15:00:00Z" };
  expect(shiftProgress(shift, at("2026-12-17T06:00:00Z"))).toBe(0);
  expect(shiftProgress(shift, at("2026-12-17T11:00:00Z"))).toBe(0.5);
  expect(shiftProgress(shift, at("2026-12-17T18:00:00Z"))).toBe(1);
});

describe("ruleToShow", () => {
  const sixHours = { id: "00000000-0000-4000-8000-0000000000a1", minWorkMinutes: 360, requiredBreakMinutes: 30 };
  const nineHours = { id: "00000000-0000-4000-8000-0000000000a2", minWorkMinutes: 540, requiredBreakMinutes: 45 };

  it("shows the next rule before any applies, then the highest one reached", () => {
    expect(ruleToShow([nineHours, sixHours], 120)).toBe(sixHours);
    expect(ruleToShow([nineHours, sixHours], 400)).toBe(sixHours);
    expect(ruleToShow([nineHours, sixHours], 600)).toBe(nineHours);
    expect(ruleToShow([], 600)).toBeNull();
  });
});

describe("summarizeDay", () => {
  it("adds up today's entries and uses the fresher open entry", () => {
    const morning = entry({ clockIn: "2026-12-17T06:00:00Z", clockOut: "2026-12-17T09:00:00Z" });
    const staleOpen = entry({ clockIn: "2026-12-17T10:00:00Z", clockOut: null });
    const freshOpen = { ...staleOpen, breaks: [breakItem("2026-12-17T11:00:00Z", null)] };

    const day = summarizeDay([staleOpen, morning], freshOpen, at("2026-12-17T11:30:00Z"));
    expect(day.firstIn).toBe("2026-12-17T06:00:00Z");
    expect(day.lastOut).toBeNull();
    expect(day.workedSeconds).toBe((3 * 60 + 60) * 60);
    expect(day.breakSeconds).toBe(30 * 60);
    expect(day.entries.map((item) => item.id)).toEqual([morning.id, freshOpen.id]);
  });

  it("ends at the last clock-out once clocked out, and finds a late arrival", () => {
    const late = entry({
      clockIn: "2026-12-17T07:20:00Z",
      metrics: { ...entry().metrics, isLate: true, lateMinutes: 20 },
    });
    const day = summarizeDay([late], null, at("2026-12-17T20:00:00Z"));
    expect(day.lastOut).toBe("2026-12-17T15:00:00.000Z");
    expect(day.late).toBe(late);
  });

  it("is empty before the first clock-in", () => {
    expect(summarizeDay([], null, Date.now())).toMatchObject({ firstIn: null, lastOut: null, workedSeconds: 0 });
  });
});
