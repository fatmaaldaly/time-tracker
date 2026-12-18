import type { Shift, TimeEntry } from "@time-tracker/shared";
import { CalendarOffIcon } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/states.tsx";
import { Button } from "@/components/ui/button.tsx";
import { buildFloorRows, floorWindow, type FloorRow, type FloorState, type Span } from "@/lib/floor.ts";
import { formatHoursClock, formatTime, initials, minutesIntoCairoDay } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";

/**
 * One row per person working today: the planned shift as a hatched band, worked time as a solid
 * green bar (still growing while clocked in), breaks in amber and a crimson tick at a late clock-in.
 */
export function FloorBoard({
  today,
  now,
  shifts,
  entries,
}: {
  today: string;
  now: Date;
  shifts: Shift[];
  entries: TimeEntry[];
}) {
  const rows = useMemo(() => buildFloorRows({ today, now, shifts, entries }), [today, now, shifts, entries]);
  const nowMinutes = minutesIntoCairoDay(now.toISOString());
  const range = floorWindow(rows, nowMinutes);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={CalendarOffIcon}
        title="Nobody is planned or clocked in today"
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/shifts">Plan shifts</Link>
          </Button>
        }
      >
        Shifts you plan for today and every clock-in show up here as they happen.
      </EmptyState>
    );
  }

  const hours: number[] = [];
  for (let minute = range.start; minute <= range.end; minute += 60) hours.push(minute);
  const width = range.end - range.start;
  const showEvery = width > 14 * 60 ? 2 : 1;

  return (
    <div className="px-5 pt-2 pb-4">
      {/* Hour axis */}
      <div className="grid grid-cols-[10.5rem_minmax(0,1fr)] gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]" aria-hidden>
        <div />
        <div className="relative h-6">
          {hours.map((minute, index) =>
            index % showEvery === 0 ? (
              <span
                key={minute}
                className="figures absolute top-1 -translate-x-1/2 text-xs text-muted-foreground first:translate-x-0 last:-translate-x-full"
                style={{ left: `${percent(minute, range)}%` }}
              >
                {String(Math.floor(minute / 60) % 24).padStart(2, "0")}
              </span>
            ) : null,
          )}
        </div>
      </div>

      <ul className="relative">
        {rows.map((row) => (
          <FloorRowView key={row.userId} row={row} range={range} hours={hours} now={now} nowMinutes={nowMinutes} />
        ))}
      </ul>
    </div>
  );
}

function percent(minute: number, range: Span): number {
  return ((minute - range.start) / (range.end - range.start)) * 100;
}

function place(span: Span, range: Span): { left: string; width: string } | null {
  const start = Math.max(span.start, range.start);
  const end = Math.min(span.end, range.end);
  if (end <= start) return null;
  return { left: `${percent(start, range)}%`, width: `${percent(end, range) - percent(start, range)}%` };
}

function FloorRowView({
  row,
  range,
  hours,
  now,
  nowMinutes,
}: {
  row: FloorRow;
  range: Span;
  hours: number[];
  now: Date;
  nowMinutes: number;
}) {
  const described = describe(row.state, now);
  const lateNote =
    row.lateMinutes !== null && (row.state.kind === "working" || row.state.kind === "on-break" || row.state.kind === "done")
      ? `, ${row.lateMinutes} min late`
      : "";
  const text = described.text + lateNote;
  const tone = described.tone;
  const summary = `${row.name}: ${text}`;

  return (
    <li className="grid grid-cols-[10.5rem_minmax(0,1fr)] items-center gap-4 border-t py-2.5 first:border-t-0 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary font-display text-xs font-semibold"
          aria-hidden
        >
          {initials(row.name)}
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-medium">{row.name}</p>
          <p className={cn("truncate text-xs", toneText[tone])} title={text}>
            {text}
          </p>
        </div>
      </div>

      <div className="relative h-7" role="img" aria-label={summary}>
        {/* Hour grid */}
        {hours.map((minute) => (
          <span
            key={minute}
            className="absolute inset-y-0 w-px bg-border/70"
            style={{ left: `${percent(minute, range)}%` }}
            aria-hidden
          />
        ))}

        {row.planned.map((span, index) => {
          const position = place(span, range);
          if (position === null) return null;
          return (
            <span
              key={`plan-${index}`}
              className={cn(
                "hatch absolute inset-y-0 rounded-md border",
                span.cancelled ? "border-dashed border-foreground/20 opacity-50" : "border-foreground/25",
              )}
              style={position}
              title={`${span.cancelled ? "Cancelled shift" : "Planned"} ${formatClock(span.start)}–${formatClock(span.end)}, ${span.location}`}
            />
          );
        })}

        {row.worked.map((span, index) => {
          const position = place(span, range);
          if (position === null) return null;
          return (
            <span
              key={`work-${index}`}
              className={cn("absolute inset-y-2 rounded-[4px] bg-working", span.open && "rounded-r-none")}
              style={position}
              title={`Worked ${formatClock(span.start)}–${span.open ? "now" : formatClock(span.end)}`}
            />
          );
        })}

        {row.breaks.map((span, index) => {
          const position = place(span, range);
          if (position === null) return null;
          return (
            <span
              key={`break-${index}`}
              className="absolute inset-y-2 bg-break ring-2 ring-card"
              style={position}
              title={`Break ${formatClock(span.start)}–${formatClock(span.end)}`}
            />
          );
        })}

        {row.lateAt !== null && row.lateAt >= range.start && row.lateAt <= range.end ? (
          <span
            className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-late"
            style={{ left: `${percent(row.lateAt, range)}%` }}
            title={`Late clock-in at ${formatClock(row.lateAt)}`}
          />
        ) : null}

        {/* Now */}
        {nowMinutes >= range.start && nowMinutes <= range.end ? (
          <span
            className="absolute -inset-y-2.5 w-px bg-foreground/70"
            style={{ left: `${percent(nowMinutes, range)}%` }}
            aria-hidden
          />
        ) : null}
      </div>
    </li>
  );
}

const toneText = {
  working: "text-working",
  break: "text-break",
  late: "text-late",
  muted: "text-muted-foreground",
} as const;

function formatClock(minute: number): string {
  return `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

function describe(state: FloorState, now: Date): { text: string; tone: keyof typeof toneText } {
  switch (state.kind) {
    case "working":
      return { text: `Working since ${formatTime(state.since)}`, tone: "working" };
    case "on-break": {
      const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(state.since)) / 60_000));
      return { text: `On a break, ${minutes} min`, tone: "break" };
    }
    case "done":
      return { text: `Clocked out, ${formatHoursClock(state.workedMinutes)} worked`, tone: "muted" };
    case "upcoming":
      return { text: `Starts at ${formatTime(state.at)}`, tone: "muted" };
    case "not-in":
      return { text: `Not in yet, due ${formatTime(state.at)}`, tone: "late" };
    case "missed":
      return { text: "Missed shift", tone: "late" };
    case "cancelled":
      return { text: "Shift cancelled", tone: "muted" };
  }
}
