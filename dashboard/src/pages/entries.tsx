import { ENTRY_STATUSES, entryStatusSchema, type EntryStatus, type TimeEntry } from "@time-tracker/shared";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CoffeeIcon,
  MessageSquareTextIcon,
  PencilIcon,
  SearchXIcon,
  XIcon,
} from "lucide-react";
import { createContext, useContext, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { CorrectEntryDialog } from "@/components/correct-entry-dialog.tsx";
import { PageHeader } from "@/components/page-header.tsx";
import { Person } from "@/components/person.tsx";
import { EmptyState, ErrorState } from "@/components/states.tsx";
import { StatusBadge } from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { useApproveEntry, useEmployees, useEntries } from "@/hooks/use-api.ts";
import { errorMessage } from "@/lib/api.ts";
import { cairoDate, formatDayTime, formatHoursClock, formatOvertime, formatShortDay, formatTime } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";
import { useProfile } from "@/providers/auth-provider.tsx";

const PAGE_SIZE = 20;
const ALL = "all";

const STATUS_LABELS: Record<EntryStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  corrected: "Corrected",
};

/** Filters live in the URL, so a filtered view can be bookmarked or linked from the overview. */
function useEntryFilters() {
  const [params, setParams] = useSearchParams();
  const status = entryStatusSchema.safeParse(params.get("status"));
  const filters = {
    userId: params.get("employee") ?? undefined,
    status: status.success ? status.data : undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    page: Math.max(1, Number(params.get("page") ?? "1") || 1),
  };

  const update = (changes: Partial<Record<"employee" | "status" | "from" | "to" | "page", string | undefined>>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined || value === "") next.delete(key);
          else next.set(key, value);
        }
        // Any filter change starts again from the first page.
        if (!("page" in changes)) next.delete("page");
        return next;
      },
      { replace: true },
    );
  };

  const clear = () => setParams(new URLSearchParams(), { replace: true });
  const active = filters.userId !== undefined || filters.status !== undefined || filters.from !== undefined || filters.to !== undefined;
  return { filters, update, clear, active };
}

export function EntriesPage() {
  const { filters, update, clear, active } = useEntryFilters();
  const rangeInvalid = filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const entries = useEntries({ ...filters, ...(rangeInvalid ? { to: undefined } : {}), pageSize: PAGE_SIZE });
  const [correcting, setCorrecting] = useState<TimeEntry | null>(null);

  return (
    <CorrectContext.Provider value={setCorrecting}>
      <div className="space-y-6">
        <PageHeader
          title="Time entries"
          description="Check clock-ins and breaks, correct mistakes with a note, and approve finished entries."
        />

        <Filters filters={filters} update={update} clear={clear} active={active} rangeInvalid={rangeInvalid} />

        <section className="overflow-hidden rounded-xl border bg-card" aria-label="Time entries">
          {entries.error ? (
            <ErrorState error={entries.error} onRetry={() => void entries.refetch()} />
          ) : !entries.data ? (
            <TableSkeleton />
          ) : entries.data.items.length === 0 ? (
            <EmptyState
              icon={SearchXIcon}
              title={active ? "No entries match these filters" : "No time entries yet"}
              action={
                active ? (
                  <Button variant="outline" size="sm" onClick={clear}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            >
              {active ? "Try a wider date range or another status." : "Entries appear here as soon as someone clocks in."}
            </EmptyState>
          ) : (
            <>
              <EntriesTable entries={entries.data.items} dimmed={entries.isPlaceholderData} />
              <Pagination
                page={entries.data.page}
                total={entries.data.total}
                onPage={(page) => update({ page: String(page) })}
              />
            </>
          )}
        </section>
      </div>

      <CorrectEntryDialog entry={correcting} onClose={() => setCorrecting(null)} />
    </CorrectContext.Provider>
  );
}

// --- Filters ----------------------------------------------------------------------------

function Filters({
  filters,
  update,
  clear,
  active,
  rangeInvalid,
}: {
  filters: ReturnType<typeof useEntryFilters>["filters"];
  update: ReturnType<typeof useEntryFilters>["update"];
  clear: () => void;
  active: boolean;
  rangeInvalid: boolean;
}) {
  const employees = useEmployees();

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="filter-employee">Employee</Label>
        <Select value={filters.userId ?? ALL} onValueChange={(value) => update({ employee: value === ALL ? undefined : value })}>
          <SelectTrigger id="filter-employee" className="data-[size=default]:h-9 w-52 bg-card">
            <SelectValue placeholder="All employees" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All employees</SelectItem>
            {employees.data?.map((employee) => (
              <SelectItem key={employee.id} value={employee.id}>
                {employee.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="filter-status">Status</Label>
        <Select value={filters.status ?? ALL} onValueChange={(value) => update({ status: value === ALL ? undefined : value })}>
          <SelectTrigger id="filter-status" className="data-[size=default]:h-9 w-40 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any status</SelectItem>
            {ENTRY_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="filter-from">From</Label>
        <Input
          id="filter-from"
          type="date"
          className="h-9 w-40 bg-card"
          value={filters.from ?? ""}
          onChange={(event) => update({ from: event.target.value })}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="filter-to">To</Label>
        <Input
          id="filter-to"
          type="date"
          className="h-9 w-40 bg-card"
          value={filters.to ?? ""}
          min={filters.from}
          aria-invalid={rangeInvalid}
          onChange={(event) => update({ to: event.target.value })}
        />
      </div>

      {active ? (
        <Button variant="ghost" className="h-9" onClick={clear}>
          <XIcon data-icon="inline-start" />
          Clear filters
        </Button>
      ) : null}
      {rangeInvalid ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          The end date is before the start date, so it is ignored.
        </p>
      ) : null}
    </div>
  );
}

// --- Table ------------------------------------------------------------------------------

const CorrectContext = createContext<(entry: TimeEntry) => void>(() => undefined);

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, TimeEntry>();

const columns = helper.columns([
  helper.display({
    id: "employee",
    header: "Employee",
    cell: ({ row }) => <Person name={row.original.employee?.name ?? "Unknown"} />,
  }),
  helper.display({ id: "times", header: "Day and times", cell: ({ row }) => <Times entry={row.original} /> }),
  helper.display({ id: "shift", header: "Shift", cell: ({ row }) => <ShiftCell entry={row.original} /> }),
  helper.display({ id: "breaks", header: "Breaks", cell: ({ row }) => <BreaksCell entry={row.original} /> }),
  helper.display({
    id: "worked",
    header: "Worked",
    cell: ({ row }) => <span className="figures text-base">{formatHoursClock(row.original.metrics.workedMinutes)}</span>,
  }),
  helper.display({
    id: "overtime",
    header: "Overtime",
    cell: ({ row }) => (
      <span className={cn("figures text-base", row.original.metrics.overtimeMinutes > 0 ? "text-overtime" : "text-muted-foreground")}>
        {formatOvertime(row.original.metrics.overtimeMinutes)}
      </span>
    ),
  }),
  helper.display({ id: "status", header: "Status", cell: ({ row }) => <StatusCell entry={row.original} /> }),
  helper.display({ id: "actions", header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => <RowActions entry={row.original} /> }),
]);

const columnClass: Record<string, string> = {
  // The shift column gives way first on tablets; lateness still shows next to the times.
  shift: "hidden xl:table-cell",
  worked: "text-right",
  overtime: "text-right",
  actions: "text-right w-0",
};

function EntriesTable({ entries, dimmed }: { entries: TimeEntry[]; dimmed: boolean }) {
  const table = useTable({ features, columns, data: entries });

  return (
    <Table className={cn("transition-opacity", dimmed && "opacity-60")}>
      <TableHeader className="bg-muted/50">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead key={header.id} className={cn("h-10 px-3 text-xs font-medium first:pl-4 last:pr-4", columnClass[header.column.id])}>
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id} className={cn("px-3 py-2.5 first:pl-4 last:pr-4", columnClass[cell.column.id])}>
                <table.FlexRender cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Times({ entry }: { entry: TimeEntry }) {
  const nextDay = entry.clockOut !== null && cairoDate(entry.clockOut) !== cairoDate(entry.clockIn);
  return (
    <span className="block leading-tight whitespace-nowrap">
      <span className="block text-xs text-muted-foreground">
        {formatShortDay(cairoDate(entry.clockIn))}
        {entry.metrics.isLate ? <span className="ml-1.5 font-medium text-late">{entry.metrics.lateMinutes} min late</span> : null}
      </span>
      <span className="figures flex items-center gap-1.5 text-base">
        <span className={cn(entry.metrics.isLate && "text-late")}>{formatTime(entry.clockIn)}</span>
        <span className="text-muted-foreground">–</span>
        {entry.clockOut === null ? (
          <span className="inline-flex items-center gap-1 font-sans text-sm font-medium text-working">
            <span className="size-1.5 animate-pulse rounded-full bg-working" aria-hidden />
            now
          </span>
        ) : (
          <span>
            {formatTime(entry.clockOut)}
            {nextDay ? <sup className="ml-0.5 font-sans text-[10px] text-muted-foreground">+1</sup> : null}
          </span>
        )}
      </span>
    </span>
  );
}

function ShiftCell({ entry }: { entry: TimeEntry }) {
  if (entry.shift === null) return <span className="text-sm text-muted-foreground">No shift</span>;
  return (
    <span className="block leading-tight whitespace-nowrap">
      <span className="figures text-base">
        {formatTime(entry.shift.plannedStart)}–{formatTime(entry.shift.plannedEnd)}
      </span>
      <span className="block truncate text-xs text-muted-foreground">{entry.shift.location}</span>
    </span>
  );
}

function BreaksCell({ entry }: { entry: TimeEntry }) {
  const { metrics } = entry;
  const running = entry.breaks.some((item) => item.endAt === null);
  return (
    <span className="block leading-tight whitespace-nowrap">
      <span className={cn("figures block text-base", metrics.breakMinutes === 0 && "text-muted-foreground")}>
        {metrics.breakMinutes} min
      </span>
      {running ? <span className="block text-xs font-medium text-break">On a break</span> : null}
      {metrics.breakWarning && metrics.breakRule ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-break" tabIndex={0}>
              <CoffeeIcon className="size-3" aria-hidden />
              {metrics.breakShortfallMinutes} min short
            </span>
          </TooltipTrigger>
          <TooltipContent>
            After {formatHoursClock(metrics.breakRule.minWorkMinutes)} h of work a {metrics.breakRule.requiredBreakMinutes}-minute
            break is required.
          </TooltipContent>
        </Tooltip>
      ) : null}
    </span>
  );
}

function StatusCell({ entry }: { entry: TimeEntry }) {
  const by = entry.status === "approved" ? entry.approval?.by?.name : entry.correction?.by?.name;
  return (
    <span className="flex items-center gap-1.5">
      <StatusBadge status={entry.status} />
      {entry.correction ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Correction note">
              <MessageSquareTextIcon className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-72">
            <p className="font-medium">
              Corrected by {entry.correction.by?.name ?? "a manager"}, {formatDayTime(entry.correction.at)}
            </p>
            <p>{entry.correction.note}</p>
          </TooltipContent>
        </Tooltip>
      ) : null}
      {entry.status === "approved" && by ? <span className="sr-only">by {by}</span> : null}
    </span>
  );
}

function RowActions({ entry }: { entry: TimeEntry }) {
  const profile = useProfile();
  const openCorrection = useContext(CorrectContext);
  const approve = useApproveEntry();
  const own = entry.userId === profile.id;
  const open = entry.clockOut === null;
  const approved = entry.status === "approved";
  const name = entry.employee?.name ?? "the employee";

  const approveReason = own
    ? "Someone else approves your own entries"
    : open
      ? "Still clocked in: approve after clock-out"
      : approved
        ? "Already approved"
        : null;

  const onApprove = () =>
    approve.mutate(entry.id, {
      onSuccess: () => toast.success(`Approved ${name}'s entry for ${formatShortDay(cairoDate(entry.clockIn))}`),
      onError: (error) => toast.error(errorMessage(error)),
    });

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={own ? 0 : -1}>
            <Button variant="ghost" size="icon-sm" disabled={own} aria-label="Correct times" onClick={() => openCorrection(entry)}>
              <PencilIcon />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{own ? "Someone else corrects your own entries" : "Correct times"}</TooltipContent>
      </Tooltip>
      <Button
        variant={approved ? "ghost" : "outline"}
        size="sm"
        disabled={approveReason !== null || approve.isPending}
        title={approveReason ?? undefined}
        onClick={onApprove}
        className="min-w-26"
      >
        <CheckIcon data-icon="inline-start" />
        {approved ? "Approved" : "Approve"}
      </Button>
    </div>
  );
}

function Pagination({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(total, page * PAGE_SIZE);
  return (
    <div className="flex items-center justify-between gap-4 border-t px-4 py-3 text-sm text-muted-foreground">
      <p>
        <span className="figures text-base text-foreground">
          {first}–{last}
        </span>{" "}
        of <span className="figures text-base text-foreground">{total}</span> entries
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeftIcon />
        </Button>
        <span className="px-2">
          Page {page} of {pages}
        </span>
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          <ChevronRightIcon />
        </Button>
      </div>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="divide-y">
      <div className="h-10 bg-muted/50" />
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-6 px-4 py-3.5">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-7 w-40" />
        </div>
      ))}
    </div>
  );
}
