/**
 * The mailbox (decisions.md #77; starl3xx, 2026-11-28: "a new thing that is like a mailbox, where
 * users can receive notifications, like in-game actions that they need to do"). Pure, so the list,
 * the count on the button, and the tests agree. The code says "inbox": "mail" and "mailbox" are
 * taken (a pack's envelope, `mail`; the browser's record of unopened envelopes, lib/mailbox).
 *
 * - **To do is worked out from the game as it is now, and never stored.** Mail to open, words to
 *   wake, today's free letter, an unfinished ascension try, shares to collect. Each leaves the list
 *   when it is done. Today's "Your next steps" stays as it is: it suggests; this lists what waits.
 * - **The count is only what is new** (C-A): an item that came since the player last opened the
 *   mailbox. Opening it clears the to-dos from the count; they stay in the list. A count of mail or
 *   shares counts the pieces that came since. The record of what was seen is in this browser only:
 *   a lost record shows everything as new once, which is true enough.
 * - **Unknown is not "nothing".** While the game can't say (it is loading, or the words are), there is
 *   no count, never a 0.
 */
import { hunger, type Hunger, type OwnedWord } from "../state";
import { wordsToFeed } from "../feedAll";

export type TodoKind = "mail" | "daily" | "wake" | "ascend" | "collect";

export interface Todo {
  kind: TodoKind;
  /** What it is, in the seen record. One key a thing, so a new thing is new. */
  key: string;
  /** How many: pieces of mail, words, or shares. A count that grows is new by the difference. */
  n: number;
  /** The words it names: words to wake (asleep first), or the word with a try to finish. */
  words: string[];
  /** For words to wake: the ones asleep (hungry), out of the jackpot and earning nothing. */
  asleep?: string[];
  /** For words to wake: the ones sleepy (peckish), at half their earnings. */
  sleepy?: string[];
}

export interface TodoInput {
  /** The game has its numbers (`state.status === "ready"`) and its words (`!state.wordsLoading`). */
  known: boolean;
  /** Mail that waits to be opened (GameApi.pendingReveals), or null while that isn't known yet. */
  mail: number | null;
  /** Today's free letter can be pulled now; null while that isn't known yet. */
  daily: boolean | null;
  /** The UTC day, for the free letter's key: a new day's letter is a new thing. */
  day: string;
  words: readonly OwnedWord[];
  /** The game's hunger for a word (practice and chain read it the same way). */
  hungerOf?: (w: OwnedWord) => Hunger;
  /** Words with a paid ascension try that isn't known to be finished (GameApi.unfinishedAscents). */
  unfinished: ReadonlySet<string>;
  /** Shares not paid out yet (GameApi.claimables), or null while that isn't known yet. */
  shares: number | null;
}

/** What waits for the player, in the order the list shows it. Null while it isn't known. */
export function todosOf(input: TodoInput): Todo[] | null {
  if (!input.known) return null;
  const out: Todo[] = [];
  if (input.mail) out.push({ kind: "mail", key: "mail", n: input.mail, words: [] });
  if (input.daily) out.push({ kind: "daily", key: `daily:${input.day}`, n: 1, words: [] });
  // Words to wake: exactly the ones "Wake all" wakes (feedAll.ts), so the row's button and its words
  // agree. One row, asleep first.
  const hungerOf = input.hungerOf ?? ((w: OwnedWord) => hunger(w));
  const toWake = wordsToFeed(input.words, hungerOf);
  const asleep = toWake.filter((w) => hungerOf(w) === "hungry").map((w) => w.word);
  const sleepy = toWake.filter((w) => hungerOf(w) === "peckish").map((w) => w.word);
  if (toWake.length) out.push({ kind: "wake", key: "wake", n: toWake.length, words: [...asleep, ...sleepy], asleep, sleepy });
  for (const w of Array.from(input.unfinished).toSorted()) out.push({ kind: "ascend", key: `ascend:${w}`, n: 1, words: [w] });
  if (input.shares) out.push({ kind: "collect", key: "collect", n: input.shares, words: [] });
  return out;
}

/**
 * What the player saw when they last opened the mailbox: each thing's key, and its count then. A
 * word to wake is kept by the word (and how deep it sleeps) so a newly tired word or a sleepy word
 * falling asleep makes the wake row new again, while `newIn` caps the whole wake row at 1.
 */
export type Seen = Record<string, number>;

/**
 * The seen record's own keys for a to-do: one for the thing, or one a word for words to wake, by
 * how deep it sleeps: a sleepy word that falls asleep is new again.
 */
function seenKeys(t: Todo): [string, number][] {
  if (t.kind === "wake") return [...(t.asleep ?? []).map((w): [string, number] => [`wake:asleep:${w}`, 1]), ...(t.sleepy ?? []).map((w): [string, number] => [`wake:sleepy:${w}`, 1])];
  return [[t.key, t.n]];
}

/** A note's key in the seen record: a note is new until the mailbox is opened with it in it. */
export const noteKey = (id: number): string => `note:${id}`;

/** A gift's key in the record once the player has opened it: a gift is new until then (C-A). */
export const openedKey = (id: number): string => `opened:${id}`;

/** A face-unlock milestone's key in the seen record: clears as soon as the mailbox opens (never sticky). */
export const milestoneKey = (words: number): string => `milestone:${words}`;

/** Whether the player has opened the 3-face Try-On sheet for a milestone ("Try them" -> "See them"). */
export const milestoneTriedKey = (words: number): string => `milestoneTried:${words}`;

/** A note as the count reads it: its id, and whether it is a gift (lib/inbox/gifts). */
export interface CountedNote {
  id: number;
  kind?: string;
}
const isGift = (n: CountedNote) => n.kind === "gift";

/** What the notes add to the seen record (an id is all a note needs: it never changes). */
const noteKeys = (notes: readonly { id: number }[]): [string, number][] => notes.map((n) => [noteKey(n.id), 1]);

/** What reached face milestones add to the seen record. */
const milestoneKeys = (milestones: readonly number[]): [string, number][] => milestones.map((w) => [milestoneKey(w), 1]);

/**
 * How many new things a to-do holds, against what was seen.
 * Words to wake appear as one row ("5 words are sleepy"), so any number of newly sleepy or asleep
 * words counts as at most 1 notification on the mailbox badge.
 */
export function newIn(t: Todo, seen: Seen): number {
  const diff = seenKeys(t).reduce((sum, [k, n]) => sum + Math.max(0, n - (seen[k] ?? 0)), 0);
  return t.kind === "wake" ? Math.min(1, diff) : diff;
}

/**
 * The notes as the count reads them: the list, or "failed" (the read failed: the count goes on
 * without them, and the mailbox says so), or null while the first read is still on its way.
 */
export type NotesState = readonly CountedNote[] | "failed" | null;

/** The number on the button: what is new. Null (no number, never 0) while anything it reads isn't known. */
export function newCount(todos: readonly Todo[] | null, seen: Seen | null, notes: NotesState = [], milestones: readonly number[] = []): number | null {
  if (!todos || !seen || notes === null) return null;
  // a gift is new until it is opened, whatever has been seen; any other note or milestone until the mailbox shows it
  const fromNotes = notes === "failed" ? 0 : notes.filter((n) => !seen[isGift(n) ? openedKey(n.id) : noteKey(n.id)]).length;
  const fromMilestones = milestones.filter((w) => !seen[milestoneKey(w)]).length;
  return todos.reduce((sum, t) => sum + newIn(t, seen), 0) + fromNotes + fromMilestones;
}

/** What the player has now seen: everything in the list, and nothing older (the record stays small). */
export function seenNow(todos: readonly Todo[], notes: readonly { id: number }[] = [], milestones: readonly number[] = []): Seen {
  const out: Seen = {};
  for (const t of todos) for (const [k, n] of seenKeys(t)) out[k] = n;
  for (const [k, n] of noteKeys(notes)) out[k] = n;
  for (const [k, n] of milestoneKeys(milestones)) out[k] = n;
  return out;
}

/**
 * The seen record's keys whose source isn't known yet (mail, shares, or today's letter, each read on
 * its own after the page loads). The record leaves them alone: read as "none", they would be
 * forgotten and counted new again on every load (Bugbot on #371).
 */
export function heldBy(input: Pick<TodoInput, "mail" | "shares" | "daily">): (key: string) => boolean {
  return (key) => (input.mail === null && key === "mail") || (input.shares === null && key === "collect") || (input.daily === null && key.startsWith("daily:"));
}

/**
 * Forget what has left the list. A thing done elsewhere (mail opened from Today, a word woken on
 * its card) is no longer "seen", so when it comes back it is new: the record follows the list
 * whenever the list is known, not only when the mailbox opens. A count that fell keeps the lower
 * number, so the pieces that come after are new. The same object when nothing changed.
 */
export function pruneSeen(
  seen: Seen,
  todos: readonly Todo[],
  held: (key: string) => boolean = () => false,
  notes: readonly { id: number }[] | "failed" | null = null,
  milestones: readonly number[] | null = null,
): Seen {
  const now = seenNow(todos, Array.isArray(notes) ? notes : [], Array.isArray(milestones) ? milestones : []);
  const out: Seen = {};
  let changed = false;
  for (const [k, n] of Object.entries(seen)) {
    // a source not known yet (heldBy), or notes/milestones that couldn't be read or aren't yet:
    // left as they were, since they may well still be there
    if (held(k) || ((k.startsWith("note:") || k.startsWith("opened:")) && !Array.isArray(notes))) {
      out[k] = n;
      continue;
    }
    if (k.startsWith("milestone:") || k.startsWith("milestoneTried:")) {
      if (milestones === null || milestones.some((w) => milestoneKey(w) === k || milestoneTriedKey(w) === k)) out[k] = n;
      else changed = true;
      continue;
    }
    // an opened gift stays opened while its note is in the list
    if (k.startsWith("opened:")) {
      if (Array.isArray(notes) && notes.some((x) => openedKey(x.id) === k)) out[k] = n;
      else changed = true;
      continue;
    }
    const keep = Math.min(n, now[k] ?? 0);
    if (keep > 0) out[k] = keep;
    if (keep !== n) changed = true;
  }
  return changed ? out : seen;
}

/** Whether two records say the same: a write that changes nothing is never made (it would wake every reader again). */
export function sameSeen(a: Seen, b: Seen): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/** The record as stored: anything that isn't a map of keys to whole counts is nothing seen. */
export function parseSeen(raw: string | null | undefined): Seen {
  if (!raw) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Seen = {};
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (typeof k === "string" && k.length <= 200 && Number.isInteger(n) && (n as number) >= 0) out[k] = n as number;
    return out;
  } catch {
    return {};
  }
}

/** Where the record lives: by network and by the wallet it was seen with (practice: "practice"). */
export const seenKey = (chainId: number, wallet: string | null | undefined): string => `lexi-inbox-seen:${chainId}:${(wallet ?? "practice").toLowerCase()}`;

/** The count's words: "9+" past nine. */
export const countLabel = (n: number): string => (n > 9 ? "9+" : String(n));

/** The UTC day, "2026-11-28". */
export const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** "VIVID", "VIVID and CRANE", "VIVID, CRANE, and TEASE". */
const listOf = (ws: readonly string[]): string => (ws.length <= 2 ? ws.join(" and ") : `${ws.slice(0, -1).join(", ")}, and ${ws[ws.length - 1]}`);

/** A group of words and its verb: "VIVID is", "VIVID and CRANE are", "4 words are" (past three). */
const wordsAre = (ws: readonly string[]): string => (ws.length > 3 ? `${ws.length} words are` : `${listOf(ws)} ${ws.length === 1 ? "is" : "are"}`);

/**
 * What a to-do says: its line, and a line under it. In the house words (docs/messaging.md): a word
 * is asleep or sleepy and the player wakes it; mail is opened; nothing here is "fed" or "post".
 */
export function todoText(t: Todo): { title: string; sub: string } {
  switch (t.kind) {
    case "mail":
      return t.n === 1 ? { title: "Your mail is waiting", sub: "Letters you haven’t opened yet. They’re yours, and safe onchain." } : { title: `${t.n} pieces of mail are waiting`, sub: "Letters you haven’t opened yet. They’re yours, and safe onchain." };
    case "daily":
      return { title: "Your free letter is ready", sub: "One a day, on the house." };
    case "wake": {
      const asleep = t.asleep ?? [];
      const sleepy = t.sleepy ?? [];
      if (asleep.length && sleepy.length) {
        const title = asleep.length + sleepy.length > 3 ? `${asleep.length} asleep and ${sleepy.length} sleepy words` : `${wordsAre(asleep)} asleep, and ${wordsAre(sleepy)} sleepy`;
        return { title, sub: "Asleep, a word is out of the jackpot and earns nothing. Sleepy, it earns half." };
      }
      if (asleep.length) return { title: `${wordsAre(asleep)} asleep`, sub: `Out of the jackpot and earning nothing until you wake ${asleep.length === 1 ? "it" : "them"}.` };
      return { title: `${wordsAre(sleepy)} sleepy`, sub: `Still in the jackpot, at half ${sleepy.length === 1 ? "its" : "their"} earnings until you wake ${sleepy.length === 1 ? "it" : "them"}.` };
    }
    case "ascend":
      return { title: `${t.words[0]}’s ascension try isn’t finished`, sub: "It’s paid for, so finishing it costs nothing." };
    case "collect":
      return t.n === 1 ? { title: "A share of your earnings is waiting", sub: "The game pays it each morning, or collect it now." } : { title: `${t.n} shares of your earnings are waiting`, sub: "The game pays them each morning, or collect them now." };
  }
}

/** When a note came, as the mailbox says it, short enough to sit beside its title: "just now", "15 min ago", "3 hours ago", "Yesterday", "4 days ago". */
export function ago(atIso: string, nowMs: number): string {
  const ms = nowMs - Date.parse(atIso);
  if (!Number.isFinite(ms) || ms < 60_000) return "just now";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? "1 hour ago" : `${h} hours ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "Yesterday" : `${d} days ago`;
}
