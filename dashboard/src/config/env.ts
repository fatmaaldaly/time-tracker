import { z } from "zod";

/**
 * Public build-time configuration. VITE_* values end up in the browser bundle,
 * so nothing secret may ever go here (never the service-role key).
 */
const envSchema = z.object({
  VITE_API_URL: z.url().transform((url) => url.replace(/\/+$/, "")),
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(20),
});

export type DashboardEnv = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, unknown>): DashboardEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid dashboard configuration. Copy dashboard/.env.example to dashboard/.env and fill it in.\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
