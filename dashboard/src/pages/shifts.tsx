import { WEEK_STARTS_ON, addDays, dateSchema, eachDay, startOfWeek, type Employee, type Shift } from "@time-tracker/shared";
import { CalendarPlusIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, UsersIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { PageHeader } from "@/components/page-header.tsx";
import { ShiftDialog, type ShiftDialogTarget } from "@/components/shift-dialog.tsx";
import { EmptyState, ErrorState } from "@/components/states.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useEmployees, useShifts } from "@/hooks/use-api.ts";
import { cairoDate, dateParts, formatDayRange, formatHoursClock, formatTime, initials } from "@/lib/format.ts";
import { usualLocation } from "@/lib/shift-form.ts";
import { cn } from "@/lib/utils.ts";

export function ShiftsPage() {
  const today = cairoDate(new Date());
  const [params, setParams] = useSearchParams();
  const requested = dateSchema.safeParse(params.get("week"));
  const weekStart = startOfWeek(requested.success ? requested.data : today, WEEK_STARTS_ON);
  const weekEnd = addDays(weekStart, 6);
  const days = eachDay(weekStart, weekEnd);
  const thisWeek = startOfWeek(today, WEEK_STARTS_ON);

  const employees = useEmployees();
  const shifts = useShifts(weekStart, weekEnd);
  const [dialog, setDialog] = useState<ShiftDialogTarget | null>(null);

  const goTo = (week: string) =>
    setParams(week === thisWeek ? new URLSearchParams() : new URLSearchParams({ week }), { replace: true });

  const location = usualLocation(shifts.data ?? []);
  const planNew = (userId: string, date: string) =>
    setDialog({ mode: "create", values: { userId, date, start: "09:00", end: "17:00", location } });

  const error = employees.error ?? shifts.error;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Shifts"
        description="Plan the week. Click an empty day to add a shift, or a shift to change or cancel it."
        actions={
          <Button onClick={() => planNew("", today >= weekStart && today <= weekEnd ? today : weekStart)}>
            <CalendarPlusIcon data-icon="inline-start" />
            Add shift
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => goTo(addDays(weekStart, -7))}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="outline" size="icon" aria-label="Next week" onClick={() => goTo(addDays(weekStart, 7))}>
            <ChevronRightIcon />
          </Button>
        </div>
        <h2 className="ml-2 text-2xl font-semibold" aria-live="polite">
          {formatDayRange(weekStart, weekEnd)}
        </h2>
        {weekStart !== thisWeek ? (
          <Button variant="ghost" size="sm" onClick={() => goTo(thisWeek)}>
            Back to this week
          </Button>
        ) : null}
      </div>

      <section className="overflow-hidden rounded-xl border bg-card" aria-label="Weekly shift plan">
        {error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              void employees.refetch();
              void shifts.refetch();
            }}
          />
        ) : !employees.data || !shifts.data ? (
          <PlannerSkeleton />
        ) : (
          <Planner
            days={days}
            today={today}
            employees={employees.data}
            shifts={shifts.data}
            dimmed={shifts.isPlaceholderData}
            onAdd={planNew}
            onEdit={(shift) => setDialog({ mode: "edit", shift })}
          />
        )}
      </section>

      <ShiftDialog target={dialog} employees={employees.data ?? []} onClose={() => setDialog(null)} />
    </div>
  );
}

function Planner({
  days,
  today,
  employees,
  shifts,
  dimmed,
  onAdd,
  onEdit,
}: {
  days: string[];
  today: string;
  employees: Employee[];
  shifts: Shift[];
  dimmed: boolean;
  onAdd: (userId: string, date: string) => void;
  onEdit: (shift: Shift) => void;
}) {
  // Employees always get a row; managers and admins only when they have a shift this week.
  const rows = useMemo(() => {
    const withShifts = new Set(shifts.map((shift) => shift.userId));
    return employees.filter((employee) => employee.role === "employee" || withShifts.has(employee.id));
  }, [employees, shifts]);

  const byCell = useMemo(() => {
    const cells = new Map<string, Shift[]>();
    for (const shift of shifts) {
      const key = `${shift.userId}:${cairoDate(shift.plannedStart)}`;
      cells.set(key, [...(cells.get(key) ?? []), shift]);
    }
    for (const list of cells.values()) list.sort((a, b) => a.plannedStart.localeCompare(b.plannedStart));
    return cells;
  }, [shifts]);

  if (rows.length === 0) {
    return (
      <EmptyState icon={UsersIcon} title="No employees yet">
        People who sign up in the mobile app appear here, ready to plan.
      </EmptyState>
    );
  }

  return (
    <div className={cn("overflow-x-auto transition-opacity", dimmed && "opacity-60")}>
      <table className="w-full min-w-[880px] table-fixed border-collapse text-sm">
        <colgroup>
          <col className="w-40 xl:w-48" />
          {days.map((day) => (
            <col key={day} />
          ))}
          <col className="w-24 xl:w-28" />
        </colgroup>
        <thead>
          <tr className="border-b bg-muted/50">
            <th scope="col" className="sticky left-0 z-10 bg-muted px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">
              Employee
            </th>
            {days.map((day) => {
              const parts = dateParts(day);
              const isToday = day === today;
              return (
                <th key={day} scope="col" className={cn("px-2 py-2 text-left font-normal", isToday && "bg-working-soft")}>
                  <span className={cn("block text-xs", isToday ? "font-medium text-working" : "text-muted-foreground")}>
                    {isToday ? "Today" : parts.weekday}
                  </span>
                  <span className="figures text-lg leading-none font-semibold">
                    {parts.day} {parts.month}
                  </span>
                </th>
              );
            })}
            <th scope="col" className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">
              Planned
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((employee) => {
            const planned = shifts
              .filter((shift) => shift.userId === employee.id && shift.cancelledAt === null)
              .reduce((sum, shift) => sum + shift.plannedMinutes, 0);
            const target = employee.weeklyTargetHours * 60;
            return (
              <tr key={employee.id} className="border-b last:border-b-0">
                <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal xl:px-4">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary font-display text-xs font-semibold" aria-hidden>
                      {initials(employee.name)}
                    </span>
                    <span className="truncate font-medium">{employee.name}</span>
                  </span>
                </th>
                {days.map((day) => (
                  <DayCell
                    key={day}
                    isToday={day === today}
                    isPast={day < today}
                    shifts={byCell.get(`${employee.id}:${day}`) ?? []}
                    label={`Add a shift for ${employee.name} on ${dateParts(day).weekday} ${dateParts(day).day} ${dateParts(day).month}`}
                    onAdd={() => onAdd(employee.id, day)}
                    onEdit={onEdit}
                  />
                ))}
                <td className="px-3 py-2 text-right align-middle xl:px-4">
                  <span className={cn("figures block text-lg leading-none font-semibold", planned > target && "text-overtime")}>
                    {formatHoursClock(planned)}
                  </span>
                  <span className="text-xs whitespace-nowrap text-muted-foreground">
                    of {employee.weeklyTargetHours} h<span className="hidden xl:inline"> target</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DayCell({
  shifts,
  isToday,
  isPast,
  label,
  onAdd,
  onEdit,
}: {
  shifts: Shift[];
  isToday: boolean;
  isPast: boolean;
  label: string;
  onAdd: () => void;
  onEdit: (shift: Shift) => void;
}) {
  return (
    <td className={cn("group/cell h-16 border-l px-1 py-1.5 align-top xl:px-1.5", isToday && "bg-working-soft/40")}>
      <div className="flex h-full flex-col gap-1">
        {shifts.map((shift) => {
          const cancelled = shift.cancelledAt !== null;
          return (
            <button
              key={shift.id}
              type="button"
              onClick={() => onEdit(shift)}
              className={cn(
                "w-full rounded-md border px-1.5 py-1 text-left xl:px-2 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                cancelled
                  ? "hatch border-dashed text-muted-foreground"
                  : "border-primary/15 bg-primary/[0.06] hover:border-primary/40 hover:bg-primary/10",
              )}
            >
              <span className={cn("figures block text-sm leading-tight font-semibold whitespace-nowrap xl:text-[15px]", cancelled && "line-through")}>
                {formatTime(shift.plannedStart)}–{formatTime(shift.plannedEnd)}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {cancelled ? "Cancelled" : shift.location}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onAdd}
          aria-label={label}
          className={cn(
            "grid min-h-7 flex-1 place-items-center rounded-md border border-dashed border-transparent text-muted-foreground opacity-0 transition hover:border-border hover:bg-muted focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 group-hover/cell:opacity-100",
            shifts.length === 0 && !isPast && "opacity-40",
          )}
        >
          <PlusIcon className="size-4" />
        </button>
      </div>
    </td>
  );
}

function PlannerSkeleton() {
  return (
    <div className="space-y-px">
      <div className="h-14 bg-muted/50" />
      {Array.from({ length: 6 }, (_, row) => (
        <div key={row} className="flex items-center gap-3 border-t px-4 py-3">
          <Skeleton className="h-7 w-40" />
          {Array.from({ length: 7 }, (_, cell) => (
            <Skeleton key={cell} className="h-10 flex-1" />
          ))}
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}
