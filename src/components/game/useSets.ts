"use client";
/**
 * Reserved word sets, as any visitor may see them (GET /api/dictionary/sets; decisions.md,
 * "Reserved word sets", and #97): locked slots, revealed sets, released sets, and the words the game
 * offers now (GET /api/dictionary/words, #111), which every list draws from.
 * Asked again every minute, and every few seconds around a set's unlock.
 *
 * **Unknown is not "none".** While the read is loading or has failed, `known` is false and nothing
 * here says there are no sets: a screen shows no Sets section then, and a card's back simply has
 * no set line.
 */
import { useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientContext, keepPreviousData, useQuery } from "@tanstack/react-query";
import type { SetsPayload } from "@/app/api/dictionary/sets/route";
import type { OfferedPayload } from "@/app/api/dictionary/words/route";
import { offeredPath, offeredPollMs, releasedSetNames, setsPollMs } from "./sets";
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
  /**
   * The words the game offers now (GET /api/dictionary/words; decisions.md #111): the ONLY list of
   * dictionary words the game draws from. A held word is in no list, search, or word view, and
   * while this isn't known nothing is offered (unknown is not "every word"). Asked for by the count
   * of offered words (`offeredPath`), so a release asks again at a new address, sooner while the
   * list disagrees with the count, and every five minutes; the last good list is kept while a new
   * one loads or a read fails.
   */
  const releasedCount = q.data?.released ?? null;
  const w = useQuery(
    {
      enabled: client !== undefined,
      queryKey: ["offered", releasedCount],
      queryFn: async (): Promise<OfferedPayload> => {
        const res = await fetch(offeredPath(releasedCount));
        if (!res.ok) throw new Error(`offered ${res.status}`);
        return res.json();
      },
      staleTime: 60_000,
      // Sooner while the list disagrees with the count (a copy from before a release).
      refetchInterval: (query) => offeredPollMs(query.state.data?.ok ? query.state.data.words : null, releasedCount),
      placeholderData: keepPreviousData,
    },
    client ?? IDLE,
  );
  const offeredWords = w.data?.ok === true ? w.data.words : null;
  const offered = useMemo(() => (offeredWords ? new Set(offeredWords) : null), [offeredWords]);
  const names = useMemo(() => releasedSetNames(sets ?? []), [sets]);
  const learned = useLearnedHeld();
  /**
   * Held words this browser has been TOLD about (decisions.md #97): a revealed set's public words,
   * and any word a claim's proof answered `not_released` for (heldWords.ts). Every other held word
   * is simply not among the words on offer (`offered`, #111), which is what hides it.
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
    /** The whole dictionary's size, once known (used with `released` for held-back word counts). */
    total: q.data?.total ?? undefined,
    /** The words the game offers now, A to Z (decisions.md #111). Null while not known: nothing is offered then. */
    offeredWords,
    /** The same, to ask about one word. Null while not known. */
    offered,
    /** The last read of the offered words failed and none is kept: say so (the read tries again). */
    offeredFailed: w.isError && offeredWords === null,
    gate: q.data?.gate === true,
  };
}

/** The time, kept to the minute: what a countdown line needs, and no more. */
export function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setNow(Date.now());
    }, 30_000);
    const onShow = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(t);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
  return now;
}
