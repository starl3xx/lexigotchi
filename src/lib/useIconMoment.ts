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

function matches(query: string) {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Each icon's latest play, so a play that was replaced never clears its successor. */
const plays = new WeakMap<SVGSVGElement, number>();

function unknown(v: unknown) {
  return v === undefined || v === null;
}

export function playIconMoment(svg: SVGSVGElement | null, touchOnly = false) {
  if (!svg?.hasAttribute("data-gi-place")) return;
  if (typeof window === "undefined" || document.hidden) return;
  if (matches("(prefers-reduced-motion: reduce)")) return;
  if (touchOnly && matches("(hover: hover) and (pointer: fine)")) return;
  const replay = svg.hasAttribute("data-gi-play");
  if (!replay && document.querySelectorAll("[data-gi-play]").length >= MAX_PLAYING) return;

  const start = () => {
    svg.setAttribute("data-gi-play", "");
    const id = (plays.get(svg) ?? 0) + 1;
    plays.set(svg, id);
    const clear = () => {
      // A replay that started meanwhile owns the attribute now.
      if (plays.get(svg) === id) svg.removeAttribute("data-gi-play");
    };
    if (typeof svg.getAnimations !== "function") {
      window.setTimeout(clear, LONGEST_MS);
      return;
    }
    // The moment's own animations: not a transition (the lamp's fills), which WebKit cancels as the
    // light changes, and not the asleep doze, which never ends.
    const finite = svg
      .getAnimations({ subtree: true })
      .filter((a) => "animationName" in a && a.effect?.getTiming().iterations !== Infinity);
    // Nothing runs (a hidden copy: the rail's row while the phone shows the dock): free its place
    // among the three at once, so it never keeps a visible icon from playing.
    if (finite.length === 0) clear();
    // Each one settles on its own: one cancelled early never cuts the rest short.
    else Promise.all(finite.map((a) => a.finished.catch(() => undefined))).then(clear);
  };
  if (replay) {
    // Restarting needs one frame without the attribute, so the animations end and begin again.
    svg.removeAttribute("data-gi-play");
    requestAnimationFrame(start);
  } else {
    // Before paint, so the first frame the player sees is the moment's first frame.
    start();
  }
}

export function useIconMoment(
  ref: RefObject<SVGSVGElement | null>,
  value: unknown,
  { touchOnly = false }: { touchOnly?: boolean } = {},
) {
  const last = useRef<unknown>(value);
  const settled = useRef(false);

  useEffect(() => {
    let frames = 0;
    let raf = 0;
    const tick = () => {
      if (++frames >= SETTLE_FRAMES) settled.current = true;
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useIsoLayoutEffect(() => {
    const prev = last.current;
    if (Object.is(prev, value)) return;
    last.current = value;
    if (!settled.current || unknown(prev) || unknown(value) || value === false) return;
    playIconMoment(ref.current, touchOnly);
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
