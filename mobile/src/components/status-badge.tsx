import type { EntryStatus } from "@time-tracker/shared";
import { View } from "react-native";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

/**
 * Same look as the dashboard's badge. Pending is neutral with a hollow dot (waiting, not a problem);
 * amber stays reserved for breaks.
 */
const STYLES: Record<EntryStatus | "open", { label: string; box: string; text: string; dot: string }> = {
  open: { label: "Clocked in", box: "bg-working/10", text: "text-working", dot: "bg-working" },
  pending: { label: "Pending", box: "bg-muted", text: "text-muted-foreground", dot: "border border-muted-foreground" },
  approved: { label: "Approved", box: "bg-working/10", text: "text-working", dot: "bg-working" },
  corrected: { label: "Corrected", box: "bg-muted", text: "text-foreground", dot: "bg-foreground" },
};

/** Where an entry stands: pending review, approved, corrected by a manager, or still open. */
export function StatusBadge({ status, open = false }: { status: EntryStatus; open?: boolean }) {
  const style = STYLES[open ? "open" : status];
  return (
    <View className={cn("flex-row items-center gap-1.5 rounded-full px-2.5 py-1", style.box)}>
      <View className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      <Text className={cn("text-xs font-sans-semibold", style.text)}>{style.label}</Text>
    </View>
  );
}

/**
 * A small fact next to an entry, e.g. "Late 12 min". Tones follow the shared colour meanings:
 * warning (amber) is for breaks, danger (crimson) for late or missed, overtime (blue) for extra time.
 */
export function Tag({ label, tone = "muted" }: { label: string; tone?: "muted" | "warning" | "danger" | "overtime" }) {
  return (
    <View
      className={cn(
        "rounded-md px-2 py-0.5",
        tone === "muted" && "bg-muted",
        tone === "warning" && "bg-on-break/15",
        tone === "danger" && "bg-destructive/10",
        tone === "overtime" && "bg-overtime/10",
      )}
    >
      <Text
        className={cn(
          "text-xs font-sans-medium",
          tone === "muted" && "text-muted-foreground",
          tone === "warning" && "text-foreground",
          tone === "danger" && "text-destructive",
          tone === "overtime" && "font-sans-semibold text-overtime",
        )}
      >
        {label}
      </Text>
    </View>
  );
}
