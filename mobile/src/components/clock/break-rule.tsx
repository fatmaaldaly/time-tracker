import type { BreakRule, TimeEntry } from "@time-tracker/shared";
import { Coffee } from "lucide-react-native";
import { View } from "react-native";
import { Notice } from "@/components/notice";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { liveTimes, ruleToShow } from "@/lib/clock";
import { formatMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The break rule for the current (or last) entry. Whether it is met comes from the server
 * (`metrics.breakWarning`, refreshed every minute while clocked in); the bar only shows progress.
 */
export function BreakRulePanel({
  rules,
  entry,
  nowMs,
}: {
  rules: BreakRule[];
  /** The open entry, or else today's last one, or null before the first clock-in. */
  entry: TimeEntry | null;
  nowMs: number;
}) {
  if (rules.length === 0) return null;

  const times = entry === null ? null : liveTimes(entry, nowMs);
  const workedMinutes = times === null ? 0 : Math.floor(times.workedSeconds / 60);
  const breakMinutes = times === null ? 0 : Math.floor(times.breakSeconds / 60);
  const rule = ruleToShow(rules, workedMinutes);
  if (rule === null) return null;

  const open = entry !== null && entry.clockOut === null;
  const ruleText = `${formatMinutes(rule.requiredBreakMinutes)} break after ${formatMinutes(rule.minWorkMinutes)} of work`;
  const reached = workedMinutes >= rule.minWorkMinutes;
  const breakDone = breakMinutes >= rule.requiredBreakMinutes;

  // The live check only bridges the minute between server refreshes, so the warning shows on time.
  if (entry !== null && (entry.metrics.breakWarning || (open && reached && !breakDone))) {
    const shortfall = Math.max(entry.metrics.breakShortfallMinutes, rule.requiredBreakMinutes - breakMinutes);
    return (
      <Notice tone="warning" title="Break rule not met">
        {open
          ? `You've worked over ${formatMinutes(rule.minWorkMinutes)}. Take ${formatMinutes(shortfall)} more break to meet the ${formatMinutes(rule.requiredBreakMinutes)} rule.`
          : `Your last shift ran over ${formatMinutes(rule.minWorkMinutes)} with ${formatMinutes(breakMinutes)} of break. The rule is ${formatMinutes(rule.requiredBreakMinutes)}.`}
      </Notice>
    );
  }

  if (reached && breakDone) {
    return (
      <Notice tone="success" title="Break rule met">
        {`${formatMinutes(breakMinutes)} of break taken. The rule: ${ruleText}.`}
      </Notice>
    );
  }

  // Not due yet: show how close the threshold is.
  const share = Math.min(1, workedMinutes / Math.max(1, rule.minWorkMinutes));
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-4">
      <View className="flex-row items-center gap-2">
        <Icon as={Coffee} size={18} className="text-muted-foreground" />
        <Text className="flex-1 font-sans-semibold">Break rule: {ruleText}</Text>
      </View>
      <View
        className="h-2 overflow-hidden rounded-full bg-muted"
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: rule.minWorkMinutes, now: Math.min(workedMinutes, rule.minWorkMinutes) }}
      >
        <View className={cn("h-full rounded-full", open ? "bg-working" : "bg-muted-foreground")} style={{ width: `${share * 100}%` }} />
      </View>
      <Text variant="muted">
        {entry === null
          ? "Applies once you've worked that long in one go."
          : `${formatMinutes(workedMinutes)} worked, ${formatMinutes(Math.max(0, rule.minWorkMinutes - workedMinutes))} until a break is due. Breaks so far: ${formatMinutes(breakMinutes)}.`}
      </Text>
    </View>
  );
}
