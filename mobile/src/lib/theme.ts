import { DarkTheme, DefaultTheme, type Theme } from "expo-router";

/**
 * The colour tokens from global.css as plain values, for places that can't take a className:
 * the navigation theme, the tab bar and SVG strokes. Keep the two files in step.
 */
export const THEME = {
  light: {
    background: "hsl(200 12% 95%)",
    foreground: "hsl(221 51% 16%)",
    card: "hsl(0 0% 100%)",
    muted: "hsl(206 14% 91%)",
    mutedForeground: "hsl(216 14% 41%)",
    primary: "hsl(221 51% 16%)",
    destructive: "hsl(345 67% 46%)",
    working: "hsl(162 79% 27%)",
    onBreak: "hsl(40 90% 42%)",
    overtime: "hsl(216 58% 44%)",
    border: "hsl(210 14% 87%)",
  },
  dark: {
    background: "hsl(221 45% 10%)",
    foreground: "hsl(216 27% 93%)",
    card: "hsl(221 42% 15%)",
    muted: "hsl(221 36% 19%)",
    mutedForeground: "hsl(218 17% 66%)",
    primary: "hsl(216 27% 93%)",
    destructive: "hsl(346 83% 64%)",
    working: "hsl(160 61% 47%)",
    onBreak: "hsl(39 87% 59%)",
    overtime: "hsl(216 63% 66%)",
    border: "hsl(221 33% 22%)",
  },
} as const;

export type ColorScheme = keyof typeof THEME;
export type ThemeColors = (typeof THEME)[ColorScheme];

export const NAV_THEME: Record<ColorScheme, Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};
