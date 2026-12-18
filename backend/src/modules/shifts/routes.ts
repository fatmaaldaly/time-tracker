import {
  createShiftBodySchema,
  idParamsSchema,
  myShiftsQuerySchema,
  shiftListSchema,
  shiftSchema,
  shiftsQuerySchema,
  updateShiftBodySchema,
} from "@time-tracker/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getAuth } from "../../plugins/auth.ts";
import * as shifts from "./service.ts";

export const shiftRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/shifts/my",
    { onRequest: app.authenticate, schema: { querystring: myShiftsQuerySchema, response: { 200: shiftListSchema } } },
    async (request) => {
      const { user, db } = getAuth(request);
      return shifts.listMyShifts(db, user.id, request.query, new Date());
    },
  );

  const manager = { onRequest: [app.authenticate, app.requireManager] };

  app.get(
    "/shifts",
    { ...manager, schema: { querystring: shiftsQuerySchema, response: { 200: shiftListSchema } } },
    async (request) => shifts.listAllShifts(getAuth(request).db, request.query, new Date()),
  );

  app.post(
    "/shifts",
    { ...manager, schema: { body: createShiftBodySchema, response: { 201: shiftSchema } } },
    async (request, reply) => reply.status(201).send(await shifts.createShift(getAuth(request).db, request.body)),
  );

  app.patch(
    "/shifts/:id",
    { ...manager, schema: { params: idParamsSchema, body: updateShiftBodySchema, response: { 200: shiftSchema } } },
    async (request) => shifts.updateShift(getAuth(request).db, request.params.id, request.body, new Date()),
  );
};
