/**
 * A jackpot round whose word is held back (decisions.md #97): the game doesn't show the word until
 * its set is released. Pure: the sets come in, nothing is read here.
 *
 * Nobody can own a held word, so its round always rolls over, in full (the contract's own rule for
 * any unowned word; the pot stacks across rollovers in a row). The CHAIN still names the word on its
 * day (`AnswerChain.reveal` takes it in plain text, and `WordRevealed` carries it): this hides it in
 * the game, the bot, and the pictures, and can't hide it from someone reading the chain.
 *
 * Once the set is released the word shows again, with the set's name ("revealed at the X drop"),
 * so every round can still be checked against the chain.
 */
import { isHeldAt, type WordSet } from "./rules";

type Sets = readonly Pick<WordSet, "name" | "status" | "releasedAt" | "words">[];

const DAY_MS = 86_400_000;
/** When a round's word was drawn, from its UTC day: the keeper resolves at 00:05, so an hour in is after the draw. */
export const drawTimeOf = (day: number): Date => new Date(day * DAY_MS + 3_600_000);

/** A round as the world read gives it. */
export interface Draw {
  day: number;
  word: string | null;
  winner?: string;
  amount?: number;
  rolled?: number;
}

/** What sealing adds: `held` when the word isn't shown (held now, or can't tell); `drop` when it was held on its day and its set has since been released. */
export type SealedDraw<D extends Draw> = D & { held?: true; drop?: string };

/**
 * Is a drawn word still a secret? Held back now (or the sets can't be read), and owned by nobody:
 * a word somebody owns is public on the chain, and one owned before it was put in a set stays its
 * owner's (a reserve can hold an owned word). The one rule for the game and the bot.
 */
export function isSecret(word: string, sets: Sets | null, now: Date, owned: (word: string) => boolean): boolean {
  if (owned(word)) return false;
  return sets === null || isHeldAt(sets, word, now);
}

/** The set a word is in, if any. */
const setOf = (sets: Sets, word: string) => sets.find((s) => s.words.some((w) => w.word === word));

/**
 * Seal the rounds and the list of drawn words. `sets` null: the sets couldn't be read, so no
 * rolled-over word is shown (unknown is never "not held") and the drawn list is left out.
 *
 * A word somebody OWNS is never sealed (`owned`): its owner is public on the chain, and a word
 * owned before it was put in a set stays its owner's (a reserve can hold an owned word). So a won
 * day is never sealed either, and nor is a won word in the drawn list (Bugbot on #488).
 */
export function sealDraws<D extends Draw>(
  draws: readonly D[] | undefined,
  drawn: Record<string, number> | undefined,
  sets: Sets | null,
  now: Date,
  owned: (word: string) => boolean = () => false,
): { draws: SealedDraw<D>[] | undefined; drawn: Record<string, number> | undefined } {
  const won = new Set((draws ?? []).filter((d) => d.winner && d.word).map((d) => d.word as string));
  const shown = (w: string) => owned(w) || won.has(w);
  const sealedDraws = draws?.map((d): SealedDraw<D> => {
    if (d.winner || !d.word) return d;
    // A word nobody owns that is held now (or can't tell) is hidden. ONE rule, `isSecret`, which
    // the bot's read uses too (lib/sets/server `isSecretWord`).
    if (isSecret(d.word, sets, now, shown)) return { ...d, word: null, held: true };
    // Held on its day, and its set released since: shown, with the set it came out in. Only a
    // RELEASED set's name is ever given: an owned word can sit in a set that isn't out yet
    // (Bugbot on #488: an owned word kept its drop note; this keeps a draft's name out of it).
    const set = sets ? setOf(sets, d.word) : undefined;
    if (sets && set && set.status === "released" && isHeldAt(sets, d.word, drawTimeOf(d.day))) return { ...d, drop: set.name };
    return d;
  });
  let sealedDrawn: Record<string, number> | undefined;
  if (drawn && sets !== null) {
    sealedDrawn = {};
    for (const [w, n] of Object.entries(drawn)) if (shown(w) || !isHeldAt(sets, w, now)) sealedDrawn[w] = n;
  }
  return { draws: sealedDraws, drawn: sealedDrawn };
}

/**
 * How many rounds rolled over on a word that was held on its day (the admin's counter). Every
 * rolled-over round is counted once; a round whose word couldn't be matched isn't counted.
 */
export function heldRollovers(rounds: readonly { day: number; word: string | null; won: boolean }[], sets: Sets): number {
  let n = 0;
  for (const r of rounds) if (!r.won && r.word && isHeldAt(sets, r.word, drawTimeOf(r.day))) n++;
  return n;
}
