import {
  APP_TIME_ZONE,
  addDays,
  currentClockResponseSchema,
  dateInZone,
  profileSchema,
  reportSummarySchema,
  shiftListSchema,
  timeEntryPageSchema,
  timeEntryResponseSchema,
  type CurrentClockResponse,
  type ReportGroup,
  type TimeEntry,
} from "@time-tracker/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { serverOffsetMs } from "@/lib/clock";
import { groupHistory, historyPageRange, MAX_HISTORY_PAGES, type HistoryPage } from "@/lib/history";
import { queryKeys } from "@/lib/query-client";
import { useRequest } from "@/providers/auth-provider";

export function useProfile() {
  const request = useRequest();
  return useQuery({ queryKey: queryKeys.me, queryFn: () => request("/auth/me", { schema: profileSchema }) });
}

// --- Clock ------------------------------------------------------------------------------

export interface ClockData extends CurrentClockResponse {
  /** Server time minus phone time, in ms: timers run on the server's clock. */
  offsetMs: number;
}

export function useClock() {
  const request = useRequest();
  return useQuery({
    queryKey: queryKeys.clock,
    queryFn: async (): Promise<ClockData> => {
      const data = await request("/time-entries/current", { schema: currentClockResponseSchema });
      return { ...data, offsetMs: serverOffsetMs(data.serverNow, Date.now()) };
    },
    // While clocked in, refresh every minute so the server's break warning and metrics stay current.
    refetchInterval: (query) => (query.state.data?.entry ? 60_000 : false),
    staleTime: 10_000,
  });
}

/** Today's entries (Cairo day), open and finished: the "actual" side of the clock screen. */
export function useTodayEntries() {
  const request = useRequest();
  const today = dateInZone(new Date(), APP_TIME_ZONE);
  return useQuery({
    queryKey: queryKeys.today(today),
    queryFn: async () => {
      const page = await request("/time-entries/my", {
        schema: timeEntryPageSchema,
        query: { from: today, to: today, pageSize: 50 },
      });
      return page.items;
    },
  });
}

export type ClockAction =
  | { type: "clock-in" }
  | { type: "clock-out" }
  | { type: "start-break"; entryId: string }
  | { type: "end-break"; breakId: string };

function actionRequest(action: ClockAction): { path: string; method: "POST" | "PATCH" } {
  switch (action.type) {
    case "clock-in":
      return { path: "/time-entries/clock-in", method: "POST" };
    case "clock-out":
      return { path: "/time-entries/clock-out", method: "POST" };
    case "start-break":
      return { path: `/time-entries/${action.entryId}/breaks`, method: "POST" };
    case "end-break":
      return { path: `/breaks/${action.breakId}/end`, method: "PATCH" };
  }
}

/** Clock in or out, start or end a break. The server sets every time. */
export function useClockAction() {
  const request = useRequest();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: ClockAction) => {
      const { path, method } = actionRequest(action);
      return request(path, { method, schema: timeEntryResponseSchema });
    },
    onSuccess: ({ entry, serverNow }) => {
      // Show the result straight away, then let the follow-up refetch fill in everything else.
      queryClient.setQueryData<ClockData>(queryKeys.clock, (current) =>
        current === undefined
          ? current
          : {
              ...current,
              entry: entry.clockOut === null ? entry : null,
              serverNow,
              offsetMs: serverOffsetMs(serverNow, Date.now()),
            },
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clock });
      void queryClient.invalidateQueries({ queryKey: queryKeys.allHistory });
    },
  });
}

// --- Shifts -----------------------------------------------------------------------------

export const SHIFT_DAYS_AHEAD = 14;

export function useUpcomingShifts() {
  const request = useRequest();
  const from = dateInZone(new Date(), APP_TIME_ZONE);
  const to = addDays(from, SHIFT_DAYS_AHEAD);
  return useQuery({
    queryKey: queryKeys.shifts(from, to),
    queryFn: () => request("/shifts/my", { schema: shiftListSchema, query: { from, to } }),
  });
}

// --- History ----------------------------------------------------------------------------

/**
 * History, a few weeks at a time: the server's report gives each period's hours and overtime,
 * and the entries underneath carry their status. Older pages load as the list scrolls.
 */
export function useHistory(groupBy: Extract<ReportGroup, "day" | "week">) {
  const request = useRequest();
  return useInfiniteQuery({
    queryKey: queryKeys.history(groupBy),
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<HistoryPage> => {
      const { from, to } = historyPageRange(dateInZone(new Date(), APP_TIME_ZONE), pageParam);
      const loadEntries = async (): Promise<TimeEntry[]> => {
        const items: TimeEntry[] = [];
        for (let page = 1; ; page += 1) {
          const result = await request("/time-entries/my", {
            schema: timeEntryPageSchema,
            query: { from, to, page, pageSize: 100 },
          });
          items.push(...result.items);
          if (items.length >= result.total || result.items.length === 0) return items;
        }
      };
      const [report, entries] = await Promise.all([
        request("/reports/my", { schema: reportSummarySchema, query: { from, to, groupBy } }),
        loadEntries(),
      ]);
      return { from, to, periods: groupHistory(report.rows, entries) };
    },
    getNextPageParam: (lastPage, _pages, lastIndex) =>
      lastPage.periods.length === 0 || lastIndex + 1 >= MAX_HISTORY_PAGES ? undefined : lastIndex + 1,
  });
}

// --- Profile ----------------------------------------------------------------------------

export interface PickedImage {
  uri: string;
  mimeType: string;
  fileName: string;
}

export function useUploadAvatar() {
  const request = useRequest();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (image: PickedImage) => {
      const formData = new FormData();
      // React Native's FormData sends a file from its local URI: { uri, name, type }.
      const file = { uri: image.uri, name: image.fileName, type: image.mimeType };
      formData.append("file", file as unknown as Blob);
      return request("/profile/avatar", { method: "POST", formData, schema: profileSchema });
    },
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.me, profile),
  });
}
