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
import { heldBy, milestoneKey, milestoneTriedKey, newCount, noteKey, openedKey, parseSeen, pruneSeen, sameSeen, seenKey, seenNow, todosOf, utcDay, type Seen, type Todo, type TodoInput } from "./inbox";
import { parseNotes, type NoteView } from "@/lib/inbox/notes";
import { reachedMilestones, type FaceMilestone } from "@/lib/scenes";

/** How often the notes are asked for again while the game is open (and whenever the tab comes back). */
const NOTES_EVERY_MS = 5 * 60_000;

/**
 * One store for the tab: the seen records and the notes, by key, shared by every hook (the bar's
 * button, and the sheet a phone opens). A sheet that opens starts from what the bar already has,
 * so the notes that were new are marked from its first frame.
 */
const seenCache = new Map<string, Seen>();
const notesCache = new Map<string, NoteView[] | "failed">();
const listeners = new Set<(key: string, seen: Seen) => void>();
const noteListeners = new Set<(key: string, notes: NoteView[] | "failed") => void>();

const write = (key: string, seen: Seen) => {
  seenCache.set(key, seen);
  try {
    window.localStorage.setItem(key, JSON.stringify(seen));
  } catch {
    /* kept for this page */
  }
};

export interface Inbox {
  todos: Todo[] | null;
  /** The notes (lib/inbox/notes), "failed" when they couldn't be read (the last good list stays when it can), null while the first read is on its way. */
  notes: NoteView[] | "failed" | null;
  /** Reached card-face unlock milestones (3, 5, 10 words spelled), highest first. */
  milestones: FaceMilestone[];
  /** The notes not seen yet, by id: the mailbox marks them new for as long as it is open. */
  unread: ReadonlySet<number>;
  /** The milestones not seen yet, by word count: stay marked while the mailbox is open, clear badge on open. */
  unreadMilestones: ReadonlySet<number>;
  /** The gifts the player has opened, by note id (the ceremony, in this browser: the face was theirs already). */
  opened: ReadonlySet<number>;
  /** The milestones the player has opened the 3-face Try-On sheet for, by word count ("Try them" -> "See them"). */
  triedMilestones: ReadonlySet<number>;
  /** Mark a gift opened. */
  markOpened: (id: number) => void;
  /** Mark a card-face milestone seen and tried. */
  markMilestoneTried: (words: number) => void;
  count: number | null;
  markSeen: () => void;
  reloadNotes: () => void;
}

/** Whether a card-face milestone has already been seen in this browser's mailbox record. */
export function useIsMilestoneSeen(words: number | null): boolean {
  const { state } = useGame();
  const { address } = useAccount();
  const key = seenKey(NETWORK.id, state.chainBacked ? address : null);
  return useMemo(() => {
    if (words === null) return false;
    const cached = seenCache.get(key);
    if (cached && cached[milestoneKey(words)]) return true;
    try {
      return Boolean(parseSeen(window.localStorage.getItem(key))[milestoneKey(words)]);
    } catch {
      return false;
    }
  }, [key, words]);
}

/** Mark a card-face milestone as seen & tried in the shared inbox seen store without mounting a full inbox observer. */
export function useMarkMilestoneTried() {
  const { state } = useGame();
  const { address } = useAccount();
  const key = seenKey(NETWORK.id, state.chainBacked ? address : null);
  return useCallback(
    (words: number) => {
      let cur = seenCache.get(key);
      if (!cur) {
        try {
          cur = parseSeen(window.localStorage.getItem(key));
        } catch {
          cur = {};
        }
        seenCache.set(key, cur);
      }
      const next = { ...cur, [milestoneKey(words)]: 1, [milestoneTriedKey(words)]: 1 };
      if (sameSeen(next, cur)) return;
      write(key, next);
      listeners.forEach((fn) => fn(key, next));
    },
    [key],
  );
}

export function useInbox(): Inbox {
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
  // Reached card-face unlock milestones (3, 5, 10 words spelled). Null while words are loading so
  // pruneSeen never drops previously seen milestones on page load before wordsQ lands.
  const milestonesReady = state.status === "ready" && !state.wordsLoading;
  const reached = useMemo(() => (milestonesReady ? reachedMilestones(state.wordsSpelled) : null), [milestonesReady, state.wordsSpelled]);
  const milestoneCounts = useMemo(() => (reached ? reached.map((m) => m.words) : null), [reached]);

  // The notes: this wallet's account's, from the server (/api/inbox/notes). The practice game has
  // none, and nor does a game with no wallet. Tied to the wallet they were read for, like the record.
  const wallet = state.chainBacked ? (address?.toLowerCase() ?? null) : null;
  const notesFor = `${NETWORK.id}:${wallet ?? "none"}`;
  const [noteState, setNoteState] = useState<{ key: string; notes: NoteView[] | "failed" } | null>(() => {
    const kept = notesCache.get(notesFor);
    return kept ? { key: notesFor, notes: kept } : null;
  });
  useEffect(() => {
    const take = (k: string, notes: NoteView[] | "failed") => k === notesFor && setNoteState({ key: notesFor, notes });
    noteListeners.add(take);
    return () => void noteListeners.delete(take);
  }, [notesFor]);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!wallet) return;
    let alive = true;
    const load = async () => {
      let read: NoteView[] | null = null;
      try {
        const res = await fetch(`/api/inbox/notes?wallet=${wallet}`, { cache: "no-store" });
        read = parseNotes(await res.json().catch(() => null));
      } catch {
        read = null;
      }
      if (!alive) return;
      // a failed read keeps the last good list; with none, it says so (never "no notes")
      const kept = notesCache.get(notesFor);
      const next = read ?? (kept && kept !== "failed" ? kept : "failed");
      notesCache.set(notesFor, next);
      noteListeners.forEach((fn) => fn(notesFor, next));
    };
    void load();
    const every = window.setInterval(load, NOTES_EVERY_MS);
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive = false;
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [wallet, notesFor, reload]);
  const notes: NoteView[] | "failed" | null = !wallet ? [] : noteState?.key === notesFor ? noteState.notes : null;

  // What was seen, read from this browser after mount, and tied to the key it was read from: on a
  // wallet switch the old wallet's record is never read, pruned, or written as the new one's
  // (Bugbot on #371). Null until then: no count, never a guess.
  const [stored, setStored] = useState<{ key: string; seen: Seen } | null>(() => {
    const kept = seenCache.get(key);
    return kept ? { key, seen: kept } : null;
  });
  const seen = stored?.key === key ? stored.seen : null;
  useEffect(() => {
    let read = seenCache.get(key);
    if (!read) {
      try {
        read = parseSeen(window.localStorage.getItem(key));
      } catch {
        read = {}; // a private window or blocked storage: everything is new, which is true enough
      }
      seenCache.set(key, read);
    }
    setStored({ key, seen: read });
    const take = (k: string, next: Seen) => k === key && setStored({ key, seen: next });
    listeners.add(take);
    return () => void listeners.delete(take);
  }, [key]);

  // Forget what left the list, whenever the list is known (pruneSeen): done elsewhere, then back, is
  // new. A source not known yet is left alone (heldBy).
  // Both read the newest record (the tab's store), never a copy one render old, and write only a
  // record that changes something: an open mailbox marks what it shows as seen, and an unchanged
  // write would wake every reader and mark it again, for ever.
  useEffect(() => {
    const cur = seenCache.get(key) ?? seen;
    if (!todos || !cur) return;
    const next = pruneSeen(cur, todos, heldBy(input), notes, milestoneCounts);
    if (next === cur || sameSeen(next, cur)) return;
    write(key, next);
    listeners.forEach((fn) => fn(key, next));
  }, [todos, seen, key, input, notes, milestoneCounts]);

  const markSeen = useCallback(() => {
    const cur = seenCache.get(key) ?? seen;
    if (!todos || !cur) return;
    // what can't be read yet stays as it was seen; everything in the list is seen now
    // an opened gift's mark and tried milestones stay while in the list (pruneSeen keeps them)
    const next = {
      ...pruneSeen(cur, [], heldBy(input), notes, milestoneCounts),
      ...seenNow(todos, Array.isArray(notes) ? notes : [], milestoneCounts ?? []),
    };
    if (sameSeen(next, cur)) return;
    write(key, next);
    listeners.forEach((fn) => fn(key, next));
  }, [todos, seen, key, input, notes, milestoneCounts]);

  const unread = useMemo(() => new Set(Array.isArray(notes) && seen ? notes.filter((n) => !seen[noteKey(n.id)]).map((n) => n.id) : []), [notes, seen]);
  const unreadMilestones = useMemo(
    () => new Set(reached && seen ? reached.filter((m) => !seen[milestoneKey(m.words)]).map((m) => m.words) : []),
    [reached, seen],
  );
  const opened = useMemo(() => new Set(Array.isArray(notes) && seen ? notes.filter((n) => seen[openedKey(n.id)]).map((n) => n.id) : []), [notes, seen]);
  const triedMilestones = useMemo(
    () => new Set(reached && seen ? reached.filter((m) => seen[milestoneTriedKey(m.words)]).map((m) => m.words) : []),
    [reached, seen],
  );
  const markOpened = useCallback(
    (id: number) => {
      const cur = seenCache.get(key) ?? seen;
      if (!cur) return;
      const next = { ...cur, [noteKey(id)]: 1, [openedKey(id)]: 1 };
      if (sameSeen(next, cur)) return;
      write(key, next);
      listeners.forEach((fn) => fn(key, next));
    },
    [seen, key],
  );
  const markMilestoneTried = useCallback(
    (words: number) => {
      const cur = seenCache.get(key) ?? seen;
      if (!cur) return;
      const next = { ...cur, [milestoneKey(words)]: 1, [milestoneTriedKey(words)]: 1 };
      if (sameSeen(next, cur)) return;
      write(key, next);
      listeners.forEach((fn) => fn(key, next));
    },
    [seen, key],
  );
  const reloadNotes = useCallback(() => setReload((n) => n + 1), []);

  return {
    todos,
    notes,
    milestones: reached ?? [],
    unread,
    unreadMilestones,
    opened,
    triedMilestones,
    markOpened,
    markMilestoneTried,
    count: newCount(todos, seen, notes, milestoneCounts ?? []),
    markSeen,
    reloadNotes,
  };
}
