"use client";
/**
 * Reserved word sets, as any visitor may see them (GET /api/dictionary/sets; decisions.md,
 * "Reserved word sets", and #97): locked slots, revealed sets, released sets, and the held words
 * this browser knows (never a list from the server).
 * Asked again every minute, and every few seconds around a set's unlock.
 *
 * **Unknown is not "none".** While the read is loading or has failed, `known` is false and nothing
 * here says there are no sets: a screen shows no Sets section then, and a card's back simply has
 * no set line.
 */
import { useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientContext, useQuery } from "@tanstack/react-query";
import type { SetsPayload } from "@/app/api/dictionary/sets/route";
import { releasedSetNames, setsPollMs } from "./sets";
import { collabLooksOf } from "@/lib/collabLook";
import { knownHeld, useLearnedHeld } from "./heldWords";

/**
 * A client that never fetches, for a render with no query client at all. This hook is read by the
 * hooks half the game shares (useDictionary, useTakenWords), and many component tests render one
 * sheet with no providers: there the sets are simply unknown, as they are while loading. The game
 * itself always has a client (Providers.tsx).
 */
const IDLE = new QueryClient();

export function useSets() {
  const client = useContext(QueryClientContext);
  const q = useQuery(
    {
      enabled: client !== undefined,
      queryKey: ["sets"],
      queryFn: async (): Promise<SetsPayload> => {
        const res = await fetch("/api/dictionary/sets");
        if (!res.ok) throw new Error(`sets ${res.status}`);
        return res.json();
      },
      staleTime: 5_000,
      // Faster while a revealed set is about to unlock (sets.ts setsPollMs says why).
      refetchInterval: (query) => setsPollMs(query.state.data?.sets ?? [], Date.now()),
    },
    client ?? IDLE,
  );
  const sets = q.data?.sets;
  const names = useMemo(() => releasedSetNames(sets ?? []), [sets]);
  const learned = useLearnedHeld();
  /**
   * The held words this browser knows (decisions.md #97): a revealed set's public words, and the
   * words a claim learned one at a time (heldWords.ts). The server sends no list, so any other held
   * word reads as unclaimed until a claim asks for it.
   */
  const held = useMemo(() => {
    const revealed: string[] = [];
    const released = new Set<string>();
    for (const s of sets ?? []) {
      if (s.kind === "revealed") for (const w of s.words) revealed.push(w.word);
      if (s.kind === "released") for (const w of s.words) released.add(w.word);
    }
    return knownHeld(learned, revealed, released);
  }, [sets, learned]);
  /**
   * Every word of a revealed or released collab set, with its card look (lib/collabLook.ts): what
   * raises a word to Legendary (lib/rarity.ts) and what its card is drawn in. One object for both.
   */
  const collab = useMemo(() => collabLooksOf(sets ?? []), [sets]);
  return {
    held,
    collab,
    known: q.data?.ok === true,
    sets: sets ?? [],
    /** The name of the released set a word belongs to, if any. */
    setNameOf: (word: string) => names.get(word.toUpperCase()),
    /** How many words the game offers now, once known. */
    released: q.data?.released ?? undefined,
    gate: q.data?.gate === true,
  };
}

/** The time, kept to the minute: what a countdown line needs, and no more. */
export function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
