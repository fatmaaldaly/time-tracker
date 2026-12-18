import { describe, expect, it } from "vitest";
import { groupHistory, historyPageRange } from "@/lib/history";
import { entry, row } from "./fixtures";

describe("historyPageRange", () => {
  // 2026-12-18 is a Friday; its week starts on Sunday the 13th.
  it("starts with the last four whole weeks up to today", () => {
    expect(historyPageRange("2026-12-18", 0)).toEqual({ from: "2026-11-22", to: "2026-12-18" });
  });

  it("goes back four weeks at a time without gaps or overlaps", () => {
    expect(historyPageRange("2026-12-18", 1)).toEqual({ from: "2026-10-25", to: "2026-11-21" });
    expect(historyPageRange("2026-12-18", 2)).toEqual({ from: "2026-09-27", to: "2026-10-24" });
  });
});

describe("groupHistory", () => {
  it("puts entries under their Cairo day, newest first", () => {
    const thu = entry({ clockIn: "2026-12-17T07:00:00Z" });
    const lateNight = entry({ clockIn: "2026-12-17T22:30:00Z", clockOut: "2026-12-18T02:00:00Z" }); // Friday in Cairo
    const periods = groupHistory(
      [row("2026-12-17", "2026-12-17"), row("2026-12-18", "2026-12-18")],
      [thu, lateNight],
    );
    expect(periods.map((period) => period.row.periodStart)).toEqual(["2026-12-18", "2026-12-17"]);
    expect(periods[0]?.entries).toEqual([lateNight]);
    expect(periods[1]?.entries).toEqual([thu]);
  });

  it("groups a week's entries under that week", () => {
    const sunday = entry({ clockIn: "2026-12-13T07:00:00Z" });
    const thursday = entry({ clockIn: "2026-12-17T07:00:00Z" });
    const [week] = groupHistory([row("2026-12-13", "2026-12-18")], [sunday, thursday]);
    expect(week?.entries).toEqual([thursday, sunday]);
  });

  it("keeps a period with a missed shift even without entries", () => {
    const periods = groupHistory([row("2026-12-16", "2026-12-16", { entries: 0, missedShifts: 1 })], []);
    expect(periods).toHaveLength(1);
    expect(periods[0]?.entries).toEqual([]);
  });
});
