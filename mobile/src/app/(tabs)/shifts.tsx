import type { Shift } from "@time-tracker/shared";
import { CalendarX2, MapPin } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { FlatList, RefreshControl, View } from "react-native";
import { Screen, ScreenHeader } from "@/components/screen";
import { EmptyState, ErrorState } from "@/components/states";
import { Tag } from "@/components/status-badge";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { SHIFT_DAYS_AHEAD, useUpcomingShifts } from "@/hooks/use-api";
import { errorMessage } from "@/lib/api";
import { cairoDate, dateParts, formatLongDay, formatMinutes, formatRelativeDay, formatTimeRange } from "@/lib/format";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

export default function ShiftsScreen() {
  const shifts = useUpcomingShifts();
  const { colorScheme } = useColorScheme();
  const today = cairoDate(new Date());

  return (
    <Screen>
      <FlatList
        data={shifts.data ?? []}
        keyExtractor={(shift) => shift.id}
        contentContainerClassName="gap-3 px-5 pb-10"
        ListHeaderComponent={
          <ScreenHeader title="Shifts" subtitle={`Your plan for the next ${SHIFT_DAYS_AHEAD} days`} className="px-0" />
        }
        renderItem={({ item }) => <ShiftCard shift={item} today={today} />}
        ListEmptyComponent={
          shifts.isPending ? (
            <ShiftsSkeleton />
          ) : shifts.isError ? (
            <ErrorState message={errorMessage(shifts.error)} onRetry={() => void shifts.refetch()} retrying={shifts.isFetching} />
          ) : (
            <EmptyState
              icon={CalendarX2}
              title="No shifts planned"
              body={`Nothing is planned for you in the next ${SHIFT_DAYS_AHEAD} days. You can still clock in; your manager plans shifts from the dashboard.`}
            />
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={shifts.isRefetching}
            onRefresh={() => void shifts.refetch()}
            tintColor={THEME[colorScheme === "dark" ? "dark" : "light"].mutedForeground}
          />
        }
      />
    </Screen>
  );
}

function ShiftCard({ shift, today }: { shift: Shift; today: string }) {
  const day = cairoDate(shift.plannedStart);
  const cancelled = shift.cancelledAt !== null;
  const isToday = day === today;
  const parts = dateParts(day);
  const relative = formatRelativeDay(day, today);
  // The tile already shows the weekday; name the day only when it's today or tomorrow.
  const soon = relative === "Today" || relative === "Tomorrow";

  return (
    <View
      className={cn(
        "flex-row overflow-hidden rounded-xl border bg-card",
        isToday && !cancelled ? "border-primary" : "border-border",
        cancelled && "opacity-70",
      )}
      accessible
      accessibilityLabel={`${soon ? `${relative}, ` : ""}${formatLongDay(day)}: ${formatTimeRange(shift.plannedStart, shift.plannedEnd)} at ${shift.location}${cancelled ? ", cancelled" : ""}`}
    >
      <View className={cn("w-20 items-center justify-center gap-0.5 py-4", isToday && !cancelled ? "bg-primary" : "bg-muted")}>
        <Text className={cn("text-xs font-sans-semibold", isToday && !cancelled ? "text-primary-foreground" : "text-muted-foreground")}>
          {parts.weekday}
        </Text>
        <Text className={cn("font-display-bold text-3xl leading-8", isToday && !cancelled && "text-primary-foreground")}>{parts.day}</Text>
        <Text className={cn("text-xs", isToday && !cancelled ? "text-primary-foreground" : "text-muted-foreground")}>{parts.month}</Text>
      </View>

      <View className="flex-1 justify-center gap-1.5 p-4">
        {soon || cancelled ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="muted">{soon ? relative : ""}</Text>
            {cancelled ? <Tag label="Cancelled" tone="danger" /> : null}
          </View>
        ) : null}
        <Text
          className={cn("font-display text-2xl", cancelled && "text-muted-foreground line-through")}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {formatTimeRange(shift.plannedStart, shift.plannedEnd)}
        </Text>
        <View className="flex-row items-center gap-3">
          <Text className="text-sm">{formatMinutes(shift.plannedMinutes)}</Text>
          <View className="flex-1 flex-row items-center gap-1">
            <Icon as={MapPin} size={14} className="text-muted-foreground" />
            <Text variant="muted" numberOfLines={1} className="flex-1">
              {shift.location}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function ShiftsSkeleton() {
  return (
    <View className="gap-3" accessibilityLabel="Loading your shifts">
      {[0, 1, 2, 3].map((key) => (
        <Skeleton key={key} className="h-24 rounded-xl" />
      ))}
    </View>
  );
}
