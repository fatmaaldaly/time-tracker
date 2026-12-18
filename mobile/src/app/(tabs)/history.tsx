import { WEEK_STARTS_ON, addDays, startOfWeek, type ReportRow, type TimeEntry } from "@time-tracker/shared";
import { History as HistoryIcon } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { ActivityIndicator, RefreshControl, SectionList, View } from "react-native";
import { Screen, ScreenHeader } from "@/components/screen";
import { EmptyState, ErrorState } from "@/components/states";
import { StatusBadge, Tag } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useHistory } from "@/hooks/use-api";
import { errorMessage } from "@/lib/api";
import {
  cairoDate,
  formatDayRange,
  formatLongDay,
  formatMinutes,
  formatRelativeDay,
  formatShortDay,
  formatTimeRange,
} from "@/lib/format";
import type { HistoryPeriod } from "@/lib/history";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

type GroupBy = "day" | "week";

export default function HistoryScreen() {
  const [groupBy, setGroupBy] = useState<GroupBy>("day");
  const history = useHistory(groupBy);
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];
  const today = cairoDate(new Date());

  const periods = history.data?.pages.flatMap((page) => page.periods) ?? [];
  const sections = periods.map((period) => ({ key: `${period.row.periodStart}`, period, data: period.entries }));

  return (
    <Screen>
      <SectionList
        sections={sections}
        keyExtractor={(entry) => entry.id}
        stickySectionHeadersEnabled={false}
        // NativeWind does not style SectionList's content container, so pad it directly.
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        ListHeaderComponent={
          <View className="gap-4 pb-2">
            <ScreenHeader title="History" subtitle="Your hours, overtime and how each entry stands" className="px-0 pb-0" />
            <ToggleGroup
              type="single"
              value={groupBy}
              onValueChange={(value) => {
                if (value === "day" || value === "week") setGroupBy(value);
              }}
              variant="outline"
              className="self-stretch"
            >
              <ToggleGroupItem value="day" isFirst aria-label="Group by day" className="flex-1">
                <Text>By day</Text>
              </ToggleGroupItem>
              <ToggleGroupItem value="week" isLast aria-label="Group by week" className="flex-1">
                <Text>By week</Text>
              </ToggleGroupItem>
            </ToggleGroup>
          </View>
        }
        renderSectionHeader={({ section }) => <PeriodHeader period={section.period} groupBy={groupBy} today={today} />}
        renderItem={({ item }) => <EntryRow entry={item} showDay={groupBy === "week"} />}
        ListEmptyComponent={
          history.isPending ? (
            <HistorySkeleton />
          ) : history.isError ? (
            <ErrorState message={errorMessage(history.error)} onRetry={() => void history.refetch()} retrying={history.isFetching} />
          ) : (
            <EmptyState
              icon={HistoryIcon}
              title="No hours yet"
              body="Once you clock in, your days and weeks show up here with their hours and overtime."
            />
          )
        }
        ListFooterComponent={
          sections.length === 0 ? undefined : history.isFetchingNextPage ? (
            <View className="py-6">
              <ActivityIndicator color={colors.mutedForeground} />
            </View>
          ) : history.isFetchNextPageError ? (
            <Text variant="muted" className="py-6 text-center" onPress={() => void history.fetchNextPage()}>
              Couldn’t load older history. Tap to try again.
            </Text>
          ) : !history.hasNextPage ? (
            <Text variant="muted" className="py-6 text-center">
              That’s all your history.
            </Text>
          ) : undefined
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (history.hasNextPage && !history.isFetchingNextPage && !history.isFetchNextPageError) void history.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={history.isRefetching && !history.isFetchingNextPage}
            onRefresh={() => void history.refetch()}
            tintColor={colors.mutedForeground}
          />
        }
      />
    </Screen>
  );
}

function periodTitle(row: ReportRow, groupBy: GroupBy, today: string): { title: string; detail: string | null } {
  if (groupBy === "day") {
    const relative = formatRelativeDay(row.periodStart, today);
    const recent = relative === "Today" || relative === "Yesterday";
    return { title: recent ? relative : formatLongDay(row.periodStart), detail: recent ? formatLongDay(row.periodStart) : null };
  }
  const weekStart = startOfWeek(row.periodStart, WEEK_STARTS_ON);
  const thisWeek = startOfWeek(today, WEEK_STARTS_ON);
  const range = formatDayRange(weekStart, addDays(weekStart, 6));
  if (weekStart === thisWeek) return { title: "This week", detail: range };
  if (weekStart === addDays(thisWeek, -7)) return { title: "Last week", detail: range };
  return { title: range, detail: null };
}

function PeriodHeader({ period, groupBy, today }: { period: HistoryPeriod; groupBy: GroupBy; today: string }) {
  const { row } = period;
  const { title, detail } = periodTitle(row, groupBy, today);
  // By day: time beyond that day's shift. By week: time beyond the weekly target.
  const overtime = groupBy === "day" ? row.overtimeMinutes : (row.weeklyOvertimeMinutes ?? 0);

  return (
    <View className="mt-6 gap-3 pb-3" accessibilityRole="header">
      <View className="flex-row items-end justify-between gap-3">
        <View className="flex-1">
          <Text variant="h3">{title}</Text>
          {detail ? <Text variant="muted">{detail}</Text> : null}
        </View>
        <View className="items-end">
          <Text className="font-display-bold text-2xl" style={{ fontVariant: ["tabular-nums"] }}>
            {formatMinutes(row.workedMinutes)}
          </Text>
          <Text variant="muted">worked</Text>
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {row.plannedMinutes > 0 ? <Tag label={`Planned ${formatMinutes(row.plannedMinutes)}`} /> : null}
        {overtime > 0 ? (
          <View className="rounded-md bg-working/10 px-2 py-0.5">
            <Text className="text-xs font-sans-semibold text-working">
              {groupBy === "day" ? "Overtime" : "Over target"} +{formatMinutes(overtime)}
            </Text>
          </View>
        ) : null}
        {row.lateArrivals > 0 ? (
          <Tag label={row.lateArrivals === 1 ? "1 late arrival" : `${row.lateArrivals} late arrivals`} tone="warning" />
        ) : null}
        {row.missedShifts > 0 ? (
          <Tag label={row.missedShifts === 1 ? "1 missed shift" : `${row.missedShifts} missed shifts`} tone="danger" />
        ) : null}
      </View>
    </View>
  );
}

function EntryRow({ entry, showDay }: { entry: TimeEntry; showDay: boolean }) {
  const open = entry.clockOut === null;
  const { metrics } = entry;
  return (
    <View className="mb-2 gap-2 rounded-xl border border-border bg-card p-4">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          {showDay ? <Text variant="muted">{formatShortDay(cairoDate(entry.clockIn))}</Text> : null}
          <Text className="font-display text-xl" style={{ fontVariant: ["tabular-nums"] }}>
            {formatTimeRange(entry.clockIn, entry.clockOut)}
          </Text>
        </View>
        <StatusBadge status={entry.status} open={open} />
      </View>
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
        <Text className="text-sm">{formatMinutes(metrics.workedMinutes)} worked</Text>
        {metrics.breakMinutes > 0 ? <Text variant="muted">{formatMinutes(metrics.breakMinutes)} break</Text> : null}
        {metrics.overtimeMinutes > 0 ? (
          <Text className="text-sm font-sans-semibold text-working">+{formatMinutes(metrics.overtimeMinutes)} overtime</Text>
        ) : null}
      </View>
      {metrics.isLate || metrics.breakWarning || entry.shift === null ? (
        <View className="flex-row flex-wrap gap-2">
          {metrics.isLate ? <Tag label={`Late ${formatMinutes(metrics.lateMinutes)}`} tone="warning" /> : null}
          {metrics.breakWarning ? <Tag label={`Break ${formatMinutes(metrics.breakShortfallMinutes)} short`} tone="warning" /> : null}
          {entry.shift === null ? <Tag label="No planned shift" /> : null}
        </View>
      ) : null}
      {entry.correction ? (
        <View className={cn("rounded-lg bg-muted px-3 py-2")}>
          <Text className="text-sm">
            <Text className="text-sm font-sans-semibold">Corrected: </Text>
            {entry.correction.note}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function HistorySkeleton() {
  return (
    <View className="gap-3 pt-6" accessibilityLabel="Loading your history">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="mt-4 h-6 w-32" />
      <Skeleton className="h-24 rounded-xl" />
    </View>
  );
}
