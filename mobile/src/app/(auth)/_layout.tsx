import { Stack } from "expo-router";

// Signed-out users land on sign-in; register and password reset open on top of it.
export const unstable_settings = { anchor: "sign-in" };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
