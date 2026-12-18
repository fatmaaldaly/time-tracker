import type { Shift } from "@time-tracker/shared";
import { MapPin } from "lucide-react-native";
import { View } from "react-native";
import { Tag } from "@/components/status-badge";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { DaySummary } from "@/lib/clock";
import { formatMinutes, formatTime, formatTimeRange } from "@/lib/format";

/** Today's planned shift next to what actually happened, side by side. */
export function PlannedActual({ shift, day }: { shift: Shift | null; day: DaySummary }) {
  const lateMinutes = day.late?.metrics.lateMinutes ?? 0;

  return (
    <View className="flex-row rounded-xl border border-border bg-card">
      <View className="flex-1 gap-1 p-4" accessible accessibilityLabel={plannedLabel(shift)}>
        <Text variant="muted">Planned</Text>
        {shift === null ? (
          <>
            <Text className="font-display text-2xl text-muted-foreground">No shift</Text>
            <Text variant="muted">Hours today still count toward your week.</Text>
          </>
        ) : (
          <>
            <Text className="font-display text-2xl" style={{ fontVariant: ["tabular-nums"] }}>
              {formatTimeRange(shift.plannedStart, shift.plannedEnd)}
            </Text>
            <Text className="text-sm">{formatMinutes(shift.plannedMinutes)}</Text>
            <View className="flex-row items-center gap-1">
              <Icon as={MapPin} size={14} className="text-muted-foreground" />
              <Text variant="muted" numberOfLines={1} className="flex-1">
                {shift.location}
              </Text>
            </View>
          </>
        )}
      </View>

      <View className="w-px bg-border" />

      <View className="flex-1 gap-1 p-4" accessible accessibilityLabel={actualLabel(day, lateMinutes)}>
        <Text variant="muted">Actual</Text>
        {day.firstIn === null ? (
          <>
            <Text className="font-display text-2xl text-muted-foreground">Not yet</Text>
            <Text variant="muted">Clock in to start your day.</Text>
          </>
        ) : (
          <>
            <Text className="font-display text-2xl" style={{ fontVariant: ["tabular-nums"] }}>
              {formatTimeRange(day.firstIn, day.lastOut)}
            </Text>
            <Text className="text-sm">{formatMinutes(Math.floor(day.workedSeconds / 60))} worked</Text>
            {day.breakSeconds > 0 ? (
              <Text variant="muted">{formatMinutes(Math.floor(day.breakSeconds / 60))} of breaks</Text>
            ) : null}
            {lateMinutes > 0 ? (
              <View className="mt-1 flex-row">
                <Tag label={`Late ${formatMinutes(lateMinutes)}`} tone="warning" />
              </View>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

function plannedLabel(shift: Shift | null): string {
  if (shift === null) return "Planned: no shift today";
  return `Planned: ${formatTime(shift.plannedStart)} to ${formatTime(shift.plannedEnd)}, ${formatMinutes(shift.plannedMinutes)}, at ${shift.location}`;
}

function actualLabel(day: DaySummary, lateMinutes: number): string {
  if (day.firstIn === null) return "Actual: not clocked in yet";
  const end = day.lastOut === null ? "now" : formatTime(day.lastOut);
  const late = lateMinutes > 0 ? `, late by ${formatMinutes(lateMinutes)}` : "";
  return `Actual: ${formatTime(day.firstIn)} to ${end}, ${formatMinutes(Math.floor(day.workedSeconds / 60))} worked${late}`;
}
