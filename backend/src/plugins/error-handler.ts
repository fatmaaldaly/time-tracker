import type { FastifyError } from "fastify";
import fp from "fastify-plugin";
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from "fastify-type-provider-zod";
import { AppError, errorBody } from "../lib/errors.ts";

const MAX_LISTED_ISSUES = 5;
const GENERIC_500 = "Something went wrong. Please try again.";

/**
 * Every error leaves the API as { statusCode, error, message }.
 * 4xx messages explain what to fix; 5xx messages never expose internals (details are logged).
 */
export const errorHandlerPlugin = fp(
  async (app) => {
    app.setErrorHandler<FastifyError>((error, request, reply) => {
      if (hasZodFastifySchemaValidationErrors(error)) {
        const context = error.validationContext ?? "request";
        const issues = error.validation
          .slice(0, MAX_LISTED_ISSUES)
          .map((issue) => `${context}${issue.instancePath}: ${issue.message ?? "is invalid"}`);
        return reply.status(400).send(errorBody(400, issues.join("; ")));
      }

      if (isResponseSerializationError(error)) {
        request.log.error({ err: error, issues: error.cause.issues }, "Response did not match its schema");
        return reply.status(500).send(errorBody(500, GENERIC_500));
      }

      if (error instanceof AppError) {
        if (error.statusCode >= 500) request.log.error({ err: error, cause: error.cause }, error.message);
        return reply.status(error.statusCode).send(errorBody(error.statusCode, error.message));
      }

      // Errors raised by Fastify and its plugins (bad JSON, body too large, rate limit, …).
      const statusCode =
        typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
      if (statusCode === 500) {
        request.log.error({ err: error }, "Unhandled error");
        return reply.status(500).send(errorBody(500, GENERIC_500));
      }
      return reply.status(statusCode).send(errorBody(statusCode, error.message));
    });

    app.setNotFoundHandler((request, reply) =>
      reply.status(404).send(errorBody(404, `Route ${request.method} ${request.url.split("?")[0] ?? ""} not found`)),
    );
  },
  { name: "error-handler" },
);
