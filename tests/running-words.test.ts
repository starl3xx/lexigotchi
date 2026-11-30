/**
 * Which words are in the running, which are out and why, and what one tap puts back in
 * (components/game/inTheRunning): the Jackpot page's words and its bounty half's matching words.
 */
import { describe, expect, it } from "vitest";
import { runningWords, wakeAllCovers } from "@/components/game/inTheRunning";
import { wordsToFeed } from "@/components/game/feedAll";
import { jackpotEligible, type OwnedWord } from "@/components/game/state";

const F = false;
const word = (w: string, o: Partial<OwnedWord> = {}): OwnedWord => ({
  word: w,
  tier: "Common",
  upper: [F, F, F, F, F],
  staked: true,
  daysUnfed: 0,
  prestigeLevel: 0,
  prestigePity: 0,
  mine: true,
  ...o,
});

describe("the words in the running", () => {
  const awake = word("CRANE");
  const sleepy = word("MOTEL", { daysUnfed: 1 });
  const asleep = word("GRAPE", { daysUnfed: 3 });
  const unstaked = word("QUILT", { staked: false });
  const unstakedAsleep = word("FUNKY", { staked: false, daysUnfed: 5 });
  const listed = word("JAZZY", { staked: false });
  const linked = word("PLAID", { staked: false, mine: false, holder: "0xother" });
  const linkedAsleep = word("BRISK", { daysUnfed: 4, mine: false, holder: "0xother" });
  const cared = word("TULSI", { daysUnfed: 4, mine: false, care: true });
  const all = [awake, sleepy, asleep, unstaked, unstakedAsleep, listed, linked, linkedAsleep, cared];
  const r = runningWords(all, { forSale: new Set(["JAZZY"]) });

  it("counts exactly the words the jackpot pays: staked, and not asleep (a sleepy word still counts)", () => {
    expect(r.in.map((w) => w.word)).toEqual(["CRANE", "MOTEL"]);
    expect(r.in).toEqual(all.filter(jackpotEligible));
    expect(r.sleepy.map((w) => w.word)).toEqual(["MOTEL"]);
  });

  it("says why each other word is out, asleep first, in the order given within a reason", () => {
    expect(r.out.map((o) => [o.word.word, o.why])).toEqual([
      ["GRAPE", "asleep"],
      ["TULSI", "asleep"],
      ["QUILT", "unstaked"],
      ["FUNKY", "unstaked"],
      ["JAZZY", "forSale"],
      ["PLAID", "away"],
      ["BRISK", "away"],
    ]);
  });

  it("wakes what this wallet may wake (its own and those it cares for), sleepy ones too", () => {
    expect(r.toWake.map((w) => w.word)).toEqual(["MOTEL", "GRAPE", "TULSI"]);
  });

  it("offers a stake only for the connected wallet's own unstaked words, never one for sale", () => {
    expect(r.toStake.map((w) => w.word)).toEqual(["QUILT", "FUNKY"]);
  });

  it("asks the caller's hunger when it is given one", () => {
    const allAsleep = runningWords([awake, sleepy], { hungerOf: () => "hungry" });
    expect(allAsleep.in).toEqual([]);
    expect(allAsleep.out.map((o) => o.why)).toEqual(["asleep", "asleep"]);
  });

  it("is empty for no words", () => {
    expect(runningWords([])).toEqual({ in: [], sleepy: [], out: [], toWake: [], toStake: [] });
  });
});

describe("one Wake all, only where it is all", () => {
  const sleepyMatch = word("TEASE", { daysUnfed: 1 });
  const asleepMatch = word("VIVID", { daysUnfed: 4 });
  const asleepOther = word("CRANE", { daysUnfed: 4 });
  const every = wordsToFeed([sleepyMatch, asleepMatch, asleepOther]);

  it("is all on the jackpot's card, which lists every word", () => {
    const r = runningWords([sleepyMatch, asleepMatch, asleepOther]);
    expect(wakeAllCovers(r.toWake, every)).toBe(true);
  });

  it("is not all on the bounty's card, which lists some: Wake all would wake CRANE too", () => {
    const r = runningWords([sleepyMatch, asleepMatch]);
    expect(r.toWake.map((w) => w.word)).toEqual(["TEASE", "VIVID"]);
    expect(wakeAllCovers(r.toWake, every)).toBe(false);
  });

  it("is all when the card's words are the only ones that need waking", () => {
    const r = runningWords([sleepyMatch, asleepMatch]);
    expect(wakeAllCovers(r.toWake, wordsToFeed([sleepyMatch, asleepMatch, word("PLAID")]))).toBe(true);
  });
});
