import { healthResponseSchema, messageResponseSchema } from "@time-tracker/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest, buildUrl, errorMessage, NETWORK_ERROR_MESSAGE } from "@/lib/api";
import { isExpired, msUntilExpiry, parseStoredSession } from "@/lib/session";
import { validate } from "@/lib/forms";
import { loginBodySchema } from "@time-tracker/shared";

const BASE = "http://api.test";

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(body === undefined ? "" : JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("sends the token and parses the answer with the shared schema", async () => {
    const fetchMock = mockFetch(200, { status: "ok", serverNow: "2026-12-18T10:00:00.000Z" });
    const result = await apiRequest(BASE, "/health", { schema: healthResponseSchema, token: "abc" });

    expect(result.status).toBe("ok");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/health");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer abc");
  });

  it("sends JSON bodies", async () => {
    const fetchMock = mockFetch(202, { message: "Sent" });
    await apiRequest(BASE, "/auth/forgot-password", {
      method: "POST",
      body: { email: "omar@example.com" },
      schema: messageResponseSchema,
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"email":"omar@example.com"}');
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json");
  });

  it("passes on the API's own error message", async () => {
    mockFetch(409, { statusCode: 409, error: "Conflict", message: "You are already clocked in" });
    const error = await apiRequest(BASE, "/time-entries/clock-in", { method: "POST", schema: messageResponseSchema }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 409, message: "You are already clocked in" });
  });

  it("explains a missing connection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Network request failed"))));
    const error = await apiRequest(BASE, "/health", { schema: healthResponseSchema }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ statusCode: 0, message: NETWORK_ERROR_MESSAGE });
  });

  it("refuses an answer of the wrong shape", async () => {
    mockFetch(200, { status: "fine" });
    const error = await apiRequest(BASE, "/health", { schema: healthResponseSchema }).catch((caught: unknown) => caught);
    expect(errorMessage(error)).toMatch(/didn't expect/);
  });

  it("builds query strings and skips empty values", () => {
    expect(buildUrl(BASE, "/shifts/my", { from: "2026-12-18", to: undefined, page: 2 })).toBe(
      "http://api.test/shifts/my?from=2026-12-18&page=2",
    );
  });
});

describe("sessions", () => {
  const session = { accessToken: "token", tokenType: "bearer" as const, expiresAt: 1_800_000_000 };

  it("ends a little before the token expires", () => {
    expect(isExpired(session, session.expiresAt * 1000 - 60_000)).toBe(false);
    expect(isExpired(session, session.expiresAt * 1000 - 5_000)).toBe(true);
    expect(msUntilExpiry(session, session.expiresAt * 1000 - 70_000)).toBe(60_000);
  });

  it("ignores a damaged stored session", () => {
    expect(parseStoredSession(JSON.stringify(session))).toEqual(session);
    expect(parseStoredSession("{not json")).toBeNull();
    expect(parseStoredSession(JSON.stringify({ accessToken: 1 }))).toBeNull();
    expect(parseStoredSession(null)).toBeNull();
  });
});

describe("validate", () => {
  it("uses the API's own rules and messages", () => {
    expect(validate(loginBodySchema, { email: "nope", password: "" }).errors).toEqual({
      email: "Enter a valid email address",
      password: "Password is required",
    });
    expect(validate(loginBodySchema, { email: " Omar@Example.com ", password: "x" }).data).toEqual({
      email: "omar@example.com",
      password: "x",
    });
  });
});
