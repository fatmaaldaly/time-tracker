import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env.ts";
import { testEnv } from "./helpers.ts";

describe("loadEnv", () => {
  it("applies defaults and splits CORS origins", () => {
    const env = testEnv({ CORS_ORIGINS: "http://localhost:5173, http://192.168.1.20:5173 ," });
    expect(env.PORT).toBe(3000);
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:5173", "http://192.168.1.20:5173"]);
  });

  it("treats empty values as not set", () => {
    expect(testEnv({ SUPABASE_JWT_SECRET: "", PASSWORD_RESET_REDIRECT_URL: "" }).SUPABASE_JWT_SECRET).toBeUndefined();
  });

  it("fails fast and names the missing variable", () => {
    expect(() => loadEnv({ NODE_ENV: "test" })).toThrow(/SUPABASE_URL/);
  });
});
