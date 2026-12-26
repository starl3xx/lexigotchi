import { describe, expect, it } from "vitest";
import {
  computeWakeStreak,
  DEFAULT_SHARE_CARD_CONFIG,
  evaluateWordmarks,
  GRAIL_LETTER_INDICES,
  isWordmarkId,
  LEXICOGRAPHER_THRESHOLDS,
  normalizeShareCardConfig,
  normalizeShowcaseSlots,
  parseShareCardConfig,
  selectTopWords,
  tierMetal,
  tierRoman,
  WORDMARKS,
  type TopWordCard,
  type WordmarkFacts,
} from "@/lib/wordmarks";
import { letterHistory, letterUpperDistinctIds } from "@/lib/world";

const EMPTY_FACTS: WordmarkFacts = {
  openingNight: false,
  proofreader: false,
  lexiOg: false,
  wordsOwned: 0,
  distinctStartLetters: 0,
  hasClaimedWord: false,
  distinctLettersHeld: 0,
  hasGrailLetter: false,
  raritiesOwned: 0,
  hasMythic: false,
  hasCollabWord: false,
  hasUppercaseLetter: false,
  maxPrestige: 0,
  bestWakeStreak: 0,
  hasCasedWord: false,
  jackpotWins: 0,
  bountyWins: 0,
  marketTrades: 0,
  hasWordUniverseSibling: false,
};

describe("Wordmarks catalog & evaluator", () => {
  it("contains all 21 Wordmarks with unique ids", () => {
    expect(WORDMARKS).toHaveLength(21);
    const ids = new Set(WORDMARKS.map((w) => w.id));
    expect(ids.size).toBe(21);
    expect(isWordmarkId("lexi-og")).toBe(true);
    expect(isWordmarkId("word-nerd")).toBe(true);
    expect(isWordmarkId("town-crier")).toBe(true);
    expect(isWordmarkId("holidays-2026")).toBe(false);
    expect(isWordmarkId("five-grails")).toBe(false);
  });

  it("maps tiers to roman numerals and metals cleanly", () => {
    expect(tierRoman(0)).toBeNull();
    expect(tierRoman(1)).toBe("I");
    expect(tierRoman(2)).toBe("II");
    expect(tierRoman(3)).toBe("III");
    expect(tierMetal(1)).toBe("silver");
    expect(tierMetal(2)).toBe("gold");
    expect(tierMetal(3)).toBe("prism");
  });

  it("returns all 21 locked with progress hints on empty facts", () => {
    const out = evaluateWordmarks(EMPTY_FACTS);
    expect(out).toHaveLength(21);
    expect(out.every((w) => !w.unlocked && w.tier === 0)).toBe(true);
    expect(out.find((w) => w.id === "archivist")?.progress).toEqual({ current: 0, target: 5, label: "0/5" });
    expect(out.find((w) => w.id === "pangram")?.progress).toEqual({ current: 0, target: 26, label: "0/26" });
    expect(out.find((w) => w.id === "full-spectrum")?.progress).toEqual({ current: 0, target: 5, label: "0/5" });
    expect(out.find((w) => w.id === "clockwork")?.progress).toEqual({ current: 0, target: 7, label: "0/7d" });
    expect(out.find((w) => w.id === "town-crier")?.progress).toEqual({ current: 0, target: 1, label: "0/1" });
  });

  it("unlocks every one-off Wordmark when its fact is true", () => {
    const full: WordmarkFacts = {
      openingNight: true,
      proofreader: true,
      lexiOg: true,
      wordsOwned: 500,
      distinctStartLetters: 18,
      hasClaimedWord: true,
      distinctLettersHeld: 26,
      hasGrailLetter: true,
      raritiesOwned: 5,
      hasMythic: true,
      hasCollabWord: true,
      hasUppercaseLetter: true,
      maxPrestige: 5,
      bestWakeStreak: 100,
      hasCasedWord: true,
      jackpotWins: 1,
      bountyWins: 1,
      marketTrades: 1,
      hasWordUniverseSibling: true,
      friendsInvited: 15,
    };
    const out = evaluateWordmarks(full);
    expect(out.every((w) => w.unlocked)).toBe(true);
    expect(out.find((w) => w.id === "archivist")?.tier).toBe(3);
    expect(out.find((w) => w.id === "lexicographer")?.tier).toBe(3);
    expect(out.find((w) => w.id === "clockwork")?.tier).toBe(3);
    expect(out.find((w) => w.id === "town-crier")?.tier).toBe(3);
    expect(out.find((w) => w.id === "archivist")?.progress).toBeUndefined();
    expect(out.find((w) => w.id === "pangram")?.progress).toBeUndefined();
    expect(out.find((w) => w.id === "town-crier")?.progress).toBeUndefined();
  });

  it("steps leveled Wordmarks cleanly across tiers I, II, and III", () => {
    const at5 = evaluateWordmarks({
      ...EMPTY_FACTS,
      wordsOwned: 5,
      distinctStartLetters: 5,
      bestWakeStreak: 7,
    });
    expect(at5.find((w) => w.id === "archivist")?.tier).toBe(1);
    expect(at5.find((w) => w.id === "archivist")?.progress).toEqual({ current: 5, target: 15, label: "5/15" });
    expect(at5.find((w) => w.id === "lexicographer")?.tier).toBe(1);
    expect(at5.find((w) => w.id === "lexicographer")?.progress).toEqual({ current: 5, target: 10, label: "5/10" });
    expect(at5.find((w) => w.id === "clockwork")?.tier).toBe(1);
    expect(at5.find((w) => w.id === "clockwork")?.progress).toEqual({ current: 7, target: 30, label: "7/30d" });

    // Owning many words starting with the same letter unlocks Archivist without unlocking Lexicographer
    const stackedS = evaluateWordmarks({
      ...EMPTY_FACTS,
      wordsOwned: 50,
      distinctStartLetters: 1,
      bestWakeStreak: 30,
    });
    expect(stackedS.find((w) => w.id === "archivist")?.tier).toBe(3);
    expect(stackedS.find((w) => w.id === "lexicographer")?.tier).toBe(0);
    expect(stackedS.find((w) => w.id === "lexicographer")?.progress).toEqual({ current: 1, target: 5, label: "1/5" });
    expect(stackedS.find((w) => w.id === "clockwork")?.tier).toBe(2);

    const at10 = evaluateWordmarks({
      ...EMPTY_FACTS,
      wordsOwned: 12,
      distinctStartLetters: LEXICOGRAPHER_THRESHOLDS[1],
    });
    expect(at10.find((w) => w.id === "lexicographer")?.tier).toBe(2);
    expect(at10.find((w) => w.id === "lexicographer")?.progress).toEqual({ current: 10, target: 18, label: "10/18" });

    const at18 = evaluateWordmarks({
      ...EMPTY_FACTS,
      wordsOwned: 18,
      distinctStartLetters: LEXICOGRAPHER_THRESHOLDS[2],
    });
    expect(at18.find((w) => w.id === "lexicographer")?.tier).toBe(3);
    expect(at18.find((w) => w.id === "lexicographer")?.progress).toBeUndefined();
  });

  it("ratchets persisted unlocks monotonically and never downgrades on sell/dissolve", () => {
    const out = evaluateWordmarks(EMPTY_FACTS, {
      archivist: { tier: 2, unlockedAt: "2026-12-23T00:00:00.000Z" },
      mythicmaxxer: { tier: 1, unlockedAt: "2026-12-23T00:00:00.000Z" },
    });
    const arch = out.find((w) => w.id === "archivist")!;
    expect(arch.unlocked).toBe(true);
    expect(arch.tier).toBe(2);
    expect(arch.progress).toEqual({ current: 0, target: 50, label: "0/50" });

    const mythic = out.find((w) => w.id === "mythicmaxxer")!;
    expect(mythic.unlocked).toBe(true);
    expect(mythic.tier).toBe(1);
  });

  it("tracks the 5 grail letters accurately (j, k, q, x, z)", () => {
    const letters = [...GRAIL_LETTER_INDICES].map((i) => String.fromCharCode(65 + i)).sort();
    expect(letters).toEqual(["J", "K", "Q", "X", "Z"]);
  });

  it("selects Top 2 words by rarity, then ascension, then uppercase count, then card number", () => {
    const base = { upper: [false, false, false, false, false], staked: true, daysUnfed: 0, prestigeLevel: 0, scene: "stock" as const, cased: false };
    const cards: TopWordCard[] = [
      { ...base, word: "CRANE", tier: "Common", number: 12 },
      { ...base, word: "FUNGI", tier: "Rare", prestigeLevel: 2, number: 88 },
      { ...base, word: "QUART", tier: "Legendary", prestigeLevel: 4, number: 45 },
      { ...base, word: "BUXOM", tier: "Mythic", prestigeLevel: 5, upper: [true, true, true, true, true], number: 7 },
      { ...base, word: "JAZZY", tier: "Mythic", prestigeLevel: 1, number: 3 },
    ];
    const top2 = selectTopWords(cards, 2);
    expect(top2.map((c) => c.word)).toEqual(["BUXOM", "JAZZY"]);
  });

  it("tracks historical uppercase, grail, and exact launch-week bounds from letter transfers", () => {
    const ZERO = "0x0000000000000000000000000000000000000000";
    const ALICE = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const PRELAUNCH = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const hist = letterHistory(
      [
        // Pre-launch transfer at block 50 (must NOT qualify for launch week)
        { from: ZERO, to: PRELAUNCH, ids: [0n], values: [1n], blockNumber: 50n },
        // Launch-week mint of lowercase 'q' (16) and UPPERCASE 'A' (26) to Alice at block 120
        { from: ZERO, to: ALICE, ids: [16n, 26n], values: [1n, 1n], blockNumber: 120n },
        // Burn both later after launch week at block 300
        { from: ALICE, to: ZERO, ids: [16n, 26n], values: [1n, 1n], blockNumber: 300n },
      ],
      new Set([ZERO]),
      { startBlock: 100, endBlock: 200 },
    );
    expect(hist[ALICE]).toEqual({ any: true, upper: true, grail: true, inLaunchWeek: true });
    expect(hist[PRELAUNCH]).toEqual({ any: true, upper: false, grail: false });
    expect(hist[ZERO]).toBeUndefined();
  });

  it("computes deterministic onchain Clockwork streaks from Fed UTC days without clock skew", () => {
    expect(computeWakeStreak([], 20_800)).toEqual({ current: 0, best: 0 });
    // 7-day run ending yesterday is still active today
    expect(computeWakeStreak([20_793, 20_794, 20_795, 20_796, 20_797, 20_798, 20_799], 20_800)).toEqual({
      current: 7,
      best: 7,
    });
    // Missing a full UTC day drops current to 0 while preserving historical best
    expect(computeWakeStreak([20_790, 20_791, 20_792, 20_793, 20_794, 20_795, 20_796], 20_800)).toEqual({
      current: 0,
      best: 7,
    });
    // Duplicate feeds on the same UTC day count once, and a later shorter run keeps the higher best
    expect(computeWakeStreak([100, 101, 101, 102, 103, 104, 110, 111], 111)).toEqual({
      current: 2,
      best: 5,
    });
  });

  it("normalizes and deduplicates 3-slot curated Showcase arrays cleanly", () => {
    expect(normalizeShowcaseSlots(["pudgy", null, "edify"])).toEqual(["PUDGY", null, "EDIFY"]);
    expect(normalizeShowcaseSlots(["pudgy", "PUDGY", "crane"])).toEqual(["PUDGY", null, "CRANE"]);
    expect(normalizeShowcaseSlots([])).toEqual([null, null, null]);
    expect(normalizeShowcaseSlots(["TOO_LONG"])).toBeNull();
    expect(normalizeShowcaseSlots(["A", "B", "C", "D"])).toBeNull();
  });

  it("tracks distinct loose UPPERCASE letters (ids 26..51) for the Alphabet matrix", () => {
    const ZERO = "0x0000000000000000000000000000000000000000";
    const ALICE = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const out = letterUpperDistinctIds(
      [
        // lowercase 'a' (0), UPPERCASE 'A' (26), UPPERCASE 'Z' (51)
        { from: ZERO, to: ALICE, ids: [0n, 26n, 51n], values: [1n, 1n, 2n] },
        // spend UPPERCASE 'A' back to zero
        { from: ALICE, to: ZERO, ids: [26n], values: [1n] },
      ],
      new Set([ZERO]),
    );
    expect(out[ALICE]).toEqual([25]);
  });

  it("normalizes and parses ShareCardConfig safely with defaults and bounds", () => {
    const clean = normalizeShareCardConfig({
      layout: "ledger",
      finish: "night",
      ratio: "3:2",
      featuredWordmarks: ["lexi-og", "archivist", "lexi-og"],
      showAz: true,
    });
    expect(clean).toEqual({
      ...DEFAULT_SHARE_CARD_CONFIG,
      layout: "ledger",
      finish: "night",
      ratio: "3:2",
      featuredWordmarks: ["lexi-og", "archivist"],
      showAz: true,
    });
    expect(normalizeShareCardConfig({ layout: "invalid" })).toBeNull();
    expect(normalizeShareCardConfig({ featuredWordmarks: ["not-a-wordmark"] })).toBeNull();
    expect(parseShareCardConfig("{bad json")).toEqual(DEFAULT_SHARE_CARD_CONFIG);
  });
});
