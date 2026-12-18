import type { EntryStatus } from "@time-tracker/shared";
import { View } from "react-native";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

const STYLES: Record<EntryStatus | "open", { label: string; box: string; text: string; dot: string }> = {
  open: { label: "Clocked in", box: "bg-working/10", text: "text-working", dot: "bg-working" },
  pending: { label: "Pending", box: "bg-muted", text: "text-muted-foreground", dot: "bg-muted-foreground" },
  approved: { label: "Approved", box: "bg-working/10", text: "text-working", dot: "bg-working" },
  corrected: { label: "Corrected", box: "bg-on-break/15", text: "text-foreground", dot: "bg-on-break" },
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

/** A small fact next to an entry, e.g. "Late 12 min". */
export function Tag({ label, tone = "muted" }: { label: string; tone?: "muted" | "warning" | "danger" }) {
  return (
    <View
      className={cn(
        "rounded-md px-2 py-0.5",
        tone === "muted" && "bg-muted",
        tone === "warning" && "bg-on-break/15",
        tone === "danger" && "bg-destructive/10",
      )}
    >
      <Text
        className={cn(
          "text-xs font-sans-medium",
          tone === "muted" && "text-muted-foreground",
          tone === "warning" && "text-foreground",
          tone === "danger" && "text-destructive",
        )}
      >
        {label}
      </Text>
    </View>
  );
}
