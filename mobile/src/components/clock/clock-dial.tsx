import { useColorScheme } from "nativewind";
import { ActivityIndicator, Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { Text } from "@/components/ui/text";
import type { ClockStatus } from "@/lib/clock";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

const RING_WIDTH = 10;
const RING_GAP = 10;

const STATUS_STYLE: Record<ClockStatus, { fill: string; text: string; ring: keyof typeof THEME.light }> = {
  off: { fill: "bg-primary", text: "text-primary-foreground", ring: "mutedForeground" },
  working: { fill: "bg-working", text: "text-working-foreground", ring: "working" },
  "on-break": { fill: "bg-on-break", text: "text-on-break-foreground", ring: "onBreak" },
};

interface ClockDialProps {
  size: number;
  status: ClockStatus;
  /** Share of the planned shift that has passed (0–1), or null without a shift. */
  progress: number | null;
  /** Small line above the main text. */
  label: string;
  /** The big text: "Clock in" or a running timer. */
  value: string;
  /** Small line below: what a tap does. */
  hint: string;
  accessibilityLabel: string;
  busy: boolean;
  onPress: () => void;
}

/**
 * The clock button: one large target whose colour says where you stand (ink: off the clock,
 * green: working, amber: on a break). The ring around it fills as the planned shift goes by.
 */
export function ClockDial({ size, status, progress, label, value, hint, accessibilityLabel, busy, onPress }: ClockDialProps) {
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];
  const style = STATUS_STYLE[status];
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const radius = (size - RING_WIDTH) / 2;
  const circumference = 2 * Math.PI * radius;
  const inner = size - 2 * (RING_WIDTH + RING_GAP);
  const isTimer = status !== "off";

  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      {/* The ring is decoration: the button below describes the state. aria-hidden works on iOS, Android
          and web alike; the native-only props on the Svg became unknown attributes on web. */}
      <View aria-hidden style={{ position: "absolute", width: size, height: size, pointerEvents: "none" }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.muted} strokeWidth={RING_WIDTH} fill="none" />
          {progress !== null && progress > 0 ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={colors[style.ring]}
              strokeWidth={RING_WIDTH}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={circumference * (1 - progress)}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ) : null}
        </Svg>
      </View>

      <Animated.View style={pressStyle}>
        <Pressable
          onPress={onPress}
          onPressIn={() => {
            scale.set(withSpring(0.96, { damping: 18, stiffness: 300 }));
          }}
          onPressOut={() => {
            scale.set(withSpring(1, { damping: 14, stiffness: 220 }));
          }}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={hint}
          accessibilityState={{ busy, disabled: busy }}
          style={{ width: inner, height: inner, borderRadius: inner / 2 }}
          className={cn("items-center justify-center gap-1 px-6", style.fill, busy && "opacity-80")}
        >
          <Text className={cn("text-sm font-sans-medium opacity-80", style.text)}>{label}</Text>
          <Text
            className={cn(isTimer ? "font-display-bold text-5xl leading-[56px]" : "font-display-bold text-4xl leading-[48px]", style.text)}
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {value}
          </Text>
          {busy ? (
            // Same colour as the text on the dial: ink on amber and on the light dark-mode fills, white otherwise.
            <ActivityIndicator color={status === "on-break" || colorScheme === "dark" ? THEME.light.foreground : "#fff"} />
          ) : (
            <Text className={cn("text-sm font-sans-medium opacity-80", style.text)}>{hint}</Text>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}
