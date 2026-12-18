import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api.ts";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Retrying a refused request (401, 403, 404, 422…) can't help; network trouble can.
        retry: (failureCount, error) =>
          failureCount < 2 && (!(error instanceof ApiError) || error.statusCode === 0 || error.statusCode >= 500),
      },
      mutations: { retry: false },
    },
  });
}

/** Query keys, in one place so mutations invalidate exactly what they change. */
export const queryKeys = {
  employees: ["employees"] as const,
  /** Every list of entries (table, floor board, KPIs) starts with this. */
  entries: ["entries"] as const,
  entryList: (filters: Record<string, string | number | boolean | undefined>) => ["entries", "list", filters] as const,
  openEntries: ["entries", "open"] as const,
  dayEntries: (date: string) => ["entries", "day", date] as const,
  pendingCount: ["entries", "pending-count"] as const,
  shifts: ["shifts"] as const,
  shiftRange: (from: string, to: string) => ["shifts", from, to] as const,
  reports: ["reports"] as const,
  report: (query: Record<string, string | undefined>) => ["reports", query] as const,
};
