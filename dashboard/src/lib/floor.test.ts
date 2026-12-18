import type { Shift, TimeEntry } from "@time-tracker/shared";
import { describe, expect, it } from "vitest";
import { buildFloorRows, dayPosition, floorWindow } from "./floor.ts";

// Cairo is UTC+2 in December: 09:00 Cairo = 07:00Z.
const TODAY = "2026-12-17";
const NOW = new Date("2026-12-17T10:00:00Z"); // 12:00 Cairo

function shift(userId: string, name: string, start: string, end: string, cancelled = false): Shift {
  return {
    id: crypto.randomUUID(),
    userId,
    employee: { id: userId, name },
    plannedStart: start,
    plannedEnd: end,
    plannedMinutes: (Date.parse(end) - Date.parse(start)) / 60_000,
    location: "Maadi Branch",
    cancelledAt: cancelled ? "2026-12-16T10:00:00Z" : null,
  };
}

function entry(
  userId: string,
  name: string,
  clockIn: string,
  clockOut: string | null,
  options: { late?: number; breaks?: Array<[string, string | null]>; worked?: number } = {},
): TimeEntry {
  return {
    id: crypto.randomUUID(),
    userId,
    employee: { id: userId, name },
    shift: null,
    clockIn,
    clockOut,
    status: "pending",
    breaks: (options.breaks ?? []).map(([startAt, endAt]) => ({ id: crypto.randomUUID(), startAt, endAt, minutes: 0 })),
    correction: null,
    approval: null,
    metrics: {
      workedMinutes: options.worked ?? 0,
      breakMinutes: 0,
      plannedMinutes: null,
      overtimeMinutes: 0,
      lateMinutes: options.late ?? 0,
      isLate: (options.late ?? 0) > 5,
      breakRule: null,
      breakWarning: false,
      breakShortfallMinutes: 0,
    },
  };
}

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";

describe("dayPosition", () => {
  it("places an instant in minutes since Cairo midnight", () => {
    expect(dayPosition("2026-12-17T07:30:00Z", TODAY)).toBe(9 * 60 + 30);
  });

  it("clamps instants on other days to the edges of today", () => {
    expect(dayPosition("2026-12-16T20:00:00Z", TODAY)).toBe(0); // 22:00 the day before
    expect(dayPosition("2026-12-17T23:00:00Z", TODAY)).toBe(24 * 60); // 01:00 the next day
  });
});

describe("buildFloorRows", () => {
  it("tells who is working, on a break, done, late and expected", () => {
    const rows = buildFloorRows({
      today: TODAY,
      now: NOW,
      shifts: [
        shift(A, "Amira", "2026-12-17T07:00:00Z", "2026-12-17T15:00:00Z"),
        shift(B, "Basma", "2026-12-17T07:00:00Z", "2026-12-17T15:00:00Z"),
        shift(C, "Cyrine", "2026-12-17T12:00:00Z", "2026-12-17T18:00:00Z"),
      ],
      entries: [
        entry(A, "Amira", "2026-12-17T07:12:00Z", null, { late: 12, breaks: [["2026-12-17T09:50:00Z", null]] }),
      ],
    });

    expect(rows.map((row) => [row.name, row.state.kind])).toEqual([
      ["Amira", "on-break"],
      ["Basma", "not-in"],
      ["Cyrine", "upcoming"],
    ]);
    const amira = rows[0];
    expect(amira?.lateAt).toBe(9 * 60 + 12);
    expect(amira?.lateMinutes).toBe(12);
    expect(amira?.worked).toEqual([{ start: 9 * 60 + 12, end: 12 * 60, open: true, late: true }]);
    expect(amira?.breaks).toEqual([{ start: 11 * 60 + 50, end: 12 * 60 }]);
  });

  it("counts a finished day and a missed shift", () => {
    const rows = buildFloorRows({
      today: TODAY,
      now: new Date("2026-12-17T17:00:00Z"),
      shifts: [
        shift(A, "Amira", "2026-12-17T07:00:00Z", "2026-12-17T15:00:00Z"),
        shift(B, "Basma", "2026-12-17T07:00:00Z", "2026-12-17T15:00:00Z"),
      ],
      entries: [entry(A, "Amira", "2026-12-17T07:00:00Z", "2026-12-17T15:00:00Z", { worked: 450 })],
    });
    expect(rows.map((row) => row.state)).toEqual([{ kind: "done", workedMinutes: 450 }, { kind: "missed" }]);
  });

  it("marks a day with only cancelled shifts", () => {
    const rows = buildFloorRows({
      today: TODAY,
      now: NOW,
      shifts: [shift(A, "Amira", "2026-12-17T07:00:00Z", "2026-12-17T15:00:00Z", true)],
      entries: [],
    });
    expect(rows[0]?.state.kind).toBe("cancelled");
    expect(rows[0]?.planned[0]?.cancelled).toBe(true);
  });

  it("keeps a night shift that started yesterday and lists an entry only once", () => {
    const open = entry(A, "Amira", "2026-12-16T20:00:00Z", null);
    const rows = buildFloorRows({ today: TODAY, now: NOW, shifts: [], entries: [open, open] });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.worked).toEqual([{ start: 0, end: 12 * 60, open: true, late: false }]);
  });

  it("leaves out shifts and entries of other days", () => {
    const rows = buildFloorRows({
      today: TODAY,
      now: NOW,
      shifts: [shift(A, "Amira", "2026-12-18T07:00:00Z", "2026-12-18T15:00:00Z")],
      entries: [entry(B, "Basma", "2026-12-16T07:00:00Z", "2026-12-16T15:00:00Z")],
    });
    expect(rows).toEqual([]);
  });
});

describe("floorWindow", () => {
  it("pads by half an hour and rounds out to whole hours", () => {
    const rows = buildFloorRows({
      today: TODAY,
      now: NOW,
      shifts: [shift(A, "Amira", "2026-12-17T05:15:00Z", "2026-12-17T16:45:00Z")],
      entries: [],
    });
    // 07:15–18:45 Cairo becomes 06:00–20:00.
    expect(floorWindow(rows, 12 * 60)).toEqual({ start: 6 * 60, end: 20 * 60 });
  });

  it("is at least eight hours wide", () => {
    expect(floorWindow([], 12 * 60)).toEqual({ start: 8 * 60, end: 16 * 60 });
    expect(floorWindow([], 23 * 60 + 30)).toEqual({ start: 16 * 60, end: 24 * 60 });
  });
});
