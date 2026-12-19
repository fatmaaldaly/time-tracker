import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/** Light, dark, or the same as the phone. The same choices as the dashboard's theme menu. */
export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

const KEY = "time-tracker.theme";
const native = Platform.OS === "ios" || Platform.OS === "android";

export function parseThemeChoice(raw: string | null | undefined): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === raw) ?? "system";
}

/** A missing or unreadable preference means "same as the phone". */
export async function loadThemeChoice(): Promise<ThemeChoice> {
  try {
    const raw = native ? await SecureStore.getItemAsync(KEY) : globalThis.localStorage?.getItem(KEY);
    return parseThemeChoice(raw);
  } catch {
    return "system";
  }
}

export async function saveThemeChoice(choice: ThemeChoice): Promise<void> {
  try {
    if (native) {
      if (choice === "system") await SecureStore.deleteItemAsync(KEY);
      else await SecureStore.setItemAsync(KEY, choice);
    } else if (choice === "system") {
      globalThis.localStorage?.removeItem(KEY);
    } else {
      globalThis.localStorage?.setItem(KEY, choice);
    }
  } catch {
    // Not saved: the theme still applies until the app restarts.
  }
}
