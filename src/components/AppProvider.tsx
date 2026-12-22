"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_LOCALE, DICTIONARIES, Dictionary, isLocale, Locale, withoutWalletPitch } from "@/lib/i18n";
import { isIosStoreApp } from "@/lib/install-detect";

type Theme = "light" | "dark";

interface AppContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: Dictionary;
  theme: Theme;
  toggleTheme: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const [theme, setTheme] = useState<Theme>("light");
  const [isIosApp, setIsIosApp] = useState(false);
  const t = useMemo(() => (isIosApp ? withoutWalletPitch(DICTIONARIES[locale]) : DICTIONARIES[locale]), [locale, isIosApp]);

  useEffect(() => setIsIosApp(isIosStoreApp(navigator.userAgent)), []);

  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem("imei_uz_locale");
      if (isLocale(savedLocale)) setLocaleState(savedLocale);
      const savedTheme = localStorage.getItem("imei_uz_theme") as Theme | null;
      const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      const initialTheme: Theme = savedTheme || (prefersDark ? "dark" : "light");
      setTheme(initialTheme);
      document.documentElement.classList.toggle("dark", initialTheme === "dark");
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // The installed app paints its status bar from theme-color; follow the in-app theme, not only the OS one.
  useEffect(() => {
    const color = theme === "dark" ? "#101414" : "#ffffff";
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
  }, [theme]);

  // Screen readers and hyphenation follow <html lang>, so keep it in step with the UI language.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
    try {
      localStorage.setItem("imei_uz_locale", loc);
    } catch {
      // Ignore
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("imei_uz_theme", next);
      } catch {
        // Ignore
      }
      return next;
    });
  };

  return (
    <AppContext.Provider
      value={{
        locale,
        setLocale,
        t,
        theme,
        toggleTheme,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
