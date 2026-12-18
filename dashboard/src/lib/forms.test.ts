import { describe, expect, it } from "vitest";
import { correctionFormSchema, keepSeconds } from "./correction.ts";
import { endsNextDay, shiftFormSchema, shiftTimes, usualLocation } from "./shift-form.ts";

const USER = "00000000-0000-4000-8000-000000000001";

describe("correctionFormSchema", () => {
  const valid = {
    clockInDate: "2026-12-14",
    clockInTime: "09:00",
    clockOutDate: "2026-12-14",
    clockOutTime: "17:30",
    note: "  Forgot to clock out  ",
  };

  it("turns Cairo times into instants and trims the note", () => {
    expect(correctionFormSchema.parse(valid)).toEqual({
      clockIn: "2026-12-14T07:00:00.000Z",
      clockOut: "2026-12-14T15:30:00.000Z",
      note: "Forgot to clock out",
    });
  });

  it("needs a note", () => {
    const result = correctionFormSchema.safeParse({ ...valid, note: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["note"]);
  });

  it("puts a clock-out before the clock-in on the clock-out field", () => {
    const result = correctionFormSchema.safeParse({ ...valid, clockOutTime: "08:00" });
    expect(result.error?.issues.map((issue) => [issue.path, issue.message])).toEqual([
      [["clockOutTime"], "Clock-out must be after clock-in"],
    ]);
  });

  it("refuses a clock-out in the future", () => {
    const result = correctionFormSchema.safeParse({ ...valid, clockOutDate: "2999-01-01" });
    expect(result.error?.issues[0]?.message).toBe("Clock-out can't be in the future");
  });
});

describe("keepSeconds", () => {
  it("keeps the original instant when the minute is unchanged", () => {
    expect(keepSeconds("2026-12-14T15:06:00.000Z", "2026-12-14T15:06:41.347Z")).toBe("2026-12-14T15:06:41.347Z");
  });

  it("uses the edited time when the minute changed", () => {
    expect(keepSeconds("2026-12-14T15:00:00.000Z", "2026-12-14T15:06:41.347Z")).toBe("2026-12-14T15:00:00.000Z");
  });

  it("uses the edited time for an entry that was still open", () => {
    expect(keepSeconds("2026-12-14T15:00:00.000Z", null)).toBe("2026-12-14T15:00:00.000Z");
  });
});

describe("shift form", () => {
  it("builds the shift from a Cairo day and times", () => {
    expect(
      shiftFormSchema.parse({ userId: USER, date: "2026-12-20", start: "09:00", end: "17:00", location: " Maadi " }),
    ).toEqual({
      userId: USER,
      location: "Maadi",
      plannedStart: "2026-12-20T07:00:00.000Z",
      plannedEnd: "2026-12-20T15:00:00.000Z",
    });
  });

  it("reads an end at or before the start as the next day", () => {
    expect(shiftTimes("2026-12-20", "22:00", "06:00")).toEqual({
      plannedStart: "2026-12-20T20:00:00.000Z",
      plannedEnd: "2026-12-21T04:00:00.000Z",
    });
    expect(endsNextDay("22:00", "06:00")).toBe(true);
    expect(endsNextDay("09:00", "17:00")).toBe(false);
    expect(endsNextDay("09:00", "")).toBe(false);
  });

  it("refuses a shift over the maximum length", () => {
    const result = shiftFormSchema.safeParse({ userId: USER, date: "2026-12-20", start: "09:00", end: "08:00", location: "Maadi" });
    expect(result.error?.issues[0]?.path).toEqual(["end"]);
  });

  it("asks for an employee", () => {
    const result = shiftFormSchema.safeParse({ userId: "", date: "2026-12-20", start: "09:00", end: "17:00", location: "Maadi" });
    expect(result.error?.issues[0]).toMatchObject({ path: ["userId"], message: "Pick an employee" });
  });

  it("suggests the most used location", () => {
    const at = (location: string) => ({ location }) as Parameters<typeof usualLocation>[0][number];
    expect(usualLocation([at("Maadi"), at("Zamalek"), at("Maadi")])).toBe("Maadi");
    expect(usualLocation([])).toBe("");
  });
});
