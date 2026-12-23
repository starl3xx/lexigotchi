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
 * - `toggleAppTheme(origin?)` uses the native View Transitions API (GPU-composited on two static
 *   snapshots, zero DOM repaints) for a subtle radial lamp pool anchored to the Parlor Lamp:
 *   Daylight expands outward from the lamp when turning lights on, and draws back into the lamp
 *   when turning lights off. Instant fallback for `prefers-reduced-motion` and older browsers.
 */
import { useCallback, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, type AppTheme } from "./themeInit";

export { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, type AppTheme };

const THEME_EVENT = "lexigotchi:theme-change";
const TRANSITION_MS = 420;
const TRANSITION_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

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

/** Locate a visible Parlor Lamp button when toggled from Quick Jump or a keyboard shortcut. */
function findVisibleLampOrigin(): ThemeTransitionOrigin | null {
  if (typeof document === "undefined") return null;
  const lamps = document.querySelectorAll<HTMLElement>("[data-parlor-lamp]");
  for (const el of lamps) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return null;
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

export function toggleAppTheme(origin?: ThemeTransitionOrigin): AppTheme {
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

  const point = origin ?? findVisibleLampOrigin();
  const seq = ++transitionSeq;
  pendingTheme = next;

  if (point) {
    document.documentElement.dataset.themeTransition = next === "night" ? "to-night" : "to-light";
  } else {
    delete document.documentElement.dataset.themeTransition;
  }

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

  if (point) {
    const x = Math.round(point.x);
    const y = Math.round(point.y);
    const maxRadius = Math.ceil(
      Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)),
    );
    const startCircle = `circle(0px at ${x}px ${y}px)`;
    const endCircle = `circle(${maxRadius}px at ${x}px ${y}px)`;
    const goingNight = next === "night";

    vt.ready
      .then(() => {
        if (transitionSeq !== seq) return;
        try {
          document.documentElement.animate(
            { clipPath: goingNight ? [endCircle, startCircle] : [startCircle, endCircle] },
            {
              duration: TRANSITION_MS,
              easing: TRANSITION_EASE,
              fill: "forwards",
              pseudoElement: goingNight ? "::view-transition-old(root)" : "::view-transition-new(root)",
            },
          );
        } catch {
          /* browser refused pseudo-element animation; theme still updated cleanly */
        }
      })
      .catch(() => {
        /* aborted by a newer click or unsupported snapshot */
      });
  }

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
  const toggle = useCallback((origin?: ThemeTransitionOrigin) => toggleAppTheme(origin), []);
  const set = useCallback((t: AppTheme) => setAppTheme(t), []);
  return { theme, isNight: theme === "night", toggle, set };
}
