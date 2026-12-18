import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";
import { ApiError } from "./api";

// React Native has no window focus event: refetch stale data when the app comes back to the front.
focusManager.setEventListener((setFocused) => {
  if (Platform.OS === "web") return undefined;
  const subscription = AppState.addEventListener("change", (state) => setFocused(state === "active"));
  return () => subscription.remove();
});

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
  me: ["me"] as const,
  /** The open entry; also the prefix of today's entries, so one invalidation refreshes both. */
  clock: ["clock"] as const,
  today: (date: string) => ["clock", "today", date] as const,
  shifts: (from: string, to: string) => ["shifts", from, to] as const,
  allShifts: ["shifts"] as const,
  history: (groupBy: string) => ["history", groupBy] as const,
  allHistory: ["history"] as const,
};
