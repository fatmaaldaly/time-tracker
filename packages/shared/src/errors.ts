import { z } from "zod";

/** The one error shape every API route returns. */
export const errorResponseSchema = z.object({
  statusCode: z.number().int().min(400).max(599),
  error: z.string().min(1),
  message: z.string(),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
