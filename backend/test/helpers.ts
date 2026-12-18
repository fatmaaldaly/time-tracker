import { loadEnv, type Env } from "../src/config/env.ts";

/** A valid environment for tests; no real Supabase is contacted. */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: "test",
    SUPABASE_URL: "http://127.0.0.1:56321",
    SUPABASE_ANON_KEY: "test-anon-key-0123456789",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key-0123456789",
    ...overrides,
  });
}
