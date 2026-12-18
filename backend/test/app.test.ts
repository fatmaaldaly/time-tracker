import { afterAll, describe, expect, it } from "vitest";
import { errorResponseSchema, healthResponseSchema } from "@time-tracker/shared";
import { buildApp } from "../src/app.ts";
import { testEnv } from "./helpers.ts";

const app = buildApp(testEnv());
afterAll(() => app.close());

describe("GET /health", () => {
  it("returns the server time", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.parse(response.json()).status).toBe("ok");
  });
});

describe("error format", () => {
  it("answers unknown routes with { statusCode, error, message }", async () => {
    const response = await app.inject({ method: "GET", url: "/nope" });
    expect(response.statusCode).toBe(404);
    expect(errorResponseSchema.parse(response.json())).toEqual({
      statusCode: 404,
      error: "Not Found",
      message: "Route GET /nope not found",
    });
  });
});
