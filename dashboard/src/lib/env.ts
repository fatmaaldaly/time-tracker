import { parseEnv } from "@/config/env.ts";

/** Checked once at start-up: a missing value fails loudly instead of halfway through a request. */
export const env = parseEnv(import.meta.env);
