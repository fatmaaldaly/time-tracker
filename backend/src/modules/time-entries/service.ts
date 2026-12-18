import {
  APP_TIME_ZONE,
  LATE_GRACE_MINUTES,
  type BreakRule,
  type CorrectTimeEntryBody,
  type CurrentClockResponse,
  type EntryStatus,
  type TimeEntry,
  type TimeEntryPage,
} from "@time-tracker/shared";
import { z } from "zod";
import { entryMetrics } from "../../domain/metrics.ts";
import { shiftForClockIn } from "../../domain/shift-match.ts";
import { addDays, dateInZone, localDayRange } from "../../domain/time.ts";
import { fromDbError } from "../../lib/db-errors.ts";
import { AppError, notFound } from "../../lib/errors.ts";
import { iso, isoOrNull, minutesBetween } from "../../lib/format.ts";
import type { Db } from "../../lib/supabase.ts";
import { SHIFT_SELECT, toShift, type ShiftRow } from "../shifts/service.ts";

const ENTRY_SELECT = `
  id, user_id, shift_id, clock_in, clock_out, status, corrected_at, correction_note, approved_at,
  breaks(id, start_at, end_at),
  shift:shifts!time_entries_shift_id_fkey(id, planned_start, planned_end, location),
  employee:profiles!time_entries_user_id_fkey(id, name),
  corrector:profiles!time_entries_corrected_by_fkey(id, name),
  approver:profiles!time_entries_approved_by_fkey(id, name)
`;

interface PersonRow {
  id: string;
  name: string;
}

interface EntryRow {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in: string;
  clock_out: string | null;
  status: EntryStatus;
  corrected_at: string | null;
  correction_note: string | null;
  approved_at: string | null;
  breaks: { id: string; start_at: string; end_at: string | null }[];
  shift: { id: string; planned_start: string; planned_end: string; location: string } | null;
  employee: PersonRow | null;
  corrector: PersonRow | null;
  approver: PersonRow | null;
}

export async function loadBreakRules(db: Db): Promise<BreakRule[]> {
  const { data, error } = await db
    .from("break_rules")
    .select("id, min_work_minutes, required_break_minutes")
    .order("min_work_minutes");
  if (error !== null) throw fromDbError(error, "Could not load the break rules");
  return data.map((rule) => ({
    id: rule.id,
    minWorkMinutes: rule.min_work_minutes,
    requiredBreakMinutes: rule.required_break_minutes,
  }));
}

function toTimeEntry(row: EntryRow, rules: readonly BreakRule[], now: Date): TimeEntry {
  const breaks = [...row.breaks].sort((a, b) => a.start_at.localeCompare(b.start_at));
  const clockOut = row.clock_out === null ? null : new Date(row.clock_out);
  const shift =
    row.shift === null ? null : { plannedStart: new Date(row.shift.planned_start), plannedEnd: new Date(row.shift.planned_end) };

  const metrics = entryMetrics(
    {
      clockIn: new Date(row.clock_in),
      clockOut,
      breaks: breaks.map((item) => ({
        startAt: new Date(item.start_at),
        endAt: item.end_at === null ? null : new Date(item.end_at),
      })),
    },
    shift,
    rules,
    now,
    LATE_GRACE_MINUTES,
  );

  const runningEnd = (clockOut ?? now).toISOString();
  return {
    id: row.id,
    userId: row.user_id,
    employee: row.employee,
    shift:
      row.shift === null
        ? null
        : {
            id: row.shift.id,
            plannedStart: iso(row.shift.planned_start),
            plannedEnd: iso(row.shift.planned_end),
            plannedMinutes: minutesBetween(row.shift.planned_start, row.shift.planned_end),
            location: row.shift.location,
          },
    clockIn: iso(row.clock_in),
    clockOut: isoOrNull(row.clock_out),
    status: row.status,
    breaks: breaks.map((item) => ({
      id: item.id,
      startAt: iso(item.start_at),
      endAt: isoOrNull(item.end_at),
      minutes: Math.max(0, minutesBetween(item.start_at, item.end_at ?? runningEnd)),
    })),
    correction:
      row.corrected_at === null
        ? null
        : { by: row.corrector, at: iso(row.corrected_at), note: row.correction_note ?? "" },
    approval: row.approved_at === null ? null : { by: row.approver, at: iso(row.approved_at) },
    metrics,
  };
}

/** One entry, as the caller may see it (RLS applies). */
export async function getEntry(db: Db, id: string, now: Date): Promise<TimeEntry> {
  const [rules, { data, error }] = await Promise.all([
    loadBreakRules(db),
    db.from("time_entries").select(ENTRY_SELECT).eq("id", id).maybeSingle().overrideTypes<EntryRow | null, { merge: false }>(),
  ]);
  if (error !== null) throw fromDbError(error, "Could not load the time entry");
  if (data === null) throw notFound("Time entry not found");
  return toTimeEntry(data, rules, now);
}

// --- Clock functions (supabase/migrations/*_clock_functions.sql) ---------------------------------

const rpcEntrySchema = z.object({ id: z.uuid() });

type ClockFunction =
  | { name: "clock_in" | "clock_out"; args?: undefined }
  | { name: "start_break" | "approve_time_entry"; args: { p_entry_id: string } }
  | { name: "end_break"; args: { p_break_id: string } }
  | {
      name: "correct_time_entry";
      args: { p_entry_id: string; p_clock_in: string; p_clock_out: string; p_note: string };
    };

/** Calls a clock function as the user, then returns the entry it changed. */
async function callClockFunction(db: Db, call: ClockFunction, failure: string): Promise<TimeEntry> {
  const { data, error } = call.args === undefined ? await db.rpc(call.name) : await db.rpc(call.name, call.args);
  if (error !== null) throw fromDbError(error, failure);
  const parsed = rpcEntrySchema.safeParse(data);
  if (!parsed.success) throw new AppError(500, failure, { cause: parsed.error });
  return getEntry(db, parsed.data.id, new Date());
}

export const clockIn = (db: Db) => callClockFunction(db, { name: "clock_in" }, "Could not clock in");

export const clockOut = (db: Db) => callClockFunction(db, { name: "clock_out" }, "Could not clock out");

export const startBreak = (db: Db, entryId: string) =>
  callClockFunction(db, { name: "start_break", args: { p_entry_id: entryId } }, "Could not start the break");

export const endBreak = (db: Db, breakId: string) =>
  callClockFunction(db, { name: "end_break", args: { p_break_id: breakId } }, "Could not end the break");

export const correctEntry = (db: Db, entryId: string, body: CorrectTimeEntryBody) =>
  callClockFunction(
    db,
    {
      name: "correct_time_entry",
      args: { p_entry_id: entryId, p_clock_in: body.clockIn, p_clock_out: body.clockOut, p_note: body.note },
    },
    "Could not correct the time entry",
  );

export const approveEntry = (db: Db, entryId: string) =>
  callClockFunction(db, { name: "approve_time_entry", args: { p_entry_id: entryId } }, "Could not approve the time entry");

// --- Reading ----------------------------------------------------------------------------------

export interface EntryFilters {
  page: number;
  pageSize: number;
  from?: string | undefined;
  to?: string | undefined;
  userId?: string | undefined;
  status?: EntryStatus | undefined;
  open?: boolean | undefined;
}

/** A page of entries, newest clock-in first. RLS limits employees to their own. */
export async function listEntries(db: Db, filters: EntryFilters, now: Date): Promise<TimeEntryPage> {
  let query = db.from("time_entries").select(ENTRY_SELECT, { count: "exact" });

  if (filters.from !== undefined || filters.to !== undefined) {
    const from = filters.from ?? "2000-01-01";
    const { start, end } = localDayRange(from, filters.to ?? addDays(dateInZone(now, APP_TIME_ZONE), 1), APP_TIME_ZONE);
    query = query.gte("clock_in", start.toISOString()).lt("clock_in", end.toISOString());
  }
  if (filters.userId !== undefined) query = query.eq("user_id", filters.userId);
  if (filters.status !== undefined) query = query.eq("status", filters.status);
  if (filters.open === true) query = query.is("clock_out", null);
  if (filters.open === false) query = query.not("clock_out", "is", null);

  const offset = (filters.page - 1) * filters.pageSize;
  const [rules, { data, error, count }] = await Promise.all([
    loadBreakRules(db),
    query
      .order("clock_in", { ascending: false })
      .order("id")
      .range(offset, offset + filters.pageSize - 1)
      .overrideTypes<EntryRow[], { merge: false }>(),
  ]);
  // Asking for a page past the end is not an error: it's an empty page.
  if (error !== null && error.code !== "PGRST103") throw fromDbError(error, "Could not load time entries");

  return {
    items: (data ?? []).map((row) => toTimeEntry(row, rules, now)),
    page: filters.page,
    pageSize: filters.pageSize,
    total: count ?? 0,
  };
}

/** The clock screen: the open entry, today's shift and the break rules. */
export async function currentClock(db: Db, userId: string, now: Date): Promise<CurrentClockResponse> {
  const today = dateInZone(now, APP_TIME_ZONE);
  const { start, end } = localDayRange(addDays(today, -1), addDays(today, 1), APP_TIME_ZONE);

  const [rules, openResult, shiftsResult] = await Promise.all([
    loadBreakRules(db),
    db
      .from("time_entries")
      .select(ENTRY_SELECT)
      .eq("user_id", userId)
      .is("clock_out", null)
      .maybeSingle()
      .overrideTypes<EntryRow | null, { merge: false }>(),
    db
      .from("shifts")
      .select(SHIFT_SELECT)
      .eq("user_id", userId)
      .gte("planned_start", start.toISOString())
      .lt("planned_start", end.toISOString())
      .overrideTypes<ShiftRow[], { merge: false }>(),
  ]);
  if (openResult.error !== null) throw fromDbError(openResult.error, "Could not load the current entry");
  if (shiftsResult.error !== null) throw fromDbError(shiftsResult.error, "Could not load today's shift");

  const entry = openResult.data === null ? null : toTimeEntry(openResult.data, rules, now);
  const candidates = shiftsResult.data.map((row) => ({
    row,
    plannedStart: new Date(row.planned_start),
    plannedEnd: new Date(row.planned_end),
    cancelledAt: row.cancelled_at === null ? null : new Date(row.cancelled_at),
  }));

  // While clocked in, show the shift the entry is linked to; otherwise the one a clock-in now would get.
  const linked = entry?.shift == null ? undefined : candidates.find((candidate) => candidate.row.id === entry.shift?.id);
  const match = entry === null ? shiftForClockIn(candidates, now, APP_TIME_ZONE) : (linked ?? null);

  return {
    entry,
    shift: match === null ? null : toShift(match.row),
    breakRules: rules,
    serverNow: now.toISOString(),
  };
}
