import * as ImagePicker from "expo-image-picker";
import { Camera, LogOut, Moon, Smartphone, Sun, type LucideIcon } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Switch, View } from "react-native";
import { Notice } from "@/components/notice";
import { Screen, ScreenHeader } from "@/components/screen";
import { ErrorState } from "@/components/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useProfile, useUploadAvatar } from "@/hooks/use-api";
import { errorMessage } from "@/lib/api";
import { cairoDate, formatMinutes, formatShortDay, formatTime, initials } from "@/lib/format";
import { TEST_REMINDER_DELAY_SECONDS } from "@/lib/notifications";
import { THEME } from "@/lib/theme";
import { REMINDER_LEAD_MINUTES } from "@/lib/reminders";
import { THEME_CHOICES, type ThemeChoice } from "@/lib/theme-preference";
import { useAuth } from "@/providers/auth-provider";
import { useReminders } from "@/providers/reminders-provider";
import { useThemeChoice } from "@/providers/theme-provider";

/** The API accepts pictures up to 2 MB. */
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const ROLE_LABEL = { employee: "Employee", manager: "Manager", admin: "Admin" } as const;

export default function ProfileScreen() {
  const profile = useProfile();
  const upload = useUploadAvatar();
  const { signOut } = useAuth();
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];
  const [pickError, setPickError] = useState<string | null>(null);

  // The success message has done its job once read; errors stay until the next try.
  const { isSuccess: uploaded, reset: resetUpload } = upload;
  useEffect(() => {
    if (!uploaded) return undefined;
    const timer = setTimeout(resetUpload, 4000);
    return () => clearTimeout(timer);
  }, [uploaded, resetUpload]);

  const changePicture = async () => {
    setPickError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      shape: "oval",
      quality: 0.7,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset === undefined) return;
    if (asset.fileSize !== undefined && asset.fileSize > MAX_AVATAR_BYTES) {
      setPickError("That picture is larger than 2 MB. Choose a smaller one.");
      return;
    }
    upload.mutate({
      uri: asset.uri,
      mimeType: asset.mimeType ?? "image/jpeg",
      fileName: asset.fileName ?? "avatar.jpg",
    });
  };

  const confirmSignOut = () =>
    Alert.alert("Sign out?", "You stay clocked in if you are; sign in again to clock out.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut("manual") },
    ]);

  const user = profile.data;

  return (
    <Screen>
      <ScrollView
        contentContainerClassName="gap-6 px-5 pb-10"
        refreshControl={
          <RefreshControl refreshing={profile.isRefetching} onRefresh={() => void profile.refetch()} tintColor={colors.mutedForeground} />
        }
      >
        <ScreenHeader title="Profile" className="px-0 pb-0" />

        {user === undefined ? (
          profile.isError ? (
            <ErrorState message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} retrying={profile.isFetching} />
          ) : (
            <View className="items-center gap-3" accessibilityLabel="Loading your profile">
              <Skeleton className="h-28 w-28 rounded-full" />
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-5 w-56" />
              <Skeleton className="mt-4 h-32 w-full rounded-xl" />
            </View>
          )
        ) : (
          <>
            <View className="items-center gap-3">
              <Pressable
                onPress={() => void changePicture()}
                disabled={upload.isPending}
                accessibilityRole="button"
                accessibilityLabel="Change profile picture"
              >
                <Avatar alt={user.name} className="h-28 w-28">
                  {user.avatarUrl ? <AvatarImage source={{ uri: user.avatarUrl }} /> : null}
                  <AvatarFallback>
                    <Text className="font-display-bold text-4xl">{initials(user.name)}</Text>
                  </AvatarFallback>
                </Avatar>
                <View className="absolute bottom-0 right-0 h-9 w-9 items-center justify-center rounded-full border-2 border-background bg-primary">
                  {upload.isPending ? (
                    <ActivityIndicator size="small" color={colorScheme === "dark" ? THEME.light.foreground : "#fff"} />
                  ) : (
                    <Icon as={Camera} size={16} className="text-primary-foreground" />
                  )}
                </View>
              </Pressable>
              <View className="items-center gap-0.5">
                <Text variant="h2">{user.name}</Text>
                {user.email ? <Text variant="muted">{user.email}</Text> : null}
              </View>
            </View>

            {pickError ? <Notice tone="error">{pickError}</Notice> : null}
            {upload.isError ? <Notice tone="error">{errorMessage(upload.error)}</Notice> : null}
            {upload.isSuccess ? <Notice tone="success">Profile picture updated.</Notice> : null}

            <View className="rounded-xl border border-border bg-card">
              <DetailRow label="Role" value={ROLE_LABEL[user.role]} />
              <Separator />
              <DetailRow label="Weekly target" value={formatMinutes(user.weeklyTargetHours * 60)} />
              <Separator />
              <DetailRow label="Times shown in" value="Cairo time" />
            </View>

            <AppearancePicker />
            <RemindersSetting />

            <Button variant="outline" size="lg" onPress={confirmSignOut}>
              <Icon as={LogOut} size={20} className="text-destructive" />
              <Text className="text-destructive">Sign out</Text>
            </Button>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const APPEARANCE: Record<ThemeChoice, { label: string; icon: LucideIcon }> = {
  system: { label: "Phone", icon: Smartphone },
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
};

/** Light, dark, or the same as the phone's setting. Saved on this phone. */
function AppearancePicker() {
  const { choice, setChoice } = useThemeChoice();
  return (
    <View className="gap-2">
      <Text className="font-sans-semibold" nativeID="appearance-label">
        Appearance
      </Text>
      <ToggleGroup
        type="single"
        value={choice}
        onValueChange={(value) => {
          const next = THEME_CHOICES.find((item) => item === value);
          if (next) setChoice(next);
        }}
        variant="outline"
        className="self-stretch"
        aria-labelledby="appearance-label"
      >
        {THEME_CHOICES.map((item, index) => {
          const option = APPEARANCE[item];
          return (
            <ToggleGroupItem
              key={item}
              value={item}
              isFirst={index === 0}
              isLast={index === THEME_CHOICES.length - 1}
              aria-label={item === "system" ? "Same as the phone" : option.label}
              className="flex-1 flex-row gap-2"
            >
              <Icon as={option.icon} size={16} />
              <Text>{option.label}</Text>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </View>
  );
}

/** Reminders before each shift and when a break is due. Off until turned on; asks for permission then. */
function RemindersSetting() {
  const { supported, enabled, setEnabled, next, syncFailed, sendTest } = useReminders();
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [testFailed, setTestFailed] = useState(false);
  useEffect(() => {
    if (!testSent) return;
    const timer = setTimeout(() => setTestSent(false), 8000);
    return () => clearTimeout(timer);
  }, [testSent]);
  if (!supported) return null;

  const test = async () => {
    setTestFailed(false);
    try {
      await sendTest();
      setTestSent(true);
    } catch {
      setTestFailed(true);
    }
  };
  const nextAt = next === null ? null : new Date(next.fireAt).toISOString();

  const toggle = async (next: boolean) => {
    setBusy(true);
    setRefused(false);
    const ok = await setEnabled(next);
    setRefused(!ok);
    setBusy(false);
  };

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5">
        <View className="flex-1 gap-0.5">
          <Text className="font-sans-semibold" nativeID="reminders-label">
            Reminders
          </Text>
          <Text variant="muted">{REMINDER_LEAD_MINUTES} min before each shift, and before your break is due.</Text>
        </View>
        <Switch
          value={enabled}
          disabled={busy}
          onValueChange={(next) => void toggle(next)}
          accessibilityLabelledBy="reminders-label"
          trackColor={{ true: colors.working, false: colors.muted }}
        />
      </View>
      {enabled ? (
        <View className="gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
          <Text variant="muted">
            {nextAt === null
              ? "No reminders set. Shifts in the next 14 days get one when the app loads them."
              : `Next reminder ${formatShortDay(cairoDate(nextAt))} at ${formatTime(nextAt)}: ${next?.title}.`}
          </Text>
          <Button variant="outline" onPress={() => void test()}>
            <Text>{testSent ? `Test reminder in ${TEST_REMINDER_DELAY_SECONDS} s` : "Send a test reminder"}</Text>
          </Button>
        </View>
      ) : null}
      {testFailed ? (
        <Notice tone="warning">Couldn’t send a test reminder. Check that notifications are allowed for this app.</Notice>
      ) : null}
      {syncFailed ? (
        <Notice tone="warning">Couldn’t set your reminders on this phone. Pull down to refresh and try again.</Notice>
      ) : null}
      {refused ? (
        <Notice tone="warning">Notifications are turned off for this app. Allow them in your phone’s settings, then try again.</Notice>
      ) : null}
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-4 px-4 py-3.5" accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="muted" className="text-base">
        {label}
      </Text>
      <Text className="font-sans-semibold">{value}</Text>
    </View>
  );
}
