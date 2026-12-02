"use client";
/**
 * The player's wishlist in the game (decisions.md #92; lib/wishlist is the rule, lib/db/wordWishes
 * the store, `/api/wishes` the private route).
 *
 * - **Kept in this browser first, per wallet** (the practice game under "practice"), so a heart
 *   answers at once and never asks for a signature. A change waits in a queue here until the
 *   profile has it.
 * - **The profile's list is the truth once there is a session** (`useWishlistSync`, mounted once
 *   in GameApp, as the scenes sync is): it reads the profile's list, lays this browser's waiting
 *   changes over it, and sends them one word at a time, oldest first. One wallet's list is never
 *   sent under another wallet's session: each wallet has its own key here, and the sync only sends
 *   the connected wallet's, with that wallet's token.
 * - **Unknown is not "none":** a read that fails, a refused session, or a table that isn't there
 *   yet keeps the browser's list and its queue as they are. Only the profile's own answer replaces
 *   them; a change the profile refuses for good (the list is full, or not a word) leaves the queue.
 * - **A wish ends when the player holds the word** (the sync takes it off), or it keeps a place.
 * - `useWordOrder` is the ONE order every list that names "the word" for the player sorts by:
 *   wished first, then rarest (lib/market/deals `rarestFirstBy`). A list that sorted without it
 *   would name another word for the same letter.
 *
 * `useWishlist` needs no wallet library and no network, so any screen (and its tests) can read it;
 * in the chain game it shows a list only once the sync has named the connected wallet.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { applyWishOps, wishToggle, type WishOp } from "@/lib/wishlist";
import { rarestFirstBy } from "@/lib/market/deals";
import { useGame } from "./state";
import { useTierOf } from "./useRarity";
import { useProfileSession } from "./useProfile";

const HEADER = "x-lexigotchi-session";
const EVENT = "lexigotchi:wishes";
const storeKey = (who: string) => `lexigotchi:wishes:v1:${who}`;
const PRACTICE = "practice";

interface Kept {
  words: string[];
  queue: WishOp[];
}
const EMPTY: Kept = { words: [], queue: [] };

/** The connected wallet in the chain game, named by the sync (null: none, or not known yet). */
let chainOwner: string | null = null;
/** Where the browser keeps nothing (private mode): this page only. */
const memory = new Map<string, string>();

function raw(who: string): string {
  try {
    return localStorage.getItem(storeKey(who)) ?? memory.get(who) ?? "";
  } catch {
    return memory.get(who) ?? "";
  }
}

const isOp = (x: unknown): x is WishOp => !!x && typeof (x as WishOp).word === "string" && typeof (x as WishOp).on === "boolean";

function parse(s: string): Kept {
  if (!s) return EMPTY;
  try {
    const v = JSON.parse(s) as Partial<Kept>;
    return {
      words: Array.isArray(v.words) ? v.words.filter((w): w is string => typeof w === "string") : [],
      queue: Array.isArray(v.queue) ? v.queue.filter(isOp) : [],
    };
  } catch {
    return EMPTY;
  }
}

function save(who: string, k: Kept) {
  const s = JSON.stringify(k);
  try {
    localStorage.setItem(storeKey(who), s);
  } catch {
    memory.set(who, s);
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function setChainOwner(who: string | null) {
  if (chainOwner === who) return;
  chainOwner = who;
  window.dispatchEvent(new Event(EVENT));
}

export interface Wishlist {
  /** A list can be kept here: the practice game, or a connected wallet in the chain game. */
  on: boolean;
  /** Newest wish first. */
  words: readonly string[];
  set: ReadonlySet<string>;
  /** Changes waiting for the profile. */
  waiting: number;
  has: (word: string) => boolean;
  /** Tap the heart: "added", "removed", "full" (nothing changed), or "off" (no list here). */
  toggle: (word: string) => "added" | "removed" | "full" | "off";
}

export function useWishlist(): Wishlist {
  const { state } = useGame();
  const chain = state.chainBacked;
  const snap = useSyncExternalStore(
    subscribe,
    () => {
      const who = chain ? chainOwner : PRACTICE;
      return who ? `${who}|${raw(who)}` : "";
    },
    () => "",
  );
  return useMemo(() => {
    const cut = snap.indexOf("|");
    const who = cut < 0 ? null : snap.slice(0, cut);
    const kept = cut < 0 ? EMPTY : parse(snap.slice(cut + 1));
    const set = new Set(kept.words);
    return {
      on: who !== null,
      words: kept.words,
      set,
      waiting: kept.queue.length,
      has: (word: string) => set.has(word.toUpperCase()),
      toggle: (word: string) => {
        if (!who) return "off";
        const W = word.toUpperCase();
        const cur = parse(raw(who));
        const t = wishToggle(cur.words, W);
        if (t === "full") return "full";
        const op: WishOp = { word: W, on: t === "add" };
        // only the latest change to a word waits: each one sets the wish on or off outright
        save(who, { words: applyWishOps(cur.words, [op]), queue: [...cur.queue.filter((o) => o.word !== W), op] });
        return t === "add" ? "added" : "removed";
      },
    };
  }, [snap]);
}

/** The one order for "the word" the game names: wished first, then rarest (see the top). */
export function useWordOrder(): (a: string, b: string) => number {
  const tierOf = useTierOf();
  const { set } = useWishlist();
  return useMemo(() => rarestFirstBy(tierOf, set), [tierOf, set]);
}

/**
 * Keeps the browser's list and the profile's in step (see the top). Mount ONCE (GameApp): every
 * screen reads the list through `useWishlist`, and only this sends.
 */
export function useWishlistSync() {
  const { state } = useGame();
  const session = useProfileSession();
  const qc = useQueryClient();
  const wallet = state.chainBacked ? session.address : null;
  useEffect(() => setChainOwner(wallet), [wallet]);
  const token = session.token;
  const live = !!wallet && session.enabled && !!token;
  const forget = session.forget;

  const server = useQuery({
    queryKey: ["wishes", wallet, token],
    enabled: live,
    staleTime: 60_000,
    retry: 1,
    // read only on arrival and after a send: a read that started before a send could land after
    // it and take the sent wish off this browser's list
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async (): Promise<string[] | null> => {
      const r = await fetch("/api/wishes", { headers: { [HEADER]: token! } });
      if (r.status === 401) {
        forget();
        return null;
      }
      if (!r.ok) return null; // unknown: the browser's list stays
      const j = (await r.json()) as { ok?: boolean; words?: unknown };
      return j.ok && Array.isArray(j.words) ? j.words.filter((w): w is string => typeof w === "string") : null;
    },
  });

  // the profile's list, with this browser's waiting changes laid over it
  useEffect(() => {
    if (!wallet || !server.data) return;
    const cur = parse(raw(wallet));
    const next = applyWishOps(server.data, cur.queue);
    if (JSON.stringify(next) !== JSON.stringify(cur.words)) save(wallet, { ...cur, words: next });
  }, [wallet, server.data]);

  // Send the waiting changes, one word at a time, oldest first: only once the profile's list has
  // been read (a change is laid over it first), never while a read is on its way (its answer
  // could predate the send), and read again after each round.
  const list = useWishlist();
  const readDone = Array.isArray(server.data) && !server.isFetching;
  const sending = useRef(false);
  // another round after one that made progress, for a heart tapped while it was sending
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!live || !wallet || !readDone || sending.current || list.waiting === 0) return;
    sending.current = true;
    const queue = parse(raw(wallet)).queue;
    void (async () => {
      let sent = false;
      try {
        for (const op of queue) {
          const r = await fetch("/api/wishes", {
            method: "PUT",
            headers: { [HEADER]: token!, "content-type": "application/json" },
            body: JSON.stringify(op),
          }).catch(() => null);
          if (!r) break;
          if (r.status === 401) {
            forget();
            break;
          }
          // anything but a firm answer (saved, full, not a word) waits for the next try
          if (!r.ok && r.status !== 409 && r.status !== 400) break;
          const now = parse(raw(wallet));
          save(wallet, { ...now, queue: now.queue.filter((o) => !(o.word === op.word && o.on === op.on)) });
          sent = true;
        }
      } finally {
        sending.current = false;
        if (sent) {
          void qc.invalidateQueries({ queryKey: ["wishes", wallet] });
          if (parse(raw(wallet)).queue.length > 0) setRound((n) => n + 1);
        }
      }
    })();
  }, [live, wallet, token, forget, readDone, list.waiting, qc, round]);

  // a word the player holds is no longer wished for
  useEffect(() => {
    if (!list.on || state.wordsLoading) return;
    for (const w of state.words) if (list.set.has(w.word)) list.toggle(w.word);
  }, [list, state.words, state.wordsLoading]);
}
