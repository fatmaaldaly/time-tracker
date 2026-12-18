import { myReportQuerySchema, reportQuerySchema, reportSummarySchema } from "@time-tracker/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { getAuth } from "../../plugins/auth.ts";
import * as reports from "./service.ts";

export const reportRoutes: FastifyPluginAsyncZod = async (app) => {
  /** GET /reports/my: the same report, for the signed-in user only (the mobile History screen). */
  app.get(
    "/reports/my",
    {
      onRequest: app.authenticate,
      schema: { querystring: myReportQuerySchema, response: { 200: reportSummarySchema } },
    },
    async (request) => {
      const { user, db } = getAuth(request);
      return reports.buildSummary(db, { ...request.query, userId: user.id }, new Date());
    },
  );

  const manager = { onRequest: [app.authenticate, app.requireManager] };

  app.get(
    "/reports/summary",
    { ...manager, schema: { querystring: reportQuerySchema, response: { 200: reportSummarySchema } } },
    async (request) => reports.buildSummary(getAuth(request).db, request.query, new Date()),
  );

  /**
   * GET /reports/export: the same report as a CSV download. A copy is kept in the private
   * `exports` bucket; its path comes back in the X-Export-Path header.
   */
  app.get(
    "/reports/export",
    {
      ...manager,
      config: { rateLimit: { max: 20, timeWindow: "1 minute" } },
      schema: { querystring: reportQuerySchema, response: { 200: z.string() } },
    },
    async (request, reply) => {
      const { user, db } = getAuth(request);
      const now = new Date();
      const csv = reports.reportToCsv(await reports.buildSummary(db, request.query, now));
      const fileName = reports.exportFileName(request.query, now);
      const path = await reports.storeExport(app.supabase, user.id, fileName, csv);

      return reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", `attachment; filename="${fileName}"`)
        .header("x-export-path", path)
        .send(csv);
    },
  );
};
