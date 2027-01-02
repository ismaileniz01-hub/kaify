"use client";

import { createContext, useContext, useEffect, useState, useMemo, useCallback, type ReactNode } from "react";

type Theme = "dark" | "light";

type ThemeContextType = {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType>({
  theme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
});

/**
 * K-073: the light theme is not finished (coach replies white on pink, 1.16:1
 * contrast on the security page). It stays off until every surface uses
 * semantic colour tokens (its old stylesheet went on 2026-12-29, see the git
 * history); a "light" choice saved by an older build is ignored.
 */
export const LIGHT_THEME_ENABLED = false;

function normalizeTheme(value: string | null): Theme {
  return LIGHT_THEME_ENABLED && value === "light" ? "light" : "dark";
}

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  return normalizeTheme(localStorage.getItem("kaify-theme"));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const next = readStoredTheme();
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", next);
    }
    return next;
  });

  useEffect(() => {
    localStorage.setItem("kaify-theme", theme);
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(
    () => setTheme((t) => normalizeTheme(t === "dark" ? "light" : "dark")),
    [],
  );

  const setThemeStable = useCallback((t: Theme) => setTheme(normalizeTheme(t)), []);

  const value = useMemo<ThemeContextType>(
    () => ({ theme, setTheme: setThemeStable, toggleTheme }),
    [theme, setThemeStable, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
