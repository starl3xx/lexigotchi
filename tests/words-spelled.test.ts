/**
 * The count behind the card faces that open by words: the words a player has SPELLED.
 *
 * The owner's plan says "Unlocked at 3 words spelled", and of the count the game had (every word
 * ever held) he said, 2026-11-28: "bought words shouldn't count". So a word counts when the
 * player's own profile claimed it, once each; a word bought on the Market or sent by another
 * player does not; and a word spelled and then dissolved or sold still does (starl3xx, 2026-11-24:
 * "unlock should stay open after 3 words, even if one is dissolved").
 *
 * This file holds the PRACTICE game's count, and that both games feed the faces the one field.
 * The chain game's rule (which claims name the player's wallets) is tests/union-bag.test.ts.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { reducer, seedState, spellOnce } from "@/components/game/state";
import { WORDS } from "@/lib/dictionary";
import { canUseScene } from "@/lib/scenes";

const LOWER = [false, false, false, false, false];
const AT = 1_795_000_000_000;
/** Spell a word in the practice store, from the seed bag's lowercase letters. */
const spell = (s: ReturnType<typeof seedState>, word: string) => reducer(s, { t: "claim", word, cases: LOWER, fee: 0 });
const dissolve = (s: ReturnType<typeof seedState>, word: string) => reducer(s, { t: "dissolve", word });

describe("words spelled, in the practice game", () => {
  it("counts the starter words: they stand in for words the player made", () => {
    const s = seedState();
    expect(s.wordsSpelled).toBe(s.words.length);
    expect(s.wordsSpelled).toBe(4);
    expect([...(s.spelledWords ?? [])].sort()).toEqual(s.words.map((w) => w.word).sort());
    // so a practice player starts with the 3-word faces open, Spring one word away, and the 10-word faces locked
    expect(canUseScene("stage", s.wordsSpelled)).toBe(true);
    expect(canUseScene("bookshelf", s.wordsSpelled)).toBe(true);
    expect(canUseScene("spring", s.wordsSpelled)).toBe(false);
    expect(canUseScene("trophy", s.wordsSpelled)).toBe(false);
  });

  it("counts a word the player spells", () => {
    const s = seedState();
    const after = spell(s, "LEARN");
    expect(after.words.some((w) => w.word === "LEARN")).toBe(true); // the claim went through
    expect(after.wordsSpelled).toBe(s.wordsSpelled + 1);
    expect(canUseScene("spring", after.wordsSpelled)).toBe(true); // the fifth word opens Spring
  });

  it("does not count a word bought from the stall", () => {
    // the stall, open once the words on offer are known (decisions.md #111)
    const s = reducer(seedState(), { t: "marketOffer", offered: WORDS });
    const l = s.market!.words.find((x) => x.price <= s.balance)!;
    const after = reducer(s, { t: "marketBuyWord", orderHash: l.orderHash, at: AT });
    expect(after.words.some((w) => w.word === l.word)).toBe(true); // it is in the bag
    expect(after.words.length).toBe(s.words.length + 1);
    expect(after.wordsSpelled).toBe(s.wordsSpelled); // and it was not spelled
    expect(after.spelledWords).toEqual(s.spelledWords);
    // five words in the bag, four of them spelled: Spring stays locked
    expect(canUseScene("spring", after.wordsSpelled)).toBe(false);
  });

  it("still counts a spelled word after it is dissolved", () => {
    const spelled = spell(seedState(), "LEARN");
    const gone = dissolve(spelled, "LEARN");
    expect(gone.words.some((w) => w.word === "LEARN")).toBe(false);
    expect(gone.wordsSpelled).toBe(spelled.wordsSpelled);
    // a starter word too
    const less = dissolve(seedState(), "MOTEL");
    expect(less.words.length).toBe(3);
    expect(less.wordsSpelled).toBe(4);
  });

  it("counts a word once, however often it is dissolved and spelled again", () => {
    let s = spell(seedState(), "LEARN");
    const once = s.wordsSpelled;
    s = spell(dissolve(s, "LEARN"), "LEARN");
    expect(s.words.some((w) => w.word === "LEARN")).toBe(true);
    expect(s.wordsSpelled).toBe(once);
    s = spell(dissolve(s, "LEARN"), "LEARN");
    expect(s.wordsSpelled).toBe(once);
    expect(s.spelledWords!.filter((w) => w === "LEARN")).toHaveLength(1);
  });

  it("counts a bought word the day the player spells it themselves, never before", () => {
    // bought, dissolved for its letters, then spelled: only the claim counts
    // the stall, open once the words on offer are known (decisions.md #111)
    const s = reducer(seedState(), { t: "marketOffer", offered: WORDS });
    const l = s.market!.words.find((x) => x.price <= s.balance)!;
    const bought = reducer(s, { t: "marketBuyWord", orderHash: l.orderHash, at: AT });
    const melted = dissolve(bought, l.word);
    expect(melted.wordsSpelled).toBe(s.wordsSpelled);
    const cases = l.upper;
    const mine = reducer(melted, { t: "claim", word: l.word, cases: [...cases], fee: 0 });
    expect(mine.words.some((w) => w.word === l.word)).toBe(true);
    expect(mine.wordsSpelled).toBe(s.wordsSpelled + 1);
  });

  it("keeps counting from a state made before the count existed (a hot reload keeps the old one)", () => {
    expect(spellOnce({ wordsSpelled: undefined as unknown as number }, "LEARN")).toEqual({ wordsSpelled: 1, spelledWords: ["LEARN"] });
    expect(spellOnce({ wordsSpelled: 4, spelledWords: ["LEARN"] }, "LEARN")).toEqual({ wordsSpelled: 4, spelledWords: ["LEARN"] });
  });
});

describe("the one count both games give the faces", () => {
  it("is words spelled, never the bag's size: a bought word is in the bag", () => {
    const hook = readFileSync("src/components/scenes/useWordScene.ts", "utf8");
    expect(hook).toContain("const count = state.wordsSpelled || 0;");
    expect(hook).not.toContain("state.words.length");
    // the chain game fills it from the claims that name the player's wallets (tests/union-bag)
    const chain = readFileSync("src/components/game/ChainGameProvider.tsx", "utf8");
    expect(chain).toContain("spelled: unionSpelled(perWallet)");
    expect(chain).toContain("wordsSpelled: wordsQ.data?.spelled ?? 0,");
  });

  it("is named for what it counts: nothing in the game still speaks of words ever held", () => {
    for (const f of ["src/components/game/ChainGameProvider.tsx", "src/components/game/market/practiceMarket.ts", "src/components/scenes/useWordScene.ts", "src/lib/onchain/reads.ts", "src/lib/onchain/unionBag.ts"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/wordsEverHeld|everHeld|EverHeld/);
    }
  });
});
