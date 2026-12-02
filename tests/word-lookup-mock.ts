/**
 * The server's one-word answer (components/game/useWordLookup) for component tests, from the bundled
 * dictionary, at once: a dictionary word is a word with its rank, anything else is no word. The
 * component asks it only of a word missing from the words on offer, so "a word" there means held.
 *
 *   vi.mock("@/components/game/useWordLookup", () => import("./word-lookup-mock"));
 */
import { isWord } from "@/lib/dictionary";
import { rarityRank } from "@/lib/ranking";
import type { WordLookup } from "@/app/api/dictionary/word/route";

export type { WordLookup };

export function useWordLookup(word: string | null | undefined): WordLookup | null {
  if (!word || !/^[A-Za-z]{5}$/.test(word)) return null;
  return isWord(word) ? { status: "offered", rank: rarityRank(word)! } : { status: "none" };
}

// The module's two small readers, as it writes them (this file replaces the module, so it can't re-export them).
export const rankBy = (answer: WordLookup | null): number | null => (answer && answer.status !== "none" && answer.rank ? answer.rank : null);
export const isWordBy = (answer: WordLookup | null): boolean | null => (answer ? answer.status !== "none" : null);
