import { STATUS_CODES } from "node:http";
import type { FastifyError, FastifyInstance } from "fastify";
import type { ErrorResponse } from "@time-tracker/shared";

function errorBody(statusCode: number, message: string): ErrorResponse {
  return { statusCode, error: STATUS_CODES[statusCode] ?? "Error", message };
}

/** Makes every error, including 404s and validation failures, use { statusCode, error, message }. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    void reply.status(404).send(errorBody(404, `Route ${request.method} ${request.url} not found`));
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation !== undefined) {
      return reply.status(400).send(errorBody(400, error.message));
    }

    const statusCode = error.statusCode !== undefined && error.statusCode >= 400 ? error.statusCode : 500;
    if (statusCode >= 500) {
      // Never leak internals to the client; the log keeps the details.
      request.log.error({ err: error }, "Unhandled error");
      return reply.status(statusCode).send(errorBody(statusCode, "Something went wrong. Please try again."));
    }
    return reply.status(statusCode).send(errorBody(statusCode, error.message));
  });
}
