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
import { practiceNumbers } from "@/lib/cardFacts";
import { bustPlayerCollector, fetchPlayerCollector } from "./collectorQuery";
export { bustPlayerCollector, fetchPlayerCollector };
import {
  DEFAULT_SHARE_CARD_CONFIG,
  evaluateWordmarks,
  GRAIL_LETTER_INDICES,
  normalizeShowcaseSlots,
  parseShareCardConfig,
  selectTopWords,
  SHOWCASE_SLOT_COUNT,
  WORDMARK_DICTIONARY_SIZE,
  type AlphabetCoverage,
  type PinnedWordmarkSummary,
  type PlayerCardPrefsView,
  type PlayerCollectorResponse,
  type RarityMix,
  type ShareCardConfig,
  type ShowcaseSlots,
  type TopWordCard,
  type WordmarkId,
} from "@/lib/wordmarks";

const HEADER = "x-lexigotchi-session";
const PRACTICE_PIN_KEY = "lexigotchi:practice:pinnedWordmark";
const PRACTICE_SHOWCASE_KEY = "lexigotchi:practice:showcaseWords";
const PRACTICE_SHARE_CARD_KEY = "lexigotchi:practice:shareCard";

/** Warm React Query’s Collector cache on hover/focus so Leaderboard player peeks open instantly. */
export function prefetchPlayerCollector(
  qc: ReturnType<typeof useQueryClient>,
  address: string | null | undefined,
): void {
  const addr = address?.toLowerCase();
  if (!addr) return;
  void qc.prefetchQuery({
    queryKey: ["player-collector", addr],
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    queryFn: () => fetchPlayerCollector(addr),
  });
}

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

function readPracticeShowcase(): ShowcaseSlots {
  try {
    const raw = localStorage.getItem(PRACTICE_SHOWCASE_KEY);
    if (!raw) return [null, null, null];
    return normalizeShowcaseSlots(JSON.parse(raw)) ?? [null, null, null];
  } catch {
    return [null, null, null];
  }
}

function writePracticeShowcase(slots: ShowcaseSlots): void {
  try {
    localStorage.setItem(PRACTICE_SHOWCASE_KEY, JSON.stringify(slots));
  } catch {
    /* ignore */
  }
}

function readPracticeShareCard(): ShareCardConfig {
  try {
    return parseShareCardConfig(localStorage.getItem(PRACTICE_SHARE_CARD_KEY));
  } catch {
    return { ...DEFAULT_SHARE_CARD_CONFIG, featuredWordmarks: [] };
  }
}

function writePracticeShareCard(config: ShareCardConfig): void {
  try {
    localStorage.setItem(PRACTICE_SHARE_CARD_KEY, JSON.stringify(config));
  } catch {
    /* ignore */
  }
}

export function usePlayerCollector(address: string | null | undefined): {
  data: PlayerCollectorResponse | null;
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<void>;
} {
  const { state } = useGame();
  const sceneOf = useWordSceneLookup();
  const addr = address?.toLowerCase() ?? null;
  const [practicePinTick, setPracticePinTick] = useState(0);

  const q = useQuery({
    queryKey: ["player-collector", addr],
    enabled: state.chainBacked && Boolean(addr),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    queryFn: () => fetchPlayerCollector(addr!),
  });

  // In Practice mode, derive an honest live Collector snapshot from the practice store so
  // players can still inspect their top words, Wordmarks, and pinning flow without a wallet.
  const practiceData = useMemo((): PlayerCollectorResponse | null => {
    if (state.chainBacked) return null;
    void practicePinTick;
    const distinctLetters = new Set<number>();
    const distinctStartLetters = new Set<number>();
    const alphabet: AlphabetCoverage = Array.from({ length: 26 }, () => 0);
    let hasUpper = false;
    for (let i = 0; i < 26; i++) {
      if ((state.lower[i] ?? 0) > 0) {
        distinctLetters.add(i);
        alphabet[i] = 1;
      }
      if ((state.upper[i] ?? 0) > 0) {
        distinctLetters.add(i);
        alphabet[i] = 2;
        hasUpper = true;
      }
    }
    const rarities = new Set<string>();
    const rarityMix: RarityMix = { Common: 0, Uncommon: 0, Rare: 0, Legendary: 0, Mythic: 0 };
    let maxPrestige = 0;
    let ascendedWords = 0;
    let hasMythic = false;
    let staked = 0;
    let awake = 0;
    let earningAwake = 0;
    const practiceNums = practiceNumbers(state.words);
    const cardByWord = new Map<string, TopWordCard>();
    const cards: TopWordCard[] = state.words.map((w) => {
      rarities.add(w.tier);
      rarityMix[w.tier] += 1;
      if (w.tier === "Mythic") hasMythic = true;
      if (w.prestigeLevel > maxPrestige) maxPrestige = w.prestigeLevel;
      if (w.prestigeLevel > 0) ascendedWords += 1;
      if (w.upper.some(Boolean)) hasUpper = true;
      if (w.staked) {
        staked += 1;
        if (w.daysUnfed < 3) {
          awake += 1;
          if (w.upper.length === 5 && w.upper.every(Boolean)) earningAwake += 1;
        }
      }
      const startCi = w.word.toUpperCase().charCodeAt(0) - 65;
      if (startCi >= 0 && startCi < 26) distinctStartLetters.add(startCi);
      for (let pos = 0; pos < w.word.length; pos++) {
        const ci = w.word.charCodeAt(pos) - 65;
        if (ci >= 0 && ci < 26) {
          distinctLetters.add(ci);
          if (w.upper[pos]) alphabet[ci] = 2;
          else if (alphabet[ci] < 1) alphabet[ci] = 1;
        }
      }
      const card: TopWordCard = {
        word: w.word,
        tier: w.tier,
        upper: w.upper,
        staked: w.staked,
        daysUnfed: w.daysUnfed,
        prestigeLevel: w.prestigeLevel,
        scene: sceneOf(w.word),
        cased: false,
        number: practiceNums[w.word],
      };
      cardByWord.set(w.word.toUpperCase(), card);
      return card;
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
      distinctStartLetters: distinctStartLetters.size,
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

    const ranked = selectTopWords(cards, cards.length);
    const storedSlots = readPracticeShowcase();
    const showcaseSlots = storedSlots.map((name) => (name ? (cardByWord.get(name) ?? null) : null));
    const hasCustomShowcase = showcaseSlots.some((s) => s !== null);

    return {
      ok: true,
      live: true,
      account: "practice",
      pinnedWordmark,
      socials: {},
      stats: {
        words: state.words.length,
        dictionaryPct: Number(((state.words.length / WORDMARK_DICTIONARY_SIZE) * 100).toFixed(2)),
        claimedTotal: state.words.length,
        claimedSharePct: state.words.length > 0 ? 100 : 0,
        rank: state.words.length > 0 ? 1 : null,
        totalPlayers: state.words.length > 0 ? 1 : 0,
        awake,
        staked,
        wins: state.jackpotRevealed ? 1 : 0,
        jackpotWins: state.jackpotRevealed ? 1 : 0,
        bountyWins: 0,
        streak: state.streak,
        bestStreak: state.streak,
        dailySharePct: earningAwake > 0 ? 100 : 0,
        earliestCardNumber: state.words.length > 0 ? 1 : null,
        spelledAllTime: state.words.length,
        ascendedWords,
        casedWords: 0,
        trades: 0,
        rarityMix,
      },
      alphabet,
      showcaseSlots,
      hasCustomShowcase,
      topWords: ranked.slice(0, SHOWCASE_SLOT_COUNT),
      ownedCatalog: ranked.map((c) => ({
        word: c.word,
        tier: c.tier,
        prestigeLevel: c.prestigeLevel,
        cased: c.cased,
        number: c.number,
      })),
      shareCard: readPracticeShareCard(),
      wordmarks,
    };
  }, [state, sceneOf, practicePinTick]);

  const refetch = useCallback(async () => {
    if (state.chainBacked) await q.refetch();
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
  pinError: string | null;
  showcaseError: string | null;
  shareCardError: string | null;
  /**
   * True when saving a pin or visibility switch will require a one-time free wallet signature
   * (no 30-day wallet session yet, and Farcaster Quick Auth is unavailable or unverified for this
   * wallet). UI uses this to explain the signature upfront instead of surprising the player.
   */
  needsWalletSignIn: boolean;
  pinWordmark: (id: WordmarkId | null, opts?: PrefsSaveOptions) => Promise<boolean>;
  saveShowcase: (slots: ShowcaseSlots, opts?: PrefsSaveOptions) => Promise<boolean>;
  saveShareCard: (config: ShareCardConfig, opts?: PrefsSaveOptions) => Promise<boolean>;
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
  const [errorState, setErrorState] = useState<{
    scope: "pin" | "showcase" | "socials" | "shareCard";
    message: string;
  } | null>(null);
  const addr = p.address;

  // Clear stale save errors when switching wallets.
  useEffect(() => {
    setErrorState(null);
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
    async (
      body: Partial<PlayerCardPrefsView>,
      scope: "pin" | "showcase" | "socials" | "shareCard",
      opts: PrefsSaveOptions = {},
    ): Promise<boolean> => {
      if (!state.chainBacked) {
        if ("pinnedWordmark" in body) {
          writePracticePin(body.pinnedWordmark ?? null);
          return true;
        }
        if ("showcaseWords" in body && body.showcaseWords) {
          writePracticeShowcase(body.showcaseWords);
          return true;
        }
        if ("shareCard" in body && body.shareCard) {
          writePracticeShareCard(body.shareCard);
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
        setErrorState(null);
        token = await p.ensureToken();
        promptedFreshToken = true;
        if (!token) {
          setSaving(false);
          return false;
        }
      } else {
        setSaving(true);
        setErrorState(null);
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
              : d.error === "word_not_owned"
                ? "You can only showcase words you currently own."
                : d.error === "not_configured"
                  ? "Wordmarks aren’t ready on this server yet."
                  : "Couldn’t save that. Try again.",
          );
        }
        const canonicalAcct = p.profile?.account?.toLowerCase();
        const linkedWallets = p.profile?.wallets ?? [];
        const myWallets = [
          ...new Set(
            [addr, ...(canonicalAcct ? [canonicalAcct] : []), ...linkedWallets].map((w) =>
              w.toLowerCase(),
            ),
          ),
        ];
        for (const w of myWallets) bustPlayerCollector(w);
        const nextAuthKey = token ?? (canUseQuickAuth ? `fid:${viewer.fid ?? 0}` : "none");
        qc.setQueryData(["wordmark-prefs", addr, nextAuthKey], d.prefs);
        void qc.invalidateQueries({ queryKey: ["wordmark-prefs", addr] });
        // Optimistically update this player's cached collector card immediately across all linked wallets.
        if ("pinnedWordmark" in body) {
          for (const w of myWallets) {
            qc.setQueryData<PlayerCollectorResponse>(["player-collector", w], (old) => {
              if (!old) return old;
              const targetId = d.prefs!.pinnedWordmark;
              const wm = targetId ? old.wordmarks.find((x) => x.id === targetId && x.unlocked && x.tier > 0) : null;
              return {
                ...old,
                pinnedWordmark: wm ? { id: wm.id, tier: wm.tier as 1 | 2 | 3 } : null,
              };
            });
          }
        }
        if ("showcaseWords" in body || "shareCard" in body) {
          await qc.refetchQueries({ queryKey: ["player-collector", addr] });
        }
        for (const w of myWallets) {
          void qc.invalidateQueries({ queryKey: ["player-collector", w] });
        }
        void qc.invalidateQueries({ queryKey: ["leaderboard"] });
        void qc.invalidateQueries({ queryKey: ["world"] });
        return true;
      } catch (err) {
        setErrorState({ scope, message: String((err as Error)?.message ?? "Couldn’t save that.") });
        return false;
      } finally {
        setSaving(false);
      }
    },
    [state.chainBacked, p, addr, canUseQuickAuth, viewer.isAuthed, viewer.fid, qc, qaRejectedKey],
  );

  const pinWordmark = useCallback(
    (id: WordmarkId | null, opts?: PrefsSaveOptions) => patchPrefs({ pinnedWordmark: id }, "pin", opts),
    [patchPrefs],
  );

  const saveShowcase = useCallback(
    (slots: ShowcaseSlots, opts?: PrefsSaveOptions) => patchPrefs({ showcaseWords: slots }, "showcase", opts),
    [patchPrefs],
  );

  const saveShareCard = useCallback(
    (config: ShareCardConfig, opts?: PrefsSaveOptions) => patchPrefs({ shareCard: config }, "shareCard", opts),
    [patchPrefs],
  );

  const setSocialVisibility = useCallback(
    (
      patch: Partial<Pick<PlayerCardPrefsView, "showX" | "showFarcaster" | "showTelegram">>,
      opts?: PrefsSaveOptions,
    ) => patchPrefs(patch, "socials", opts),
    [patchPrefs],
  );

  return {
    prefs: q.data ?? null,
    saving,
    error: errorState?.scope === "socials" ? errorState.message : null,
    pinError: errorState?.scope === "pin" ? errorState.message : null,
    showcaseError: errorState?.scope === "showcase" ? errorState.message : null,
    shareCardError: errorState?.scope === "shareCard" ? errorState.message : null,
    needsWalletSignIn,
    pinWordmark,
    saveShowcase,
    saveShareCard,
    setSocialVisibility,
  };
}
