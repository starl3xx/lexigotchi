/**
 * What a marketplace is shown of a word or a letter beside its still picture: the token's LIVE
 * card, the page its metadata names as `animation_url` (decisions.md #73, part 3; the owner chose
 * "Live HTML card": a page that runs the game's own card).
 *
 * - **A word: `/w/{tokenId}`.** The card's front, drawn by the game's own components, on the
 *   engraved table: the letters breathe, blink, and look at the pointer, the card catches the
 *   light and leans, and its corner button turns it over to its back. Its case, its stage, its
 *   number, and its rarity are read from the chain when the page is asked for, by the reader the
 *   metadata uses (lib/onchain/wordFacts), so the two cannot disagree.
 * - **A letter: `/l/{id}`.** The letter's own character, alive, on the paper its still stands on.
 *
 * **Both pictures and both pages show a word on Stock (light)** (`NFT_SCENE`). A card's face is its
 * holder's choice and belongs to their profile, never to the word (decisions.md #41: "it doesn't
 * travel with a card"), and a choice changes with no event a marketplace sees. So a marketplace
 * shows the face every word starts on and every account has. The still drew the Stage until this
 * was built, only because a picture's address with no `scene` means the Stage (lib/scenes
 * LINK_DEFAULT_SCENE); the owner pointed at the stock faces for the live card, and of the still
 * moving to Stock (light) with it said "good choice" (2026-11-28).
 *
 * A live page shows nothing the pictures never show: no hunger, nothing its holder has earned,
 * no "staked", nothing of a draft set.
 *
 * Pure.
 */
import { DEFAULT_SCENE, type SceneId } from "./scenes";

/** The face a word's NFT wears, in its still picture and on its live card. */
export const NFT_SCENE: SceneId = DEFAULT_SCENE;

/** A word's live card. The id is the token's, in decimal, as `tokenURI` writes it. */
export function liveWordPath(id: bigint): string {
  return `/w/${id}`;
}

/** A letter's live page (0..25 lowercase, 26..51 UPPERCASE). */
export function liveLetterPath(id: number): string {
  return `/l/${id}`;
}

/** The share of the page's shorter side a word's card takes on its table, as its still does (2048: 88%). */
export const LIVE_CARD_SHARE = 0.88;
