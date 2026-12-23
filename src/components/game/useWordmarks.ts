"use client";
/**
 * Client hooks for Lexigotchi Wordmarks & Collector Card data:
 * - `usePlayerCollector(address)`: fetches `/api/player/[address]` onchain (or derives a live
 *   preview from the local Practice store when not chain-backed).
 * - `useWordmarkPrefs()`: reads/updates the player's pinned Wordmark and opt-in public social
 *   visibility (`showX`, `showFarcaster`, `showTelegram`) via `/api/profile/wordmarks`.
 */
import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useGame } from "./state";
import { useProfile } from "./useProfile";
import { useWordSceneLookup } from "../scenes/useWordScene";
import {
  evaluateWordmarks,
  GRAIL_LETTER_INDICES,
  selectTopWords,
  WORDMARK_DICTIONARY_SIZE,
  type PinnedWordmarkSummary,
  type PlayerCardPrefsView,
  type PlayerCollectorResponse,
  type TopWordCard,
  type WordmarkId,
} from "@/lib/wordmarks";

const HEADER = "x-lexigotchi-session";
const PRACTICE_PIN_KEY = "lexigotchi:practice:pinnedWordmark";

/**
 * `/api/player/[address]` is edge-cached for public peeks; bumping this appends `?t=<ts>` so
 * post-pin, post-social-toggle, and post-wake reads always bypass the edge cache cleanly.
 */
let collectorBust = 0;
let collectorWakeBust = 0;
export function bustPlayerCollector(opts?: { wake?: boolean }): void {
  const now = Date.now();
  collectorBust = now;
  if (opts?.wake) collectorWakeBust = now;
}
const collectorUrl = (addr: string) => {
  const qs = new URLSearchParams();
  if (collectorBust) qs.set("t", String(collectorBust));
  if (collectorWakeBust && collectorWakeBust === collectorBust) qs.set("wake", "1");
  const s = qs.toString();
  return `/api/player/${encodeURIComponent(addr)}${s ? `?${s}` : ""}`;
};

function readPracticePin(): WordmarkId | null {
  try {
    return (localStorage.getItem(PRACTICE_PIN_KEY) as WordmarkId | null) || null;
  } catch {
    return null;
  }
}

function writePracticePin(id: WordmarkId | null): void {
  try {
    if (id) localStorage.setItem(PRACTICE_PIN_KEY, id);
    else localStorage.removeItem(PRACTICE_PIN_KEY);
  } catch {
    /* ignore */
  }
}

export function usePlayerCollector(address: string | null | undefined): {
  data: PlayerCollectorResponse | null;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const { state } = useGame();
  const sceneOf = useWordSceneLookup();
  const addr = address?.toLowerCase() ?? null;
  const [practicePinTick, setPracticePinTick] = useState(0);

  const q = useQuery({
    queryKey: ["player-collector", addr],
    enabled: state.chainBacked && Boolean(addr),
    staleTime: 30_000,
    queryFn: async (): Promise<PlayerCollectorResponse> => {
      const res = await fetch(collectorUrl(addr!));
      if (!res.ok) throw new Error(`player ${res.status}`);
      return (await res.json()) as PlayerCollectorResponse;
    },
  });

  // In Practice mode, derive an honest live Collector snapshot from the practice store so
  // players can still inspect their top words, Wordmarks, and pinning flow without a wallet.
  const practiceData = useMemo((): PlayerCollectorResponse | null => {
    if (state.chainBacked) return null;
    void practicePinTick;
    const distinctLetters = new Set<number>();
    let hasUpper = false;
    for (let i = 0; i < 26; i++) {
      if ((state.lower[i] ?? 0) > 0) distinctLetters.add(i);
      if ((state.upper[i] ?? 0) > 0) {
        distinctLetters.add(i);
        hasUpper = true;
      }
    }
    const rarities = new Set<string>();
    let maxPrestige = 0;
    let hasMythic = false;
    let staked = 0;
    let awake = 0;
    const cards: TopWordCard[] = state.words.map((w, idx) => {
      rarities.add(w.tier);
      if (w.tier === "Mythic") hasMythic = true;
      if (w.prestigeLevel > maxPrestige) maxPrestige = w.prestigeLevel;
      if (w.upper.some(Boolean)) hasUpper = true;
      if (w.staked) {
        staked += 1;
        if (w.daysUnfed < 3) awake += 1;
      }
      for (const ch of w.word) {
        const ci = ch.charCodeAt(0) - 65;
        if (ci >= 0 && ci < 26) distinctLetters.add(ci);
      }
      return {
        word: w.word,
        tier: w.tier,
        upper: w.upper,
        staked: w.staked,
        daysUnfed: w.daysUnfed,
        prestigeLevel: w.prestigeLevel,
        scene: sceneOf(w.word),
        cased: false,
        number: idx + 1,
      };
    });

    let hasGrail = false;
    for (const idx of distinctLetters) {
      if (GRAIL_LETTER_INDICES.has(idx)) {
        hasGrail = true;
        break;
      }
    }

    const wordmarks = evaluateWordmarks({
      openingNight: false,
      proofreader: false,
      lexiOg: false,
      wordsOwned: state.words.length,
      hasClaimedWord: state.words.length > 0,
      distinctLettersHeld: distinctLetters.size,
      hasGrailLetter: hasGrail,
      raritiesOwned: rarities.size,
      hasMythic,
      hasCollabWord: false,
      hasUppercaseLetter: hasUpper,
      maxPrestige,
      bestWakeStreak: state.streak,
      hasCasedWord: false,
      jackpotWins: state.jackpotRevealed ? 1 : 0,
      bountyWins: 0,
      marketTrades: 0,
      hasWordUniverseSibling: false,
    });

    const storedPin = readPracticePin();
    const matched = storedPin ? wordmarks.find((w) => w.id === storedPin && w.unlocked) : null;
    const pinnedWordmark: PinnedWordmarkSummary | null =
      matched && matched.tier > 0 ? { id: matched.id, tier: matched.tier as 1 | 2 | 3 } : null;

    return {
      ok: true,
      live: true,
      account: "practice",
      pinnedWordmark,
      socials: {},
      stats: {
        words: state.words.length,
        dictionaryPct: Number(((state.words.length / WORDMARK_DICTIONARY_SIZE) * 100).toFixed(2)),
        rank: null,
        awake,
        staked,
        wins: state.jackpotRevealed ? 1 : 0,
        streak: state.streak,
      },
      topWords: selectTopWords(cards, 2),
      wordmarks,
    };
  }, [state, sceneOf, practicePinTick]);

  const refetch = useCallback(() => {
    if (state.chainBacked) void q.refetch();
    else setPracticePinTick((n) => n + 1);
  }, [state.chainBacked, q]);

  if (!state.chainBacked) {
    return { data: practiceData, isLoading: false, isError: false, refetch };
  }

  return {
    data: q.data ?? null,
    isLoading: q.isLoading,
    isError: q.isError,
    refetch,
  };
}

export function useWordmarkPrefs(): {
  prefs: PlayerCardPrefsView | null;
  saving: boolean;
  error: string | null;
  pinWordmark: (id: WordmarkId | null) => Promise<boolean>;
  setSocialVisibility: (
    patch: Partial<Pick<PlayerCardPrefsView, "showX" | "showFarcaster" | "showTelegram">>,
  ) => Promise<boolean>;
} {
  const { state } = useGame();
  const p = useProfile();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addr = p.address;

  const q = useQuery({
    queryKey: ["wordmark-prefs", addr, p.sessionToken],
    enabled: state.chainBacked && p.enabled && Boolean(addr) && Boolean(p.sessionToken),
    staleTime: 60_000,
    queryFn: async (): Promise<PlayerCardPrefsView | null> => {
      const r = await fetch("/api/profile/wordmarks", {
        headers: { [HEADER]: p.sessionToken! },
      });
      if (r.status === 401) {
        p.signOut();
        return null;
      }
      if (!r.ok) return null;
      const d = (await r.json()) as { ok?: boolean; prefs?: PlayerCardPrefsView };
      return d.ok && d.prefs ? d.prefs : null;
    },
  });

  const patchPrefs = useCallback(
    async (body: Partial<PlayerCardPrefsView>): Promise<boolean> => {
      if (!state.chainBacked) {
        if ("pinnedWordmark" in body) {
          writePracticePin(body.pinnedWordmark ?? null);
          return true;
        }
        return true;
      }
      if (!p.enabled || !addr) return false;
      setSaving(true);
      setError(null);
      try {
        const token = await p.ensureToken();
        if (!token) return false;
        const r = await fetch("/api/profile/wordmarks", {
          method: "PATCH",
          headers: { "content-type": "application/json", [HEADER]: token },
          body: JSON.stringify(body),
        });
        if (r.status === 401) p.signOut();
        const d = (await r.json().catch(() => ({}))) as {
          ok?: boolean;
          prefs?: PlayerCardPrefsView;
          error?: string;
        };
        if (!r.ok || !d.ok || !d.prefs) {
          throw new Error(
            d.error === "wordmark_locked"
              ? "Unlock this Wordmark before pinning it."
              : d.error === "not_configured"
                ? "Wordmarks aren’t ready on this server yet."
                : "Couldn’t save that. Try again.",
          );
        }
        bustPlayerCollector();
        qc.setQueryData(["wordmark-prefs", addr, token], d.prefs);
        // Optimistically update this player's cached collector card immediately (never other players' cached peek cards).
        if ("pinnedWordmark" in body) {
          qc.setQueryData<PlayerCollectorResponse>(["player-collector", addr], (old) => {
            if (!old) return old;
            const targetId = d.prefs!.pinnedWordmark;
            const wm = targetId ? old.wordmarks.find((w) => w.id === targetId && w.unlocked && w.tier > 0) : null;
            return {
              ...old,
              pinnedWordmark: wm ? { id: wm.id, tier: wm.tier as 1 | 2 | 3 } : null,
            };
          });
        }
        void qc.invalidateQueries({ queryKey: ["player-collector"] });
        void qc.invalidateQueries({ queryKey: ["leaderboard"] });
        void qc.invalidateQueries({ queryKey: ["world"] });
        return true;
      } catch (err) {
        setError(String((err as Error)?.message ?? "Couldn’t save that."));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [state.chainBacked, p, addr, qc],
  );

  const pinWordmark = useCallback(
    (id: WordmarkId | null) => patchPrefs({ pinnedWordmark: id }),
    [patchPrefs],
  );

  const setSocialVisibility = useCallback(
    (patch: Partial<Pick<PlayerCardPrefsView, "showX" | "showFarcaster" | "showTelegram">>) =>
      patchPrefs(patch),
    [patchPrefs],
  );

  return {
    prefs: q.data ?? null,
    saving,
    error,
    pinWordmark,
    setSocialVisibility,
  };
}
