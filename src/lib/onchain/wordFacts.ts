/**
 * What the chain and the sets say of a word's token, read ONCE for everything a marketplace is
 * shown (decisions.md #73): the token's metadata (`GET /api/word/{id}`, lib/wordMetadata) and its
 * live card (`/w/{id}`). One reader, so the JSON and the card can never disagree about a word's
 * case, its stage, its number, or its rarity.
 *
 * - The id is the word's own (keccak256 of the word), so an id that is no dictionary word is
 *   `not_a_word`.
 * - A word nobody holds is `not_minted`: `tokenURI` reverts for it on the chain, and there is no card.
 * - The chain's state decides the case and the stage. When the chain can't be read the answer is
 *   `try_again`, never a guess a marketplace would keep.
 * - What it says of a SET follows what any visitor may see: a draft set adds nothing. If the sets
 *   can't be read the answer is `try_again` too: a collab word shown with its derived rarity and no
 *   collab look would stay that way wherever the first answer is kept.
 * - The card's number is WAITED for (`cardNumberOf`), for the same reason; a number that can't be
 *   read is null, and the caller keeps such an answer only briefly.
 *
 * Server only: it reads the chain and the database.
 */
import { addressOf, isSuiteDeployed } from "./addresses";
import { wordsAbi } from "./abis";
import { getPublicClient } from "./reads";
import { cardNumberOf } from "./cardNumbers";
import { wordOfTokenId } from "@/lib/market/sales";
import { tierWith, NO_COLLAB, type CollabWords } from "@/lib/rarity";
import { collabLooksOf, type CollabLook } from "@/lib/collabLook";
import { publicSets } from "@/lib/sets/rules";
import { parseTokenId, type WordMetaFacts } from "@/lib/wordMetadata";

export type WordRead =
  | {
      ok: true;
      id: bigint;
      facts: WordMetaFacts;
      /** The word's collab look as any visitor may see it (its set is revealed), or null. */
      look: CollabLook | null;
    }
  | { ok: false; reason: "not_a_word" | "not_minted" | "try_again" };

const no = (reason: "not_a_word" | "not_minted" | "try_again"): WordRead => ({ ok: false, reason });

/** `raw` is the id as an address carries it: decimal digits. */
export async function readWord(raw: string): Promise<WordRead> {
  const id = parseTokenId(raw);
  const word = id === null ? null : wordOfTokenId(id);
  if (id === null || !word) return no("not_a_word");
  if (!isSuiteDeployed()) return no("not_minted");

  const words = addressOf("words");
  let held: boolean;
  let level: number;
  let claimedAt: number;
  let upper: boolean[];
  try {
    const client = getPublicClient();
    // Two reads at once: the word's own state, and each letter's case (two shapes of answer).
    const [state, letters] = await Promise.all([
      client.multicall({
        allowFailure: false,
        contracts: [
          { address: words, abi: wordsAbi, functionName: "exists", args: [id] },
          { address: words, abi: wordsAbi, functionName: "prestigeLevel", args: [id] },
          // When this claim happened (0 for a word nobody holds; never reverts): the "Claimed" trait.
          { address: words, abi: wordsAbi, functionName: "claimedAt", args: [id] },
        ],
      }),
      client.multicall({
        // A word nobody holds has no escrow: its letters' reads may fail, and it is `not_minted` below.
        allowFailure: true,
        contracts: Array.from({ length: word.length }, (_, pos) => ({ address: words, abi: wordsAbi, functionName: "escrowLetter" as const, args: [id, pos] as const })),
      }),
    ]);
    held = Boolean(state[0]);
    level = Number(state[1]);
    claimedAt = Number(state[2]);
    if (held && !letters.every((l) => l.status === "success")) return no("try_again");
    upper = letters.map((l) => (l.status === "success" ? Boolean((l.result as unknown as readonly [number, boolean])[1]) : false));
  } catch {
    return no("try_again");
  }
  if (!held) return no("not_minted");

  // What the sets say of it, as any visitor may be told. Unreadable: `try_again`, never a rarity
  // and traits a marketplace would keep wrong. (No database configured: there are no sets, which
  // `loadSets` answers as known.)
  let setName: string | null = null;
  let look: CollabLook | null = null;
  let collab: CollabWords = NO_COLLAB;
  try {
    const { loadSets } = await import("@/lib/sets/server");
    const book = await loadSets();
    if (!book.known) return no("try_again");
    // One lookup for the rarity, the trait, the card's look, and the picture's address: what any visitor is told.
    const looks = collabLooksOf(publicSets(book.sets));
    collab = looks;
    const mine = book.sets.find((s) => s.status !== "draft" && s.words.some((w) => w.word === word));
    if (mine?.status === "released") setName = mine.name;
    look = looks.get(word) ?? null;
  } catch {
    return no("try_again");
  }

  const number = await cardNumberOf(word).catch(() => null);
  return {
    ok: true,
    id,
    look,
    facts: { word, upper, level, number, tier: tierWith(word, collab), setName, collabPartner: look?.partner ?? null, collabMark: look?.mark ?? null, claimedAt: claimedAt || null },
  };
}
