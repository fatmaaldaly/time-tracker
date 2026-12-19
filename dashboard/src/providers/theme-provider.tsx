import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  applyTheme,
  onSystemThemeChange,
  readThemeChoice,
  resolveTheme,
  saveThemeChoice,
  systemPrefersDark,
  type ResolvedTheme,
  type ThemeChoice,
} from "@/lib/theme.ts";

interface ThemeContextValue {
  choice: ThemeChoice;
  theme: ResolvedTheme;
  setChoice: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(readThemeChoice);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const theme = resolveTheme(choice, systemDark);

  useEffect(() => onSystemThemeChange(() => setSystemDark(systemPrefersDark())), []);
  useEffect(() => applyTheme(theme), [theme]);

  const setChoice = (next: ThemeChoice) => {
    saveThemeChoice(next);
    setChoiceState(next);
  };

  return <ThemeContext.Provider value={{ choice, theme, setChoice }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === null) throw new Error("useTheme must be used inside <ThemeProvider>");
  return value;
}
