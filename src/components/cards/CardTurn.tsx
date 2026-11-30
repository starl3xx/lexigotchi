"use client";
/**
 * A card that turns: a front, a back, and a button in the top right corner that turns it over
 * (starl3xx, 2026-11-25: "a flip icon/button ... maybe the top right ... flip animation to the
 * back"). The card turns in 3D (globals.css, `.sc`); under reduced motion the faces cross-fade
 * instead.
 *
 * This is the whole of the turn and of the card's own light, with nothing of the game in it: it
 * takes the two sides as they come. The game's card (./SceneCard) hands it the game's back
 * (./CardBack, which reads the player's own story); a card shown outside the game (the NFT's live
 * card, components/live/LiveWordCard; decisions.md #73, part 3) hands it the server's picture of
 * the back. One turn, wherever a card turns.
 *
 * - The flip belongs to the card's `name` (the word): a host that shows another word in the same
 *   card (the Today stage's arrows) gets it on its scene, never on the last word's back.
 * - The back mounts the first time the card turns over, so a page of cards reads nothing and draws
 *   no backs until someone looks.
 * - While the back is up the front can't be reached (inert), and the host is told (`onFlip`), so it
 *   can hold the scene still: nobody sees it.
 * - The card in focus catches the light (./useCardLight): a faint band of ruled lines crosses its
 *   front now and then, and it leans a little toward the pointer. The band is drawn by the front
 *   itself, under its letters (scenes/SceneFrame, told through scenes/cardLit). A card in a grid
 *   (`small`) never does, nor one whose word is hungry (its light is gone until it is fed). The lean is outside the flip
 *   (`.sc-lean` holds `.sc-inner`), and it rests while the back is up or the card is turning.
 * - The buttons stay in front of the card at every angle of a turn. `.sc-lean` is flat, so the
 *   turning card is drawn as one picture under them (globals.css says why: in the card's 3D space
 *   the button vanished for part of every turn).
 *
 * Controlled (`flipped` + `onFlip`) or not (it keeps its own state).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Tier } from "@/lib/economy";
import { useLowPower, usePrefersReducedMotion } from "../game/TileCharacter";
import { useCardLight } from "./useCardLight";
import { CardLit } from "../scenes/cardLit";

/** How long the turn takes (globals.css, `.sc-inner`'s transition and `.sc.is-flipping`). */
export const FLIP_MS = 850;

export function CardTurn({
  name,
  tier,
  hungry = false,
  front,
  back: backSide,
  flipped: controlled,
  onFlip,
  small = false,
  framed = false,
  onOpen,
  live = true,
  className = "",
}: {
  /** The word on the card: the flip belongs to it, and the buttons name it. */
  name: string;
  /** The word's rarity: the beat of the card's light (./useCardLight). */
  tier: Tier;
  /** A hungry word's card catches no light until it is fed. */
  hungry?: boolean;
  /** The front: the word standing in its scene (scenes/SceneFrame). */
  front: ReactNode;
  /** The back. Mounted the first time the card turns over, and kept for the turn home. */
  back: ReactNode;
  flipped?: boolean;
  onFlip?: (back: boolean) => void;
  /** A thumbnail (the Bag's grid): a smaller button, and no light. */
  small?: boolean;
  /** Draw the card's own outline and corners (a card on the page); off where the host frames it. */
  framed?: boolean;
  /** Tapping the card, either side, opens the word (a card in the Bag). A sibling of the flip
   *  button, never around it: one button can't hold another. */
  onOpen?: () => void;
  /** Off while something covers the card (a sheet over the Today stage), so only the card in focus
   *  catches the light. */
  live?: boolean;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const lowPower = useLowPower();
  // Uncontrolled: the flip, remembered with the word it belongs to.
  const [own, setOwn] = useState<{ word: string; back: boolean }>({ word: name, back: false });
  const back = controlled ?? (own.word === name && own.back);
  // The back, once mounted for this word, stays for the turn home (works for both internal flips
  // and controlled `flipped` prop changes).
  const [seen, setSeen] = useState<string | null>(back ? name : null);
  if (back && seen !== name) setSeen(name);
  const showBack = back || seen === name;
  // Track turn state across both internal and controlled flips so `.is-flipping` and the light
  // pause stay in sync on the very first render of a turn.
  const [turnState, setTurnState] = useState<{ word: string; back: boolean; turning: boolean }>({ word: name, back, turning: false });
  if (turnState.word !== name) {
    setTurnState({ word: name, back, turning: false });
  } else if (turnState.back !== back) {
    setTurnState({ word: name, back, turning: true });
  }
  const turning = turnState.turning;
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!turning) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setTurnState((s) => (s.turning ? { ...s, turning: false } : s)), FLIP_MS);
    return () => window.clearTimeout(timer.current);
  }, [turning, name, back]);

  const flip = () => {
    const next = !back;
    setOwn({ word: name, back: next });
    onFlip?.(next);
  };

  // The card's own light: only the card in focus, front up, at rest, with a word that isn't hungry.
  const root = useRef<HTMLDivElement>(null);
  const lean = useRef<HTMLDivElement>(null);
  const light = useCardLight({ root, lean, tier, active: live && !small && !back && !turning && !reduced && !lowPower && !hungry });

  const W = name;
  return (
    <div
      ref={root}
      className={`sc ${back ? "is-back" : ""} ${turning ? "is-flipping" : ""} ${small ? "sc-small" : ""} ${framed ? "sc-framed" : ""} ${light.lit ? "is-lit" : ""} ${light.sheen ? "sc-moment" : ""} ${className}`}
      {...light.handlers}
    >
      <div ref={lean} className="sc-lean">
        <div className="sc-inner">
          <div className="sc-face sc-front" inert={back} aria-hidden={back || undefined}>
            {/* the front draws the band of light itself, under its letters; the card says when */}
            <CardLit.Provider value={light.lit}>{front}</CardLit.Provider>
          </div>
          {showBack && (
            <div className="sc-face sc-back" inert={!back} aria-hidden={!back || undefined}>
              {backSide}
            </div>
          )}
        </div>
        {onOpen && <button type="button" className="sc-open" onClick={onOpen} aria-label={`Open ${W}`} />}
        <button
          type="button"
          className="sc-flip"
          onClick={(e) => {
            // a card in a list opens its word when tapped: turning it over shouldn't
            e.stopPropagation();
            flip();
          }}
          aria-label={back ? `Show ${W}’s front` : `Turn ${W} over`}
          title={back ? "Show the front" : "Turn it over"}
        >
          <FlipIcon />
        </button>
      </div>
    </div>
  );
}

export function FlipIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M4 12a8 8 0 0 1 13.7-5.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18.5 2.8v4.2h-4.2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 12a8 8 0 0 1-13.7 5.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M5.5 21.2V17h4.2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
