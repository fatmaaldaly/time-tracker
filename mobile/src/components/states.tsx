import type { LucideIcon } from "lucide-react-native";
import { CloudOff, TriangleAlert } from "lucide-react-native";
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

/**
 * A screen threw while rendering. Shown by the root layout's error boundary, outside the app's providers,
 * so it uses nothing but plain components.
 */
export function CrashState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background px-8" accessibilityRole="alert">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <Icon as={TriangleAlert} size={26} className="text-destructive" />
      </View>
      <View className="items-center gap-1">
        <Text variant="h3" className="text-center">
          Something went wrong
        </Text>
        <Text variant="muted" className="text-center">
          The app hit a problem it didn’t expect. Your clock times are safe: they are kept on the server.
        </Text>
        {message ? (
          <Text variant="muted" className="mt-2 text-center text-xs" numberOfLines={3}>
            {message}
          </Text>
        ) : null}
      </View>
      <Button onPress={onRetry} accessibilityLabel="Try again">
        <Text>Try again</Text>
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
