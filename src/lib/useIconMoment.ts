"use client";
/**
 * Plays an icon's moment once when the thing it draws changes on screen (decisions.md #123).
 *
 * The first known value is never an arrival: neither the value an icon mounts with, nor the one a
 * load settles on in its first frames (the theme reads storage after hydration, a list fills in),
 * nor the first after unknown (`undefined` or `null`). A change to `false` or unknown plays
 * nothing; to give a toggle a moment both ways, pass two truthy values (the lamp's "on" / "off").
 *
 * It plays by setting `data-gi-play` on the icon's `<svg>`, where `styles/icon-motion.css` runs the
 * moment, and clears it when every finite animation inside has finished: no layout read, and a
 * timer only on an engine that cannot list an element's animations.
 * It skips an icon that cannot move there (no `data-gi-place`: under 18 px, muted, or no place),
 * reduced motion, a hidden tab, and a fourth icon while three are already playing. `touchOnly` plays
 * only where there is no hover (a phone's tab opening): with a mouse, the hover played it already.
 *
 * `useArrival` is for an icon that is itself the thing arriving (a note that lands while the inbox
 * is open): it plays once as the icon appears. The parent decides it is new, and a list's first
 * load never is.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { MAX_PLAYING } from "@/lib/iconMotion";

/** Changes in a fresh icon's first frames are the load settling, not an arrival. */
const SETTLE_FRAMES = 2;
/** The longest moment (`--t-icon-story`), for an engine that cannot list an icon's animations. */
const LONGEST_MS = 1500;
/**
 * On a phone, tapping a bottom-nav tab mounts the new screen and slides `.nav-dock-thumb` (280 ms)
 * while `.nav-dock-ic` lifts `-2px` (260 ms). Waiting for the first painted frames plus this window
 * keeps the tab icon's moment out of the mount stall and prevents WebKit from demoting `.nav-dock-ic`
 * mid-animation.
 */
const NAV_SETTLE_MS = 260;

function matches(query: string) {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Each icon's latest play, so a play that was replaced never clears its successor. */
const plays = new WeakMap<SVGSVGElement, number>();
/** Pending deferred start (nav settle or replay reset) — never touches a running finish watcher. */
const pendingStart = new WeakMap<SVGSVGElement, () => void>();
/** Pending finish watcher (next-frame `getAnimations` or fallback timeout) for an active play. */
const pendingWatch = new WeakMap<SVGSVGElement, () => void>();
/** Timestamp until which a phone nav icon is still mid-lift (`.nav-dock-ic` 260 ms transition). */
const navSettlingUntil = new WeakMap<SVGSVGElement, number>();

function unknown(v: unknown) {
  return v === undefined || v === null;
}

function isHidden(svg: SVGSVGElement): boolean {
  // Desktop SideRail / TopBar stay mounted (`display: none`) on phones. Skip them before mutating
  // attributes or calling `getAnimations()`, which would force an unnecessary style flush.
  if (!svg.isConnected) return true;
  return typeof svg.checkVisibility === "function" && !svg.checkVisibility();
}

function cancelMap(map: WeakMap<SVGSVGElement, () => void>, svg: SVGSVGElement | null) {
  if (!svg) return;
  const stop = map.get(svg);
  if (stop) {
    map.delete(svg);
    stop();
  }
}

function setMap(map: WeakMap<SVGSVGElement, () => void>, svg: SVGSVGElement, stop: () => void) {
  cancelMap(map, svg);
  map.set(svg, stop);
}

/**
 * Plays an icon's moment once. Returns a cancel callback for any deferred start (such as a phone
 * bottom-nav tab waiting for the screen mount and dock lift to settle); once the moment has
 * started, calling the returned cancel function is a no-op so it never orphans a running watcher.
 */
export function playIconMoment(svg: SVGSVGElement | null, touchOnly = false): () => void {
  const noop = () => undefined;
  if (!svg?.hasAttribute("data-gi-place")) return noop;
  if (typeof window === "undefined" || document.hidden) return noop;
  if (matches("(prefers-reduced-motion: reduce)")) return noop;
  if (touchOnly && matches("(hover: hover) and (pointer: fine)")) return noop;
  if (isHidden(svg)) return noop;

  const now = performance.now();
  const isNavTouch = touchOnly && svg.getAttribute("data-gi-place") === "nav";
  const prevSettle = navSettlingUntil.get(svg) ?? 0;
  const settleUntil = isNavTouch ? now + NAV_SETTLE_MS : prevSettle;

  cancelMap(pendingStart, svg);
  const replay = svg.hasAttribute("data-gi-play");
  if (!replay && document.querySelectorAll("[data-gi-play]").length >= MAX_PLAYING) return noop;

  const start = () => {
    if (!svg.isConnected || !svg.hasAttribute("data-gi-place") || document.hidden) return;
    if (matches("(prefers-reduced-motion: reduce)") || isHidden(svg)) return;
    if (!svg.hasAttribute("data-gi-play") && document.querySelectorAll("[data-gi-play]").length >= MAX_PLAYING) return;
    cancelMap(pendingWatch, svg);
    svg.setAttribute("data-gi-play", "");
    const id = (plays.get(svg) ?? 0) + 1;
    plays.set(svg, id);
    const clear = () => {
      // A replay that started meanwhile owns the attribute now.
      if (plays.get(svg) === id) svg.removeAttribute("data-gi-play");
    };
    const watch = () => {
      if (plays.get(svg) !== id) return;
      if (!svg.isConnected) {
        clear();
        return;
      }
      if (typeof svg.getAnimations !== "function") {
        const t = window.setTimeout(() => {
          pendingWatch.delete(svg);
          clear();
        }, LONGEST_MS);
        setMap(pendingWatch, svg, () => window.clearTimeout(t));
        return;
      }
      // The moment's own animations: not a transition (the lamp's fills), which WebKit cancels as the
      // light changes, and not the asleep doze, which never ends.
      const finite = svg
        .getAnimations({ subtree: true })
        .filter((a) => "animationName" in a && a.effect?.getTiming().iterations !== Infinity);
      // Nothing runs (a hidden copy on an engine without checkVisibility): free its place at once.
      if (finite.length === 0) clear();
      // Each one settles on its own: one cancelled early never cuts the rest short.
      else Promise.all(finite.map((a) => a.finished.catch(() => undefined))).then(clear);
    };
    // Attach the finish watcher on the next frame so we never force a synchronous style recalc
    // inside React's layout commit (while a new screen mounts or the theme flips).
    const watchRaf = requestAnimationFrame(() => {
      pendingWatch.delete(svg);
      watch();
    });
    setMap(pendingWatch, svg, () => cancelAnimationFrame(watchRaf));
  };

  if (isNavTouch || settleUntil > now) {
    // Phone tab switch (including replay while a previous play is still running, or news arriving
    // mid-lift): clear any active play first, then let the newly mounted screen finish painting and
    // `.nav-dock-ic` finish its 260 ms lift so the moment runs cleanly at 60 fps.
    if (replay) {
      cancelMap(pendingWatch, svg);
      svg.removeAttribute("data-gi-play");
    }
    if (isNavTouch) navSettlingUntil.set(svg, settleUntil);
    let active = true;
    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;
    const cancel = () => {
      if (!active) return;
      active = false;
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (timer) window.clearTimeout(timer);
      raf1 = 0;
      raf2 = 0;
      timer = 0;
      if (pendingStart.get(svg) === cancel) pendingStart.delete(svg);
    };
    setMap(pendingStart, svg, cancel);
    const finish = () => {
      if (!active) return;
      active = false;
      if (pendingStart.get(svg) === cancel) pendingStart.delete(svg);
      if (navSettlingUntil.get(svg) === settleUntil) navSettlingUntil.delete(svg);
      start();
    };
    raf1 = requestAnimationFrame(() => {
      raf1 = 0;
      if (!active) return;
      raf2 = requestAnimationFrame(() => {
        raf2 = 0;
        if (!active) return;
        const left = settleUntil - performance.now();
        if (left > 16) {
          timer = window.setTimeout(() => {
            timer = 0;
            finish();
          }, left);
        } else {
          finish();
        }
      });
    });
    return cancel;
  }

  if (replay) {
    // Restarting needs one frame without the attribute, so the animations end and begin again.
    cancelMap(pendingWatch, svg);
    svg.removeAttribute("data-gi-play");
    let active = true;
    let raf = 0;
    const cancel = () => {
      if (!active) return;
      active = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (pendingStart.get(svg) === cancel) pendingStart.delete(svg);
    };
    setMap(pendingStart, svg, cancel);
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!active) return;
      active = false;
      if (pendingStart.get(svg) === cancel) pendingStart.delete(svg);
      start();
    });
    return cancel;
  }

  // Before paint, so the first frame the player sees is the moment's first frame (no flash on lampLit).
  start();
  return noop;
}

export function useIconMoment(
  ref: RefObject<SVGSVGElement | null>,
  value: unknown,
  { touchOnly = false }: { touchOnly?: boolean } = {},
) {
  const last = useRef<unknown>(value);
  const settled = useRef(false);
  const cancelScheduled = useRef<(() => void) | null>(null);

  useEffect(() => {
    const svg = ref.current;
    let frames = 0;
    let raf = 0;
    const tick = () => {
      if (++frames >= SETTLE_FRAMES) settled.current = true;
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      cancelScheduled.current?.();
      cancelScheduled.current = null;
      if (touchOnly && svg) navSettlingUntil.delete(svg);
    };
  }, [ref, touchOnly]);

  useIsoLayoutEffect(() => {
    const prev = last.current;
    if (Object.is(prev, value)) return;
    last.current = value;
    cancelScheduled.current?.();
    cancelScheduled.current = null;
    if (value === false || unknown(value)) {
      if (touchOnly && ref.current) navSettlingUntil.delete(ref.current);
      return;
    }
    if (!settled.current || unknown(prev)) return;
    cancelScheduled.current = playIconMoment(ref.current, touchOnly);
  }, [value, touchOnly, ref]);
}

export function useArrival(ref: RefObject<SVGSVGElement | null>, arriving: boolean) {
  const first = useRef(arriving);
  useIsoLayoutEffect(() => {
    if (first.current) playIconMoment(ref.current);
  }, [ref]);
}

/**
 * A count that goes up each time `n` rises, for a moment that answers growth only (the jackpot
 * growing, never emptying). Unknown while `n` is unknown, so the first known amount plays nothing.
 */
export function useRise(n: number | bigint | null | undefined): number | undefined {
  const [rises, setRises] = useState(0);
  const prev = useRef(n);
  useEffect(() => {
    const p = prev.current;
    prev.current = n;
    if (n !== null && n !== undefined && p !== null && p !== undefined && n > p) setRises((r) => r + 1);
  }, [n]);
  return n === null || n === undefined ? undefined : rises;
}
