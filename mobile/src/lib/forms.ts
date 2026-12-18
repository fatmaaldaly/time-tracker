import type { z } from "zod";

export type FieldErrors<T> = Partial<Record<keyof T & string, string>>;

/**
 * Checks form values with the same Zod schema the API uses, and returns either the cleaned data
 * or the first message for each field.
 */
export function validate<S extends z.ZodType<Record<string, unknown>>>(
  schema: S,
  values: unknown,
): { data: z.output<S>; errors: null } | { data: null; errors: FieldErrors<z.output<S>> } {
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data, errors: null };

  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && errors[field] === undefined) errors[field] = issue.message;
  }
  return { data: null, errors: errors as FieldErrors<z.output<S>> };
}
