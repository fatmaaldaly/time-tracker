import {
  correctTimeEntryBodySchema,
  currentClockResponseSchema,
  idParamsSchema,
  myTimeEntriesQuerySchema,
  timeEntriesQuerySchema,
  timeEntryPageSchema,
  timeEntryResponseSchema,
  type TimeEntry,
} from "@time-tracker/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getAuth } from "../../plugins/auth.ts";
import * as entries from "./service.ts";

const respond = (entry: TimeEntry) => ({ entry, serverNow: new Date().toISOString() });

export const timeEntryRoutes: FastifyPluginAsyncZod = async (app) => {
  // A double tap on the clock button is refused by the database (one open entry per user);
  // this limit only stops scripts from hammering the endpoints.
  const clockLimit = { rateLimit: { max: 30, timeWindow: "1 minute" } };

  // --- Employees: their own time ---------------------------------------------------------

  app.post(
    "/time-entries/clock-in",
    { onRequest: app.authenticate, config: clockLimit, schema: { response: { 201: timeEntryResponseSchema } } },
    async (request, reply) => reply.status(201).send(respond(await entries.clockIn(getAuth(request).db))),
  );

  app.post(
    "/time-entries/clock-out",
    { onRequest: app.authenticate, config: clockLimit, schema: { response: { 200: timeEntryResponseSchema } } },
    async (request) => respond(await entries.clockOut(getAuth(request).db)),
  );

  app.post(
    "/time-entries/:id/breaks",
    {
      onRequest: app.authenticate,
      config: clockLimit,
      schema: { params: idParamsSchema, response: { 201: timeEntryResponseSchema } },
    },
    async (request, reply) =>
      reply.status(201).send(respond(await entries.startBreak(getAuth(request).db, request.params.id))),
  );

  app.patch(
    "/breaks/:id/end",
    {
      onRequest: app.authenticate,
      config: clockLimit,
      schema: { params: idParamsSchema, response: { 200: timeEntryResponseSchema } },
    },
    async (request) => respond(await entries.endBreak(getAuth(request).db, request.params.id)),
  );

  app.get(
    "/time-entries/current",
    { onRequest: app.authenticate, schema: { response: { 200: currentClockResponseSchema } } },
    async (request) => {
      const { user, db } = getAuth(request);
      return entries.currentClock(db, user.id, new Date());
    },
  );

  app.get(
    "/time-entries/my",
    {
      onRequest: app.authenticate,
      schema: { querystring: myTimeEntriesQuerySchema, response: { 200: timeEntryPageSchema } },
    },
    async (request) => {
      const { user, db } = getAuth(request);
      return entries.listEntries(db, { ...request.query, userId: user.id }, new Date());
    },
  );

  // --- Managers and admins --------------------------------------------------------------

  const manager = { onRequest: [app.authenticate, app.requireManager] };

  app.get(
    "/time-entries",
    { ...manager, schema: { querystring: timeEntriesQuerySchema, response: { 200: timeEntryPageSchema } } },
    async (request) => entries.listEntries(getAuth(request).db, request.query, new Date()),
  );

  app.patch(
    "/time-entries/:id",
    {
      ...manager,
      schema: { params: idParamsSchema, body: correctTimeEntryBodySchema, response: { 200: timeEntryResponseSchema } },
    },
    async (request) => respond(await entries.correctEntry(getAuth(request).db, request.params.id, request.body)),
  );

  app.patch(
    "/time-entries/:id/approve",
    { ...manager, schema: { params: idParamsSchema, response: { 200: timeEntryResponseSchema } } },
    async (request) => respond(await entries.approveEntry(getAuth(request).db, request.params.id)),
  );
};
