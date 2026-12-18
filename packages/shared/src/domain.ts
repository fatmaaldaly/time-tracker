import { z } from "zod";

export const ROLES = ["employee", "manager", "admin"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

/** Roles that may sign in to the dashboard and use the admin routes. */
export const DASHBOARD_ROLES = ["manager", "admin"] as const satisfies readonly Role[];
export type DashboardRole = (typeof DASHBOARD_ROLES)[number];

export function isDashboardRole(role: Role): role is DashboardRole {
  return (DASHBOARD_ROLES as readonly Role[]).includes(role);
}

export const ENTRY_STATUSES = ["pending", "approved", "corrected"] as const;
export const entryStatusSchema = z.enum(ENTRY_STATUSES);
export type EntryStatus = z.infer<typeof entryStatusSchema>;
