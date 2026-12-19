import { CalendarDays, History, Timer, UserRound, type LucideIcon } from "lucide-react-native";
import type { ColorValue } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { THEME } from "@/lib/theme";
import { RemindersProvider } from "@/providers/reminders-provider";

function tabIcon(icon: LucideIcon) {
  return function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    const TabGlyph = icon;
    return <TabGlyph size={24} color={typeof color === "string" ? color : undefined} strokeWidth={focused ? 2.4 : 1.8} />;
  };
}

export default function TabsLayout() {
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];
  const insets = useSafeAreaInsets();

  return (
    <RemindersProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.foreground,
          tabBarInactiveTintColor: colors.mutedForeground,
          // Barlow sits taller than the system font: give the labels room above the home indicator.
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            height: 68 + insets.bottom,
            paddingTop: 6,
            paddingBottom: insets.bottom + 6,
          },
          tabBarLabelStyle: { fontFamily: "Barlow_600SemiBold", fontSize: 12, lineHeight: 16 },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Clock", tabBarIcon: tabIcon(Timer) }} />
        <Tabs.Screen name="shifts" options={{ title: "Shifts", tabBarIcon: tabIcon(CalendarDays) }} />
        <Tabs.Screen name="history" options={{ title: "History", tabBarIcon: tabIcon(History) }} />
        <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: tabIcon(UserRound) }} />
      </Tabs>
    </RemindersProvider>
  );
}
