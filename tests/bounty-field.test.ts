/**
 * Who is in this week's bounty and about what a word would get (a player in the group, 2026-12-23).
 * The estimate must be the keeper's own split, an unread count must never read as "nobody", and a
 * kept world from last week must never be shown for this one.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bountyFieldOf, bountyFieldText, bountyPotOf, currentField, nextCommonShare, shareOf } from "@/lib/bountyField";
import { bountyLeaves, bountyWeight, type KeeperWord } from "@/lib/keeper/shares";
import { bountyText } from "@/lib/telegramCommands";
import { currentBountyPeriod, resolveThemeForPeriod } from "@/lib/bountyThemes";
import { wordTier } from "@/lib/economy";
import { WORDS } from "@/lib/dictionary";
import { fmtWord } from "@/lib/wordAmount";

const of = (tier: string, n: number) => WORDS.filter((w) => wordTier(w) === tier)[n];
const A = "0x00000000000000000000000000000000000000a1", B = "0x00000000000000000000000000000000000000b2", C = "0x00000000000000000000000000000000000000c3";
let id = 0n;
const mk = (word: string, owner: string, more: Partial<KeeperWord> = {}) =>
  ({ tokenId: ++id, word, owner: owner as `0x${string}`, staked: true, daysUnfed: 0, upperAll: false, prestigeLevel: 0, ...more }) as KeeperWord;
const [c1, c2, c3, c4, joins] = [0, 1, 2, 3, 4].map((n) => of("Common", n));
const mythic = of("Mythic", 0);
const words = [
  mk(mythic, A, { prestigeLevel: 5 }), mk(c1, B), mk(c2, C, { daysUnfed: 2 }),
  mk(c3, B, { staked: false }), mk(c4, A, { daysUnfed: 3 }),
];
const POT = 312_633_000;
const fieldOf = (ws: KeeperWord[], matches: (w: string) => boolean = () => true) =>
  bountyFieldOf({
    period: 7, theme: 3, matches, pot: POT,
    weights: Object.fromEntries(ws.map((w) => [w.word, bountyWeight(w, wordTier)])),
    owners: Object.fromEntries(ws.map((w) => [w.word, w.owner])),
    accountOf: (a) => (a === C ? B : a), // C is linked to B
  });
/** What the keeper would pay each word, in whole $WORD. */
const paid = (ws: KeeperWord[]) => {
  const leaves = bountyLeaves(ws, BigInt(POT) * 10n ** 18n, () => true, wordTier);
  return (word: string) => Number(leaves.find((l) => l.tokenId === ws.find((w) => w.word === word)!.tokenId)!.amount / 10n ** 12n) / 1e6;
};

describe("the bounty's field", () => {
  const field = fieldOf(words);

  it("counts staked words that aren't asleep, and a player's linked wallets once", () => {
    expect(Object.keys(field.weights).sort()).toEqual([mythic, c1, c2].sort());
    expect(field.players).toBe(2);
    expect(Object.keys(fieldOf(words, (w) => w === c1).weights)).toEqual([c1]);
  });

  it("estimates exactly what the keeper would pay", () => {
    const now = paid(words);
    expect(shareOf(field, POT, [mythic])).toBeCloseTo(now(mythic), 0);
    expect(shareOf(field, POT, [c1, c2])).toBeCloseTo(now(c1) + now(c2), 0);
    expect(nextCommonShare(field, POT)).toBeCloseTo(paid([...words, mk(joins, C)])(joins), 0);
  });

  it("says who is in, then the player's own words' share, or one more Common word's", () => {
    const next = fmtWord(nextCommonShare(field, POT));
    expect(bountyFieldText(field)).toEqual(["3 words from 2 players are in so far.", `If the week ended now, one more Common word would get about ${next} $WORD.`]);
    expect(bountyFieldText(field, [c1])[1]).toBe(`If the week ended now, your word would get about ${fmtWord(shareOf(field, POT, [c1]))} $WORD.`);
    expect(bountyFieldText(field, [c1, c2], "test $WORD")[1]).toMatch(/your 2 words would get about \S+ test \$WORD\.$/);
    // an asleep word of the player's gets nothing, so the line is the newcomer's
    expect(bountyFieldText(field, [c4])[1]).toContain("one more Common word");
    expect(bountyFieldText(fieldOf([words[1]]))[0]).toBe("1 word from 1 player is in so far.");
  });

  it("with nobody in, and with no pot for this week", () => {
    const none = fieldOf([]);
    expect(bountyFieldText(none)).toEqual(["No matching word is in yet.", `If the week ended now, one Common word would get about ${fmtWord(POT)} $WORD.`]);
    expect(bountyFieldText({ ...field, pot: null })).toHaveLength(1);
    expect(bountyFieldText({ ...field, pot: 0 })).toHaveLength(1);
  });

  it("never splits last week's money: no pot on a week's first day until last week is paid", () => {
    const first = 2973 * 7; // a Thursday
    expect(bountyPotOf(500, first, false)).toBeNull();
    expect(bountyPotOf(120, first, true)).toBe(120);
    // after the first day the keeper never opens it (bountyPeriodToSettle), so its money rolled forward
    expect(bountyPotOf(500, first + 1, false)).toBe(500);
    expect(bountyPotOf(500, first - 1, false)).toBe(500);
  });

  it("is dropped when it is about another week or theme", () => {
    expect(currentField(field, 7, 3)).toBe(field);
    expect(currentField(field, 8, 3)).toBeNull();
    expect(currentField(field, 7, 4)).toBeNull();
    expect(currentField(undefined, 7, 3)).toBeNull();
  });
});

describe("the bot's /bounty", () => {
  const now = Date.UTC(2026, 11, 23, 18) / 1000;
  const period = currentBountyPeriod(now * 1000);
  const field = { ...fieldOf(words), period, theme: resolveThemeForPeriod(period) };

  it("ends on who is in and the estimate", () => {
    expect(bountyText(POT, now, undefined, field).split("\n").slice(-2)).toEqual(bountyFieldText(field));
  });

  it("says nothing of who is in when it, or the theme, couldn't be read, or it is last week's", () => {
    for (const text of [bountyText(POT, now), bountyText(POT, now, null, field), bountyText(POT, now, undefined, { ...field, period: period - 1 })]) {
      expect(text).not.toMatch(/in so far|in yet|would get/);
    }
  });
});

describe("the bounty card", () => {
  it("shows the same lines, on chain only, and nothing while the count isn't known", () => {
    const src = readFileSync("src/components/game/screens/BountySection.tsx", "utf8");
    expect(src).toContain("if (!state.chainBacked || state.bountyThemeKnown === false) return null;");
    expect(src).toContain("if (!field) return null;");
    expect(src).toContain("bountyFieldText(field, mine, wordUnit(state))");
  });
});
