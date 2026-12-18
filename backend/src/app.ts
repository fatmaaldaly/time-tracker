import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { healthResponseSchema } from "@time-tracker/shared";
import Fastify, { type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import type { Env } from "./config/env.ts";
import { errorBody } from "./lib/errors.ts";
import { authRoutes } from "./modules/auth/routes.ts";
import { employeeRoutes } from "./modules/employees/routes.ts";
import { MAX_AVATAR_BYTES, profileRoutes } from "./modules/profile/routes.ts";
import { reportRoutes } from "./modules/reports/routes.ts";
import { shiftRoutes } from "./modules/shifts/routes.ts";
import { timeEntryRoutes } from "./modules/time-entries/routes.ts";
import { authPlugin } from "./plugins/auth.ts";
import { contextPlugin } from "./plugins/context.ts";
import { errorHandlerPlugin } from "./plugins/error-handler.ts";

/** Builds the app without listening, so tests can call it with app.inject(). */
export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : { level: env.LOG_LEVEL },
    bodyLimit: 1024 * 1024, // JSON bodies; avatars have their own limit below
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(errorHandlerPlugin);
  await app.register(helmet);
  await app.register(cors, {
    // The mobile app sends no Origin header; only the dashboard is a browser client.
    origin: env.CORS_ORIGINS,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["authorization", "content-type"],
    exposedHeaders: ["content-disposition", "x-export-path"],
    maxAge: 600,
  });
  await app.register(rateLimit, {
    global: false, // opt-in per route (auth, clock, exports)
    errorResponseBuilder: (_request, context) => errorBody(429, `Too many requests. Try again in ${context.after}.`),
  });
  await app.register(multipart, { limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 0, parts: 1 } });

  await app.register(contextPlugin, { env });
  await app.register(authPlugin);

  app.get("/health", { schema: { response: { 200: healthResponseSchema } } }, () => ({
    status: "ok" as const,
    serverNow: new Date().toISOString(),
  }));

  await app.register(authRoutes);
  await app.register(profileRoutes);
  await app.register(employeeRoutes);
  await app.register(shiftRoutes);
  await app.register(timeEntryRoutes);
  await app.register(reportRoutes);

  return app;
}
