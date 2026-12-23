"use client";
/**
 * AddAppHost — the "add the mini app" nudge inside a Farcaster client, for a player who hasn't added
 * the app. Twice at most, ever, and never twice in one visit:
 *
 *   1. After their first daily or pack mint.
 *   2. On a later visit, once they have a staked word and none is left to wake (the owner's ask,
 *      2026-12-23): the word needs them every day, and the app added is how Farcaster can remind
 *      them. Told from the words on screen, never from whether an action landed: the browser can't
 *      prove that, and four tries at it each left a gap (Bugbot on #667).
 *
 * What was shown lives in localStorage — the no-backend stand-in for LHAW's "has seen onboarding" /
 * "has added mini app" rows. A player who added the app and took it off before the second nudge
 * existed (2026-12-23) has only the first mark, so they can be asked that once more.
 *
 * It deliberately waits until no sheet is open, so the nudge slides up AFTER the player has enjoyed
 * their pack reveal rather than interrupting it, and the second one lets the wake finish. Renders
 * nothing.
 */
import { useEffect, useRef } from "react";
import { wordsToFeed } from "./feedAll";
import { useGame, type OwnedWord } from "./state";
import { useAddMiniApp } from "./useAddMiniApp";

const FIRST_KEY = "lexigotchi:addapp-prompted:v1";
const CARE_KEY = "lexigotchi:addapp-prompted-care:v1";
/** Long enough for a woken word's bow (sheets and cards), so the nudge never covers it. */
const CARE_SETTLE_MS = 5_000;

function wasPrompted(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}
function markPrompted(key: string) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    /* storage unavailable: at worst the first nudge shows again next visit */
  }
}

/** The player's own word is staked, and nothing is left to wake: a quiet moment with a reason to ask. */
export const allLookedAfter = (words: readonly OwnedWord[]): boolean =>
  words.some((w) => w.mine && w.staked) && wordsToFeed(words).length === 0;

/** One nudge a visit, however often this mounts. */
let shownThisVisit = false;

export function AddAppHost() {
  const { state, openSheet } = useGame();
  const { added, inFarcaster, ready } = useAddMiniApp();
  const { mintCount, sheet, words } = state;
  const lookedAfter = allLookedAfter(words);

  // The store makes a new `openSheet` on every update: read through a ref, so an update never
  // starts the wait below again.
  const open = useRef(openSheet);
  useEffect(() => {
    open.current = openSheet;
  });

  useEffect(() => {
    if (!ready || !inFarcaster) return; // addMiniApp only works inside a Farcaster client
    if (added) {
      // Already added: never ask, even if they take it off later.
      markPrompted(FIRST_KEY);
      markPrompted(CARE_KEY);
      return;
    }
    if (shownThisVisit || sheet !== null) return; // let any open sheet (e.g. the pack reveal) be dismissed first
    if (!wasPrompted(FIRST_KEY)) {
      if (mintCount < 1) return; // wait for their first daily/pack mint
      shownThisVisit = true;
      markPrompted(FIRST_KEY);
      open.current({ kind: "addapp" });
      return;
    }
    if (!lookedAfter || wasPrompted(CARE_KEY)) return;
    const id = window.setTimeout(() => {
      shownThisVisit = true;
      markPrompted(CARE_KEY);
      open.current({ kind: "addapp" });
    }, CARE_SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [ready, inFarcaster, added, mintCount, sheet, lookedAfter]);

  return null;
}
