/**
 * End-to-end tests against a real Supabase (the local Docker stack), seeded with `npm run seed`.
 * Run with: npm run test:integration   (reads backend/.env)
 *
 * They register a throwaway employee, so the demo accounts are left alone, and delete it at the end.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import {
  currentClockResponseSchema,
  dateInZone,
  errorResponseSchema,
  profileSchema,
  reportSummarySchema,
  shiftSchema,
  timeEntryPageSchema,
  timeEntryResponseSchema,
  type Shift,
  type TimeEntry,
} from "@time-tracker/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { loadEnv } from "../../src/config/env.ts";
import { AVATARS_BUCKET, EXPORTS_BUCKET } from "../../src/lib/storage.ts";
import { createServiceClient } from "../../src/lib/supabase.ts";

const envFile = new URL("../../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = { ...loadEnv(), NODE_ENV: "test" as const };
const service = createServiceClient(env);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

let app: FastifyInstance;
let employee: { id: string; token: string; email: string };
let managerToken: string;
let managerId: string;
let shift: Shift;
let entry: TimeEntry;
const exportPaths: string[] = [];

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function login(email: string, password: string): Promise<{ token: string; id: string }> {
  const response = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
  expect(response.statusCode, response.body).toBe(200);
  const body = response.json<{ session: { accessToken: string }; user: { id: string } }>();
  return { token: body.session.accessToken, id: body.user.id };
}

beforeAll(async () => {
  app = await buildApp(env);
  const manager = await login("manager@example.com", process.env.SEED_ADMIN_PASSWORD ?? "");
  managerToken = manager.token;
  managerId = manager.id;
});

afterAll(async () => {
  if (employee !== undefined) {
    await service.storage.from(AVATARS_BUCKET).remove([`${employee.id}/avatar.png`]);
    // Deleting the auth user cascades to the profile, shifts, entries and breaks.
    await service.auth.admin.deleteUser(employee.id);
  }
  if (exportPaths.length > 0) await service.storage.from(EXPORTS_BUCKET).remove(exportPaths);
  await app?.close();
});

describe("employee time clock, end to end", () => {
  it("registers an employee", async () => {
    const email = `it-${randomUUID()}@example.com`;
    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Integration Tester", email, password: "Integration#2026" },
    });
    expect(response.statusCode, response.body).toBe(201);
    const body = response.json<{ user: { id: string; role: string }; session: { accessToken: string } }>();
    expect(body.user.role).toBe("employee");
    employee = { id: body.user.id, token: body.session.accessToken, email };
  });

  it("refuses a second account with the same email", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Again", email: employee.email, password: "Integration#2026" },
    });
    expect(response.statusCode).toBe(409);
  });

  it("lets a manager plan a shift that started 30 minutes ago", async () => {
    const start = new Date(Date.now() - 30 * 60_000);
    const response = await app.inject({
      method: "POST",
      url: "/shifts",
      headers: auth(managerToken),
      payload: {
        userId: employee.id,
        plannedStart: start.toISOString(),
        plannedEnd: new Date(start.getTime() + 8 * 3_600_000).toISOString(),
        location: "Integration Branch",
      },
    });
    expect(response.statusCode, response.body).toBe(201);
    shift = shiftSchema.parse(response.json());
    expect(shift.employee?.name).toBe("Integration Tester");
  });

  it("refuses an overlapping shift with a clear message", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/shifts",
      headers: auth(managerToken),
      payload: {
        userId: employee.id,
        plannedStart: new Date(Date.parse(shift.plannedStart) + 3_600_000).toISOString(),
        plannedEnd: new Date(Date.parse(shift.plannedEnd) + 3_600_000).toISOString(),
        location: "Elsewhere",
      },
    });
    expect(response.statusCode).toBe(409);
    expect(errorResponseSchema.parse(response.json()).message).toBe("This shift overlaps another shift of the same employee");
  });

  it("shows the employee today's shift and the break rule before clocking in", async () => {
    const response = await app.inject({ method: "GET", url: "/time-entries/current", headers: auth(employee.token) });
    expect(response.statusCode, response.body).toBe(200);
    const body = currentClockResponseSchema.parse(response.json());
    expect(body.entry).toBeNull();
    expect(body.shift?.id).toBe(shift.id);
    expect(body.breakRules).toContainEqual(expect.objectContaining({ minWorkMinutes: 360, requiredBreakMinutes: 30 }));

    const mine = await app.inject({ method: "GET", url: "/shifts/my", headers: auth(employee.token) });
    expect(mine.json<Shift[]>().map((item) => item.id)).toContain(shift.id);
  });

  it("clocks in, linked to the shift, and refuses a second clock-in", async () => {
    const response = await app.inject({ method: "POST", url: "/time-entries/clock-in", headers: auth(employee.token) });
    expect(response.statusCode, response.body).toBe(201);
    entry = timeEntryResponseSchema.parse(response.json()).entry;
    expect(entry.shift?.id).toBe(shift.id);
    expect(entry.status).toBe("pending");
    expect(entry.metrics.isLate).toBe(true); // the shift started 30 minutes ago

    const again = await app.inject({ method: "POST", url: "/time-entries/clock-in", headers: auth(employee.token) });
    expect(again.statusCode).toBe(409);
    expect(errorResponseSchema.parse(again.json())).toEqual({
      statusCode: 409,
      error: "Conflict",
      message: "You are already clocked in",
    });
  });

  it("starts and ends a break", async () => {
    const started = await app.inject({ method: "POST", url: `/time-entries/${entry.id}/breaks`, headers: auth(employee.token) });
    expect(started.statusCode, started.body).toBe(201);
    const running = timeEntryResponseSchema.parse(started.json()).entry.breaks;
    expect(running).toHaveLength(1);
    expect(running[0]?.endAt).toBeNull();

    const ended = await app.inject({ method: "PATCH", url: `/breaks/${running[0]?.id}/end`, headers: auth(employee.token) });
    expect(ended.statusCode, ended.body).toBe(200);
    expect(timeEntryResponseSchema.parse(ended.json()).entry.breaks[0]?.endAt).not.toBeNull();
  });

  it("clocks out during a break (the break ends at the clock-out) and lists the entry in history", async () => {
    const started = await app.inject({ method: "POST", url: `/time-entries/${entry.id}/breaks`, headers: auth(employee.token) });
    expect(started.statusCode, started.body).toBe(201);

    const response = await app.inject({ method: "POST", url: "/time-entries/clock-out", headers: auth(employee.token) });
    expect(response.statusCode, response.body).toBe(200);
    entry = timeEntryResponseSchema.parse(response.json()).entry;
    expect(entry.clockOut).not.toBeNull();
    expect(entry.breaks.at(-1)?.endAt).toBe(entry.clockOut);

    const history = await app.inject({ method: "GET", url: "/time-entries/my", headers: auth(employee.token) });
    const page = timeEntryPageSchema.parse(history.json());
    expect(page.total).toBe(1);
    expect(page.items[0]?.id).toBe(entry.id);
  });

  it("keeps employees out of the manager routes", async () => {
    const response = await app.inject({ method: "GET", url: "/time-entries", headers: auth(employee.token) });
    expect(response.statusCode).toBe(403);
  });

  it("uploads an avatar and returns a signed link", async () => {
    const boundary = `----test${randomUUID()}`;
    const head = `--${boundary}\r\nContent-Disposition: form-data; name="avatar"; filename="me.png"\r\nContent-Type: image/png\r\n\r\n`;
    const response = await app.inject({
      method: "POST",
      url: "/profile/avatar",
      headers: { ...auth(employee.token), "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([Buffer.from(head), PNG, Buffer.from(`\r\n--${boundary}--\r\n`)]),
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(profileSchema.parse(response.json()).avatarUrl).toMatch(/\/storage\/v1\/object\/sign\/avatars\//);
  });
});

describe("manager review, end to end", () => {
  it("finds the entry with the employee's name", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/time-entries?userId=${employee.id}&status=pending`,
      headers: auth(managerToken),
    });
    const page = timeEntryPageSchema.parse(response.json());
    expect(page.items.map((item) => item.id)).toEqual([entry.id]);
    expect(page.items[0]?.employee?.name).toBe("Integration Tester");
  });

  // The clock-out goes back unchanged, to the millisecond, while the last break ended at it.
  it("corrects the clock-in with a note", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/time-entries/${entry.id}`,
      headers: auth(managerToken),
      payload: { clockIn: shift.plannedStart, clockOut: entry.clockOut, note: "Was at the gate on time; badge reader was down." },
    });
    expect(response.statusCode, response.body).toBe(200);
    const corrected = timeEntryResponseSchema.parse(response.json()).entry;
    expect(corrected.status).toBe("corrected");
    expect(corrected.correction).toMatchObject({ by: { id: managerId }, note: "Was at the gate on time; badge reader was down." });
    expect(corrected.metrics.isLate).toBe(false);
  });

  it("approves it", async () => {
    const response = await app.inject({ method: "PATCH", url: `/time-entries/${entry.id}/approve`, headers: auth(managerToken) });
    expect(response.statusCode, response.body).toBe(200);
    expect(timeEntryResponseSchema.parse(response.json()).entry.status).toBe("approved");
  });

  it("reports the day's hours for the employee", async () => {
    const today = dateInZone(new Date(), "Africa/Cairo");
    const response = await app.inject({
      method: "GET",
      url: `/reports/summary?from=${today}&to=${today}&groupBy=day&userId=${employee.id}`,
      headers: auth(managerToken),
    });
    expect(response.statusCode, response.body).toBe(200);
    const report = reportSummarySchema.parse(response.json());
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toMatchObject({ name: "Integration Tester", entries: 1, lateArrivals: 0, plannedMinutes: 480 });
    expect(report.rows[0]?.workedMinutes).toBeGreaterThanOrEqual(29);
  });

  it("gives the employee their own report only, even when asked for someone else", async () => {
    const today = dateInZone(new Date(), "Africa/Cairo");
    const response = await app.inject({
      method: "GET",
      url: `/reports/my?from=${today}&to=${today}&groupBy=week&userId=${managerId}`,
      headers: auth(employee.token),
    });
    expect(response.statusCode, response.body).toBe(200);
    const report = reportSummarySchema.parse(response.json());
    expect(report.rows.map((row) => row.userId)).toEqual([employee.id]);
    expect(report.rows[0]).toMatchObject({ entries: 1, plannedMinutes: 480 });
    expect(report.rows[0]?.weeklyOvertimeMinutes).not.toBeNull();
  });

  it("exports the weekly report as CSV and keeps a copy in Storage", async () => {
    const today = dateInZone(new Date(), "Africa/Cairo");
    const response = await app.inject({
      method: "GET",
      url: `/reports/export?from=${today}&to=${today}&groupBy=week`,
      headers: auth(managerToken),
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/csv/);
    expect(response.body).toContain("Integration Tester");

    const path = String(response.headers["x-export-path"]);
    exportPaths.push(path);
    expect(path.startsWith(`${managerId}/time-report_`)).toBe(true);
    const { data } = await service.storage.from(EXPORTS_BUCKET).download(path);
    // Compare bytes: Blob.text() would drop the UTF-8 byte-order mark the CSV starts with.
    expect(Buffer.from(await (data as Blob).arrayBuffer()).equals(response.rawPayload)).toBe(true);
  });

  it("cancels the shift", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/shifts/${shift.id}`,
      headers: auth(managerToken),
      payload: { cancelled: true },
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(shiftSchema.parse(response.json()).cancelledAt).not.toBeNull();
  });

  it("can't approve its own entries", async () => {
    // The manager has no entries of their own in the seed; clock them in and out quickly.
    await app.inject({ method: "POST", url: "/time-entries/clock-in", headers: auth(managerToken) });
    const out = await app.inject({ method: "POST", url: "/time-entries/clock-out", headers: auth(managerToken) });
    const own = timeEntryResponseSchema.parse(out.json()).entry;

    const response = await app.inject({ method: "PATCH", url: `/time-entries/${own.id}/approve`, headers: auth(managerToken) });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ message: "You can't approve your own time entry" });

    await deleteEntryAsOwner(own.id);
  });
});

/**
 * Test cleanup for the manager's own entry. Time entries can't be deleted through the API or
 * even with the service role (see the RLS migration), so connect to Postgres directly.
 */
async function deleteEntryAsOwner(id: string): Promise<void> {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("delete from public.time_entries where id = $1", [id]);
  } finally {
    await client.end();
  }
}
