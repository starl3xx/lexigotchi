"use client";
/**
 * The mailbox's list and count, from the game as it is now (./inbox, pure). One hook for the button,
 * the panel, and the sheet, so they always agree.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { NETWORK } from "@/lib/onchain/network";
import { useGame } from "../state";
import { useDailyEligibility } from "../DailyUnlock";
import { newCount, parseSeen, seenKey, seenNow, todosOf, utcDay, type Seen, type Todo } from "./inbox";

/** Seen records changed in this tab: every hook reading one reads it again (the button and the sheet). */
const listeners = new Set<(seen?: Seen) => void>();

export function useInbox(): { todos: Todo[] | null; count: number | null; markSeen: () => void } {
  const g = useGame();
  const { state } = g;
  const daily = useDailyEligibility();
  const { address } = useAccount();
  const key = seenKey(NETWORK.id, state.chainBacked ? address : null);

  // Today's free letter, as Today's letters card decides it (TodayLetters): unknown while eligibility is checked.
  const dailyReady = daily.checking ? null : !state.dailyMinted && daily.eligible && !(g.freeLetters && (g.freeLetters.done || g.freeLetters.stop));
  const todos = useMemo(
    () =>
      todosOf({
        known: state.status === "ready" && !state.wordsLoading,
        mail: g.pendingReveals,
        daily: dailyReady,
        day: utcDay(Date.now()),
        words: state.words,
        unfinished: g.unfinishedAscents,
        shares: g.claimables.length,
      }),
    [state.status, state.wordsLoading, state.words, g.pendingReveals, dailyReady, g.unfinishedAscents, g.claimables.length],
  );

  // What was seen: read from this browser after mount (null until then: no count, never a guess).
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => {
    const read = (given?: Seen) => {
      if (given) return setSeen(given);
      try {
        setSeen(parseSeen(window.localStorage.getItem(key)));
      } catch {
        setSeen({}); // a private window or blocked storage: everything is new, which is true enough
      }
    };
    read();
    listeners.add(read);
    return () => void listeners.delete(read);
  }, [key]);

  const markSeen = useCallback(() => {
    if (!todos) return;
    const next = seenNow(todos);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* the count still clears for this page */
    }
    // every reader in this tab takes the new record as it is (storage may refuse it)
    listeners.forEach((fn) => fn(next));
  }, [todos, key]);

  return { todos, count: newCount(todos, seen), markSeen };
}
