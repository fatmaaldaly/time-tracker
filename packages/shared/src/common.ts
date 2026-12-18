import { z } from "zod";

/** An ISO 8601 timestamp with an explicit offset, e.g. 2026-12-18T09:00:00.000Z. */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

/** A calendar date "YYYY-MM-DD", always meant in the app time zone (Africa/Cairo). */
export const dateSchema = z.iso.date();

export const uuidSchema = z.uuid();

export const idParamsSchema = z.object({ id: uuidSchema });
export type IdParams = z.infer<typeof idParamsSchema>;

/** Who someone is, as shown next to their data. */
export const personRefSchema = z.object({
  id: uuidSchema,
  name: z.string(),
});
export type PersonRef = z.infer<typeof personRefSchema>;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** A page of results. `total` counts every match, not just this page. */
export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  });
}

/** Query-string booleans: "true" / "false". */
export const queryBooleanSchema = z.enum(["true", "false"]).transform((value) => value === "true");

/**
 * GET /health. serverNow lets clients measure how far their own clock is off,
 * because every recorded time comes from the server.
 */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  serverNow: isoDateTimeSchema,
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const messageResponseSchema = z.object({ message: z.string() });
export type MessageResponse = z.infer<typeof messageResponseSchema>;
