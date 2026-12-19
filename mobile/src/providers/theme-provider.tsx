import { colorScheme } from "nativewind";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform, useColorScheme as useSystemColorScheme } from "react-native";
import { loadThemeChoice, saveThemeChoice, type ThemeChoice } from "@/lib/theme-preference";

interface ThemeContextValue {
  choice: ThemeChoice;
  /** False until the saved choice is read; the splash screen stays up until then. */
  ready: boolean;
  setChoice: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>("system");
  const [ready, setReady] = useState(false);
  const systemScheme = useSystemColorScheme();

  useEffect(() => {
    let active = true;
    void loadThemeChoice().then((saved) => {
      if (!active) return;
      setChoiceState(saved);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (choice !== "system") colorScheme.set(choice);
    // On iOS and Android NativeWind follows the phone by itself; on web its class strategy needs to be
    // told what the browser prefers.
    else if (Platform.OS === "web") colorScheme.set(systemScheme === "dark" ? "dark" : "light");
    else colorScheme.set("system");
  }, [choice, systemScheme]);

  const setChoice = (next: ThemeChoice) => {
    setChoiceState(next);
    void saveThemeChoice(next);
  };

  return <ThemeContext.Provider value={{ choice, ready, setChoice }}>{children}</ThemeContext.Provider>;
}

export function useThemeChoice(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === null) throw new Error("useThemeChoice must be used inside <ThemeProvider>");
  return value;
}
