import { describe, it, expect } from "vitest";
import { WORDS, WORD_COUNT, RAW_WORD_LIST, BANNED } from "@/lib/dictionary";
import {
  LETTER_SLOTS,
  DEMAND_MULTIPLE,
  TOTAL_SLOTS,
  LETTER_ODDS,
  LETTER_SUPPLY_CAP,
  TOTAL_SUPPLY_CAP,
  TIER_COUNTS,
  ALPHABET,
  COMMON_SHARE,
  LEGENDARY_COUNT,
  MYTHIC_COUNT,
  TIERS,
  UNCOMMON_CUMULATIVE_SHARE,
  rankWords,
  stakeWeight,
  tierCuts,
} from "@/lib/economy";
import { MYTHICS, Q_WORDS, DOUBLED_ULTRA_RARES } from "@/lib/ranking";

// The spec's Appendix A and B tables were published for the 4,438-word dictionary. Let's Have A Word
// added 146 words in round 36 (LHAW #326, #327), the re-vendor on 2026-11-21 moved the canon to
// 4,584, and its round-41 cleanup (LHAW #338: 509 words out, 304 in; re-vendored 2026-11-28) to
// 4,379, and DEYSI, MELLO, and PAXOS (LHAW round 42, decisions.md #136) to 4,382. These are the same derivations, re-run
// on that list: a CHANGE to any value here means the
// dictionary or the formulas moved, which is exactly what this file exists to catch.

// ---- Appendix A: letter economy (re-derived for 4,382 words: 4,379 plus DEYSI, MELLO, and PAXOS, decisions.md #136) ----
const SPEC_SLOTS: Record<string, number> = {
  E: 2314, S: 2283, A: 1810, O: 1463, R: 1454, L: 1243, T: 1239, I: 1222,
  N: 1006, D: 899, U: 794, C: 759, P: 717, M: 636, Y: 608, H: 600, B: 531,
  G: 514, K: 457, F: 412, W: 364, V: 258, Z: 107, X: 100, J: 74, Q: 46,
};
const SPEC_CAPS: Record<string, number> = {
  E: 6942, S: 6849, A: 5430, O: 4389, R: 4362, L: 3729, T: 3717, I: 3666,
  N: 3018, D: 2697, U: 2382, C: 2277, P: 2151, M: 1908, Y: 1824, H: 1800,
  B: 1593, G: 1542, K: 1371, F: 1236, W: 1092, V: 774, Z: 321, X: 300, J: 222, Q: 138,
};

// ---- Appendix B: the 50 Mythic words (rarest first; JAZZY is still the apex; the spec called this tier Legendary) ----
// PAXOS (decisions.md #136) left the 50 the same and swapped five neighbours: a, o, p, s, and x each
// gained a slot, so words with them read a touch less rare. DEYSI and MELLO (#136 too) kept the 50 again
// and moved QUALM below BHAJI and HIJAB: L gained two slots and M one.
const SPEC_MYTHICS = "JAZZY FUZZY BUZZY WHIZZ FIZZY DIZZY FRIZZ ABUZZ JIFFY TIZZY QUAFF QUICK JUMPY JUNKY PIZZA QUACK MEZZO KUDZU JUMBO QUBIT QUIRK WOJAK JAMMY JUICY JANKY AFFIX MEZZE BUXOM QUOTH ZIPPY ZINGY OXBOW DJING QUARK MIXUP DIVVY WHIFF GAUZY JIVED HUFFY XEROX WOOZY ZUMBA BHAJI HIJAB QUALM SQUIB NIQAB QUINT JUKED".split(" ");

const SPEC_Q_WORDS = "EQUAL EQUIP IRAQI NIQAB PIQUE QUACK QUADS QUAFF QUAIL QUAKE QUALM QUANT QUARK QUART QUASH QUASI QUAYS QUBIT QUEEN QUEER QUELL QUERY QUESO QUEST QUEUE QUICK QUIET QUILL QUILT QUINT QUIPS QUIRK QUITE QUITO QUITS QUORA QUOTA QUOTE QUOTH QURAN SQUAD SQUAT SQUIB SQUID TOQUE TUQUE".split(" ");

describe("canonical dictionary", () => {
  it("resolves to exactly 4,382 eligible words (vendored export is already unique)", () => {
    expect(WORD_COUNT).toBe(4382);
    expect(RAW_WORD_LIST.length).toBe(4382); // file's filter+sort already yields a unique list
    expect(RAW_WORD_LIST.length - WORD_COUNT).toBe(0); // our Set() is a defensive no-op here
  });

  it("removes exactly the 82 banned words", () => {
    expect(BANNED.length).toBe(82);
    for (const b of BANNED) expect(WORDS).not.toContain(b);
  });

  it("contains only 5-letter A–Z words and is sorted + unique", () => {
    expect(WORDS.every((w) => /^[A-Z]{5}$/.test(w))).toBe(true);
    expect(new Set(WORDS).size).toBe(WORD_COUNT);
    expect([...WORDS]).toEqual([...WORDS].sort());
  });
});

describe("letter economy (Appendix A)", () => {
  it("totals 21,910 letter slots", () => {
    expect(TOTAL_SLOTS).toBe(21910);
    expect(TOTAL_SLOTS).toBe(WORD_COUNT * 5);
  });

  it("matches the spec slot count for every letter", () => {
    for (const L of ALPHABET) expect(LETTER_SLOTS[L]).toBe(SPEC_SLOTS[L]);
  });

  it("mint odds sum to 1", () => {
    const sum = ALPHABET.reduce((a, L) => a + LETTER_ODDS[L], 0);
    expect(sum).toBeCloseTo(1, 12);
  });

  it("matches the supply cap (3.0× the slots) for every letter, totalling 65,730", () => {
    for (const L of ALPHABET) expect(LETTER_SUPPLY_CAP[L]).toBe(SPEC_CAPS[L]);
    // decisions.md #21: 3.0×. Every slot count × 3 is a whole number, so the per-ID caps lose nothing
    // to flooring and sum to exactly 3 × 21,910. (65,685 for 4,379 words, before DEYSI, MELLO, and PAXOS; 68,760 for
    // 4,584 words; at 2.5× they summed to 57,294; for 4,438 words at 2.5×: 55,475 and 55,467.)
    expect(DEMAND_MULTIPLE).toBe(3);
    expect(TOTAL_SUPPLY_CAP).toBe(65730);
    expect(TOTAL_SLOTS * 3).toBe(65730);
  });

  it("Q is the scarcest letter: 46 slots, 46 Q-words, so 138 q's ever (RAQQA, the one double, left in the cleanup)", () => {
    expect(LETTER_SLOTS.Q).toBe(46);
    expect(Q_WORDS.length).toBe(46);
    expect(LETTER_SUPPLY_CAP.Q).toBe(138);
    expect([...Q_WORDS].sort()).toEqual([...SPEC_Q_WORDS].sort());
  });
});

describe("rarity tiers (Appendix B)", () => {
  it("tiers sum to the full dictionary: half Common, Uncommon to 80%, 50 Mythic, 200 Legendary", () => {
    // decisions.md #105. Cuts at floor(4382 × .50) = 2191, floor(4382 × .80) = 3505, then the 250
    // rarest: 4132 and 4332.
    expect(tierCuts(4382)).toEqual([2191, 3505, 4132, 4332]);
    expect(TIER_COUNTS.Common).toBe(2191);
    expect(TIER_COUNTS.Uncommon).toBe(1314);
    expect(TIER_COUNTS.Rare).toBe(627);
    expect(TIER_COUNTS.Legendary).toBe(200);
    expect(TIER_COUNTS.Mythic).toBe(50);
    const total = Object.values(TIER_COUNTS).reduce((a, b) => a + b, 0);
    expect(total).toBe(4382);
  });

  it("reproduces the exact 50-Mythic list, rarest first", () => {
    expect(MYTHICS).toEqual(SPEC_MYTHICS);
  });

  it("identifies all 13 doubled-grail crowns (a grail letter twice)", () => {
    expect([...DOUBLED_ULTRA_RARES].sort()).toEqual(
      ["ABUZZ", "BUZZY", "DIZZY", "FIZZY", "FRIZZ", "FUZZY", "JAZZY", "MEZZE", "MEZZO", "PIZZA", "TIZZY", "WHIZZ", "XEROX"],
    );
  });
});

describe("tier sizes (decisions.md #105): fixed counts at the top", () => {
  // Any dictionary of at least 2,000 words: synthetic five-letter words, scored by a stand-in that
  // spreads them out, so the cut rule is tested apart from the real dictionary.
  const synthetic = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      let x = i;
      let w = "";
      for (let k = 0; k < 5; k++) {
        w += String.fromCharCode(65 + (x % 26));
        x = Math.floor(x / 26);
      }
      return w;
    });
  const stand = (word: string) => [...word].reduce((a, c, i) => a + (c.charCodeAt(0) - 64) * (i + 1), 0);

  for (const n of [2000, 2001, 3333, 4379, 4584, 6000, 10007]) {
    it(`gives ${n} words exactly ${MYTHIC_COUNT} Mythic and ${LEGENDARY_COUNT} Legendary, the shares below them, one tier each`, () => {
      const ranked = rankWords(synthetic(n), stand);
      const count = (t: string) => ranked.filter((r) => r.tier === t).length;
      expect(count("Mythic")).toBe(MYTHIC_COUNT);
      expect(count("Legendary")).toBe(LEGENDARY_COUNT);
      expect(count("Common")).toBe(Math.floor(n * COMMON_SHARE));
      expect(count("Common") + count("Uncommon")).toBe(Math.floor(n * UNCOMMON_CUMULATIVE_SHARE));
      expect(count("Rare")).toBe(n - Math.floor(n * UNCOMMON_CUMULATIVE_SHARE) - MYTHIC_COUNT - LEGENDARY_COUNT);
      // every word exactly once, in exactly one tier
      expect(ranked).toHaveLength(n);
      expect(new Set(ranked.map((r) => r.word)).size).toBe(n);
      expect(ranked.every((r) => TIERS.some((t) => t.name === r.tier))).toBe(true);
      // and the tiers follow the score: no word outranks a rarer tier's word
      const order = TIERS.map((t) => t.name);
      for (let i = 1; i < ranked.length; i++) {
        expect(order.indexOf(ranked[i].tier)).toBeGreaterThanOrEqual(order.indexOf(ranked[i - 1].tier));
      }
    });
  }

  it("keeps the counts named next to TIERS", () => {
    expect(MYTHIC_COUNT).toBe(50);
    expect(LEGENDARY_COUNT).toBe(200);
    expect(COMMON_SHARE).toBe(0.5);
    expect(UNCOMMON_CUMULATIVE_SHARE).toBe(0.8);
  });
});

describe("stake weight (§5.5)", () => {
  it("multiplies tier weight by case multiplier", () => {
    expect(stakeWeight("Common", "lowercase")).toBe(1);
    expect(stakeWeight("Common", "UPPERCASE")).toBe(2);
    expect(stakeWeight("Mythic", "UPPERCASE")).toBe(8); // 4 × 2 — the max single-word weight (decisions.md #67)
    expect(stakeWeight("Rare", "Mixed")).toBe(1.75); // Mixed earns at lowercase rate
  });
});
