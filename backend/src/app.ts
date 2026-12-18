import Fastify from "fastify";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { healthResponseSchema } from "@time-tracker/shared";
import type { Env } from "./config/env.ts";
import { registerErrorHandler } from "./plugins/error-handler.ts";

/** Builds the app without listening, so tests can call it with app.inject(). */
export function buildApp(env: Env) {
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : { level: env.LOG_LEVEL },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app);

  app.get("/health", { schema: { response: { 200: healthResponseSchema } } }, () => ({
    status: "ok" as const,
    serverNow: new Date().toISOString(),
  }));

  return app;
}

export type App = ReturnType<typeof buildApp>;
