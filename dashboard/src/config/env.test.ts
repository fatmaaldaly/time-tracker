import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.ts";

const valid = {
  VITE_API_URL: "http://localhost:3000/",
  VITE_SUPABASE_URL: "http://127.0.0.1:56321",
  VITE_SUPABASE_ANON_KEY: "test-anon-key-0123456789",
};

describe("parseEnv", () => {
  it("trims the trailing slash from the API URL", () => {
    expect(parseEnv(valid).VITE_API_URL).toBe("http://localhost:3000");
  });

  it("explains how to fix a missing value", () => {
    expect(() => parseEnv({ ...valid, VITE_API_URL: undefined })).toThrow(/dashboard\/.env.example/);
  });
});
