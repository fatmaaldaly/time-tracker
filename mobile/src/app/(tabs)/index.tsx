import * as Haptics from "expo-haptics";
import { Link } from "expo-router";
import { Coffee, LogOut } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Alert, Platform, Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from "react-native";
import { BreakRulePanel } from "@/components/clock/break-rule";
import { ClockDial } from "@/components/clock/clock-dial";
import { PlannedActual } from "@/components/clock/planned-actual";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { ErrorState } from "@/components/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useClock, useClockAction, useProfile, useTodayEntries, type ClockAction } from "@/hooks/use-api";
import { useNow } from "@/hooks/use-now";
import { errorMessage } from "@/lib/api";
import { clockStatus, liveTimes, runningBreak, shiftProgress, summarizeDay, type ClockStatus } from "@/lib/clock";
import { cairoDate, formatLongDay, formatMinutes, formatTime, formatTimer, greeting, initials } from "@/lib/format";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

const STATUS_TEXT: Record<ClockStatus, { label: string; dot: string }> = {
  off: { label: "Off the clock", dot: "bg-muted-foreground" },
  working: { label: "On the clock", dot: "bg-working" },
  "on-break": { label: "On a break", dot: "bg-on-break" },
};

function haptic(type: Haptics.NotificationFeedbackType) {
  if (Platform.OS !== "web") void Haptics.notificationAsync(type).catch(() => undefined);
}

export default function ClockScreen() {
  const clock = useClock();
  const today = useTodayEntries();
  const profile = useProfile();
  const action = useClockAction();
  const { width } = useWindowDimensions();
  const { colorScheme } = useColorScheme();
  const [refreshing, setRefreshing] = useState(false);

  const data = clock.data;
  const entry = data?.entry ?? null;
  const status = clockStatus(entry);
  const now = useNow(data?.offsetMs ?? 0, data !== undefined);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([clock.refetch(), today.refetch(), profile.refetch()]);
    setRefreshing(false);
  };

  const run = (next: ClockAction) => {
    action.mutate(next, {
      onSuccess: () => haptic(Haptics.NotificationFeedbackType.Success),
      onError: () => haptic(Haptics.NotificationFeedbackType.Error),
    });
  };

  const day = summarizeDay(today.data ?? [], entry, now);

  const confirmClockOut = () => {
    const worked = formatMinutes(Math.floor(day.workedSeconds / 60));
    const onBreak = status === "on-break" ? " Your break ends at the same time." : "";
    Alert.alert("Clock out now?", `You've worked ${worked} today.${onBreak}`, [
      { text: "Keep working", style: "cancel" },
      { text: "Clock out", style: "destructive", onPress: () => run({ type: "clock-out" }) },
    ]);
  };

  const onDialPress = () => {
    if (entry === null) return run({ type: "clock-in" });
    const running = runningBreak(entry);
    if (running !== null) return run({ type: "end-break", breakId: running.id });
    confirmClockOut();
  };

  const name = profile.data?.name.split(" ")[0];
  const dialSize = Math.min(width - 64, 300);
  const times = entry === null ? null : liveTimes(entry, now);
  const dial = dialContent(status, times, now);
  const lastEntry = entry ?? day.entries[day.entries.length - 1] ?? null;

  return (
    <Screen>
      <ScrollView
        contentContainerClassName="gap-5 px-5 pb-10 pt-3"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={THEME[colorScheme === "dark" ? "dark" : "light"].mutedForeground}
          />
        }
      >
        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1 gap-0.5">
            <Text variant="h1" numberOfLines={1}>
              {greeting(new Date(now))}
              {name ? `, ${name}` : ""}
            </Text>
            <Text variant="muted">{formatLongDay(cairoDate(new Date(now)))}</Text>
          </View>
          <Link href="/profile" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel="Open your profile" hitSlop={8}>
              <Avatar alt={profile.data?.name ?? "Your profile"} className="h-11 w-11">
                {profile.data?.avatarUrl ? <AvatarImage source={{ uri: profile.data.avatarUrl }} /> : null}
                <AvatarFallback>
                  <Text className="font-sans-semibold">{initials(profile.data?.name ?? "")}</Text>
                </AvatarFallback>
              </Avatar>
            </Pressable>
          </Link>
        </View>

        {data === undefined ? (
          clock.isError ? (
            <ErrorState message={errorMessage(clock.error)} onRetry={() => void clock.refetch()} retrying={clock.isFetching} />
          ) : (
            <ClockSkeleton size={dialSize} />
          )
        ) : (
          <>
            <View className="items-center gap-5 pt-2">
              <View
                className="flex-row items-center gap-2 rounded-full bg-card px-3 py-1.5"
                accessibilityLiveRegion="polite"
              >
                <View className={cn("h-2 w-2 rounded-full", STATUS_TEXT[status].dot)} />
                <Text className="text-sm font-sans-semibold">{STATUS_TEXT[status].label}</Text>
                {entry !== null ? (
                  <Text variant="muted">since {formatTime(status === "on-break" ? (runningBreak(entry)?.startAt ?? entry.clockIn) : entry.clockIn)}</Text>
                ) : null}
              </View>

              <ClockDial
                size={dialSize}
                status={status}
                progress={data.shift === null ? null : shiftProgress(data.shift, now)}
                label={dial.label}
                value={dial.value}
                hint={dial.hint}
                accessibilityLabel={dial.accessibilityLabel}
                busy={action.isPending}
                onPress={onDialPress}
              />

              {status === "working" ? (
                <Button
                  variant="outline"
                  size="lg"
                  className="self-stretch"
                  disabled={action.isPending}
                  onPress={() => run({ type: "start-break", entryId: entry?.id ?? "" })}
                >
                  <Icon as={Coffee} size={20} />
                  <Text>Start break</Text>
                </Button>
              ) : null}
              {status === "on-break" ? (
                <Button variant="outline" size="lg" className="self-stretch" disabled={action.isPending} onPress={confirmClockOut}>
                  <Icon as={LogOut} size={20} />
                  <Text>Clock out</Text>
                </Button>
              ) : null}
            </View>

            {action.isError ? <Notice tone="error">{errorMessage(action.error)}</Notice> : null}

            {today.isPending ? (
              <View className="gap-5" accessibilityLabel="Loading today's hours">
                <Skeleton className="h-32 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
              </View>
            ) : (
              <>
                {/* Without today's earlier entries the totals below would quietly read too low. */}
                {today.isError ? (
                  <Notice tone="warning" title="Today's earlier entries didn't load">
                    <View className="items-start gap-2">
                      <Text className="text-sm leading-5">The hours below may be missing time you already worked.</Text>
                      <Button variant="outline" size="sm" disabled={today.isFetching} onPress={() => void today.refetch()}>
                        <Text>{today.isFetching ? "Trying again…" : "Try again"}</Text>
                      </Button>
                    </View>
                  </Notice>
                ) : null}
                <PlannedActual shift={data.shift} day={day} />
                <BreakRulePanel rules={data.breakRules} entry={lastEntry} nowMs={now} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function dialContent(status: ClockStatus, times: ReturnType<typeof liveTimes> | null, now: number) {
  switch (status) {
    case "off":
      return {
        label: `It's ${formatTime(new Date(now).toISOString())}`,
        value: "Clock in",
        hint: "Tap to start your day",
        accessibilityLabel: "Clock in",
      };
    case "working":
      return {
        label: "Worked",
        value: formatTimer(times?.workedSeconds ?? 0),
        hint: "Tap to clock out",
        accessibilityLabel: `Clock out. Worked ${formatMinutes(Math.floor((times?.workedSeconds ?? 0) / 60))}`,
      };
    case "on-break":
      return {
        label: "Break",
        value: formatTimer(times?.currentBreakSeconds ?? 0),
        hint: "Tap to end your break",
        accessibilityLabel: `End break. On break for ${formatMinutes(Math.floor((times?.currentBreakSeconds ?? 0) / 60))}`,
      };
  }
}

function ClockSkeleton({ size }: { size: number }) {
  return (
    <View className="gap-5" accessibilityLabel="Loading your clock">
      <View className="items-center gap-5 pt-2">
        <Skeleton className="h-8 w-32 rounded-full" />
        <Skeleton style={{ width: size, height: size, borderRadius: size / 2 }} />
      </View>
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
    </View>
  );
}
