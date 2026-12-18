import { z } from "zod";
import { uuidSchema } from "./common.ts";
import { roleSchema } from "./domain.ts";

export const employeeSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  role: roleSchema,
  weeklyTargetHours: z.number(),
});
export type Employee = z.infer<typeof employeeSchema>;

export const employeeListSchema = z.array(employeeSchema);
