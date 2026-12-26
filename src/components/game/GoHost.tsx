"use client";
import { useEffect, useState } from "react";
import { goTarget, wordTarget } from "@/lib/gameLinks";
import { useSets } from "./useSets";
import { useGame } from "./state";

/**
 * `?go=<key>` and `?word=<WORD>`: links into one part of the game (lib/gameLinks.ts). Read once,
 * then removed from the address so a reload or a share of it doesn't repeat the jump. A `?word=`
 * link waits until the offered words are known so a bogus or held-back word is dropped silently
 * rather than leaking or opening an invalid view.
 */
export function GoHost() {
  const { nav, openSheet, state } = useGame();
  const { offered, sets } = useSets();
  const [pendingWord, setPendingWord] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const go = url.searchParams.get("go");
    const word = url.searchParams.get("word");
    if (go === null && word === null) return;
    if (go !== null) url.searchParams.delete("go");
    if (word !== null) url.searchParams.delete("word");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    const to = goTarget(go);
    if (to) {
      nav(to.view, to.section);
      return;
    }
    const targetWord = wordTarget(word);
    if (targetWord) setPendingWord(targetWord);
  }, [nav]);

  useEffect(() => {
    if (!pendingWord || !offered) return;
    const isOwned = state.words.some((w) => w.word === pendingWord);
    const isRevealedSet = sets.some((s) => s.kind === "revealed" && s.words.some((x) => x.word === pendingWord));
    if (offered.has(pendingWord) || isOwned || isRevealedSet) {
      nav("dictionary");
      openSheet(isOwned ? { kind: "word", word: pendingWord } : { kind: "lookup", word: pendingWord });
    }
    setPendingWord(null);
  }, [pendingWord, offered, sets, state.words, nav, openSheet]);

  return null;
}
