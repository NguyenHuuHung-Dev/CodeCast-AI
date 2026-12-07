"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Theme } from "./model";
import { getUiLocale, normalizeUiLanguage, translateUi, type UiLanguage } from "./i18n";

export type VideoView = "grid" | "list";
export type WorkflowMode = "manual" | "automation";
export type ComposerStyle = "classic" | "dock";

type Preferences = {
  language: UiLanguage;
  theme: Theme;
  videoView: VideoView;
  composerStyle: ComposerStyle;
  sidebarCollapsed: boolean;
  workflowMode: WorkflowMode;
  setLanguage: (value: UiLanguage) => void;
  setTheme: (value: Theme) => void;
  setVideoView: (value: VideoView) => void;
  setComposerStyle: (value: ComposerStyle) => void;
  setSidebarCollapsed: (value: boolean) => void;
  setWorkflowMode: (value: WorkflowMode) => void;
  t: (vi: string, en: string) => string;
  number: (value: number) => string;
  date: (value: string) => string;
};

const Context = createContext<Preferences | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [language, changeLanguage] = useState<UiLanguage>("vi");
  const [theme, changeTheme] = useState<Theme>("light");
  const [videoView, changeVideoView] = useState<VideoView>("grid");
  const [composerStyle, changeComposerStyle] = useState<ComposerStyle>("classic");
  const [sidebarCollapsed, changeSidebarCollapsed] = useState(false);
  const [workflowMode, changeWorkflowMode] = useState<WorkflowMode>("manual");

  useEffect(() => {
    let alive = true;
    const restore = () => {
      if (!alive) return;
      try {
        changeLanguage(normalizeUiLanguage(localStorage.getItem("reviewlab.language")));
        changeTheme(localStorage.getItem("reviewlab.theme") === "dark" ? "dark" : "light");
        changeVideoView(localStorage.getItem("reviewlab.video-view") === "list" ? "list" : "grid");
        changeComposerStyle(localStorage.getItem("reviewlab.composer-style") === "dock" ? "dock" : "classic");
        changeSidebarCollapsed(localStorage.getItem("reviewlab.sidebar") === "collapsed");
        changeWorkflowMode(localStorage.getItem("reviewlab.workflow-mode") === "automation" ? "automation" : "manual");
      } catch {
        /* Preferences remain available for this session. */
      }
    };
    queueMicrotask(restore);
    const sync = (event: StorageEvent) => {
      if (event.key?.startsWith("reviewlab.")) restore();
    };
    window.addEventListener("storage", sync);
    return () => {
      alive = false;
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!document.documentElement.hasAttribute("data-landing-language")) document.documentElement.lang = language;
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.dataset.composerStyle = composerStyle;
  }, [language, theme, composerStyle]);

  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota errors
    }
  }

  const locale = getUiLocale(language);

  return (
    <Context.Provider
      value={{
        language,
        theme,
        videoView,
        composerStyle,
        sidebarCollapsed,
        workflowMode,
        setLanguage: value => {
          const safe = normalizeUiLanguage(value);
          changeLanguage(safe);
          save("reviewlab.language", safe);
        },
        setTheme: value => {
          changeTheme(value);
          save("reviewlab.theme", value);
        },
        setVideoView: value => {
          changeVideoView(value);
          save("reviewlab.video-view", value);
        },
        setComposerStyle: value => {
          changeComposerStyle(value);
          save("reviewlab.composer-style", value);
        },
        setSidebarCollapsed: value => {
          changeSidebarCollapsed(value);
          save("reviewlab.sidebar", value ? "collapsed" : "expanded");
        },
        setWorkflowMode: value => {
          changeWorkflowMode(value);
          save("reviewlab.workflow-mode", value);
        },
        t: (vi, en) => translateUi(language, vi, en),
        number: value => value.toLocaleString(locale),
        date: value =>
          new Date(value).toLocaleString(locale, {
            timeZone: "Asia/Ho_Chi_Minh",
            dateStyle: "short",
            timeStyle: "short",
          }),
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function usePreferences() {
  const value = useContext(Context);
  if (!value) throw new Error("PreferencesProvider required");
  return value;
}
