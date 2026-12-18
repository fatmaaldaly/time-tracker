import type { LucideIcon } from "lucide-react-native";
import { CloudOff } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

/** A failed load: what happened and a way to try again. */
export function ErrorState({
  message,
  onRetry,
  retrying = false,
  className,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <View className={cn("items-center gap-4 px-8 py-16", className)}>
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <Icon as={CloudOff} size={26} className="text-muted-foreground" />
      </View>
      <View className="items-center gap-1">
        <Text variant="h3" className="text-center">
          Couldn’t load this
        </Text>
        <Text variant="muted" className="text-center">
          {message}
        </Text>
      </View>
      <Button variant="outline" onPress={onRetry} disabled={retrying} accessibilityLabel="Try again">
        <Text>{retrying ? "Trying again…" : "Try again"}</Text>
      </Button>
    </View>
  );
}

/** Nothing to show yet: say why, and what to do if anything. */
export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <View className={cn("items-center gap-4 px-8 py-16", className)}>
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <Icon as={icon} size={26} className="text-muted-foreground" />
      </View>
      <View className="items-center gap-1">
        <Text variant="h3" className="text-center">
          {title}
        </Text>
        <Text variant="muted" className="text-center">
          {body}
        </Text>
      </View>
      {action}
    </View>
  );
}
