/**
 * A letter's token metadata (decisions.md #73; `Letters.uri` = one template, `{id}` where a client
 * puts the id as 64 lowercase hex digits, served by `GET /api/letter/{id}`). What a marketplace or a
 * wallet reads about a letter: its name, its picture, and its traits. Pure: the route reads the
 * chain's cap and hands it in.
 *
 * A letter id never changes what it is (0..25 lowercase a..z, 26..51 UPPERCASE A..Z), so its traits
 * are all lasting ones: nothing here goes stale between events.
 */
import { ALPHABET, GRAILS, LETTER_ODDS, scrabbleValue } from "./economy";
import { WORDS } from "./dictionary";
import { fmtOdds } from "./letterOdds";
import { liveLetterPath } from "./nftCard";

/** Every id Letters mints (`Letters.LETTER_IDS`). */
export const LETTER_IDS = 52;

/**
 * The letter picture's look, named in its address (`/l/{id}/card?look=…`): a marketplace keeps a
 * picture by its address, so a new look is a new address. Raise it whenever the picture changes.
 * 1 was the letter on the dark table (2026-11-28, read by no marketplace). 2 is the letter on the
 * game's engraved paper under the card's crosshatch, with its points and a rare letter's twinkle (the
 * owner, 2026-11-28, of the proposal: "your proposals are great"). 3 updates the character hands to
 * the sculpted vaudeville 3-finger glove with soft downward-tucked rest thumbs and medium linework.
 */
export const LETTER_LOOK = 3;

/** How many dictionary words hold each letter at least once (A..Z). */
const IN_WORDS: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(ALPHABET.map((L) => [L, WORDS.filter((w) => w.includes(L)).length])),
);

/**
 * A letter id as a client asks for it: 64 lowercase hex digits (ERC-1155's `{id}`), or plain decimal
 * digits for a person typing an address. Null for anything else or anything outside 0..51.
 */
export function parseLetterId(raw: string): number | null {
  let id: bigint;
  if (/^[0-9a-f]{64}$/.test(raw)) id = BigInt(`0x${raw}`);
  else if (/^\d{1,2}$/.test(raw)) id = BigInt(raw);
  else return null;
  return id < BigInt(LETTER_IDS) ? Number(id) : null;
}

export interface LetterMetadata {
  name: string;
  description: string;
  image: string;
  /** The letter's live page (lib/nftCard): its character, alive, on the paper its picture stands on. */
  animation_url: string;
  external_url: string;
  attributes: ({ trait_type: string; value: string } | { trait_type: string; value: number; display_type?: "number" })[];
}

/** The picture's address, which names its look. */
export function letterPicturePath(id: number, look: number = LETTER_LOOK): string {
  return `/l/${id}/card?look=${look}`;
}

export function letterMetadata(id: number, cap: number, site: string, look: number = LETTER_LOOK): LetterMetadata {
  const upper = id >= 26;
  const L = ALPHABET[id % 26];
  const shown = upper ? L : L.toLowerCase();
  const grail = GRAILS.includes(L);
  const description = upper
    ? `An UPPERCASE ${L} in Lexigotchi, raised from a lowercase ${L.toLowerCase()} by a roll. Spell words with it: a word whose five letters are all UPPERCASE earns.${grail ? " It is a grail, one of the five rarest letters." : ""}`
    : `A lowercase ${shown} in Lexigotchi. Spell words with it, or roll it to raise it to UPPERCASE.${grail ? " It is a grail, one of the five rarest letters." : ""}`;
  return {
    name: shown,
    description,
    image: `${site}${letterPicturePath(id, look)}`,
    animation_url: `${site}${liveLetterPath(id)}`,
    external_url: `${site}/docs/letters`,
    attributes: [
      { trait_type: "Letter", value: L },
      { trait_type: "Case", value: upper ? "UPPERCASE" : "lowercase" },
      { trait_type: "Grail", value: grail ? "Yes" : "No" },
      { trait_type: "Points", value: scrabbleValue(L), display_type: "number" },
      { trait_type: "Mint odds", value: fmtOdds(LETTER_ODDS[L] ?? 0) },
      { trait_type: "Supply cap", value: cap, display_type: "number" },
      { trait_type: "In words", value: IN_WORDS[L], display_type: "number" },
    ],
  };
}
