import { employeeListSchema } from "@time-tracker/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { fromDbError } from "../../lib/db-errors.ts";
import { getAuth } from "../../plugins/auth.ts";

export const employeeRoutes: FastifyPluginAsyncZod = async (app) => {
  /** GET /employees: everyone with a profile, for the dashboard's filters and shift planner. */
  app.get(
    "/employees",
    { onRequest: [app.authenticate, app.requireManager], schema: { response: { 200: employeeListSchema } } },
    async (request) => {
      const { db } = getAuth(request);
      const { data, error } = await db.from("profiles").select("id, name, role, weekly_target_hours").order("name");
      if (error !== null) throw fromDbError(error, "Could not load employees");
      return data.map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        weeklyTargetHours: Number(row.weekly_target_hours),
      }));
    },
  );
};
