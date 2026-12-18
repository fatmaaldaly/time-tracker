import { z } from "zod";

/** An ISO 8601 timestamp with an explicit offset, e.g. 2026-12-18T09:00:00.000Z. */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const uuidSchema = z.uuid();

export const idParamsSchema = z.object({ id: uuidSchema });
export type IdParams = z.infer<typeof idParamsSchema>;

/**
 * GET /health. serverNow lets clients measure how far their own clock is off,
 * because every recorded time comes from the server.
 */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  serverNow: isoDateTimeSchema,
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
