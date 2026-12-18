import { createClient } from "@supabase/supabase-js";
import { env } from "./env.ts";

/**
 * Used only to sign in and keep the session. All data goes through the API, which checks the
 * manager/admin role and runs every query as this user, so RLS applies.
 */
export const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
