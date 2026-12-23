/**
 * Who is in this week's bounty now, and about what a word would get (a player in the Telegram
 * group, 2026-12-23: "any idea how many have participated in bounty this week to estimate the
 * share?"). The bot's `/bounty` and the Jackpot page's bounty card both say it, in these words.
 *
 * The weights are the keeper's own (`bountyWeight`, lib/keeper/shares) and come with the shared
 * world, a minute or so old. Every amount is an ESTIMATE: the pool grows with each fee, and the
 * split is made from the words as the week closes. Pure and safe for the browser.
 */
import { TIER_WEIGHT } from "./economy";
import { DEFAULT_PARAMS } from "./params";
import { fmtWord } from "./wordAmount";

export interface BountyField {
  /** The week (`currentBountyPeriod`) and its theme (an index in `THEMES`) this was counted for. */
  period: number;
  theme: number;
  /** Each word that would be paid if the week ended now, and its weight. */
  weights: Record<string, number>;
  /** How many players hold them: a player's linked wallets count once. */
  players: number;
}

export function bountyFieldOf(o: {
  period: number;
  theme: number;
  /** Every word's bounty weight, whatever the theme (0: unstaked or asleep). */
  weights: Readonly<Record<string, number>>;
  owners: Readonly<Record<string, string>>;
  matches: (word: string) => boolean;
  accountOf: (address: string) => string;
}): BountyField {
  const inIt = Object.entries(o.weights).filter(([word, weight]) => weight > 0 && o.matches(word));
  return {
    period: o.period,
    theme: o.theme,
    weights: Object.fromEntries(inIt),
    players: new Set(inIt.map(([word]) => o.accountOf(o.owners[word]).toLowerCase())).size,
  };
}

/** The field, if it was counted for this week and this theme: a kept world can outlive its week. */
export function currentField(field: BountyField | null | undefined, period: number, theme: number): BountyField | null {
  return field && field.period === period && field.theme === theme ? field : null;
}

const sum = (ns: readonly number[]) => ns.reduce((a, n) => a + n, 0);

/** What `mine` (words already in) would get of `pot` if the week ended now. */
export function shareOf(field: BountyField, pot: number, mine: readonly string[]): number {
  const total = sum(Object.values(field.weights));
  return total > 0 ? (pot * sum(mine.map((w) => field.weights[w] ?? 0))) / total : 0;
}

/** What one Common word that isn't in yet would get if it joined and the week ended now. */
export function nextCommonShare(field: BountyField, pot: number): number {
  const w = TIER_WEIGHT.Common ** DEFAULT_PARAMS.bounty.rarityWeight;
  return (pot * w) / (sum(Object.values(field.weights)) + w);
}

/**
 * The two lines: how many words and players are in, then what the reader's own words would get, or,
 * with none in (and always from the bot, which answers a whole group), what a Common word would.
 * `pot` null (unread) or empty: no amount.
 */
export function bountyFieldText(field: BountyField, pot: number | null, mine: readonly string[] = [], unit = "$WORD"): string[] {
  const n = Object.keys(field.weights).length;
  const lines = [
    n === 0
      ? "No matching word is in yet."
      : `${n.toLocaleString("en-US")} ${n === 1 ? "word" : "words"} from ${field.players.toLocaleString("en-US")} ${field.players === 1 ? "player" : "players"} ${n === 1 ? "is" : "are"} in so far.`,
  ];
  if (pot === null || pot <= 0) return lines;
  const yours = mine.filter((w) => field.weights[w] > 0);
  const who = yours.length === 0 ? `${n === 0 ? "one" : "one more"} Common word` : yours.length === 1 ? "your word" : `your ${yours.length} words`;
  const amount = yours.length === 0 ? nextCommonShare(field, pot) : shareOf(field, pot, yours);
  lines.push(`If the week ended now, ${who} would get about ${fmtWord(amount)} ${unit}.`);
  return lines;
}
