import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart.tsx";
import { formatHoursClock, formatOvertime } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";

export interface HoursPoint {
  /** Axis label, e.g. "Sun 14". */
  label: string;
  /** Tooltip heading, e.g. "Sunday 14 December". */
  title: string;
  plannedMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
}

const config = {
  planned: { label: "Planned", color: "var(--chart-planned)" },
  worked: { label: "Worked", color: "var(--chart-worked)" },
} satisfies ChartConfig;

/**
 * Worked hours per period against the plan. Planned time is a gray reference bar; worked time is the
 * one coloured series. Bars are in hours so the axis reads naturally.
 */
export function HoursChart({ points, className }: { points: HoursPoint[]; className?: string }) {
  const data = points.map((point) => ({
    ...point,
    planned: point.plannedMinutes / 60,
    worked: point.workedMinutes / 60,
  }));

  // A fixed bar width keeps each planned/worked pair side by side, however few periods there are.
  const barSize = points.length > 20 ? 8 : points.length > 10 ? 14 : 24;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center gap-4 text-xs text-muted-foreground" aria-hidden>
        <LegendKey className="bg-chart-planned" label="Planned" />
        <LegendKey className="bg-chart-worked" label="Worked" />
      </div>
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} strokeDasharray="0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={44}
            allowDecimals={false}
            tickFormatter={(value: number) => `${value}h`}
          />
          <ChartTooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<HoursTooltip />} />
          <Bar dataKey="planned" fill="var(--color-planned)" radius={[4, 4, 0, 0]} barSize={barSize} />
          <Bar dataKey="worked" fill="var(--color-worked)" radius={[4, 4, 0, 0]} barSize={barSize} />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

function LegendKey({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-2.5 rounded-[3px]", className)} />
      {label}
    </span>
  );
}

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: HoursPoint }>;
}

function HoursTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || point === undefined) return null;
  const rows: Array<[string, string, string]> = [
    ["bg-chart-planned", "Planned", formatHoursClock(point.plannedMinutes)],
    ["bg-chart-worked", "Worked", formatHoursClock(point.workedMinutes)],
  ];
  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-medium text-foreground">{point.title}</p>
      <dl className="space-y-1">
        {rows.map(([swatch, name, value]) => (
          <div key={name} className="flex items-center gap-2">
            <span className={cn("size-2 rounded-[2px]", swatch)} aria-hidden />
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="ml-auto font-medium text-foreground tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex items-center gap-2 border-t pt-1">
          <dt className="pl-4 text-muted-foreground">Overtime</dt>
          <dd className="ml-auto font-medium text-foreground tabular-nums">{formatOvertime(point.overtimeMinutes)}</dd>
        </div>
      </dl>
    </div>
  );
}
