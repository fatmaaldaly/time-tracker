/**
 * Light, dark, or whatever the computer is set to. The choice is kept in localStorage; index.html applies
 * it with a tiny inline script before the first paint (keep the key and logic there in step with this file).
 */
export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "time-tracker.theme";
const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

export function readThemeChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return THEME_CHOICES.find((choice) => choice === stored) ?? "system";
  } catch {
    return "system";
  }
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice;
}

/** Puts the theme on <html>: the `dark` class for Tailwind, color-scheme for native controls. */
export function applyTheme(theme: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

export function saveThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Private browsing can refuse storage; the theme still applies for this visit.
  }
}

export function systemPrefersDark(): boolean {
  return darkQuery().matches;
}

/** Calls back when the computer switches between light and dark. */
export function onSystemThemeChange(callback: () => void): () => void {
  const query = darkQuery();
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
