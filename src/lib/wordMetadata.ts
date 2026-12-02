/**
 * A word's token metadata (decisions.md, "Collab sets", item 3; `Words.tokenURI` = base URI +
 * the decimal token id, served by `GET /api/word/{id}`). What a marketplace or a wallet reads
 * about a word: its name, its picture, and its traits. Pure: the route reads the chain and the
 * sets and hands the facts in.
 *
 * A word is DYNAMIC. Its letters are raised to UPPERCASE and it ascends, so its name, its picture's
 * address, and its traits follow the chain's state now. `Words` emits ERC-4906 `MetadataUpdate`
 * when the chain changes it, and the owner's `refreshMetadata` covers what the chain can't see (a
 * collab set's reveal).
 *
 * What it may say of a SET follows what any visitor may see (lib/sets/rules.ts `publicSets`):
 * "Set" names a word's set once that set is RELEASED, as the card's back does, and "Collab" names
 * the partner from the set's REVEAL. A draft adds nothing. "Rarity" is the tier the game treats
 * the word as (lib/rarity.ts), so a collab word reads Legendary here as it does in the game.
 */
import { GRAILS, type Tier } from "./economy";
import { rarityRank } from "./ranking";
import { WORD_COUNT } from "./dictionary";
import { ascensionLabel } from "./cardFacts";
import { showcaseSquarePath, showcaseWordText } from "./showcase";
import { NFT_SCENE, liveWordPath } from "./nftCard";
import { tokenIdOf } from "./onchain/tokenId";

export interface WordMetaFacts {
  /** UPPERCASE, a dictionary word. */
  word: string;
  /** Each letter's case, by position. */
  upper: readonly boolean[];
  /** Its ascension stage (0: not ascended). */
  level: number;
  /** Its card number, when known. */
  number: number | null;
  /** The tier the game treats it as. */
  tier: Tier;
  /** The name of the RELEASED set it belongs to, or null. */
  setName: string | null;
  /** The partner of the REVEALED or RELEASED collab set it belongs to, or null. */
  collabPartner: string | null;
  /** That set's look, as a picture's address names it (lib/collabLook.ts `mark`), or null. */
  collabMark?: string | null;
  /** When this claim of the word happened (`Words.claimedAt`, unix seconds), or null if unread. */
  claimedAt?: number | null;
}

export interface WordMetadata {
  name: string;
  description: string;
  image: string;
  /** The word's live card, a page (lib/nftCard): a marketplace shows it in a frame where it shows the picture. */
  animation_url: string;
  external_url: string;
  attributes: ({ trait_type: string; value: string } | { trait_type: string; value: number; display_type?: "number" | "date"; max_value?: number })[];
}

/** lowercase, Mixed, or UPPERCASE: the word's case as the game names it (lib/economy `CaseState`). */
function caseOf(upper: readonly boolean[]): "lowercase" | "Mixed" | "UPPERCASE" {
  const raised = upper.filter(Boolean).length;
  return raised === 0 ? "lowercase" : raised === upper.length ? "UPPERCASE" : "Mixed";
}

export function wordMetadata(f: WordMetaFacts, site: string): WordMetadata {
  // The word as its letters stand now: CRANE with C, R, A raised is "CRAne".
  const text = showcaseWordText(f.word, f.upper);
  const raised = f.upper.filter(Boolean).length;
  // Only traits that change with an event a marketplace sees (decisions.md #73: "Leave them out"):
  // a claim, a roll (MetadataUpdate), an ascension (MetadataUpdate), a set's reveal (the owner's
  // refresh). Sleep, earning, and the jackpot's draw change with no event for the word, so they
  // would go stale, and they are not here.
  const attributes: WordMetadata["attributes"] = [
    { trait_type: "Rarity", value: f.tier },
    { trait_type: "Case", value: caseOf(f.upper) },
    { trait_type: "UPPERCASE letters", value: raised, display_type: "number", max_value: f.word.length },
    { trait_type: "Ascension", value: ascensionLabel(f.level) },
    { trait_type: "Grail letters", value: [...f.word].filter((c) => GRAILS.includes(c)).length, display_type: "number", max_value: f.word.length },
  ];
  const rank = rarityRank(f.word);
  if (rank !== null) attributes.push({ trait_type: "Rarity rank", value: rank, display_type: "number", max_value: WORD_COUNT });
  if (f.number !== null) attributes.push({ trait_type: "Number", value: f.number, display_type: "number" });
  if (f.claimedAt) attributes.push({ trait_type: "Claimed", value: f.claimedAt, display_type: "date" });
  if (f.setName) attributes.push({ trait_type: "Set", value: f.setName });
  if (f.collabPartner) attributes.push({ trait_type: "Collab", value: f.collabPartner });
  return {
    name: text,
    // "an Uncommon word", "a Rare word" (Bugbot on #360): the article follows the tier's first sound.
    description: `${f.word} is ${/^[AEIOU]/.test(f.tier) ? "an" : "a"} ${f.tier} word in Lexigotchi, made from five letters. There is one of it.`,
    // The card's front on the table, 2048×2048 (decisions.md #73: "Card on a square plate"). The
    // address changes with the word's case, its stage, and its collab look, so a marketplace that
    // reads the metadata again (a roll, an ascension, the owner's refresh after a set's reveal)
    // gets the new picture, never the one it kept. The face is Stock (light), named in the
    // address: one with no face means the Stage (lib/nftCard NFT_SCENE says why stock).
    image: `${site}${showcaseSquarePath(text, NFT_SCENE, f.level, f.collabMark)}`,
    // The live card, by the token's id: the page reads the chain itself, so its address never
    // changes and what it shows is never the link's to say.
    animation_url: `${site}${liveWordPath(tokenIdOf(f.word))}`,
    // The word's page on the game's site, on the same face as the picture.
    external_url: `${site}/s/${text}?scene=${NFT_SCENE}`,
    attributes,
  };
}

/** A token id as `tokenURI` writes it: decimal digits (a uint256 is at most 78 of them), or null. */
export function parseTokenId(raw: string): bigint | null {
  if (!/^\d{1,78}$/.test(raw)) return null;
  const id = BigInt(raw);
  return id < 2n ** 256n ? id : null;
}
