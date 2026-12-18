import { errorResponseSchema } from "@time-tracker/shared";
import type { z } from "zod";

/** An API failure in the API's own error format. statusCode 0 means the server wasn't reached. */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly error: string;

  constructor(statusCode: number, error: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.error = error;
  }
}

export const NETWORK_ERROR_MESSAGE = "Can't reach the server. Check your connection and try again.";
const TIMEOUT_MS = 15_000;

export type QueryValue = string | number | boolean | undefined;

export interface RequestOptions<T> {
  schema: z.ZodType<T>;
  method?: "GET" | "POST" | "PATCH";
  /** Sent as JSON. */
  body?: unknown;
  /** Sent as multipart/form-data instead of `body`. */
  formData?: FormData;
  query?: Record<string, QueryValue>;
  token?: string | null;
}

export function buildUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const params = Object.entries(query ?? {})
    .filter((pair): pair is [string, string | number | boolean] => pair[1] !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return `${baseUrl}${path}${params.length > 0 ? `?${params.join("&")}` : ""}`;
}

/** Turns an error response into an ApiError, using the API's { statusCode, error, message } body. */
export function errorFromResponse(status: number, body: unknown): ApiError {
  const parsed = errorResponseSchema.safeParse(body);
  if (parsed.success) return new ApiError(parsed.data.statusCode, parsed.data.error, parsed.data.message);
  return new ApiError(status, "Error", `The server answered with an error (${status}). Try again.`);
}

/**
 * Calls the API and checks the answer against its shared Zod schema, so a screen never works with
 * data of the wrong shape.
 */
export async function apiRequest<T>(baseUrl: string, path: string, options: RequestOptions<T>): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.token) headers.authorization = `Bearer ${options.token}`;

  let body: string | FormData | undefined;
  if (options.formData !== undefined) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(buildUrl(baseUrl, path, options.query), {
      method: options.method ?? "GET",
      headers,
      body,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, "Network Error", NETWORK_ERROR_MESSAGE);
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let json: unknown = undefined;
  if (text !== "") {
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
  }

  if (!response.ok) throw errorFromResponse(response.status, json);

  const parsed = options.schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(response.status, "Unexpected Response", "The server sent something the dashboard didn't expect. Try again.");
  }
  return parsed.data;
}

/** A message to show for any error a request can throw. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Try again.";
}

export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

/** Fetches a file (the CSV export) with the same error handling as apiRequest. */
export async function apiDownload(
  baseUrl: string,
  path: string,
  options: { query?: Record<string, QueryValue>; token?: string | null; fallbackName: string },
): Promise<DownloadedFile> {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(buildUrl(baseUrl, path, options.query), { headers });
  } catch {
    throw new ApiError(0, "Network Error", NETWORK_ERROR_MESSAGE);
  }
  if (!response.ok) {
    const json: unknown = await response.json().catch(() => undefined);
    throw errorFromResponse(response.status, json);
  }
  return { blob: await response.blob(), fileName: fileNameFrom(response.headers.get("content-disposition")) ?? options.fallbackName };
}

/** The file name in a Content-Disposition header: attachment; filename="report.csv". */
export function fileNameFrom(header: string | null): string | null {
  const match = header?.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? null;
}
