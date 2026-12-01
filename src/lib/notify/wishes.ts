/**
 * The wishlist alert (decisions.md #92; starl3xx, 2026-11-30: "Start with the first two", and of
 * its choice in the profile, "Own reminder, on"): a word on the player's wishlist is for sale on
 * the Market ("NIGHT is for sale on the Market, for 12.5M $WORD. It's on your wishlist."), or the
 * one letter that finishes it is ("A g is for sale on the Market, from 1.2M $WORD. It finishes
 * NIGHT, a word on your wishlist."). Kind `wish`, ON by default: the player picked the words.
 *
 * It has to be TRUE when it arrives, so it is worked out as the Market works it out:
 *   - **A word for sale** is one the Market's board shows now (lib/market/wordBoard: its order can
 *     fill, its seller holds it, approved), sold by somebody else (never one of the player's own
 *     wallets). The cheapest listing of the word.
 *   - **A letter for sale** is the deal alert's own pick (lib/notify/deals `rankedDeals`: one
 *     wallet's letters, never a letter the player holds elsewhere, either case, only from somebody
 *     else), over the player's wished words that nobody owns.
 *   - A word for sale comes before a letter (it is the word itself), each in the wishlist's order.
 *
 * It must not nag, and it is the deal alert's twin: one wishlist alert a day at most
 * (`wish-day`), the same word for sale once a week (`wish-seen`), and the same letter for the same
 * word once a week under the DEAL alert's mark (`deal-seen`, `dealMark`): this alert runs first,
 * so a player who has both never hears of one letter for one word twice. A mark is taken before
 * the send and given back when the alert reached nobody (`tellWishes`), as the deal alert does.
 *
 * PRIVATE: the wishlist is read on the server only, and this alert goes only to the player's own
 * channels. It is never kept as a mailbox note (lib/inbox/notes: notes are public).
 */
import type { Tier } from "@/lib/economy";
import type { LetterBook } from "@/lib/market/types";
import { DEAL_AGAIN_SECONDS, DEAL_DAILY_SECONDS, dealMark, rankedDeals, type DealPick } from "./deals";
import { wishLetterAlert, wishWordAlert } from "./templates";
import type { PlayerNote } from "./players";
import { fmtWord } from "@/lib/wordAmount";

/** How long before the same word for sale may be told again: the deal alert's week. */
export const WISH_AGAIN_SECONDS = DEAL_AGAIN_SECONDS;
/** One wishlist alert a day: the deal alert's day. */
export const WISH_DAILY_SECONDS = DEAL_DAILY_SECONDS;

/** A word for sale on the Market, as the board serves it (lib/market/wordBoard). */
export interface WishListing {
  word: string;
  maker: string;
  /** whole $WORD */
  price: number;
}

export type WishPick = { kind: "word"; word: string; price: number } | ({ kind: "letter" } & DealPick);

/** A pick's throttle mark: a word for sale under `wish-seen`, a letter under the deal alert's `deal-seen`. */
export const wishMark = (p: WishPick): { kind: "wish-seen" | "deal-seen"; mark: string } =>
  p.kind === "word" ? { kind: "wish-seen", mark: `word:${p.word}` } : { kind: "deal-seen", mark: dealMark(p) };

/**
 * One player's picks, best first: their wished words for sale (the cheapest listing of each), then
 * the letters that finish a wished word nobody owns. `wished` is newest first, as the player made
 * it; `unclaimed` every released word nobody owns.
 */
export function wishPicks(a: {
  wished: readonly string[];
  wallets: readonly { wallet: string; letters: readonly number[] }[];
  unclaimed: ReadonlySet<string>;
  book: Readonly<Record<number, LetterBook>>;
  board: readonly WishListing[];
  isMine: (maker: string) => boolean;
  tierOf?: (word: string) => Tier;
}): WishPick[] {
  const wished = a.wished.map((w) => w.toUpperCase());
  const set = new Set(wished);
  const place = (w: string) => wished.indexOf(w);
  const cheapest = new Map<string, number>();
  for (const l of a.board) {
    const w = l.word.toUpperCase();
    if (!set.has(w) || a.isMine(l.maker)) continue;
    if (!cheapest.has(w) || l.price < cheapest.get(w)!) cheapest.set(w, l.price);
  }
  const words: WishPick[] = [...cheapest]
    .sort(([x], [y]) => place(x) - place(y))
    .map(([word, price]) => ({ kind: "word", word, price }));
  const open = wished.filter((w) => a.unclaimed.has(w));
  const letters: WishPick[] = open.length === 0 ? [] : rankedDeals(a.wallets, open, a.book, a.isMine, a.tierOf, set).map((d) => ({ kind: "letter", ...d }));
  return [...words, ...letters];
}

/** A wishlist alert's message, with the mark that keeps it to once a week. */
export interface WishNote extends PlayerNote {
  mark: { kind: "wish-seen" | "deal-seen"; mark: string };
}

export function wishNote(account: string, pick: WishPick, day: number): WishNote {
  const a = account.toLowerCase();
  if (pick.kind === "word") {
    // the account is its first wallet: Farcaster is found through it
    return { account: a, wallet: a, note: wishWordAlert(pick, day), facts: [["Word", pick.word], ["For", `${fmtWord(pick.price)} $WORD`]], mark: wishMark(pick) };
  }
  return {
    account: a,
    wallet: pick.wallet,
    note: wishLetterAlert(pick, day),
    facts: [["Letter", pick.letter], ["From", `${fmtWord(pick.from)} $WORD`], ["Finishes", pick.word]],
    mark: wishMark(pick),
  };
}

type MarkClaim = "claimed" | "taken" | "unavailable";

export interface WishDeps {
  /** Each account that keeps the alert on, with its wished words, newest first. */
  wishes: ReadonlyMap<string, readonly string[]>;
  walletsOf: (account: string) => string[];
  accountOf: (address: string) => string;
  /** Each wallet's 52 letter counts (lib/onchain/reads `readWalletBalances`). */
  lettersOf: (wallets: readonly string[]) => Promise<Record<string, readonly number[]>>;
  /** Every released word nobody owns. */
  unclaimed: ReadonlySet<string>;
  book: Readonly<Record<number, LetterBook>>;
  board: readonly WishListing[];
  tierOf?: (word: string) => Tier;
  marks: {
    claimDay: (account: string) => Promise<MarkClaim>;
    releaseDay: (account: string) => Promise<void>;
    claim: (account: string, kind: "wish-seen" | "deal-seen", mark: string) => Promise<MarkClaim>;
    release: (account: string, kind: "wish-seen" | "deal-seen", mark: string) => Promise<void>;
  };
}

/**
 * Today's notes: for each player with a wish not alerted today, the best pick they weren't told of
 * this week. Each note's two marks are held when it returns; `tellWishes` gives them back for an
 * alert that reaches nobody. `dry` picks without marking.
 */
export async function wishNotes(deps: WishDeps, day: number, opts: { dry?: boolean } = {}): Promise<WishNote[]> {
  const accounts = [...deps.wishes.keys()].map((a) => a.toLowerCase()).filter((a, i, all) => all.indexOf(a) === i);
  if (accounts.length === 0) return [];
  const letters = await deps.lettersOf(accounts.flatMap((a) => deps.walletsOf(a)));
  const notes: WishNote[] = [];
  players: for (const account of accounts) {
    const wished = deps.wishes.get(account) ?? [];
    if (wished.length === 0) continue;
    const wallets = deps.walletsOf(account).flatMap((w) => (letters[w.toLowerCase()] ? [{ wallet: w, letters: letters[w.toLowerCase()] }] : []));
    const isMine = (maker: string) => deps.accountOf(maker).toLowerCase() === account;
    const picks = wishPicks({ wished, wallets, unclaimed: deps.unclaimed, book: deps.book, board: deps.board, isMine, tierOf: deps.tierOf });
    if (picks.length === 0) continue;
    if (opts.dry) {
      notes.push(wishNote(account, picks[0], day));
      continue;
    }
    const today = await deps.marks.claimDay(account);
    // No mark table, or a failed write: an alert that can't be throttled isn't sent.
    if (today === "unavailable") break;
    if (today === "taken") continue;
    for (const pick of picks) {
      const m = wishMark(pick);
      const claim = await deps.marks.claim(account, m.kind, m.mark);
      if (claim === "taken") continue; // told this week already: the next best
      if (claim === "unavailable") {
        await deps.marks.releaseDay(account);
        break players;
      }
      notes.push(wishNote(account, pick, day));
      continue players;
    }
    // every pick was told this week: today is not used up
    await deps.marks.releaseDay(account);
  }
  return notes;
}

/**
 * Pick, tell, and settle the marks, as the deal alert does: a note that reached nobody gives both
 * its marks back, so the next run can tell it. Never throws for a failed send.
 */
export async function tellWishes(
  deps: WishDeps & { tell: (notes: readonly WishNote[]) => Promise<ReadonlySet<string>> },
  day: number,
  opts: { dry?: boolean } = {},
): Promise<{ notes: WishNote[]; told: number }> {
  const notes = await wishNotes(deps, day, opts);
  if (opts.dry || notes.length === 0) return { notes, told: 0 };
  let reached: ReadonlySet<string> = new Set();
  try {
    reached = await deps.tell(notes);
  } catch {
    // nobody was reached: every mark goes back below
  }
  for (const n of notes) {
    if (reached.has(n.account)) continue;
    await deps.marks.release(n.account, n.mark.kind, n.mark.mark);
    await deps.marks.releaseDay(n.account);
  }
  return { notes, told: notes.filter((n) => reached.has(n.account)).length };
}
