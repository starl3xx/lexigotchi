/**
 * The Dictionary's list (decisions.md #31): which words show, and in what order. Pure, so the
 * screen and the tests agree.
 *
 * - **Closest first** puts the words the player can spell on top, then one letter away, then two,
 *   and so on; within the same distance the rarest word comes first, so "one away" opens on the
 *   Mythic word that needs a single letter. A letter in another of the player's wallets is a move,
 *   which is closer than a mint, so those words sit between "can spell" and "one away". Words that
 *   can't be spelled at all (someone has them) come after, the ones for sale first.
 * - **The quick filters count only unclaimed words:** "Can spell" is exactly Spell's list.
 * - **"Only needs a q"** (the `letter` filter) is the Market's link: the words one more of that
 *   letter finishes, by lib/wordNeed's `finishingLetter`, the rule the Market counted them with
 *   (decisions.md #32). So "and 45 more words" in the Market lands on those 46 cards.
 * - Distances are null when there is nothing to count (no letters, or the owners aren't known):
 *   then the list is A to Z and the distance filters match nothing.
 * - **A set** (`set`) narrows the list to one set's words, under every other filter (the owner,
 *   2026-11-28: "Dictionary needs Sets filter"). A held-back word is never in the list, with ONE
 *   exception: the words of the chosen set when that set is REVEALED (`ahead`). Those are public
 *   (the Sets section above names them) and are drawn as its box draws them, counted but never
 *   claimable. The game's list (`words`) is the words on offer plus those public words, never the
 *   whole dictionary (decisions.md #111), so a word of a set nobody has seen can't show this way. They are never counted as open: not
 *   as spellable, one or two away, finished by a letter, or unclaimed.
 * - **This week's bounty** (`bounty`, the theme's own test) narrows the list the same way, under
 *   every other filter, and the quick filters count under it (starl3xx, 2026-11-30).
 * - **The search** matches anywhere in the word, or, with a `?` or `_` in it, letters in place
 *   (`fitsPattern`: "?a??e").
 */
import { WORDS } from "./dictionary";
import { RANKED_WORDS, TIERS, wordTier, type Tier } from "./economy";
import { finishingLetter, type Distance } from "./wordNeed";

/**
 * - `mine`: in the player's bag (its card opens). `mineAway`: theirs, in a linked wallet the bag
 *   doesn't hold. `sale`: someone's, and listed in the Market. `taken`: someone's, not for sale.
 * - `open`: nobody's. `unknown`: the owners aren't known yet.
 * - `held`: nobody's, and nobody can claim it yet: it is held back in a reserved set that hasn't
 *   unlocked (decisions.md, "Reserved word sets"). Never `open`, so no screen offers it.
 */
export type EntryStatus = "mine" | "mineAway" | "sale" | "taken" | "open" | "unknown" | "held";
/** What is known about who has the words, when a word's status is worked out. */
export interface WordHolders {
  /** the words in the player's bag */
  owned: ReadonlySet<string>;
  /** each claimed word's owner, from the world read (absent until it answers) */
  owners?: Readonly<Record<string, string>>;
  /** the player's wallets, as the world read writes them */
  wallets: ReadonlySet<string>;
  /** every word on the Market's board, and whether its seller is the player */
  listed: ReadonlyMap<string, boolean>;
  /** the world read has answered: an absent owner means nobody, not "not known yet" */
  ownersKnown: boolean;
  /** the words held back in sets that haven't unlocked (absent while that isn't known) */
  held?: ReadonlySet<string> | null;
  /**
   * The words the game offers now (GET /api/dictionary/words; decisions.md #111). A word nobody
   * holds that isn't in it is held back. Null: not known yet, so no word nobody holds is `open`.
   * Left out (undefined) only by a caller with no such list to ask: then it isn't asked.
   */
  offered?: ReadonlySet<string> | null;
}

/**
 * Who has a word. **A word on the Market's board belongs to its seller, whatever the world read
 * says** (decisions.md #32): the board is read live, and a listing shows only while its seller
 * holds the word, while the world is a minute old. So the board is asked first:
 * - a word claimed and listed in the last minute would read as unclaimed, with a price on it in the
 *   Market, and Spell would offer a claim that reverts;
 * - a word that changed hands and was listed again would read as its previous owner's: one the
 *   player just sold, as "theirs, in a linked wallet" (Bugbot on #224);
 * - the practice stall's sellers are in no world read at all.
 * A word of unknown owner is never `open`: nothing is promised until the owners are known.
 */
export function entryStatus(word: string, k: WordHolders): EntryStatus {
  if (k.owned.has(word)) return "mine";
  const sellerIsPlayer = k.listed.get(word);
  if (sellerIsPlayer !== undefined) return sellerIsPlayer ? "mineAway" : "sale";
  const owner = k.owners?.[word];
  if (owner) return k.wallets.has(owner) ? "mineAway" : "taken";
  // Asked after the owners: a word somebody held before it was put in a set is still theirs.
  if (k.held?.has(word)) return "held";
  // Not offered: held back (decisions.md #111). Not known yet: nothing is promised.
  if (k.offered === null) return "unknown";
  if (k.offered && !k.offered.has(word)) return "held";
  return k.ownersKnown ? "open" : "unknown";
}

/** Someone has this word, so a claim of it reverts: another player, a seller, or another wallet of the player's. */
export const isTaken = (status: EntryStatus): boolean => status === "taken" || status === "sale" || status === "mineAway";

/** A claim of this word can't go through: someone has it, or it is held back and not available yet. */
export const cantClaim = (status: EntryStatus): boolean => isTaken(status) || status === "held";

export type DictSort = "closest" | "az";
export type DictFilter = "all" | "can" | "one" | "two" | "letter" | "unclaimed" | "claimed" | "wished";

export const DICT_SORTS: readonly DictSort[] = ["closest", "az"];

export interface DictQuery {
  /** what the player typed; matches anywhere in the word */
  query: string;
  tier: Tier | "All";
  filter: DictFilter;
  sort: DictSort;
  /** The letter (0-25) the `letter` filter asks about; counted whenever it is set. */
  letter?: number | null;
  /** One set's words, or null for every word. `ahead`: the set is revealed and not yet unlocked. */
  set?: SetPick | null;
  /** This week's bounty theme's test (lib/themes), or null (or absent) for every word. */
  bounty?: ((word: string) => boolean) | null;
  /**
   * The player's wishlist (decisions.md #92): the `wished` filter shows exactly these words, and
   * "Closest first" puts a wished word ahead of every other word as close.
   */
  wished?: ReadonlySet<string> | null;
}

/** The set a list is narrowed to: its words, and whether it is a revealed set (its words held back). */
export interface SetPick {
  words: ReadonlySet<string>;
  ahead: boolean;
}

export interface DictList {
  /** every word that matches, in order (the screen shows a page at a time) */
  words: string[];
  /** unclaimed words under the search and the rarity, by distance: the quick filters' counts (`letter`: the words `q.letter` finishes) */
  counts: { can: number; one: number; two: number; letter: number };
  /**
   * The other quick filters' counts, under the same search, rarity, set, and bounty: every word
   * the list could show (`all`), nobody's (`unclaimed`), and someone's (`claimed`). Whether the
   * owners are known is the screen's to ask: before they are, nothing is `unclaimed`. `wished`:
   * the player's wished words among them (the Wishlist chip).
   */
  totals: { all: number; unclaimed: number; claimed: number; wished: number };
}

/**
 * The search as letters in place (starl3xx, 2026-11-30: "Yes, ? is a blank"): a query with a `?`
 * or `_` in it is read from the word's first letter, each `?` or `_` any letter, so "?a??e" finds
 * the words with a as their second letter and e as their fifth, and "?a" (half typed) those with a
 * second. Any other query matches anywhere in the word, as before. `query` is upper case and trimmed.
 */
export const isPattern = (query: string): boolean => /[?_]/.test(query);
export function fitsPattern(word: string, pattern: string): boolean {
  if (pattern.length > word.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c !== "?" && c !== "_" && c !== word[i]) return false;
  }
  return true;
}
/** The letters a pattern puts in place, in order: what the screen says under the search. */
export function patternLetters(query: string): { letter: string; place: number }[] {
  const p = query.trim().toUpperCase();
  if (!isPattern(p)) return [];
  return [...p].flatMap((c, i) => (c === "?" || c === "_" ? [] : [{ letter: c.toLowerCase(), place: i + 1 }]));
}

/** Higher = rarer. */
const RANK = new Map(RANKED_WORDS.map((r) => [r.word, r.rank]));
const TIER_INDEX = Object.fromEntries(TIERS.map((t, i) => [t.name, i])) as Record<Tier, number>;
const CLAIMED: ReadonlySet<EntryStatus> = new Set<EntryStatus>(["mine", "mineAway", "sale", "taken"]);
const AFTER: Partial<Record<EntryStatus, number>> = { sale: 100, taken: 101, mineAway: 102, mine: 103, unknown: 99 };

/** Where a word sits under "Closest first": lower is closer. A move (away) is closer than a mint. */
export function closeness(status: EntryStatus, d: Distance | undefined): number {
  if (status !== "open" || !d) return AFTER[status] ?? 99;
  return d.missing * 10 + Math.min(d.away, 9);
}

/**
 * `distances` lines up with `words`, one per word, or is null when there is nothing to count.
 * `words` is the list to draw from, A to Z: in the game, the words it offers (useDictionary
 * `words`, decisions.md #111), never the whole dictionary. The whole dictionary when left out
 * (the pure tests).
 */
export function listDictionary(
  q: DictQuery,
  statusOf: (word: string) => EntryStatus,
  distances: readonly Distance[] | null,
  /** The game's tiers (lib/rarity.ts): a collab word filters as Legendary. The derived ones when left out. */
  tierOf: (word: string) => Tier = wordTier,
  words: readonly string[] = WORDS,
): DictList {
  const needle = q.query.trim().toUpperCase();
  const pattern = isPattern(needle);
  const counts = { can: 0, one: 0, two: 0, letter: 0 };
  const totals = { all: 0, unclaimed: 0, claimed: 0, wished: 0 };
  const letter = q.letter ?? -1;
  const rows: { word: string; key: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (needle && !(pattern ? fitsPattern(w, needle) : w.includes(needle))) continue;
    if (q.tier !== "All" && tierOf(w) !== q.tier) continue;
    if (q.set && !q.set.words.has(w)) continue;
    if (q.bounty && !q.bounty(w)) continue;
    const status = statusOf(w);
    // A revealed set's word, with that set chosen: listed whatever its status says, and never open
    // (the list of held words is its own read, and while it is missing such a word reads as open).
    const ahead = !!q.set?.ahead;
    // A held-back word isn't in the Dictionary's list at all: the list is the words the game
    // offers. A revealed set's words show in the Sets section, which says when they unlock, and
    // here only under that set's own chip.
    if (status === "held" && !ahead) continue;
    const d = distances?.[i];
    const open = status === "open" && !ahead;
    const spellable = open && !!d && d.missing === 0 && d.away === 0;
    if (spellable) counts.can++;
    else if (open && d && d.missing === 1) counts.one++;
    else if (open && d && d.missing === 2) counts.two++;
    // a word this letter finishes is also "one away": it is counted under both
    const finished = open && !!d && letter >= 0 && finishingLetter(d) === letter;
    if (finished) counts.letter++;
    totals.all++;
    if (open) totals.unclaimed++;
    if (CLAIMED.has(status)) totals.claimed++;
    const wished = !!q.wished?.has(w);
    if (wished) totals.wished++;

    if (q.filter === "can" && !spellable) continue;
    if (q.filter === "one" && !(open && d && d.missing === 1)) continue;
    if (q.filter === "two" && !(open && d && d.missing === 2)) continue;
    if (q.filter === "letter" && !finished) continue;
    if (q.filter === "unclaimed" && !open) continue;
    if (q.filter === "claimed" && !CLAIMED.has(status)) continue;
    if (q.filter === "wished" && !wished) continue;
    rows.push({ word: w, key: closeness(status, d) });
  }
  // The dictionary is alphabetical already. Closest first needs distances to mean anything.
  if (q.sort === "closest" && distances) {
    // Rarer first among equally close words: by the game's tier (a collab word counts as
    // Legendary), then word by word. With the derived tiers this is the ranking itself.
    const rarity = (w: string) => TIER_INDEX[tierOf(w)] * RANKED_WORDS.length + (RANK.get(w) ?? 0);
    // a wished word first among words as close (decisions.md #92)
    const wished = (w: string) => Number(!!q.wished?.has(w));
    rows.sort((a, b) => a.key - b.key || wished(b.word) - wished(a.word) || rarity(b.word) - rarity(a.word) || a.word.localeCompare(b.word));
  }
  return { words: rows.map((r) => r.word), counts, totals };
}
