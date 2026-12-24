/**
 * What a player can do next, from their own bag, for the Today tab's "Your next steps".
 *
 * starl3xx: "the Today tab needs to guide the user in what actions are available for them... if I
 * have a word that's spelled but unstaked, I should see something that informs me of that and lets
 * me do it from the Today tab; same with rolling letters to uppercase in already-spelled words".
 *
 * Pure, so the rules are tested (tests/today-steps.test.ts). Feeding, the daily letter, and
 * unfinished reveals keep their own Today cards, so they aren't repeated here. Only the connected
 * wallet's words (`mine`) appear: a linked wallet's word can't be staked or rolled from here.
 */
import type { OwnedWord } from "./state";
import { claimCase, spellableNow } from "./state";
import type { Tier } from "@/lib/economy";
import { rarestFirstBy } from "@/lib/market/deals";

export type NextStep =
  | { kind: "rewards"; amount: number }
  | { kind: "stake"; word: string; earns: boolean }
  /** `cases`: each letter's case for the claim (claimCase: UPPERCASE first; any mix, decisions.md #17).
   *  `others`: how many more words the letters spell, each on its own. */
  | { kind: "spell"; word: string; cases: boolean[]; others: number }
  /** `level`: the stage a hit reaches (stageName names it); `odds`: this try's. */
  | { kind: "ascend"; word: string; level: number; odds: number }
  | { kind: "roll"; word: string; pos: number; letter: string; odds: number }
  | { kind: "start" };

export interface NextStepsInput {
  words: readonly OwnedWord[];
  claimables: readonly { amount: number }[];
  /** The connected wallet's own loose letters it can play, 26 counts each (spendLower / spendUpper: less what is on sale, decisions.md #115). */
  lower: number[];
  upper: number[];
  /**
   * Loose letters across the whole bag (every linked wallet). A player whose letters sit in another
   * wallet doesn't have an empty bag: the game wallet notice tells them where things are.
   */
  bagLetters?: number;
  /** Per-letter roll pity (A..Z) and the odds it gives. */
  pity: readonly number[];
  rollProb: (pity: number) => number;
  /**
   * Words another player owns (the world read), so "you can spell" never offers one: a claim of an
   * owned word reverts, and the Spell screen leaves them out too.
   */
  taken?: ReadonlySet<string>;
  /** The words a "spell" step may name: the words the game offers (decisions.md #111; the browser has no other list). */
  pool: readonly string[];
  /**
   * The player's words for sale in the Market (starl3xx: "Next steps shouldn't include Stake for
   * words that are listed"). Staking would end the listing, and a word on its way out isn't one to
   * spend rolls on, so neither step offers one.
   */
  forSale?: ReadonlySet<string>;
  /**
   * The player's wishlist (decisions.md #92): a wished word the letters spell comes first among
   * the words to claim, ahead of the ones with more UPPERCASE letters.
   */
  wished?: ReadonlySet<string> | null;
  /** The word ladder's top stage (0 or absent: no ladder to offer), a try's odds, and the game's tiers. */
  maxPrestigeLevel?: number;
  prestigeProb?: (level: number, pity: number) => number;
  tierOf?: (word: string) => Tier;
  /** Words with a paid try to finish: the mailbox offers that ("Finish"), so no new try is offered. */
  unfinishedAscents?: ReadonlySet<string>;
}

/** Most items per kind, so the card stays a short list and not the whole bag. */
const MAX = { stake: 3, roll: 2 } as const;

export function nextSteps(i: NextStepsInput): NextStep[] {
  const steps: NextStep[] = [];
  // A listed word gets no care steps: it's for sale (forSale above).
  const mine = i.words.filter((w) => w.mine && !i.forSale?.has(w.word));

  const rewards = i.claimables.reduce((a, c) => a + c.amount, 0);
  if (rewards > 0) steps.push({ kind: "rewards", amount: rewards });

  // Unstaked words: staking is what enters a word in the jackpot (and lets an UPPERCASE one earn).
  // Fully UPPERCASE words first: they also start earning.
  const unstaked = mine
    .filter((w) => !w.staked)
    .sort((a, b) => Number(b.upper.every(Boolean)) - Number(a.upper.every(Boolean)));
  for (const w of unstaked.slice(0, MAX.stake)) steps.push({ kind: "stake", word: w.word, earns: w.upper.every(Boolean) });

  // Words the loose letters spell right now, in any mix of cases, each letter UPPERCASE where the
  // bag has one (claimCase). The words using the most UPPERCASE letters come first: all five raised
  // is born earning, and the rest start closest to it. Each word is offered once (Bugbot on #119).
  const offered = new Set([...i.words.map((w) => w.word), ...(i.taken ?? [])]);
  const raised = (cases: boolean[]) => cases.filter(Boolean).length;
  // A wished word comes first of all (decisions.md #92): the player said it is the one they want.
  const wished = (w: string) => Number(!!i.wished?.has(w));
  const spells = spellableNow(i.lower, i.upper, offered, Infinity, i.pool)
    .map((word) => ({ word, cases: claimCase(word, i.upper) }))
    .sort((a, b) => wished(b.word) - wished(a.word) || raised(b.cases) - raised(a.cases)); // stable: dictionary order within a count
  // One row names the best word and counts the rest (starl3xx, 2026-12-23): two rows said the same thing.
  if (spells.length > 0) steps.push({ kind: "spell", ...spells[0], others: spells.length - 1 });

  // One finished word to take up the ladder (starl3xx, 2026-12-23: a word left this list once it was
  // staked and UPPERCASE, just when it can ascend): the best odds on its next try, then the rarest.
  // It comes before the rolls, or the rows shown first would seldom reach it.
  const { maxPrestigeLevel: top = 0, prestigeProb, tierOf } = i;
  if (prestigeProb) {
    const rarest = tierOf ? rarestFirstBy(tierOf) : () => 0;
    const [best] = mine
      .filter((w) => w.staked && w.upper.every(Boolean) && w.prestigeLevel < top && !i.unfinishedAscents?.has(w.word))
      .map((w) => ({ word: w.word, level: w.prestigeLevel + 1, odds: prestigeProb(w.prestigeLevel, w.prestigePity) }))
      .sort((a, b) => b.odds - a.odds || rarest(a.word, b.word));
    if (best) steps.push({ kind: "ascend", ...best });
  }

  // Letters to raise inside words: staked words first (they earn once fully UPPERCASE), then the
  // closest to done. In each word, the lowercase letter with the best odds (pity is per letter).
  const raisable = mine
    .filter((w) => !w.upper.every(Boolean))
    .sort((a, b) => Number(b.staked) - Number(a.staked) || b.upper.filter(Boolean).length - a.upper.filter(Boolean).length);
  for (const w of raisable.slice(0, MAX.roll)) {
    const b = letterToRaise(w, i.pity, i.rollProb);
    if (b) steps.push({ kind: "roll", word: w.word, pos: b.pos, letter: w.word[b.pos].toUpperCase(), odds: b.odds });
  }

  // An empty bag: nothing above applies, so point at the start.
  const letters = i.lower.reduce((a, b) => a + b, 0) + i.upper.reduce((a, b) => a + b, 0);
  if (i.words.length === 0 && letters === 0 && (i.bagLetters ?? 0) === 0) steps.push({ kind: "start" });

  return steps;
}

/**
 * The letter in a word to raise next: its lowercase letter with the best roll odds (pity is per
 * letter), the leftmost on a tie, or null when every letter is raised. Next steps offers it, and
 * the word sheet's earnings row opens its roll (earningsRowTarget), so both name the same letter.
 */
export function letterToRaise(
  w: Pick<OwnedWord, "word" | "upper">,
  pity: readonly number[],
  rollProb: (pity: number) => number,
): { pos: number; odds: number } | null {
  let best: { pos: number; odds: number } | null = null;
  for (let pos = 0; pos < w.word.length; pos++) {
    if (w.upper[pos]) continue;
    const odds = rollProb(pity[w.word.toUpperCase().charCodeAt(pos) - 65] ?? 0);
    if (!best || odds > best.odds) best = { pos, odds };
  }
  return best;
}
