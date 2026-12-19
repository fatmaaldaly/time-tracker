import { createClient } from "@supabase/supabase-js";
import { env } from "./env.ts";

/**
 * Used to sign in, keep the session, and listen for live changes (Realtime, also under RLS). All data
 * goes through the API, which checks the manager/admin role and runs every query as this user, so RLS
 * applies.
 */
export const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
