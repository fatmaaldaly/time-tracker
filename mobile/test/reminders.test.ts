import type { BreakRule, Shift } from "@time-tracker/shared";
import { describe, expect, it } from "vitest";
import { BREAK_REMINDER_ID, breakReminder, shiftReminders } from "@/lib/reminders";
import { breakItem, entry } from "./fixtures";

const NOW = Date.parse("2026-12-20T06:00:00.000Z"); // 08:00 in Cairo
const MIN = 60_000;
const RULE: BreakRule = { id: "00000000-0000-4000-8000-0000000000r1", minWorkMinutes: 360, requiredBreakMinutes: 30 };

function shift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: "00000000-0000-4000-8000-0000000000s1",
    userId: "00000000-0000-4000-8000-000000000001",
    employee: null,
    plannedStart: "2026-12-20T07:00:00.000Z", // 09:00 Cairo
    plannedEnd: "2026-12-20T15:00:00.000Z",
    plannedMinutes: 480,
    location: "Nasr City HQ",
    cancelledAt: null,
    ...overrides,
  };
}

describe("shiftReminders", () => {
  it("reminds 15 minutes before each upcoming shift", () => {
    const [reminder] = shiftReminders([shift()], NOW);
    expect(reminder?.fireAt).toBe(Date.parse("2026-12-20T06:45:00.000Z"));
    expect(reminder?.id).toBe("shift-00000000-0000-4000-8000-0000000000s1");
    expect(reminder?.body).toContain("Nasr City HQ");
  });

  it("skips cancelled shifts and shifts whose reminder time has passed", () => {
    const cancelled = shift({ cancelledAt: "2026-12-19T10:00:00.000Z" });
    const soon = shift({ id: "00000000-0000-4000-8000-0000000000s2", plannedStart: "2026-12-20T06:10:00.000Z" });
    expect(shiftReminders([cancelled, soon], NOW)).toEqual([]);
  });
});

describe("breakReminder", () => {
  it("reminds 15 minutes before six hours of work without a break", () => {
    const open = entry({ clockIn: new Date(NOW - 60 * MIN).toISOString(), clockOut: null });
    const reminder = breakReminder(open, [RULE], NOW);
    expect(reminder?.id).toBe(BREAK_REMINDER_ID);
    // 1 h worked: due in 5 h, reminded 15 min before.
    expect(reminder?.fireAt).toBe(NOW + (5 * 60 - 15) * MIN);
  });

  it("pushes the reminder back by the breaks already taken", () => {
    const open = entry({
      clockIn: new Date(NOW - 120 * MIN).toISOString(),
      clockOut: null,
      breaks: [breakItem(new Date(NOW - 60 * MIN).toISOString(), new Date(NOW - 50 * MIN).toISOString())],
    });
    const reminder = breakReminder(open, [RULE], NOW);
    // 110 min worked: due in 250 min, reminded 15 min before; 20 min of break still to take.
    expect(reminder?.fireAt).toBe(NOW + (250 - 15) * MIN);
    expect(reminder?.body).toContain("20 min still to take");
  });

  it("reminds right away when the break is due within the lead time", () => {
    const open = entry({ clockIn: new Date(NOW - 350 * MIN).toISOString(), clockOut: null });
    expect(breakReminder(open, [RULE], NOW)?.fireAt).toBe(NOW + 5000);
  });

  it("has nothing to remind when off the clock, on a break, or the rule is met", () => {
    expect(breakReminder(null, [RULE], NOW)).toBeNull();
    const onBreak = entry({
      clockIn: new Date(NOW - 60 * MIN).toISOString(),
      clockOut: null,
      breaks: [breakItem(new Date(NOW - 5 * MIN).toISOString(), null)],
    });
    expect(breakReminder(onBreak, [RULE], NOW)).toBeNull();
    const rested = entry({
      clockIn: new Date(NOW - 120 * MIN).toISOString(),
      clockOut: null,
      breaks: [breakItem(new Date(NOW - 90 * MIN).toISOString(), new Date(NOW - 55 * MIN).toISOString())],
    });
    expect(breakReminder(rested, [RULE], NOW)).toBeNull();
  });
});
