import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type Tone = "info" | "success" | "warning" | "error";

const TONES: Record<Tone, { icon: LucideIcon; box: string; iconClass: string }> = {
  info: { icon: Info, box: "bg-muted border-border", iconClass: "text-muted-foreground" },
  success: { icon: CheckCircle2, box: "bg-working/10 border-working/30", iconClass: "text-working" },
  warning: { icon: AlertTriangle, box: "bg-on-break/15 border-on-break/40", iconClass: "text-on-break" },
  error: { icon: XCircle, box: "bg-destructive/10 border-destructive/30", iconClass: "text-destructive" },
};

/** An inline message in the flow of the screen. Errors are announced to screen readers. */
export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const style = TONES[tone];
  return (
    <View
      className={cn("flex-row gap-3 rounded-lg border px-4 py-3", style.box, className)}
      accessibilityRole={tone === "error" ? "alert" : undefined}
      accessibilityLiveRegion={tone === "error" ? "polite" : "none"}
    >
      <Icon as={style.icon} size={18} className={cn("mt-0.5", style.iconClass)} />
      <View className="flex-1 gap-0.5">
        {title ? <Text className="font-sans-semibold">{title}</Text> : null}
        {typeof children === "string" ? <Text className="text-sm leading-5">{children}</Text> : children}
      </View>
    </View>
  );
}
