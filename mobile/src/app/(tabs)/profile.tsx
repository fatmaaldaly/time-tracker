import * as ImagePicker from "expo-image-picker";
import { Camera, LogOut } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Notice } from "@/components/notice";
import { Screen, ScreenHeader } from "@/components/screen";
import { ErrorState } from "@/components/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useProfile, useUploadAvatar } from "@/hooks/use-api";
import { errorMessage } from "@/lib/api";
import { formatMinutes, initials } from "@/lib/format";
import { THEME } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";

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
