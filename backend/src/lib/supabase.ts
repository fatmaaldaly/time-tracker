import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env } from "../config/env.ts";
import type { Database } from "../types/database.ts";

export type Db = SupabaseClient<Database>;

const serverAuthOptions = {
  autoRefreshToken: false,
  persistSession: false,
  detectSessionInUrl: false,
} as const;

/**
 * Bypasses RLS. Used only for what users may not do themselves, always after Fastify has checked
 * the caller: Auth admin calls, Storage uploads and signed URLs. It can't write time entries or
 * breaks at all (see the RLS migration).
 */
export function createServiceClient(env: Env): Db {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: serverAuthOptions });
}

/**
 * Anonymous client for the public auth endpoints (sign-up, sign-in, password reset).
 * Create one per call: sign-in stores the session on the client instance, so a shared
 * instance could leak one user's session into another request.
 */
export function createAnonClient(env: Env): Db {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: serverAuthOptions });
}

/** Acts as the signed-in user: every query runs under their JWT, so Postgres RLS applies. */
export function createUserClient(env: Env, accessToken: string): Db {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    accessToken: () => Promise.resolve(accessToken),
  });
}

/** PostgREST returns at most this many rows per request (supabase/config.jsonc `max_rows`). */
export const PAGE_LIMIT = 1000;

/** Reads every row of a query, PAGE_LIMIT at a time. `page(from, to)` must order the rows. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>,
  onError: (error: { code?: string; message: string }) => Error,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_LIMIT) {
    const { data, error } = await page(from, from + PAGE_LIMIT - 1);
    if (error !== null) throw onError(error);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_LIMIT) return rows;
  }
}
