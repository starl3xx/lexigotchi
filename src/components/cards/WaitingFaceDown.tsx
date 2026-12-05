"use client";
/**
 * The next secret word, face down, waiting to be revealed (starl3xx, 2026-11-29: "the brown jackpot
 * card could have a cute, subtle animation like it's waiting to be revealed at some point").
 *
 * **It peeks.** Every few seconds its right edge lifts off the page, as if someone were about to
 * turn it over, fumbles once, and drops back. A mouse arriving and a tap do the same. A card moves
 * in moments and never loops (decisions.md #66), so this is one short moment on a fixed beat, the
 * pattern of the rarity finishes (TileCharacter `useFinishMoment`).
 *
 * - **Only the face moves** (`.fd-face`); the card's solid shadow is on `.fd` and stays on the
 *   page, so the lifted edge shows the shadow under it. It turns and never changes size.
 * - **The beat is fixed**, never a rarity's: a beat by rarity would tell every player the word's
 *   rarity. And FaceDownCard is still given nothing about the word (tests/face-down-card.test.tsx),
 *   so nothing can show under the lifted edge.
 * - **No moment** with reduced motion, on a device that asks for low power, or off screen.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { FaceDownCard } from "./FaceDownCard";
import { useLowPower, usePrefersReducedMotion } from "../game/motionPrefs";

/** How long one peek takes (globals.css, fd-peek), and a little more. */
export const PEEK_MS = 1300;
/** The first peek, a moment after the card shows, and then one every so often. */
export const PEEK_FIRST_MS = 1600;
export const PEEK_EVERY_MS = 9000;

export function WaitingFaceDown({ label, className = "" }: { /** What a screen reader says in place of the picture. */ label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const lowPower = useLowPower();

  // Off screen, it has nobody to peek for.
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const on = !reduced && !lowPower && seen;

  // One peek at a time.
  const [peeking, setPeeking] = useState(false);
  const busy = useRef(false);
  const ends = useRef<number | undefined>(undefined);
  const peek = useCallback(() => {
    if (!on || busy.current) return;
    busy.current = true;
    setPeeking(true);
    ends.current = window.setTimeout(() => {
      busy.current = false;
      setPeeking(false);
    }, PEEK_MS);
  }, [on]);
  useEffect(() => {
    if (!on) return;
    let next = window.setTimeout(function tick() {
      if (!document.hidden) peek();
      next = window.setTimeout(tick, PEEK_EVERY_MS);
    }, PEEK_FIRST_MS);
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(ends.current);
      busy.current = false;
      setPeeking(false);
    };
  }, [on, peek]);

  return (
    <div
      ref={ref}
      className={`fd-wait ${peeking ? "is-peeking" : ""} ${className}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && peek()}
      onClick={peek}
    >
      <FaceDownCard label={label} />
    </div>
  );
}
