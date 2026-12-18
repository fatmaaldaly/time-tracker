/**
 * HTTP-level checks that need no database: health, the error format, authentication and role
 * checks, and request validation (which runs before any handler touches Supabase).
 */
import { errorResponseSchema, healthResponseSchema } from "@time-tracker/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { testEnv, testToken } from "./helpers.ts";

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp(testEnv());
});
afterAll(() => app.close());

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe("GET /health", () => {
  it("returns the server time", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.parse(response.json()).status).toBe("ok");
  });
});

describe("error format", () => {
  it("answers unknown routes with { statusCode, error, message }", async () => {
    const response = await app.inject({ method: "GET", url: "/nope?x=1" });
    expect(response.statusCode).toBe(404);
    expect(errorResponseSchema.parse(response.json())).toEqual({
      statusCode: 404,
      error: "Not Found",
      message: "Route GET /nope not found",
    });
  });

  it("explains validation errors", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "not-an-email", password: "" },
    });
    expect(response.statusCode).toBe(400);
    const body = errorResponseSchema.parse(response.json());
    expect(body.error).toBe("Bad Request");
    expect(body.message).toMatch(/email/i);
  });
});

describe("authentication", () => {
  it("rejects requests without a token", async () => {
    const response = await app.inject({ method: "GET", url: "/time-entries/my" });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ message: "Missing bearer token" });
  });

  it("rejects a token signed with another key", async () => {
    const token = await testToken({ secret: "another-secret-that-is-at-least-32-characters" });
    const response = await app.inject({ method: "GET", url: "/time-entries/my", headers: bearer(token) });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ message: "Invalid token" });
  });

  it("tells the user when the session has expired", async () => {
    const token = await testToken({ expiresIn: "-1m" });
    const response = await app.inject({ method: "GET", url: "/auth/me", headers: bearer(token) });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ message: "Your session has expired. Please sign in again." });
  });

  it("protects the employee's own report", async () => {
    const response = await app.inject({ method: "GET", url: "/reports/my?from=2026-12-01&to=2026-12-07" });
    expect(response.statusCode).toBe(401);
  });

  it("rejects a token without the role claim", async () => {
    const token = await testToken({ role: null });
    const response = await app.inject({ method: "GET", url: "/auth/me", headers: bearer(token) });
    expect(response.statusCode).toBe(401);
  });
});

describe("role checks", () => {
  const managerRoutes = [
    { method: "GET", url: "/time-entries" },
    { method: "GET", url: "/shifts" },
    { method: "POST", url: "/shifts" },
    { method: "PATCH", url: "/shifts/00000000-0000-4000-8000-000000000001" },
    { method: "PATCH", url: "/time-entries/00000000-0000-4000-8000-000000000001" },
    { method: "PATCH", url: "/time-entries/00000000-0000-4000-8000-000000000001/approve" },
    { method: "GET", url: "/reports/summary?from=2026-12-01&to=2026-12-07" },
    { method: "GET", url: "/reports/export?from=2026-12-01&to=2026-12-07" },
    { method: "GET", url: "/employees" },
  ] as const;

  it.each(managerRoutes)("forbids employees: $method $url", async ({ method, url }) => {
    const token = await testToken({ role: "employee" });
    const response = await app.inject({ method, url, headers: bearer(token), payload: {} });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: "Forbidden", message: "Managers and admins only" });
  });

  it("lets a manager through to validation", async () => {
    const token = await testToken({ role: "manager" });
    const response = await app.inject({
      method: "POST",
      url: "/shifts",
      headers: bearer(token),
      payload: { userId: "not-a-uuid", plannedStart: "tomorrow", location: "" },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe("request validation", () => {
  it("requires a note to correct an entry", async () => {
    const token = await testToken({ role: "admin" });
    const response = await app.inject({
      method: "PATCH",
      url: "/time-entries/00000000-0000-4000-8000-000000000001",
      headers: bearer(token),
      payload: { clockIn: "2026-12-01T07:00:00.000Z", clockOut: "2026-12-01T15:00:00.000Z", note: "   " },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ message: string }>().message).toMatch(/note/);
  });

  it("rejects a shift that ends before it starts", async () => {
    const token = await testToken({ role: "manager" });
    const response = await app.inject({
      method: "POST",
      url: "/shifts",
      headers: bearer(token),
      payload: {
        userId: "00000000-0000-4000-8000-000000000001",
        plannedStart: "2026-12-20T15:00:00.000Z",
        plannedEnd: "2026-12-20T07:00:00.000Z",
        location: "HQ",
      },
    });
    expect(response.statusCode).toBe(400);
  });

  it("rejects a report range that is upside down", async () => {
    const token = await testToken({ role: "manager" });
    const response = await app.inject({
      method: "GET",
      url: "/reports/summary?from=2026-12-10&to=2026-12-01",
      headers: bearer(token),
    });
    expect(response.statusCode).toBe(400);
  });

  it("rejects malformed ids", async () => {
    const token = await testToken();
    const response = await app.inject({ method: "PATCH", url: "/breaks/123/end", headers: bearer(token) });
    expect(response.statusCode).toBe(400);
  });
});
