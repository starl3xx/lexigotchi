"use client";
/**
 * App-wide Daylight Linen / Night Table theme state (Part 4D · Collector’s Tabletop).
 *
 * - Defaults to `"light"` (Daylight Engraved Cross-Twill `#eae0c7`) on first visit until the
 *   player flips the Parlor Lamp to `"night"` (Night Table `#14212b`).
 * - Stored in `localStorage` under `THEME_STORAGE_KEY` so every web page stays in lockstep
 *   across navigations and tabs.
 * - `THEME_INIT_SCRIPT` runs synchronously in `<head>` before paint to prevent a light flash
 *   when returning in Night Table mode.
 */
import { useCallback, useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, type AppTheme } from "./themeInit";

export { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, type AppTheme };

const THEME_EVENT = "lexigotchi:theme-change";

export function readAppTheme(): AppTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "night" ? "night" : "light";
}

export function setAppTheme(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  if (theme === "night") {
    document.documentElement.dataset.theme = "night";
  } else {
    delete document.documentElement.dataset.theme;
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private browsing / storage unavailable */
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function toggleAppTheme(): AppTheme {
  const next: AppTheme = readAppTheme() === "night" ? "light" : "night";
  setAppTheme(next);
  return next;
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return;
    const next: AppTheme = e.newValue === "night" ? "night" : "light";
    if (next === "night") document.documentElement.dataset.theme = "night";
    else delete document.documentElement.dataset.theme;
    onChange();
  };
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAppTheme() {
  const theme = useSyncExternalStore<AppTheme>(subscribeTheme, readAppTheme, () => "light");
  const toggle = useCallback(() => toggleAppTheme(), []);
  const set = useCallback((t: AppTheme) => setAppTheme(t), []);
  return { theme, isNight: theme === "night", toggle, set };
}
