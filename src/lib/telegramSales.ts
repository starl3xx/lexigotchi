/**
 * The beta group's post when something sells on the Market (starl3xx, 2026-12-17: "is the
 * Telegram bot set up for word and letter sales in the market? there should probably be a cap on
 * letter sales (like only sales over a certain USD amount) so it's not spammy"; decisions.md #137):
 * a post from @lexigotchi_bot within minutes of the sale (`/api/cron/telegram-sales`, every five
 * minutes).
 *
 *   🏷️ Market sale
 *   ---------------
 *   Someone just bought CRANE, a Common word, for 10.00M test $WORD.
 *   Someone just bought 4 × Q and z for 1.80M test $WORD.
 *
 * - **One post per transaction.** A buyer who takes several listings in one send is one post: its
 *   words on one line, its letters on the next (`saleTxs`).
 * - **Words always, letters from a floor** (the owner's picks the same day: "Post every word sale",
 *   letters from "$5"). Each kind has its own floor in US dollars, set in the console
 *   (lib/telegramSaleSettings), and it is measured on the transaction's TOTAL for that kind at
 *   $WORD's value now (`readOnchainWordPrice`, the price keeper's own read; on the test build that
 *   is test $WORD at real $WORD's value, as the game's "≈$" figures are, decisions.md #80). A part
 *   under its floor is left out; a transaction with no part over its floor is not posted.
 * - **A floor that can't be measured is never "under it"** (unknown is not no): when $WORD's value
 *   can't be read, a transaction that needs it is held, unmarked, and tried again next run while it
 *   is fresh. A floor of 0 needs no value.
 * - **It names NOBODY**, as the big-buy post doesn't (the owner's pick: "Nobody"): a buyer and a
 *   seller are addresses, and a purchase is theirs. The seller already gets their own receipt
 *   (lib/notify/sold.ts). A sale between two wallets of one account is no sale, and isn't posted.
 * - **No dollar figure, and never the word "price"** (docs/messaging.md): the post gives (test)
 *   $WORD, as the move and big-buy posts do. The dollars are only the console's floor.
 * - **The word's rarity is the game's** (`tierWith`, with the collab layer); when the collab sets
 *   can't be read, the post leaves the rarity out rather than guess it.
 * - **Only a fresh sale** (`SALE_WINDOW_S`, by when it was made onchain): one the game recorded late
 *   (the keeper's daily pass, for a day nobody opened the Market) is never posted late.
 * - **House copy rules** (tests/telegram-sales.test.ts): curly apostrophes, no em dashes.
 */
import type { Tier } from "./economy";
import type { SaleRow } from "./db/market";
import { letterLabel } from "./market/deals";
import { NETWORK } from "./onchain/network";
import type { SaleAlertSettings } from "./telegramSaleSettings";
import { fmtWord } from "./wordAmount";

/** Where the console keeps the settings, and where the bot keeps its posts of the last 24 hours. */
export const SETTINGS_KEY = "telegram.sales.settings";
export const POSTS_KEY = "telegram.sales.posts";

/** Each sale's send-once mark in `reminder_marks`: the group's, one per transaction. */
export const SALE_MARK = { account: "telegram:group", kind: "market-sale" } as const;

/**
 * How old a sale may be and still be posted, in seconds: wider than the check's cadence (five
 * minutes) several times over, so a run or two that fail lose nothing; narrow enough that "just"
 * stays true.
 */
export const SALE_WINDOW_S = 30 * 60;

/**
 * The most sale posts one run sends; the rest are still fresh at the next run, five minutes on.
 * High enough that the runs every sale is SURE to get can post the most a day may hold
 * (`SALE_ALERT_LIMITS.perDay.max`), so a sale the day's limit has room for never ages out of the
 * window waiting its turn (Bugbot on #623, twice). A window of half an hour holds six runs, but
 * count four: a sale recorded just after a run's read misses that run, and Vercel's cron starts
 * late at times. Telegram takes about 20 messages a minute in a group, so 12 at once is safe. The
 * day's limit is what keeps the group quiet.
 */
export const SALES_PER_RUN = 12;

/**
 * No new post is started this long after a run began (counted from the route's first line, so the
 * reads before the first post count too). The route's `maxDuration` must hold the last one started
 * at its worst: its mark, and a send that Telegram refuses with the icon and is tried once more,
 * each try up to 10 s. A run stopped after claiming a mark and before its post would lose that sale
 * for good. `tests/telegram-sales.test.ts` holds the sum.
 */
export const SALE_RUN_BUDGET_MS = 30_000;

const DAY_S = 24 * 60 * 60;
const WEI = 10n ** 18n;
const lower = (a: string) => a.toLowerCase();

/** One transaction's sales, as the post tells them. Amounts are what the buyer paid, whole $WORD. */
export interface SaleTx {
  txHash: string;
  /** When its first fill was made onchain. */
  soldAt: Date;
  words: { word: string; amount: number }[];
  /** One entry per letter id, its fills added up. */
  letters: { letterId: number; qty: number; amount: number }[];
}

/**
 * The recorded fills grouped by transaction, oldest first. A fill between two wallets of one
 * account is left out (the player moved it to themself), and so is a transaction left with nothing.
 * Pure.
 */
export function saleTxs(
  rows: readonly Pick<SaleRow, "txHash" | "logIndex" | "soldAt" | "kind" | "seller" | "buyer" | "word" | "letterId" | "qty" | "priceWei">[],
  accountOf: (address: string) => string,
): SaleTx[] {
  const byTx = new Map<string, SaleTx>();
  const sorted = [...rows].sort((a, b) => a.soldAt.getTime() - b.soldAt.getTime() || a.logIndex - b.logIndex);
  for (const r of sorted) {
    if (lower(accountOf(r.seller)) === lower(accountOf(r.buyer))) continue;
    const tx = byTx.get(r.txHash) ?? { txHash: r.txHash, soldAt: r.soldAt, words: [], letters: [] };
    const amount = Number(BigInt(r.priceWei) / WEI);
    if (r.kind === "word" && r.word) {
      tx.words.push({ word: r.word.toUpperCase(), amount });
    } else if (r.kind === "letter" && r.letterId !== null && r.letterId !== undefined) {
      const same = tx.letters.find((l) => l.letterId === r.letterId);
      if (same) {
        same.qty += r.qty;
        same.amount += amount;
      } else tx.letters.push({ letterId: r.letterId, qty: r.qty, amount });
    } else continue;
    byTx.set(r.txHash, tx);
  }
  return [...byTx.values()];
}

const total = (items: readonly { amount: number }[]) => items.reduce((a, i) => a + i.amount, 0);

/** Whether this transaction's post needs $WORD's value: a kind that is on, sold here, with a floor above 0. */
export function needsValue(tx: SaleTx, s: SaleAlertSettings): boolean {
  return (s.words && tx.words.length > 0 && s.wordMinUsd > 0) || (s.letters && tx.letters.length > 0 && s.letterMinUsd > 0);
}

/** What the post for one transaction holds, or why there is none. */
export type SaleCall =
  | { post: true; words: SaleTx["words"]; letters: SaleTx["letters"] }
  /** "off": nothing sold here is a kind the console posts. "below": every part is under its floor. "unpriced": a floor couldn't be measured, so it waits. */
  | { post: false; why: "off" | "below" | "unpriced" };

/**
 * The call on one transaction (pure). `wordUsd`: one whole $WORD in US dollars now, or null when it
 * couldn't be read. Each kind is measured on its total in the transaction; a part under its floor
 * is left out of the post. A floor that can't be measured holds the whole transaction: its mark is
 * one per transaction, so a part posted now could never be posted later.
 */
export function saleCall(tx: SaleTx, s: SaleAlertSettings, wordUsd: number | null): SaleCall {
  const part = <T extends { amount: number }>(on: boolean, items: T[], floorUsd: number): T[] | "below" | "unpriced" | null => {
    if (!on || items.length === 0) return null;
    if (floorUsd === 0) return items;
    if (wordUsd === null || !Number.isFinite(wordUsd) || wordUsd <= 0) return "unpriced";
    return total(items) * wordUsd >= floorUsd ? items : "below";
  };
  const words = part(s.words, tx.words, s.wordMinUsd);
  const letters = part(s.letters, tx.letters, s.letterMinUsd);
  if (words === "unpriced" || letters === "unpriced") return { post: false, why: "unpriced" };
  const w = Array.isArray(words) ? words : [];
  const l = Array.isArray(letters) ? letters : [];
  if (w.length === 0 && l.length === 0) return { post: false, why: words === null && letters === null ? "off" : "below" };
  return { post: true, words: w, letters: l };
}

/** The heading: 15 hyphens in SF Pro for "🏷️ Market sale" (measured 2026-12-17 as the others were: bold, about the label's width). */
export const SALE_HEADING = { label: "Market sale", rule: 15 } as const;

/** "a", "a and b", "a, b, and c". */
function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/**
 * The post for one transaction (pure). `tierOf`: the game's tier for a word, or null when it can't
 * be told (the rarity is then left out). `testnet`: the test build, whose $WORD is test $WORD.
 */
export function salePost(
  sale: Pick<SaleTx, "words" | "letters">,
  opts: { tierOf: ((word: string) => Tier) | null; testnet: boolean },
): { text: string; bold: { offset: number; length: number }[] } {
  const unit = opts.testnet ? "test $WORD" : "$WORD";
  const amount = (n: number) => `${fmtWord(n)} ${unit}`;
  const lines: string[] = [];
  if (sale.words.length === 1) {
    const { word } = sale.words[0];
    const tier = opts.tierOf?.(word);
    const which = tier ? `, ${/^[AEIOU]/.test(tier) ? "an" : "a"} ${tier} word,` : "";
    lines.push(`Someone just bought ${word}${which} for ${amount(sale.words[0].amount)}.`);
  } else if (sale.words.length > 1) {
    lines.push(`Someone just bought ${listOf(sale.words.map((w) => w.word))} for ${amount(total(sale.words))}.`);
  }
  if (sale.letters.length > 0) {
    const one = sale.letters.length === 1 && sale.letters[0].qty === 1;
    const what = one ? `the letter ${letterLabel(sale.letters[0].letterId)}` : listOf(sale.letters.map((l) => (l.qty === 1 ? letterLabel(l.letterId) : `${l.qty} × ${letterLabel(l.letterId)}`)));
    lines.push(`Someone just bought ${what} for ${amount(total(sale.letters))}.`);
  }
  const head = "🏷️ ";
  return {
    text: `${head}${SALE_HEADING.label}\n${"-".repeat(SALE_HEADING.rule)}\n${lines.join("\n")}`,
    bold: [{ offset: head.length, length: SALE_HEADING.label.length }],
  };
}

/** The bot's sale posts of the 24 hours before `nowS`, from what is stored (unix seconds). */
export function postsInDay(stored: unknown, nowS: number): number[] {
  const s = (stored && typeof stored === "object" ? stored : null) as Record<string, unknown> | null;
  const posts = s && Array.isArray(s.posts) ? s.posts : [];
  return posts.filter((p): p is number => typeof p === "number" && Number.isFinite(p) && p > nowS - DAY_S && p <= nowS);
}

/** The test build: its $WORD is test $WORD. */
export const testnetGame = (): boolean => NETWORK.isTestnet;
