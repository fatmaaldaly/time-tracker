import "../../global.css";

import { Barlow_400Regular } from "@expo-google-fonts/barlow/400Regular";
import { Barlow_500Medium } from "@expo-google-fonts/barlow/500Medium";
import { Barlow_600SemiBold } from "@expo-google-fonts/barlow/600SemiBold";
import { Barlow_700Bold } from "@expo-google-fonts/barlow/700Bold";
import { BarlowCondensed_600SemiBold } from "@expo-google-fonts/barlow-condensed/600SemiBold";
import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed/700Bold";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { SplashScreen, Stack, ThemeProvider, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { CrashState } from "@/components/states";
import { createQueryClient } from "@/lib/query-client";
import { NAV_THEME } from "@/lib/theme";
import { AuthProvider, useAuth } from "@/providers/auth-provider";
import { ThemeProvider as AppThemeProvider, useThemeChoice } from "@/providers/theme-provider";

void SplashScreen.preventAutoHideAsync();

/** expo-router shows this instead of the app when any screen throws while rendering. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // The crash may come before the app is ready to hide the splash screen itself.
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return <CrashState message={error.message} onRetry={() => void retry()} />;
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === "dark" ? "dark" : "light";
  const [fontsLoaded, fontError] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });

  return (
    <AppThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider value={NAV_THEME[scheme]}>
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            {/* If a font fails to load, carry on with the system font rather than a blank screen. */}
            <RootNavigator ready={fontsLoaded || fontError !== null} />
            <PortalHost />
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </AppThemeProvider>
  );
}

/** Signed in: the tabs. Signed out: sign-in, register and password reset. */
function RootNavigator({ ready: fontsReady }: { ready: boolean }) {
  const { state } = useAuth();
  // Wait for the saved theme too, so a dark-mode choice never flashes light.
  const { ready: themeReady } = useThemeChoice();
  const restored = state.status !== "restoring";
  const ready = fontsReady && themeReady;

  useEffect(() => {
    if (ready && restored) void SplashScreen.hideAsync();
  }, [ready, restored]);

  if (!ready || !restored) return null;

  const signedIn = state.status === "signed-in";
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
