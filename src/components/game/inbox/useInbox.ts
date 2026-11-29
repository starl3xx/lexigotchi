"use client";
/**
 * The mailbox's list and count, from the game as it is now (./inbox, pure). One hook for the button,
 * the panel, and the sheet, so they always agree.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { NETWORK } from "@/lib/onchain/network";
import { useGame } from "../state";
import { useDailyEligibility } from "../DailyUnlock";
import { heldBy, newCount, parseSeen, pruneSeen, seenKey, seenNow, todosOf, utcDay, type Seen, type Todo, type TodoInput } from "./inbox";

/** Seen records changed in this tab: every hook reading that key takes the new record (the button and the sheet). */
const listeners = new Set<(key: string, seen: Seen) => void>();

const write = (key: string, seen: Seen) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(seen));
  } catch {
    /* kept for this page */
  }
};

export function useInbox(): { todos: Todo[] | null; count: number | null; markSeen: () => void } {
  const g = useGame();
  const { state } = g;
  const daily = useDailyEligibility();
  const { address } = useAccount();
  const key = seenKey(NETWORK.id, state.chainBacked ? address : null);

  // Today's free letter, as Today's letters card decides it (TodayLetters): unknown while eligibility is
  // checked, and in the chain game until the free-letter count is read (a player who has had all ten
  // would otherwise see "1 new" on every load until it arrived). The practice game has no count.
  const dailyReady =
    daily.checking || (state.chainBacked && !g.freeLetters) ? null : !state.dailyMinted && daily.eligible && !(g.freeLetters && (g.freeLetters.done || g.freeLetters.stop));
  // Each source as it is known: mail and shares are read on their own after the page loads. While
  // one is read again (the linked wallets arrive and its query starts over), the last count known
  // for this wallet stands, so the row doesn't vanish and come back as new (Bugbot on #371).
  const last = useRef<{ key: string; mail: number | null; shares: number | null }>({ key, mail: null, shares: null });
  if (last.current.key !== key) last.current = { key, mail: null, shares: null };
  if (g.mailKnown !== false) last.current.mail = g.pendingReveals;
  if (g.sharesKnown !== false) last.current.shares = g.claimables.length;
  const mail = last.current.mail;
  const shares = last.current.shares;
  const input: TodoInput = useMemo(
    () => ({
      known: state.status === "ready" && !state.wordsLoading,
      mail,
      daily: dailyReady,
      day: utcDay(Date.now()),
      words: state.words,
      unfinished: g.unfinishedAscents,
      shares,
    }),
    [state.status, state.wordsLoading, state.words, mail, dailyReady, g.unfinishedAscents, shares],
  );
  const todos = useMemo(() => todosOf(input), [input]);

  // What was seen, read from this browser after mount, and tied to the key it was read from: on a
  // wallet switch the old wallet's record is never read, pruned, or written as the new one's
  // (Bugbot on #371). Null until then: no count, never a guess.
  const [stored, setStored] = useState<{ key: string; seen: Seen } | null>(null);
  const seen = stored?.key === key ? stored.seen : null;
  useEffect(() => {
    let read: Seen;
    try {
      read = parseSeen(window.localStorage.getItem(key));
    } catch {
      read = {}; // a private window or blocked storage: everything is new, which is true enough
    }
    setStored({ key, seen: read });
    const take = (k: string, next: Seen) => k === key && setStored({ key, seen: next });
    listeners.add(take);
    return () => void listeners.delete(take);
  }, [key]);

  // Forget what left the list, whenever the list is known (pruneSeen): done elsewhere, then back, is
  // new. A source not known yet is left alone (heldBy).
  useEffect(() => {
    if (!todos || !seen) return;
    const next = pruneSeen(seen, todos, heldBy(input));
    if (next === seen) return;
    write(key, next);
    listeners.forEach((fn) => fn(key, next));
  }, [todos, seen, key, input]);

  const markSeen = useCallback(() => {
    if (!todos || !seen) return;
    // what can't be read yet stays as it was seen; everything in the list is seen now
    const next = { ...pruneSeen(seen, [], heldBy(input)), ...seenNow(todos) };
    write(key, next);
    listeners.forEach((fn) => fn(key, next));
  }, [todos, seen, key, input]);

  return { todos, count: newCount(todos, seen), markSeen };
}
