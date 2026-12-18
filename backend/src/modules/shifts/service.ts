import { APP_TIME_ZONE, WEEK_STARTS_ON, type CreateShiftBody, type Shift, type UpdateShiftBody } from "@time-tracker/shared";
import { addDays, dateInZone, localDayRange, startOfWeek } from "../../domain/time.ts";
import { fromDbError } from "../../lib/db-errors.ts";
import { notFound } from "../../lib/errors.ts";
import { iso, isoOrNull, minutesBetween } from "../../lib/format.ts";
import type { Db } from "../../lib/supabase.ts";

export const SHIFT_SELECT =
  "id, user_id, planned_start, planned_end, location, cancelled_at, employee:profiles!shifts_user_id_fkey(id, name)";

export interface ShiftRow {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  cancelled_at: string | null;
  employee: { id: string; name: string } | null;
}

export function toShift(row: ShiftRow): Shift {
  return {
    id: row.id,
    userId: row.user_id,
    employee: row.employee,
    plannedStart: iso(row.planned_start),
    plannedEnd: iso(row.planned_end),
    plannedMinutes: minutesBetween(row.planned_start, row.planned_end),
    location: row.location,
    cancelledAt: isoOrNull(row.cancelled_at),
  };
}

const SHIFT_ERRORS = {
  "23P01": "This shift overlaps another shift of the same employee",
  "23503": "This employee doesn't exist",
  "23514": "The shift must end after it starts and last at most 16 hours",
};

async function listShifts(db: Db, from: string, to: string, userId: string | undefined): Promise<Shift[]> {
  const { start, end } = localDayRange(from, to, APP_TIME_ZONE);
  let query = db
    .from("shifts")
    .select(SHIFT_SELECT)
    .gte("planned_start", start.toISOString())
    .lt("planned_start", end.toISOString())
    .order("planned_start")
    .limit(1000);
  if (userId !== undefined) query = query.eq("user_id", userId);

  const { data, error } = await query.overrideTypes<ShiftRow[], { merge: false }>();
  if (error !== null) throw fromDbError(error, "Could not load shifts");
  return data.map(toShift);
}

/** The signed-in employee's shifts. Defaults to today until 14 days ahead. */
export function listMyShifts(db: Db, userId: string, query: { from?: string | undefined; to?: string | undefined }, now: Date) {
  const from = query.from ?? dateInZone(now, APP_TIME_ZONE);
  const to = query.to ?? addDays(from, 14);
  return listShifts(db, from, to, userId);
}

/** Everyone's shifts for a week (any day of it) or a date range. Defaults to this week. */
export function listAllShifts(
  db: Db,
  query: { userId?: string | undefined; week?: string | undefined; from?: string | undefined; to?: string | undefined },
  now: Date,
) {
  if (query.from !== undefined || query.to !== undefined) {
    const from = query.from ?? query.to ?? dateInZone(now, APP_TIME_ZONE);
    return listShifts(db, from, query.to ?? addDays(from, 6), query.userId);
  }
  const weekStart = startOfWeek(query.week ?? dateInZone(now, APP_TIME_ZONE), WEEK_STARTS_ON);
  return listShifts(db, weekStart, addDays(weekStart, 6), query.userId);
}

export async function createShift(db: Db, body: CreateShiftBody): Promise<Shift> {
  const { data, error } = await db
    .from("shifts")
    .insert({
      user_id: body.userId,
      planned_start: body.plannedStart,
      planned_end: body.plannedEnd,
      location: body.location,
    })
    .select(SHIFT_SELECT)
    .single()
    .overrideTypes<ShiftRow, { merge: false }>();
  if (error !== null) throw fromDbError(error, "Could not create the shift", SHIFT_ERRORS);
  return toShift(data);
}

export async function updateShift(db: Db, id: string, body: UpdateShiftBody, now: Date): Promise<Shift> {
  const changes: { planned_start?: string; planned_end?: string; location?: string; cancelled_at?: string | null } = {};
  if (body.plannedStart !== undefined) changes.planned_start = body.plannedStart;
  if (body.plannedEnd !== undefined) changes.planned_end = body.plannedEnd;
  if (body.location !== undefined) changes.location = body.location;
  if (body.cancelled !== undefined) changes.cancelled_at = body.cancelled ? now.toISOString() : null;

  const { data, error } = await db
    .from("shifts")
    .update(changes)
    .eq("id", id)
    .select(SHIFT_SELECT)
    .maybeSingle()
    .overrideTypes<ShiftRow | null, { merge: false }>();
  if (error !== null) throw fromDbError(error, "Could not update the shift", SHIFT_ERRORS);
  if (data === null) throw notFound("Shift not found");
  return toShift(data);
}
