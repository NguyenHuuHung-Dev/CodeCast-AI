"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePreferences } from "@/features/studio/preferences";
import { normalizeUiLanguage, UI_LANGUAGES } from "@/features/studio/i18n";
import translations from "./landing-translations.json";

export const LANDING_LANGUAGES = [
  ["vi", "Tiếng Việt"], ["en", "English"], ["zh-CN", "简体中文"], ["zh-TW", "繁體中文"],
  ["ja", "日本語"], ["ko", "한국어"], ["hi", "हिन्दी"], ["es", "Español"], ["fr", "Français"],
  ["de", "Deutsch"], ["it", "Italiano"], ["pt", "Português (Brasil)"], ["pt-PT", "Português (Portugal)"],
] as const;
type LandingLanguage = typeof LANDING_LANGUAGES[number][0];
type ContextValue = { language: LandingLanguage; setLanguage: (language: LandingLanguage) => void };
const LandingLanguageContext = createContext<ContextValue | null>(null);
const languageCodes = new Set<string>(LANDING_LANGUAGES.map(([code]) => code));

export function LandingLanguageProvider({ children }: { children: ReactNode }) {
  const base = usePreferences();
  const [language, changeLanguage] = useState<LandingLanguage>(base.language === "zh" ? "zh-CN" : base.language);
  useEffect(() => {
    const stored = localStorage.getItem("reviewlab.landing-language");
    if (stored && languageCodes.has(stored)) queueMicrotask(() => changeLanguage(stored as LandingLanguage));
  }, []);
  useEffect(() => {
    document.documentElement.setAttribute("data-landing-language", "");
    document.documentElement.lang = language;
    return () => { document.documentElement.removeAttribute("data-landing-language"); document.documentElement.lang = base.language; };
  }, [language, base.language]);
  function setLanguage(value: LandingLanguage) {
    changeLanguage(value);
    try { localStorage.setItem("reviewlab.landing-language", value); } catch { /* storage is optional */ }
    if (value === "zh-CN") base.setLanguage("zh");
    else if (UI_LANGUAGES.some(option => option.id === value)) base.setLanguage(normalizeUiLanguage(value));
  }
  return <LandingLanguageContext.Provider value={{ language, setLanguage }}>{children}</LandingLanguageContext.Provider>;
}

export function useLandingPreferences() {
  const base = usePreferences();
  const landing = useContext(LandingLanguageContext);
  const language = landing?.language ?? base.language;
  const dictionary = translations as Record<string, Record<string, string>>;
  return {
    ...base,
    language,
    isLanding: Boolean(landing),
    setLanguage: (value: string) => {
      if (landing && languageCodes.has(value)) landing.setLanguage(value as LandingLanguage);
      else if (UI_LANGUAGES.some(option => option.id === value)) base.setLanguage(normalizeUiLanguage(value));
    },
    t: (vi: string, en: string) => !landing ? base.t(vi, en) : language === "vi" ? vi : language === "en" ? en : dictionary[language]?.[en] ?? en,
    number: (value: number) => landing ? value.toLocaleString(language) : base.number(value),
  };
}
