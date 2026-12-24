"use client";
/**
 * Client hooks for Lexigotchi Wordmarks & Collector Card data:
 * - `usePlayerCollector(address)`: fetches `/api/player/[address]` onchain (or derives a live
 *   preview from the local Practice store when not chain-backed).
 * - `useWordmarkPrefs()`: reads/updates the player's pinned Wordmark and opt-in public social
 *   visibility (`showX`, `showFarcaster`, `showTelegram`) via `/api/profile/wordmarks`.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useGame } from "./state";
import { useProfile } from "./useProfile";
import { useViewer } from "./useViewer";
import { maybeAuthedFetch } from "./campaignClient";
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
export function bustPlayerCollector(): void {
  collectorBust = Date.now();
}
const collectorUrl = (addr: string) =>
  `/api/player/${encodeURIComponent(addr)}${collectorBust ? `?t=${collectorBust}` : ""}`;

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
        jackpotWins: state.jackpotRevealed ? 1 : 0,
        bountyWins: 0,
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

export interface PrefsSaveOptions {
  /**
   * Allow triggering the one-time gasless wallet signature prompt if neither a stored wallet
   * session nor Farcaster Quick Auth authorizes this wallet. Leave `false` on casual medallion
   * taps so players are never ambushed with an unexplained wallet/transaction sheet.
   */
  allowWalletPrompt?: boolean;
}

export function useWordmarkPrefs(options: { loadPrefs?: boolean } = {}): {
  prefs: PlayerCardPrefsView | null;
  saving: boolean;
  error: string | null;
  /**
   * True when saving a pin or visibility switch will require a one-time free wallet signature
   * (no 30-day wallet session yet, and Farcaster Quick Auth is unavailable or unverified for this
   * wallet). UI uses this to explain the signature upfront instead of surprising the player.
   */
  needsWalletSignIn: boolean;
  pinWordmark: (id: WordmarkId | null, opts?: PrefsSaveOptions) => Promise<boolean>;
  setSocialVisibility: (
    patch: Partial<Pick<PlayerCardPrefsView, "showX" | "showFarcaster" | "showTelegram">>,
    opts?: PrefsSaveOptions,
  ) => Promise<boolean>;
} {
  const { loadPrefs = true } = options;
  const { state } = useGame();
  const p = useProfile();
  const viewer = useViewer();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addr = p.address;

  // Clear stale save errors when switching wallets.
  useEffect(() => {
    setError(null);
  }, [addr]);

  const qaRejectedKey = useMemo(
    () => ["wordmark-qa-rejected", addr ?? "none", viewer.fid ?? 0] as const,
    [addr, viewer.fid],
  );
  const qaRejectedQ = useQuery<boolean>({
    queryKey: qaRejectedKey,
    enabled: false,
    initialData: false,
  });
  const qaRejected = Boolean(qaRejectedQ.data);

  // Inside Farcaster (or web SIWF), Quick Auth works silently whenever ANY wallet in the player's
  // account matches the viewer's Farcaster-linked wallets (or while linkedWallets is still loading,
  // in which case the server verifies live).
  const accountWallets = p.profile?.wallets?.length ? p.profile.wallets : addr ? [addr] : [];
  const viewerLinked = viewer.linkedWallets
    ? new Set(viewer.linkedWallets.map((w) => w.toLowerCase()))
    : null;
  const walletMatchesViewer =
    viewerLinked === null || accountWallets.some((w) => viewerLinked.has(w.toLowerCase()));
  const canUseQuickAuth = Boolean(viewer.isAuthed && addr && walletMatchesViewer && !qaRejected);
  const needsWalletSignIn = Boolean(
    state.chainBacked && p.enabled && addr && !p.signedIn && !canUseQuickAuth,
  );
  const authKey = p.sessionToken ?? (canUseQuickAuth ? `fid:${viewer.fid ?? 0}` : "none");

  const q = useQuery({
    queryKey: ["wordmark-prefs", addr, authKey],
    enabled:
      loadPrefs &&
      state.chainBacked &&
      p.enabled &&
      Boolean(addr) &&
      (Boolean(p.sessionToken) || canUseQuickAuth),
    staleTime: 60_000,
    queryFn: async (): Promise<PlayerCardPrefsView | null> => {
      const headers: Record<string, string> = {};
      if (p.sessionToken) headers[HEADER] = p.sessionToken;
      const r = await maybeAuthedFetch(
        `/api/profile/wordmarks?address=${encodeURIComponent(addr!)}`,
        { headers },
      );
      if (r.status === 401) {
        if (p.sessionToken) p.signOut();
        if (viewer.isAuthed) qc.setQueryData(qaRejectedKey, true);
        return null;
      }
      if (!r.ok) return null;
      const d = (await r.json()) as { ok?: boolean; prefs?: PlayerCardPrefsView };
      return d.ok && d.prefs ? d.prefs : null;
    },
  });

  const patchPrefs = useCallback(
    async (body: Partial<PlayerCardPrefsView>, opts: PrefsSaveOptions = {}): Promise<boolean> => {
      if (!state.chainBacked) {
        if ("pinnedWordmark" in body) {
          writePracticePin(body.pinnedWordmark ?? null);
          return true;
        }
        return true;
      }
      if (!p.enabled || !addr) return false;

      const allowWalletPrompt = opts.allowWalletPrompt ?? false;
      let token = p.sessionToken;
      let promptedFreshToken = false;

      if (!token && !canUseQuickAuth) {
        if (!allowWalletPrompt) return false;
        setSaving(true);
        setError(null);
        token = await p.ensureToken();
        promptedFreshToken = true;
        if (!token) {
          setSaving(false);
          return false;
        }
      } else {
        setSaving(true);
        setError(null);
      }

      const sendPatch = async (tok: string | null) => {
        const headers: Record<string, string> = { "content-type": "application/json" };
        if (tok) headers[HEADER] = tok;
        return maybeAuthedFetch("/api/profile/wordmarks", {
          method: "PATCH",
          headers,
          body: JSON.stringify({ ...body, address: addr }),
        });
      };

      try {
        let r = await sendPatch(token);
        if (r.status === 401) {
          if (token) p.signOut();
          if (viewer.isAuthed) qc.setQueryData(qaRejectedKey, true);
          if (allowWalletPrompt && !promptedFreshToken) {
            // Call `p.signIn()` directly rather than `p.ensureToken()` because `ensureToken`
            // closes over the stale render-time `token` we just signed out.
            const signedIn = await p.signIn();
            const fresh = signedIn
              ? ((qc.getQueryData(["profileToken", addr]) as string | null) ?? null)
              : null;
            if (!fresh) return false;
            token = fresh;
            r = await sendPatch(fresh);
          } else {
            return false;
          }
        }
        if (r.status === 401) {
          if (token) p.signOut();
          return false;
        }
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
        const nextAuthKey = token ?? (canUseQuickAuth ? `fid:${viewer.fid ?? 0}` : "none");
        qc.setQueryData(["wordmark-prefs", addr, nextAuthKey], d.prefs);
        void qc.invalidateQueries({ queryKey: ["wordmark-prefs", addr] });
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
    [state.chainBacked, p, addr, canUseQuickAuth, viewer.isAuthed, viewer.fid, qc, qaRejectedKey],
  );

  const pinWordmark = useCallback(
    (id: WordmarkId | null, opts?: PrefsSaveOptions) => patchPrefs({ pinnedWordmark: id }, opts),
    [patchPrefs],
  );

  const setSocialVisibility = useCallback(
    (
      patch: Partial<Pick<PlayerCardPrefsView, "showX" | "showFarcaster" | "showTelegram">>,
      opts?: PrefsSaveOptions,
    ) => patchPrefs(patch, opts),
    [patchPrefs],
  );

  return {
    prefs: q.data ?? null,
    saving,
    error,
    needsWalletSignIn,
    pinWordmark,
    setSocialVisibility,
  };
}
