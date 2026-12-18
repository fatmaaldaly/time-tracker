import { SignJWT } from "jose";
import type { Role } from "@time-tracker/shared";
import { loadEnv, type Env } from "../../src/config/env.ts";

export const TEST_SUPABASE_URL = "http://127.0.0.1:56321";
export const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters";

/** A valid environment for unit tests; no real Supabase is contacted. */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: "test",
    SUPABASE_URL: TEST_SUPABASE_URL,
    SUPABASE_ANON_KEY: "test-anon-key-0123456789",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key-0123456789",
    SUPABASE_JWT_SECRET: TEST_JWT_SECRET,
    ...overrides,
  });
}

/** Signs a token the way Supabase Auth does (HS256 variant), for testEnv(). */
export async function testToken(options: { role?: Role | null; expiresIn?: string; secret?: string } = {}): Promise<string> {
  const claims: Record<string, unknown> = { role: "authenticated", email: "test@example.com" };
  if (options.role !== null) claims.user_role = options.role ?? "employee";
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("00000000-0000-4000-8000-000000000001")
    .setIssuer(`${TEST_SUPABASE_URL}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h")
    .sign(new TextEncoder().encode(options.secret ?? TEST_JWT_SECRET));
}

export const date = (iso: string): Date => new Date(iso);
