/**
 * Which of a player's words are in the running, which are not and why, and what one tap would put
 * them back in: the Jackpot page's "Your words in the running" and its bounty half's matching words
 * (components/game/RunningWords). The two ask one question, since the jackpot and the bounty count
 * the same words: staked, and not asleep (Jackpot.resolve; the keeper's bounty leaves).
 *
 * starl3xx, 2026-11-29: "the words below could also show words that *aren't* in the running,
 * dimmed, and let users act on them if it's easy to make them jackpot-eligible".
 *
 * Pure, so the rules are tested (tests/running-words.test.ts). The verbs follow the contracts, as
 * Today's next steps do (todaySteps.ts): only the connected wallet stakes its own words, and it
 * wakes its own and those it is a caretaker of (`wordsToFeed`). A word for sale is never offered a
 * stake (staking would end the listing).
 */
import { hunger, type Hunger, type OwnedWord } from "./state";
import { wordsToFeed } from "./feedAll";

/** Why a word is out of the running. */
export type OutWhy =
  /** staked, and asleep: waking it puts it back in */
  | "asleep"
  /** the connected wallet's, and not staked: staking it puts it in (and if it is asleep too, waking it after) */
  | "unstaked"
  /** for sale in the Market, so not staked; nothing to offer here */
  | "forSale"
  /** in another of the player's wallets, which has to sign for it */
  | "away";

export interface Running {
  /** Staked and awake (a sleepy word still counts), in the order given. */
  in: OwnedWord[];
  /** Of `in`, the sleepy ones: still in, until they fall asleep. */
  sleepy: OwnedWord[];
  /** The rest, each with why: asleep first (one tap), then unstaked, for sale, and elsewhere. */
  out: { word: OwnedWord; why: OutWhy }[];
  /** What "Wake" wakes: every staked word this wallet may wake that isn't awake (`wordsToFeed`). */
  toWake: OwnedWord[];
  /** What "Stake" is offered for: the connected wallet's own unstaked words, none of them for sale. */
  toStake: OwnedWord[];
}

const OUT_ORDER: Record<OutWhy, number> = { asleep: 0, unstaked: 1, forSale: 2, away: 3 };

export function runningWords(
  words: readonly OwnedWord[],
  opts: { forSale?: ReadonlySet<string>; hungerOf?: (w: OwnedWord) => Hunger } = {},
): Running {
  const hungerOf = opts.hungerOf ?? ((w: OwnedWord) => hunger(w));
  // jackpotEligible's rule (state.tsx), asked through the caller's hunger as the Bag's filters are
  const inRunning = words.filter((w) => w.staked && hungerOf(w) !== "hungry");
  const counted = new Set(inRunning);
  const out: Running["out"] = [];
  for (const w of words) {
    if (counted.has(w)) continue;
    let why: OutWhy;
    if (w.staked) why = w.mine || w.care ? "asleep" : "away";
    else if (opts.forSale?.has(w.word)) why = "forSale";
    else why = w.mine ? "unstaked" : "away";
    out.push({ word: w, why });
  }
  out.sort((a, b) => OUT_ORDER[a.why] - OUT_ORDER[b.why]); // stable: the given order within a reason
  // only these words: the bounty's half passes its matching words, and wakes only those
  const toWake = wordsToFeed(words, hungerOf);
  return {
    in: inRunning,
    sleepy: inRunning.filter((w) => hungerOf(w) === "peckish"),
    out,
    toWake,
    toStake: out.filter((o) => o.why === "unstaked").map((o) => o.word),
  };
}
