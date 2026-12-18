import { describe, expect, it } from "vitest";
import { errorResponseSchema, healthResponseSchema, isDashboardRole, roleSchema } from "../src/index.ts";

describe("roles", () => {
  it("accepts the three roles and rejects anything else", () => {
    expect(roleSchema.parse("employee")).toBe("employee");
    expect(roleSchema.safeParse("owner").success).toBe(false);
  });

  it("lets managers and admins into the dashboard, not employees", () => {
    expect(isDashboardRole("admin")).toBe(true);
    expect(isDashboardRole("manager")).toBe(true);
    expect(isDashboardRole("employee")).toBe(false);
  });
});

describe("errorResponseSchema", () => {
  it("accepts the standard error shape", () => {
    const body = { statusCode: 404, error: "Not Found", message: "Route GET /nope not found" };
    expect(errorResponseSchema.parse(body)).toEqual(body);
  });

  it("rejects success status codes", () => {
    expect(errorResponseSchema.safeParse({ statusCode: 200, error: "OK", message: "" }).success).toBe(false);
  });
});

describe("healthResponseSchema", () => {
  it("requires an ISO timestamp with an offset", () => {
    expect(healthResponseSchema.safeParse({ status: "ok", serverNow: "2026-12-18T09:00:00.000Z" }).success).toBe(true);
    expect(healthResponseSchema.safeParse({ status: "ok", serverNow: "2026-12-18 09:00" }).success).toBe(false);
  });
});
