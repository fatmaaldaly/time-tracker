import { REPORT_GROUPS, dateSchema, reportGroupSchema, type ReportGroup, type ReportRow, type ReportTotals } from "@time-tracker/shared";
import { DownloadIcon, FileSearchIcon, Loader2Icon } from "lucide-react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { HoursChart } from "@/components/hours-chart.tsx";
import { PageHeader } from "@/components/page-header.tsx";
import { Person } from "@/components/person.tsx";
import { EmptyState, ErrorState } from "@/components/states.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { useEmployees, useExportReport, useReport, type ReportParams } from "@/hooks/use-api.ts";
import { errorMessage } from "@/lib/api.ts";
import { cairoDate, formatDayRange, formatHoursClock, formatOvertime } from "@/lib/format.ts";
import {
  PRESET_LABELS,
  RANGE_PRESETS,
  matchingPreset,
  periodLabel,
  presetRange,
  rangeProblem,
  totalsByPeriod,
} from "@/lib/report-view.ts";
import { cn } from "@/lib/utils.ts";

const ALL = "all";
const GROUP_LABELS: Record<ReportGroup, string> = { day: "Day", week: "Week", month: "Month" };

/** Report settings live in the URL so a report can be bookmarked and shared. */
function useReportParams() {
  const today = cairoDate(new Date());
  const [params, setParams] = useSearchParams();
  const fallback = presetRange("this-week", today);
  const from = dateSchema.safeParse(params.get("from"));
  const to = dateSchema.safeParse(params.get("to"));
  const groupBy = reportGroupSchema.safeParse(params.get("group"));
  const report: ReportParams = {
    from: from.success ? from.data : fallback.from,
    to: to.success ? to.data : fallback.to,
    groupBy: groupBy.success ? groupBy.data : "day",
    userId: params.get("employee") ?? undefined,
  };

  const update = (changes: Partial<Record<"from" | "to" | "group" | "employee", string | undefined>>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined || value === "") next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );

  return { today, report, update };
}

export function ReportsPage() {
  const { today, report: params, update } = useReportParams();
  const problem = rangeProblem(params);
  const report = useReport(params);
  const employees = useEmployees();
  const exportReport = useExportReport();
  const preset = matchingPreset(params, today);

  const onExport = () =>
    exportReport.mutate(params, {
      onSuccess: (fileName) => toast.success(`Downloaded ${fileName}`, { description: "A copy is kept in the exports storage." }),
      onError: (error) => toast.error(errorMessage(error)),
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Worked hours against the plan, overtime and late arrivals, in Cairo days."
        actions={
          <Button onClick={onExport} disabled={problem !== null || exportReport.isPending}>
            {exportReport.isPending ? (
              <Loader2Icon className="animate-spin" data-icon="inline-start" />
            ) : (
              <DownloadIcon data-icon="inline-start" />
            )}
            Export CSV
          </Button>
        }
      />

      {/* Filters: one row above everything they affect. */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="report-range">Range</Label>
          <Select
            value={preset ?? "custom"}
            onValueChange={(value) => {
              if (value === "custom") return;
              const range = presetRange(value as (typeof RANGE_PRESETS)[number], today);
              update({ from: range.from, to: range.to });
            }}
          >
            <SelectTrigger id="report-range" className="data-[size=default]:h-9 w-36 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGE_PRESETS.map((item) => (
                <SelectItem key={item} value={item}>
                  {PRESET_LABELS[item]}
                </SelectItem>
              ))}
              <SelectItem value="custom" disabled={preset !== null}>
                Custom dates
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="report-from">From</Label>
          <Input
            id="report-from"
            type="date"
            className="h-9 w-40 bg-card"
            value={params.from}
            onChange={(event) => update({ from: event.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="report-to">To</Label>
          <Input
            id="report-to"
            type="date"
            className="h-9 w-40 bg-card"
            value={params.to}
            min={params.from}
            aria-invalid={problem !== null}
            onChange={(event) => update({ to: event.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="report-employee">Employee</Label>
          <Select value={params.userId ?? ALL} onValueChange={(value) => update({ employee: value === ALL ? undefined : value })}>
            <SelectTrigger id="report-employee" className="data-[size=default]:h-9 w-48 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Everyone</SelectItem>
              {employees.data?.map((employee) => (
                <SelectItem key={employee.id} value={employee.id}>
                  {employee.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium" id="report-group-label">
            Group by
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            value={params.groupBy}
            onValueChange={(value) => {
              if (value) update({ group: value });
            }}
            aria-labelledby="report-group-label"
            className="h-9 bg-card"
          >
            {REPORT_GROUPS.map((group) => (
              <ToggleGroupItem key={group} value={group} className="h-9 px-3.5">
                {GROUP_LABELS[group]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {problem ? (
          <p role="alert" className="basis-full text-sm text-destructive">
            {problem}
          </p>
        ) : null}
      </div>

      {problem ? null : report.error ? (
        <section className="rounded-xl border bg-card">
          <ErrorState error={report.error} onRetry={() => void report.refetch()} />
        </section>
      ) : !report.data ? (
        <ReportSkeleton />
      ) : (
        <div className={cn("space-y-6 transition-opacity", report.isPlaceholderData && "opacity-60")}>
          <Totals totals={report.data.totals} groupBy={report.data.groupBy} />
          {report.data.rows.length === 0 ? (
            <section className="rounded-xl border bg-card">
              <EmptyState icon={FileSearchIcon} title="Nothing to report for these dates">
                No shifts were planned and nobody clocked in between {formatDayRange(params.from, params.to)}.
              </EmptyState>
            </section>
          ) : (
            <>
              <section aria-labelledby="report-chart-title" className="rounded-xl border bg-card p-5">
                <h2 id="report-chart-title" className="mb-4 text-2xl font-semibold">
                  Hours per {params.groupBy}
                </h2>
                <HoursChart points={totalsByPeriod(report.data.rows, report.data.groupBy)} />
              </section>
              <ReportTable rows={report.data.rows} totals={report.data.totals} groupBy={report.data.groupBy} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Totals({ totals, groupBy }: { totals: ReportTotals; groupBy: ReportGroup }) {
  const items: Array<{ label: string; value: string; detail: string; tone?: string }> = [
    { label: "Worked", value: formatHoursClock(totals.workedMinutes), detail: `${totals.entries} entries` },
    { label: "Planned", value: formatHoursClock(totals.plannedMinutes), detail: "Shifts not cancelled" },
    {
      label: "Overtime",
      value: formatHoursClock(totals.overtimeMinutes),
      detail: "Beyond each day's shifts",
      tone: totals.overtimeMinutes > 0 ? "text-overtime" : undefined,
    },
    {
      label: "Weekly overtime",
      value: groupBy === "day" || totals.weeklyOvertimeMinutes === null ? "–" : formatHoursClock(totals.weeklyOvertimeMinutes),
      detail: groupBy === "day" ? "Group by week or month to see it" : "Beyond weekly targets",
    },
    {
      label: "Late arrivals",
      value: String(totals.lateArrivals),
      detail: `${totals.missedShifts} missed shift${totals.missedShifts === 1 ? "" : "s"}`,
      tone: totals.lateArrivals > 0 ? "text-late" : undefined,
    },
  ];
  return (
    <section aria-label="Totals" className="grid overflow-hidden rounded-xl border bg-card sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="border-b p-5 sm:border-r lg:border-b-0 lg:last:border-r-0">
          <p className="text-sm text-muted-foreground">{item.label}</p>
          <p className={cn("figures text-4xl leading-tight font-semibold", item.tone)}>{item.value}</p>
          <p className="text-xs text-muted-foreground">{item.detail}</p>
        </div>
      ))}
    </section>
  );
}

function ReportTable({ rows, totals, groupBy }: { rows: ReportRow[]; totals: ReportTotals; groupBy: ReportGroup }) {
  const sorted = [...rows].sort((a, b) => a.periodStart.localeCompare(b.periodStart) || a.name.localeCompare(b.name));
  const showWeekly = groupBy !== "day";
  const numeric = "text-right figures text-base";

  return (
    <section aria-label="Hours per employee" className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-10 px-4 text-xs">{GROUP_LABELS[groupBy]}</TableHead>
            <TableHead className="h-10 px-4 text-xs">Employee</TableHead>
            <TableHead className="h-10 px-4 text-right text-xs">Planned</TableHead>
            <TableHead className="h-10 px-4 text-right text-xs">Worked</TableHead>
            <TableHead className="h-10 px-4 text-right text-xs">Breaks</TableHead>
            <TableHead className="h-10 px-4 text-right text-xs">Overtime</TableHead>
            {showWeekly ? <TableHead className="h-10 px-4 text-right text-xs">Weekly overtime</TableHead> : null}
            <TableHead className="h-10 px-4 text-right text-xs">Late</TableHead>
            <TableHead className="h-10 px-4 text-right text-xs">Missed</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((row, index) => {
            const firstOfPeriod = index === 0 || sorted[index - 1]?.periodStart !== row.periodStart;
            return (
              <TableRow key={`${row.periodStart}:${row.userId}`} className={cn(firstOfPeriod && index > 0 && "border-t-2")}>
                <TableCell className="px-4 py-2 whitespace-nowrap">
                  {firstOfPeriod ? periodLabel(groupBy, row.periodStart, row.periodEnd) : <span className="sr-only">{periodLabel(groupBy, row.periodStart, row.periodEnd)}</span>}
                </TableCell>
                <TableCell className="px-4 py-2">
                  <Person name={row.name} detail={row.openEntries > 0 ? "Clocked in now" : undefined} />
                </TableCell>
                <TableCell className={cn("px-4 py-2", numeric)}>{formatHoursClock(row.plannedMinutes)}</TableCell>
                <TableCell className={cn("px-4 py-2", numeric)}>{formatHoursClock(row.workedMinutes)}</TableCell>
                <TableCell className={cn("px-4 py-2 text-muted-foreground", numeric)}>{formatHoursClock(row.breakMinutes)}</TableCell>
                <TableCell className={cn("px-4 py-2", numeric, row.overtimeMinutes > 0 ? "text-overtime" : "text-muted-foreground")}>
                  {formatOvertime(row.overtimeMinutes)}
                </TableCell>
                {showWeekly ? (
                  <TableCell
                    className={cn("px-4 py-2", numeric, (row.weeklyOvertimeMinutes ?? 0) > 0 ? "text-overtime" : "text-muted-foreground")}
                  >
                    {formatOvertime(row.weeklyOvertimeMinutes)}
                  </TableCell>
                ) : null}
                <TableCell className={cn("px-4 py-2", numeric, row.lateArrivals > 0 ? "text-late" : "text-muted-foreground")}>
                  {countOrDash(row.lateArrivals)}
                </TableCell>
                <TableCell className={cn("px-4 py-2", numeric, row.missedShifts > 0 ? "text-late" : "text-muted-foreground")}>
                  {countOrDash(row.missedShifts)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
        <TableFooter className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            <TableCell className="px-4 py-2.5 font-medium" colSpan={2}>
              Total
            </TableCell>
            <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{formatHoursClock(totals.plannedMinutes)}</TableCell>
            <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{formatHoursClock(totals.workedMinutes)}</TableCell>
            <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{formatHoursClock(totals.breakMinutes)}</TableCell>
            <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{formatOvertime(totals.overtimeMinutes)}</TableCell>
            {showWeekly ? (
              <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{formatOvertime(totals.weeklyOvertimeMinutes)}</TableCell>
            ) : null}
            <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{totals.lateArrivals}</TableCell>
            <TableCell className={cn("px-4 py-2.5 font-semibold", numeric)}>{totals.missedShifts}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </section>
  );
}

/** A zero in a count column reads as noise; a dash matches the empty overtime cells beside it. */
function countOrDash(count: number): string {
  return count === 0 ? "–" : String(count);
}

function ReportSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-80 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
