"use client";
import { useEffect, useRef, useState } from "react";
import { goTarget, wordTarget } from "@/lib/gameLinks";
import { parseRefSlug, REF_STORAGE_KEY } from "@/lib/referrals";
import { useSets } from "./useSets";
import { useGame } from "./state";

/**
 * `?go=<key>` and `?word=<WORD>`: links into one part of the game (lib/gameLinks.ts). Read once,
 * then removed from the address so a reload or a share of it doesn't repeat the jump. A `?word=`
 * link waits until the offered words (and sets for revealed words) are known so a bogus or
 * held-back word is dropped silently. If the player opens a deep-linked word in `LookupSheet`
 * before wagmi reconnects or Farcaster/profile-linked wallets join `state.words`, we promote that
 * open sheet to `WordSheet` as soon as ownership lands, and stop watching once the player closes
 * or replaces the sheet.
 */
export function GoHost() {
  const { nav, openSheet, state } = useGame();
  const { offered, sets, known: setsKnown } = useSets();
  const [pendingWord, setPendingWord] = useState<string | null>(null);
  const [promotedWord, setPromotedWord] = useState<string | null>(null);
  const sawLookupRef = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const go = url.searchParams.get("go");
    const word = url.searchParams.get("word");
    const ref = url.searchParams.get("ref");
    if (go === null && word === null && ref === null) return;
    if (go !== null) url.searchParams.delete("go");
    if (word !== null) url.searchParams.delete("word");
    if (ref !== null) url.searchParams.delete("ref");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    const cleanRef = parseRefSlug(ref);
    if (cleanRef) {
      try {
        if (!sessionStorage.getItem(REF_STORAGE_KEY)) {
          sessionStorage.setItem(REF_STORAGE_KEY, cleanRef);
          window.dispatchEvent(new Event(REF_STORAGE_KEY));
        }
      } catch {
        /* storage blocked */
      }
    }
    const to = goTarget(go);
    if (to) {
      nav(to.view, to.section);
      return;
    }
    const targetWord = wordTarget(word);
    if (targetWord) setPendingWord(targetWord);
  }, [nav]);

  // Wait for the connected wallet's bag when it is actively loading so an owned word opens its
  // card directly without flashing LookupSheet first.
  const wordsPending =
    state.chainBacked && (state.status === "loading" || state.wordsLoading === true);

  useEffect(() => {
    if (!pendingWord || !offered || wordsPending) return;
    const isOwned = state.words.some((w) => w.word === pendingWord);
    if (isOwned) {
      nav("dictionary");
      openSheet({ kind: "word", word: pendingWord });
      setPendingWord(null);
      return;
    }
    if (offered.has(pendingWord)) {
      nav("dictionary");
      openSheet({ kind: "lookup", word: pendingWord });
      sawLookupRef.current = false;
      setPromotedWord(pendingWord);
      setPendingWord(null);
      return;
    }
    // Revealed set words are not in `offered`: wait until `sets` has loaded before dropping.
    if (!setsKnown) return;
    const isRevealedSet = sets.some((s) => s.kind === "revealed" && s.words.some((x) => x.word === pendingWord));
    if (isRevealedSet) {
      nav("dictionary");
      openSheet({ kind: "lookup", word: pendingWord });
      sawLookupRef.current = false;
      setPromotedWord(pendingWord);
    }
    setPendingWord(null);
  }, [pendingWord, offered, sets, setsKnown, state.words, wordsPending, nav, openSheet]);

  // Promote a deep-linked LookupSheet to WordSheet if wallet reconnect or linked-wallet discovery
  // later reveals the player owns that word while they are still viewing the lookup sheet.
  useEffect(() => {
    if (!promotedWord) return;
    const sheet = state.sheet;
    const onOurLookup = sheet?.kind === "lookup" && sheet.word === promotedWord;
    if (onOurLookup) {
      sawLookupRef.current = true;
      if (state.words.some((w) => w.word === promotedWord)) {
        openSheet({ kind: "word", word: promotedWord });
        sawLookupRef.current = false;
        setPromotedWord(null);
      }
      return;
    }
    if (sawLookupRef.current || (sheet !== null && sheet !== undefined)) {
      sawLookupRef.current = false;
      setPromotedWord(null);
    }
  }, [promotedWord, state.sheet, state.words, openSheet]);

  return null;
}
