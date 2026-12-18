import { AppError } from "./errors.ts";

interface DbErrorLike {
  code?: string | undefined;
  message: string;
}

/**
 * SQLSTATE → HTTP status.
 * TTxxx codes are raised by our own SQL functions (see supabase/migrations) and carry messages
 * written for end users; everything else gets a generic message so database internals never
 * leak to the client.
 */
const STATUS_BY_CODE: Readonly<Record<string, number>> = {
  TT401: 401,
  TT403: 403,
  TT404: 404,
  TT409: 409,
  TT422: 422,
  "23505": 409, // unique_violation
  "23P01": 409, // exclusion_violation (overlapping times)
  "23503": 422, // foreign_key_violation
  "23514": 422, // check_violation
  "22P02": 400, // invalid_text_representation
  "22007": 400, // invalid_datetime_format
  "42501": 403, // insufficient_privilege (RLS / grants)
  PGRST116: 404, // .single() matched no rows
};

const GENERIC_MESSAGE: Readonly<Record<number, string>> = {
  400: "Invalid request",
  403: "You do not have permission to do this",
  404: "Not found",
  409: "This conflicts with existing data",
  422: "The data is not valid",
};

export interface DbErrorMessages {
  /** Message for a specific SQLSTATE, e.g. { "23P01": "This shift overlaps another one" }. */
  [code: string]: string;
}

export function fromDbError(
  error: DbErrorLike,
  fallbackMessage = "Database request failed",
  messages: DbErrorMessages = {},
): AppError {
  const statusCode = error.code === undefined ? undefined : STATUS_BY_CODE[error.code];
  if (statusCode === undefined || error.code === undefined) {
    return new AppError(500, fallbackMessage, { cause: error });
  }
  const message = error.code.startsWith("TT")
    ? error.message
    : (messages[error.code] ?? GENERIC_MESSAGE[statusCode] ?? fallbackMessage);
  return new AppError(statusCode, message, { cause: error });
}
