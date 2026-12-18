import type { Session } from "@time-tracker/shared";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { parseStoredSession } from "./session";

/*
 * The access token lives in the iOS Keychain / Android Keystore through Expo SecureStore.
 * SecureStore has no web version, and a token in localStorage could be read by any script on the
 * page, so on web (used only for quick UI checks) the session is kept in memory and ends on reload.
 */

const KEY = "time-tracker.session";
let memorySession: string | null = null;
const native = Platform.OS === "ios" || Platform.OS === "android";

export async function loadSession(): Promise<Session | null> {
  const raw = native ? await SecureStore.getItemAsync(KEY) : memorySession;
  return parseStoredSession(raw);
}

export async function saveSession(session: Session): Promise<void> {
  const raw = JSON.stringify(session);
  if (native) await SecureStore.setItemAsync(KEY, raw);
  else memorySession = raw;
}

export async function clearSession(): Promise<void> {
  if (native) await SecureStore.deleteItemAsync(KEY);
  else memorySession = null;
}
