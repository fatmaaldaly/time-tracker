import { WEEK_STARTS_ON, addDays, eachDay, startOfWeek, type TimeEntry } from "@time-tracker/shared";
import { CheckIcon, CoffeeIcon, InboxIcon } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { FloorBoard } from "@/components/floor-board.tsx";
import { HoursChart, type HoursPoint } from "@/components/hours-chart.tsx";
import { PageHeader } from "@/components/page-header.tsx";
import { Person } from "@/components/person.tsx";
import { EmptyState, ErrorState } from "@/components/states.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  useApproveEntry,
  useDayEntries,
  useEntries,
  useOpenEntries,
  usePendingCount,
  useReport,
  useShifts,
} from "@/hooks/use-api.ts";
import { useNow } from "@/hooks/use-now.ts";
import { errorMessage } from "@/lib/api.ts";
import {
  cairoDate,
  dateParts,
  formatDayRange,
  formatHoursClock,
  formatLongDay,
  formatMinutes,
  formatShortDay,
  formatTimeRange,
} from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";
import { useProfile } from "@/providers/auth-provider.tsx";
import { useLiveStatus } from "@/providers/live-updates-provider.tsx";

export function OverviewPage() {
  const now = new Date(useNow(30_000));
  const today = cairoDate(now);
  const weekStart = startOfWeek(today, WEEK_STARTS_ON);
  const weekEnd = addDays(weekStart, 6);

  return (
    <div className="space-y-8">
      <PageHeader title="Overview" description={`${formatLongDay(today)}. Week of ${formatDayRange(weekStart, weekEnd)}.`} />
      <Kpis today={today} weekStart={weekStart} weekEnd={weekEnd} />
      <Floor today={today} now={now} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <WeekChart weekStart={weekStart} weekEnd={weekEnd} />
        <PendingApprovals />
      </div>
    </div>
  );
}

// --- KPIs -------------------------------------------------------------------------------

function Kpis({ today, weekStart, weekEnd }: { today: string; weekStart: string; weekEnd: string }) {
  const open = useOpenEntries();
  const week = useReport({ from: weekStart, to: weekEnd, groupBy: "week" }, { refetchInterval: 60_000 });
  const todayReport = useReport({ from: today, to: today, groupBy: "day" }, { refetchInterval: 60_000 });
  const pending = usePendingCount();

  const onBreak = open.data?.filter((entry) => entry.breaks.some((item) => item.endAt === null)).length ?? 0;
  const totals = week.data?.totals;
  const weeklyOvertime = totals?.weeklyOvertimeMinutes ?? 0;

  return (
    <section aria-label="Key figures" className="grid overflow-hidden rounded-xl border bg-card sm:grid-cols-2 lg:grid-cols-5">
      <Kpi
        label="Clocked in now"
        loading={open.isPending}
        onRetry={open.isError && open.data === undefined ? () => void open.refetch() : undefined}
        value={open.data ? String(open.data.length) : "–"}
        detail={open.data ? (onBreak > 0 ? `${onBreak} on a break` : "Nobody on a break") : undefined}
        tone={open.data && open.data.length > 0 ? "working" : undefined}
      />
      <Kpi
        label="Hours this week"
        loading={week.isPending}
        onRetry={week.isError && week.data === undefined ? () => void week.refetch() : undefined}
        value={totals ? formatHoursClock(totals.workedMinutes) : "–"}
        detail={totals ? `of ${formatHoursClock(totals.plannedMinutes)} planned` : undefined}
      />
      <Kpi
        label="Overtime this week"
        loading={week.isPending}
        onRetry={week.isError && week.data === undefined ? () => void week.refetch() : undefined}
        value={totals ? formatHoursClock(totals.overtimeMinutes) : "–"}
        detail={totals ? `Beyond planned shifts. Weekly targets: +${formatHoursClock(weeklyOvertime)}` : undefined}
        tone={totals && totals.overtimeMinutes > 0 ? "overtime" : undefined}
      />
      <Kpi
        label="Late arrivals today"
        loading={todayReport.isPending}
        onRetry={todayReport.isError && todayReport.data === undefined ? () => void todayReport.refetch() : undefined}
        value={todayReport.data ? String(todayReport.data.totals.lateArrivals) : "–"}
        detail={
          todayReport.data
            ? todayReport.data.totals.missedShifts > 0
              ? `${todayReport.data.totals.missedShifts} shift${todayReport.data.totals.missedShifts === 1 ? "" : "s"} with no clock-in`
              : "Past the 5-minute grace period"
            : undefined
        }
        tone={todayReport.data && todayReport.data.totals.lateArrivals > 0 ? "late" : undefined}
      />
      <Kpi
        label="Waiting for approval"
        loading={pending.isPending}
        onRetry={pending.isError && pending.data === undefined ? () => void pending.refetch() : undefined}
        value={pending.data !== undefined ? String(pending.data) : "–"}
        detail={
          <Link to="/entries?status=pending" className="underline-offset-4 hover:text-foreground hover:underline">
            Review entries
          </Link>
        }
      />
    </section>
  );
}

const toneClass = { working: "text-working", overtime: "text-overtime", late: "text-late" } as const;

function Kpi({
  label,
  value,
  detail,
  loading,
  onRetry,
  tone,
}: {
  label: string;
  value: string;
  detail?: React.ReactNode;
  loading: boolean;
  /** Set when the figure failed to load: the tile says so and offers to try again. */
  onRetry?: (() => void) | undefined;
  tone?: keyof typeof toneClass | undefined;
}) {
  const failed = onRetry !== undefined;
  return (
    <div className="flex flex-col gap-1 border-b p-5 last:border-b-0 sm:[&:nth-child(odd)]:border-r lg:border-r lg:border-b-0 lg:last:border-r-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      {loading ? (
        <Skeleton className="my-1 h-9 w-20" />
      ) : (
        <p className={cn("figures text-4xl leading-tight font-semibold", failed ? "text-muted-foreground" : tone ? toneClass[tone] : undefined)}>
          {failed ? "–" : value}
        </p>
      )}
      <div className="min-h-5 text-xs text-muted-foreground">
        {loading ? (
          <Skeleton className="h-3 w-28" />
        ) : failed ? (
          <span role="alert">
            Didn't load.{" "}
            <button type="button" onClick={onRetry} className="font-medium text-foreground underline underline-offset-4">
              Try again
            </button>
          </span>
        ) : (
          detail
        )}
      </div>
    </div>
  );
}

// --- Today on the floor -----------------------------------------------------------------

function Floor({ today, now }: { today: string; now: Date }) {
  const shifts = useShifts(today, today);
  const entries = useDayEntries(today);
  const open = useOpenEntries();

  const allEntries = useMemo<TimeEntry[]>(
    () => [...(entries.data ?? []), ...(open.data ?? [])],
    [entries.data, open.data],
  );

  const failed = shifts.error ?? entries.error ?? open.error;
  return (
    <section aria-labelledby="floor-title" className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b px-5 py-4">
        <div>
          <div className="flex items-baseline gap-3">
            <h2 id="floor-title" className="text-2xl font-semibold">
              Today on the floor
            </h2>
            <LiveBadge />
          </div>
          <p className="text-sm text-muted-foreground">Planned shifts against actual clock-ins.</p>
        </div>
        <FloorLegend />
      </div>
      {failed ? (
        <ErrorState
          error={failed}
          onRetry={() => {
            void shifts.refetch();
            void entries.refetch();
            void open.refetch();
          }}
        />
      ) : !shifts.data || !entries.data || !open.data ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-4">
              <Skeleton className="h-9 w-44" />
              <Skeleton className="h-6 flex-1" />
            </div>
          ))}
        </div>
      ) : (
        <FloorBoard today={today} now={now} shifts={shifts.data} entries={allEntries} />
      )}
    </section>
  );
}

/** Whether clock-ins and breaks are arriving as they happen, or the board is catching up. */
function LiveBadge() {
  const status = useLiveStatus();
  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-working" title="Updates as people clock in, take breaks and clock out">
        <span className="relative flex size-2" aria-hidden>
          <span className="absolute inline-flex size-full rounded-full bg-working opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex size-2 rounded-full bg-working" />
        </span>
        Live
      </span>
    );
  }
  return (
    <span className="text-xs text-muted-foreground" role="status">
      {status === "connecting" ? "Connecting…" : "Reconnecting: updates every minute until then"}
    </span>
  );
}

function FloorLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span className="hatch h-2.5 w-5 rounded-sm border border-foreground/20" aria-hidden />
        Planned shift
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-5 rounded-sm bg-working" aria-hidden />
        Worked
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-5 rounded-sm bg-break" aria-hidden />
        Break
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-3 w-0.5 bg-late" aria-hidden />
        Late clock-in
      </li>
    </ul>
  );
}

// --- This week --------------------------------------------------------------------------

function WeekChart({ weekStart, weekEnd }: { weekStart: string; weekEnd: string }) {
  const report = useReport({ from: weekStart, to: weekEnd, groupBy: "day" }, { refetchInterval: 60_000 });

  const points = useMemo<HoursPoint[]>(() => {
    const byDay = new Map<string, HoursPoint>();
    for (const day of eachDay(weekStart, weekEnd)) {
      const parts = dateParts(day);
      byDay.set(day, {
        label: `${parts.weekday} ${parts.day}`,
        title: formatLongDay(day),
        plannedMinutes: 0,
        workedMinutes: 0,
        overtimeMinutes: 0,
      });
    }
    for (const row of report.data?.rows ?? []) {
      const point = byDay.get(row.periodStart);
      if (!point) continue;
      point.plannedMinutes += row.plannedMinutes;
      point.workedMinutes += row.workedMinutes;
      point.overtimeMinutes += row.overtimeMinutes;
    }
    return [...byDay.values()];
  }, [report.data, weekStart, weekEnd]);

  return (
    <section aria-labelledby="week-title" className="rounded-xl border bg-card p-5">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="week-title" className="text-2xl font-semibold">
          Hours this week
        </h2>
        <Link to="/reports" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Open reports
        </Link>
      </div>
      {report.error ? (
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      ) : report.isPending ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <HoursChart points={points} />
      )}
    </section>
  );
}

// --- Waiting for approval ---------------------------------------------------------------

const PREVIEW_SIZE = 5;

function PendingApprovals() {
  const profile = useProfile();
  const pending = useEntries({ status: "pending", open: false, page: 1, pageSize: PREVIEW_SIZE });
  const approve = useApproveEntry();

  const onApprove = (entry: TimeEntry) => {
    approve.mutate(entry.id, {
      onSuccess: () => toast.success(`Approved ${entry.employee?.name ?? "the entry"}, ${formatShortDay(cairoDate(entry.clockIn))}`),
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <section aria-labelledby="pending-title" className="flex flex-col rounded-xl border bg-card">
      <div className="flex items-baseline justify-between gap-4 px-5 pt-5 pb-3">
        <h2 id="pending-title" className="text-2xl font-semibold">
          Waiting for approval
        </h2>
        {pending.data && pending.data.total > 0 ? (
          <span className="figures text-lg text-muted-foreground">{pending.data.total}</span>
        ) : null}
      </div>
      {pending.error ? (
        <ErrorState error={pending.error} onRetry={() => void pending.refetch()} />
      ) : pending.isPending ? (
        <div className="space-y-3 px-5 pb-5">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      ) : pending.data.items.length === 0 ? (
        <EmptyState icon={InboxIcon} title="All caught up">
          Every finished entry is approved or corrected.
        </EmptyState>
      ) : (
        <>
          <ul className="flex-1 divide-y border-t">
            {pending.data.items.map((entry) => {
              const own = entry.userId === profile.id;
              const busy = approve.isPending && approve.variables === entry.id;
              return (
                <li key={entry.id} className="flex items-center gap-3 px-5 py-3">
                  <Person
                    name={entry.employee?.name ?? "Unknown"}
                    detail={`${formatShortDay(cairoDate(entry.clockIn))}, ${formatTimeRange(entry.clockIn, entry.clockOut)}`}
                    className="flex-1"
                  />
                  <span className="figures hidden text-base sm:inline" title="Worked">
                    {formatMinutes(entry.metrics.workedMinutes)}
                  </span>
                  {entry.metrics.breakWarning ? (
                    <CoffeeIcon className="size-4 text-break" aria-label="Break rule not met" />
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={own || busy}
                    title={own ? "Someone else approves your own entries" : undefined}
                    onClick={() => onApprove(entry)}
                  >
                    <CheckIcon data-icon="inline-start" />
                    Approve
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="border-t px-5 py-3">
            <Button asChild variant="ghost" size="sm" className="-ml-2">
              <Link to="/entries?status=pending">
                Review all pending entries
              </Link>
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
