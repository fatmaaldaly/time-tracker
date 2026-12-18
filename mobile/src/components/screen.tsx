import type { ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

/** A tab screen: safe area at the top, the app background, and an optional title row. */
export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <SafeAreaView edges={["top", "left", "right"]} className={cn("flex-1 bg-background", className)}>
      {children}
    </SafeAreaView>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  right,
  className,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <View className={cn("flex-row items-end justify-between gap-4 px-5 pb-4 pt-3", className)}>
      <View className="flex-1 gap-0.5">
        <Text variant="h1" role="heading">
          {title}
        </Text>
        {subtitle ? <Text variant="muted">{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}
