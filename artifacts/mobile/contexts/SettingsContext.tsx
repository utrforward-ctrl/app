import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";

import { type AppLanguage } from "@/i18n/languages";

export type ThemeOverride = "system" | "light" | "dark";
export type { AppLanguage };

type SettingsValue = {
  themeOverride: ThemeOverride;
  setThemeOverride: (t: ThemeOverride) => void;
  language: AppLanguage;
  setLanguage: (l: AppLanguage) => void;
  mirrorMode: boolean;
  setMirrorMode: (m: boolean) => void;
  resolvedTheme: "light" | "dark";
};

const SettingsContext = createContext<SettingsValue>({
  themeOverride: "system",
  setThemeOverride: () => {},
  language: "ru",
  setLanguage: () => {},
  mirrorMode: false,
  setMirrorMode: () => {},
  resolvedTheme: "light",
});

const STORAGE_KEY = "@app_settings_v1";

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeOverride, setThemeOverrideState] = useState<ThemeOverride>("system");
  const [language, setLanguageState] = useState<AppLanguage>("ru");
  const [mirrorMode, setMirrorModeState] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const saved = JSON.parse(raw);
        if (saved.themeOverride) setThemeOverrideState(saved.themeOverride);
        if (saved.language) setLanguageState(saved.language);
        if (typeof saved.mirrorMode === "boolean") setMirrorModeState(saved.mirrorMode);
      } catch {}
    });
  }, []);

  const persist = async (patch: Partial<{ themeOverride: ThemeOverride; language: AppLanguage; mirrorMode: boolean }>) => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
    const current = raw ? JSON.parse(raw) : {};
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
  };

  const setThemeOverride = (t: ThemeOverride) => {
    setThemeOverrideState(t);
    persist({ themeOverride: t });
  };

  const setLanguage = (l: AppLanguage) => {
    setLanguageState(l);
    persist({ language: l });
  };

  const setMirrorMode = (m: boolean) => {
    setMirrorModeState(m);
    persist({ mirrorMode: m });
  };

  const resolvedTheme: "light" | "dark" =
    themeOverride === "system"
      ? systemScheme === "dark"
        ? "dark"
        : "light"
      : themeOverride;

  return (
    <SettingsContext.Provider
      value={{ themeOverride, setThemeOverride, language, setLanguage, mirrorMode, setMirrorMode, resolvedTheme }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
