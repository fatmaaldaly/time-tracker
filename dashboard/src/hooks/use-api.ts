import {
  employeeListSchema,
  reportSummarySchema,
  shiftListSchema,
  shiftSchema,
  timeEntryPageSchema,
  timeEntryResponseSchema,
  type CorrectTimeEntryBody,
  type CreateShiftBody,
  type EntryStatus,
  type ReportGroup,
  type TimeEntry,
  type UpdateShiftBody,
} from "@time-tracker/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-client.ts";
import { useDownload, useRequest } from "@/providers/auth-provider.tsx";

const MAX_PAGE_SIZE = 100;

// --- People -----------------------------------------------------------------------------

export function useEmployees() {
  const request = useRequest();
  return useQuery({
    queryKey: queryKeys.employees,
    queryFn: () => request("/employees", { schema: employeeListSchema }),
    staleTime: 5 * 60_000,
  });
}

// --- Time entries -----------------------------------------------------------------------

export interface EntryFilters {
  userId?: string | undefined;
  status?: EntryStatus | undefined;
  from?: string | undefined;
  to?: string | undefined;
  /** false: only finished entries (open ones can't be approved or corrected yet). */
  open?: boolean | undefined;
  page: number;
  pageSize: number;
}

export function useEntries(filters: EntryFilters) {
  const request = useRequest();
  return useQuery({
    queryKey: queryKeys.entryList({ ...filters }),
    queryFn: () => request("/time-entries", { schema: timeEntryPageSchema, query: { ...filters } }),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

/** Every entry that matches, across pages (a day of entries is never more than a few pages). */
function useAllEntries() {
  const request = useRequest();
  return async (query: Record<string, string | boolean>): Promise<TimeEntry[]> => {
    const items: TimeEntry[] = [];
    for (let page = 1; ; page += 1) {
      const result = await request("/time-entries", {
        schema: timeEntryPageSchema,
        query: { ...query, page, pageSize: MAX_PAGE_SIZE },
      });
      items.push(...result.items);
      if (items.length >= result.total || result.items.length === 0) return items;
    }
  };
}

/** Who is clocked in right now. Refreshed every minute. */
export function useOpenEntries() {
  const loadAll = useAllEntries();
  return useQuery({
    queryKey: queryKeys.openEntries,
    queryFn: () => loadAll({ open: true }),
    refetchInterval: 60_000,
  });
}

/** Every entry clocked in on one Cairo day, open or finished. */
export function useDayEntries(date: string) {
  const loadAll = useAllEntries();
  return useQuery({
    queryKey: queryKeys.dayEntries(date),
    queryFn: () => loadAll({ from: date, to: date }),
    refetchInterval: 60_000,
  });
}

/** How many entries wait for approval. */
export function usePendingCount() {
  const request = useRequest();
  return useQuery({
    queryKey: queryKeys.pendingCount,
    queryFn: async () => {
      const page = await request("/time-entries", {
        schema: timeEntryPageSchema,
        query: { status: "pending", open: false, page: 1, pageSize: 1 },
      });
      return page.total;
    },
  });
}

function useInvalidateEntries() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reports });
  };
}

export function useApproveEntry() {
  const request = useRequest();
  const invalidate = useInvalidateEntries();
  return useMutation({
    mutationFn: (entryId: string) =>
      request(`/time-entries/${entryId}/approve`, { method: "PATCH", schema: timeEntryResponseSchema }),
    onSuccess: invalidate,
  });
}

export function useCorrectEntry() {
  const request = useRequest();
  const invalidate = useInvalidateEntries();
  return useMutation({
    mutationFn: ({ entryId, body }: { entryId: string; body: CorrectTimeEntryBody }) =>
      request(`/time-entries/${entryId}`, { method: "PATCH", body, schema: timeEntryResponseSchema }),
    onSuccess: invalidate,
  });
}

// --- Shifts -----------------------------------------------------------------------------

export function useShifts(from: string, to: string) {
  const request = useRequest();
  return useQuery({
    queryKey: queryKeys.shiftRange(from, to),
    queryFn: () => request("/shifts", { schema: shiftListSchema, query: { from, to } }),
    placeholderData: keepPreviousData,
  });
}

function useInvalidateShifts() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.shifts });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reports });
  };
}

export function useCreateShift() {
  const request = useRequest();
  const invalidate = useInvalidateShifts();
  return useMutation({
    mutationFn: (body: CreateShiftBody) => request("/shifts", { method: "POST", body, schema: shiftSchema }),
    onSuccess: invalidate,
  });
}

export function useUpdateShift() {
  const request = useRequest();
  const invalidate = useInvalidateShifts();
  return useMutation({
    mutationFn: ({ shiftId, body }: { shiftId: string; body: UpdateShiftBody }) =>
      request(`/shifts/${shiftId}`, { method: "PATCH", body, schema: shiftSchema }),
    onSuccess: invalidate,
  });
}

// --- Reports ----------------------------------------------------------------------------

export interface ReportParams {
  from: string;
  to: string;
  groupBy: ReportGroup;
  userId?: string | undefined;
}

export function useReport(params: ReportParams, options: { refetchInterval?: number } = {}) {
  const request = useRequest();
  return useQuery({
    queryKey: queryKeys.report({ ...params }),
    queryFn: () => request("/reports/summary", { schema: reportSummarySchema, query: { ...params } }),
    placeholderData: keepPreviousData,
    refetchInterval: options.refetchInterval,
  });
}

/** Downloads the report as CSV and saves it through the browser. */
export function useExportReport() {
  const download = useDownload();
  return useMutation({
    mutationFn: async (params: ReportParams) => {
      const file = await download("/reports/export", { ...params }, `hours-${params.from}-to-${params.to}.csv`);
      saveFile(file.blob, file.fileName);
      return file.fileName;
    },
  });
}

function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
