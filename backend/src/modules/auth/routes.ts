import {
  forgotPasswordBodySchema,
  loginBodySchema,
  loginResponseSchema,
  messageResponseSchema,
  profileSchema,
  registerBodySchema,
  registerResponseSchema,
} from "@time-tracker/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getAuth } from "../../plugins/auth.ts";
import * as authService from "./service.ts";

// Per-IP limits on the endpoints attackers would hammer (credential stuffing, email spam).
const strictLimit = { rateLimit: { max: 10, timeWindow: "1 minute" } };
const emailLimit = { rateLimit: { max: 5, timeWindow: "15 minutes" } };

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  const deps = { service: app.supabase, publicUrl: app.publicUrl };

  app.post(
    "/auth/register",
    { config: strictLimit, schema: { body: registerBodySchema, response: { 201: registerResponseSchema } } },
    async (request, reply) => reply.status(201).send(await authService.register(app.env, deps, request.body)),
  );

  app.post(
    "/auth/login",
    { config: strictLimit, schema: { body: loginBodySchema, response: { 200: loginResponseSchema } } },
    async (request) => authService.login(app.env, deps, request.body),
  );

  app.post(
    "/auth/forgot-password",
    { config: emailLimit, schema: { body: forgotPasswordBodySchema, response: { 202: messageResponseSchema } } },
    async (request, reply) => {
      await authService.forgotPassword(app.env, request.body.email, request.log);
      return reply.status(202).send({ message: "If an account exists for this email, a password reset link is on its way." });
    },
  );

  app.get("/auth/me", { onRequest: app.authenticate, schema: { response: { 200: profileSchema } } }, async (request) => {
    const { user, db } = getAuth(request);
    return authService.readProfile({ ...deps, db }, user.id, user.email);
  });
};
