import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

const themeStorageKey = "nimbus-theme";

function readStoredTheme(): ThemeMode | null {
  try {
    const stored = window.localStorage.getItem(themeStorageKey);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

function systemTheme(): ThemeMode {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolveInitialTheme(): ThemeMode {
  return readStoredTheme() ?? systemTheme();
}

function applyTheme(theme: ThemeMode): void {
  document.documentElement.dataset.theme = theme;
}

export function useTheme(): { theme: ThemeMode; toggleTheme: () => void; setTheme: (theme: ThemeMode) => void } {
  const [theme, setThemeState] = useState<ThemeMode>(resolveInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(themeStorageKey, next);
    } catch {
      /* persistence is best-effort */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next: ThemeMode = current === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(themeStorageKey, next);
      } catch {
        /* persistence is best-effort */
      }
      return next;
    });
  }, []);

  return { theme, toggleTheme, setTheme };
}
