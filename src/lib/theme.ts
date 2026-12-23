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
 * - `toggleAppTheme()` uses the native View Transitions API for a calm 240ms GPU dimmer fade
 *   (old theme fades gently away over the fully-settled new theme, with CSS element transitions
 *   paused during capture so buttons never stutter). Instant fallback for `prefers-reduced-motion`
 *   and older browsers.
 */
import { useCallback, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, type AppTheme } from "./themeInit";

export { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, type AppTheme };

const THEME_EVENT = "lexigotchi:theme-change";

/** Monotonic id so an aborted transition's cleanup never strips a newer transition's attribute. */
let transitionSeq = 0;
/** Tracks an in-flight target before `startViewTransition` runs its update callback (guards rapid double-clicks). */
let pendingTheme: AppTheme | null = null;

export function readAppTheme(): AppTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "night" ? "night" : "light";
}

export function setAppTheme(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  transitionSeq += 1;
  pendingTheme = null;
  delete document.documentElement.dataset.themeTransition;
  writeAppTheme(theme);
}

function writeAppTheme(theme: AppTheme): void {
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

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function applyThemeInTransition(next: AppTheme, seq: number): void {
  if (transitionSeq !== seq) return;
  pendingTheme = null;
  try {
    flushSync(() => writeAppTheme(next));
  } catch {
    writeAppTheme(next);
  }
}

export function toggleAppTheme(): AppTheme {
  const current = pendingTheme ?? readAppTheme();
  const next: AppTheme = current === "night" ? "light" : "night";

  if (typeof document === "undefined" || typeof window === "undefined") {
    return next;
  }

  const startVT = typeof document.startViewTransition === "function" ? document.startViewTransition.bind(document) : null;
  if (!startVT || prefersReducedMotion() || document.visibilityState === "hidden") {
    setAppTheme(next);
    return next;
  }

  const seq = ++transitionSeq;
  pendingTheme = next;
  document.documentElement.dataset.themeTransition = "dim";

  let vt: ViewTransition;
  try {
    vt = startVT(() => applyThemeInTransition(next, seq));
  } catch {
    if (transitionSeq === seq) {
      pendingTheme = null;
      delete document.documentElement.dataset.themeTransition;
    }
    writeAppTheme(next);
    return next;
  }

  vt.ready.catch(() => {
    /* aborted by a newer transition */
  });
  vt.finished
    .catch(() => {
      /* aborted by a newer transition */
    })
    .finally(() => {
      if (transitionSeq === seq) {
        delete document.documentElement.dataset.themeTransition;
        if (pendingTheme === next) pendingTheme = null;
      }
    });

  return next;
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return;
    transitionSeq += 1;
    pendingTheme = null;
    delete document.documentElement.dataset.themeTransition;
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
