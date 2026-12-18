import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

  SUPABASE_URL: z.url(),
  // How phones and browsers reach Supabase when that differs from SUPABASE_URL, e.g. the PC's
  // LAN IP during local development. Only signed Storage links use it.
  SUPABASE_PUBLIC_URL: z.url().optional(),
  SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  // Only for projects still on the legacy shared JWT secret (HS256).
  // Leave empty to verify tokens against the project's public signing keys (JWKS).
  SUPABASE_JWT_SECRET: z.string().min(32).optional(),

  // Comma-separated list of browser origins allowed to call the API (the dashboard).
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),
  // Where the password reset email links to. Optional: Supabase falls back to its Site URL.
  PASSWORD_RESET_REDIRECT_URL: z.url().optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Parses and validates the environment once at startup; fails fast with a readable message. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Treat empty strings as "not set" so optional values can be left blank in .env.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
