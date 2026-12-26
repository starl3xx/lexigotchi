/**
 * A Showcase share: one of the player's words, in its case and its scene, as a link with its own
 * card.
 *
 * Built for X first, Farcaster second. X shows a large picture only when the shared link's page
 * carries its own `og:image`, and the old share posted `/play`, whose card is the generic logo. So
 * each showcase gets a page, `/s/<word>`, whose card draws that word (`/s/<word>/card`): a 1.91:1
 * picture for X's large card, and a 3:2 one for the Farcaster embed, whose spec requires 3:2. The
 * case in the path is the case of each tile: `/s/CRAne` is C, R, and A UPPERCASE. `?scene=` names
 * the scene the word stands in (lib/scenes); with none, it stands on the Stage.
 *
 * A showcase is a dictionary word (starl3xx, 2026-11-24: "Showcase should only be for words you
 * own (people could tweet all sorts of crazy shit otherwise!)"). The app offers only the player's
 * own words, and the page and card draw only dictionary words, so a hand-typed link can't put any
 * other text on the game's card. The dictionary is the guard, not ownership. The page doesn't ask
 * who owns the word: a word changes hands, its case changes as its letters are rolled up, and a
 * posted link must keep drawing after both. So a hand-typed link can still draw a dictionary word
 * the sender doesn't own, in any case and scene. That is the limit, and it is harmless.
 */
import { LINK_DEFAULT_SCENE, type SceneId } from "./scenes";
import { SITE_URL, X_HANDLE } from "./site";
import type { Ground } from "./cardArt/videoGround";
import type { Tier } from "./economy";
import { article } from "./wordNeed";

import { HOUSE_CARDS } from "./houseCards";

export { HOUSE_CARDS };

// `parseShowcase` (a link's text → its tiles, dictionary words and house cards only) is in
// lib/showcaseServer.ts: it checks the word against the whole dictionary, which no page's
// browser code loads (decisions.md #111).

export interface ShowcaseTile {
  char: string;
  upper: boolean;
}

/** The tiles back as the path text: UPPERCASE tiles as capitals, lowercase as small letters. */
export function showcaseText(tiles: readonly ShowcaseTile[]): string {
  return tiles.map((t) => (t.upper ? t.char.toUpperCase() : t.char.toLowerCase())).join("");
}

/**
 * The title of a word's link, as an app shows it under the link: "CRANE · a word on Lexigotchi".
 * True of every dictionary word, held or not, in whatever case the link names. A house card
 * (HEYOO) is no word of the dictionary, so its title is its letters and the game's name.
 *
 * It said "· a Lexigotchi showcase" until 2026-11-28: the Showcase screen folded into the word
 * cards (decisions.md #25), and the owner chose this wording from the share picture audit (1A).
 */
export function showcaseTitle(text: string, isDictionaryWord: boolean): string {
  return isDictionaryWord ? `${text} · a word on Lexigotchi` : `${text} · Lexigotchi`;
}

/** A word's path text from its letters and their case: CRANE with C, R, A raised is "CRAne". */
export function showcaseWordText(word: string, upper: readonly boolean[]): string {
  return [...word].map((c, i) => (upper[i] ? c.toUpperCase() : c.toLowerCase())).join("");
}

/**
 * The Stage takes no parameter: a link made before the other scenes existed is a Stage link, and
 * such links are posted for good (lib/scenes, LINK_DEFAULT_SCENE). Every other scene is named,
 * the stock card too, though it is where a word starts.
 */
function sceneQuery(scene: SceneId | undefined, more: Record<string, string> = {}): string {
  const q = new URLSearchParams(more);
  if (scene && scene !== LINK_DEFAULT_SCENE) q.set("scene", scene);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/**
 * A word's ascension stage, as an address carries it (`g`, 1 to 5; decisions.md #48). **It is never
 * what gets drawn:** the pictures and the page read the stage from the chain (lib/onchain/cardLevel).
 * It is in the address so that a word's link and pictures get a NEW address when its stage changes:
 * X, Farcaster, the edge, and browsers keep a picture by its address, some of them for good, and a
 * word shared again after an ascension would otherwise show its old gilding.
 */
const stageQuery = (stage?: number | null): Record<string, string> => (stage && stage > 0 ? { g: String(Math.min(5, Math.round(stage))) } : {});
/**
 * A collab word's LOOK, as an address carries it (`c`: the set and its stamp's time;
 * lib/collabLook.ts `mark`). Like the stage, **it is never what gets drawn**: the pictures read the
 * look from the sets. It is in the address so that a collab word's pictures get a NEW address when
 * its set is revealed. A picture is kept for a week at the edge, and a reveal changes the card
 * without changing the word; an address that doesn't name the look the word has is asked again
 * soon (`cardPictureCache`). A word of no collab set carries none, and neither does a draft's:
 * nothing about an address or its caching differs for a word of an unrevealed set.
 */
const markQuery = (mark?: string | null): Record<string, string> => (mark ? { c: mark } : {});
/** The look an address names, or null. Only ever compared with the word's own. */
export function parseLinkMark(raw: string | string[] | null | undefined): string | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  return s && /^\d{1,9}-\d{1,12}$/.test(s) ? s : null;
}

/**
 * A word's CASE, as an address carries it (`k`: the day it went in its Collector's case, UTC, as
 * yyyymmdd; decisions.md #110). Like the stage, **it is never what gets drawn**: the picture asks the
 * server whether the word shows a case (lib/shop/caseSoon). It is in the address so that a word's
 * link and pictures get a NEW address when it goes in its case, comes out, or goes in again another
 * day: X and Farcaster keep a picture by its address, and the sticker on the case names that day. A
 * word in no case carries none.
 */
const caseQuery = (day?: string | null): Record<string, string> => (day ? { k: day } : {});
/** The day an address names a case by: when the word went in (ms or a Date), as UTC yyyymmdd. */
export function caseDayOf(since: number | Date): string {
  return new Date(since).toISOString().slice(0, 10).replace(/-/g, "");
}
/** The case day an address names (eight digits), or null. Only ever compared with the server's. */
export function parseLinkCase(raw: string | string[] | null | undefined): string | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  return s && /^\d{8}$/.test(s) ? s : null;
}

/** The stage an address names, 1 to 5, or null. Only ever compared with the chain's. */
export function parseLinkStage(raw: string | string[] | null | undefined): number | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  return s && /^[1-5]$/.test(s) ? Number(s) : null;
}

/** A word's link. `caseDay`: the day it went in its case (`caseDayOf`), when it shows one. */
export function showcaseUrl(text: string, scene?: SceneId, stage?: number | null, caseDay?: string | null): string {
  return `${SITE_URL}/s/${text}${sceneQuery(scene, { ...stageQuery(stage), ...caseQuery(caseDay) })}`;
}

/**
 * The card picture's look, as a number in its address (`v`). A word's card is the same picture
 * forever, so it is cached hard: a day in a browser, a week at the edge, and for good by X and
 * Farcaster. "Forever" ends when the card is redrawn, and then every one of those caches is wrong
 * at once: the share video drew its front from the browser's copy and showed the old letters for a
 * day after the letters changed (starl3xx, 2026-11-25). So raise this whenever the picture's look
 * changes (the letters, a scene, the frame), and every cache starts again.
 *
 * 2: the letter review (decisions.md #28).
 * 3: the card as an object: its frame, its ribbon, the engraved scenes (decisions.md #34).
 * 4: the back relettered, with the game's seal (decisions.md #35, #37). The back's picture had no
 *    version in its address until now, so the share video kept drawing the old back from a cached
 *    copy after #35 shipped (starl3xx, 2026-11-26: "the back of the card isn't in the share video
 *    yet"). Every picture of a card, front or back, carries this number.
 * 5: the letters' ground shadow as ruled lines (decisions.md #48).
 * 6: an UPPERCASE letter's legs come over its ring (decisions.md #48, part 2).
 * 7: the letters wear the word's gilding, on the front and on the back's rack, and the back shows
 *    the stage's pips (decisions.md #48, part 3). No picture drew gilding before.
 * 8: one corner for every card, 2.6% of its width (decisions.md #48, part 4): the pictures' corner
 *    and the back's frame lines.
 * 9: the glow behind a Legendary or Mythic letter is an engraved halo, as in the game
 *    (decisions.md #48, part 8).
 * 10: what is around a card, engraved (decisions.md #48, part 9): the rack on the back and the
 *     table under the card.
 * 11: the card's serif is Source Serif 4, in the game and here (decisions.md #52): the ribbon,
 *     the back's number and ledger, and the earnings tag's figures are lettered in it.
 * 12: a saved picture's corner carries the game's lockup, where the name was plain type
 *     (decisions.md #56, part 2). The earnings picture's corner too: its address carries this number.
 * 13: a card's back is an engraved plate (decisions.md #58, part 2): the back's picture is the whole
 *     back now, its plate with it, and its lettering sits inside the plate's border.
 * 14: the game's emblem is the same on every back: no rings round it for a rarer word (the owner,
 *     2026-11-27). The back's picture changes for Rare, Legendary, Mythic, and collab words.
 * 15: every back but Common's has the one border of lace (the owner, 2026-11-27). The back's
 *     picture changes for Legendary, Mythic, and collab words: their corner scrollwork is gone.
 * 16: every picture of a card carries the stock's crosshatch, front and back, as the game does (the
 *     owner, 2026-11-27: "crosshatch isn't in the share cards images/videos, either").
 * 17: a collab set's mark stands in a seal, in its own colors (the owner, 2026-11-28: "the mark
 *     needs to be color, and look premium (and card-like) like a stamp or seal"). The front's
 *     picture changes for collab words; the plate it stood on is gone.
 * 18: the medallion behind the word on the two stock faces sits 38 units lower (the owner,
 *     2026-11-28: "too close to the top edge"; decisions.md #75). The front's picture changes for
 *     every word on Stock (light) or Stock (dark).
 * 19: the ground shadow under each letter's shoes is wider: 86 units to each side, where it was
 *     76 (the owner, 2026-11-28: "the characters' shadow underneath the feet should be a little
 *     bit wider"; decisions.md #76). Every picture with a standing letter changes: a word's front
 *     on every face, the earnings picture's card, and a letter's own picture (`/l/{id}/card`).
 * 20: the new card faces, and three changes to every card (the owner, 2026-11-28: "ship it!").
 *     Raised ONCE for all of it, since it is one deploy. Five faces are redrawn on their own
 *     layouts (the Stage, Trophy Case, Spring, Outer Space, the Bookshelf) and four are new (Sea
 *     Floor, the Marquee, Night Rooftop, Holidays 2026). The ribbon is one piece: its band sits
 *     higher, with round corners, a fold that joins it to each flag, the flags clear of the card's
 *     border, graphite diamonds, and the diamonds and the rarity's mark on the middle of the
 *     capitals. And on a crest (Spring's hill, Outer Space's world) a letter's ground shadow stops
 *     at the line its shoes rest on. The ribbon alone changes the front's picture for EVERY word
 *     that has a rarity, on every face; a house card (HEYOO) has no ribbon and stands on the
 *     Stage, which is redrawn. The back's picture is as it was; its address moves with this
 *     number all the same, as it always has.
 * 21: the Marquee's frame is a truer red (the owner, 2026-11-29: "it doesn't look red enough to
 *     me"; of three reds shown, "N2-A is much better, yeah"; decisions.md #82). The front's
 *     picture changes for a word on the Marquee, and for no other word: the other ten faces, the
 *     letters, the ribbon, and the back are as they were. Every card picture's address moves with
 *     this number all the same.
 * 22: the table under the card is the share video's background (decisions.md #84; the owner,
 *     2026-11-29: "yes, save image should have the choice / yes the link and saved pictures should
 *     be updated"). A link's picture lies on the dark one (pewter, quieter than the old navy); a
 *     saved picture on the one the player chose (`ground`), and its corner mark is the lockup's
 *     drawing for that ground. The NFT's square picture keeps the navy table, unchanged.
 * 23: seven more card faces, and one new rule for a letter's shadow (decisions.md #86; the
 *     owner, 2026-11-29, each face locked on its own: the Writer's Desk, Bedtime, Winter Hill,
 *     the Telephone Wire, the Zen Garden, Synthwave, the Gondola). Raised ONCE for all of it,
 *     since it is one deploy. The
 *     rule: a letter that PERCHES has no ground shadow (lib/cardArt/scenes, PERCH_SCENES: the
 *     Telephone Wire's cable, with only air under the shoes), in the game, in these pictures,
 *     and in the video. And on the three faces whose ground is a hollow (the Telephone Wire, the
 *     Zen Garden's bridge, the Gondola's deck) the outer letters stand ABOVE the feet line and
 *     lean in. The eleven faces that were out, the letters, the ribbon, and the back are as they
 *     were: no picture that could be drawn before is drawn differently. The number moves for the
 *     seven: until now an address that named one of their ids drew the stock card (a face the
 *     game does not know reads as the stock card), and a picture is kept for a week at the edge,
 *     so without a new number such a kept copy could stand in for the new face.
 * 24: a collab word's card (decisions.md #87; the owner, 2026-11-29). Its Stock (light) face is a drawing of its
 *     own, the stock card with a pinstriped wall in the set's two colors under the stock's
 *     two-color wash (lib/cardArt/collabStock; "i want a modified version of the stock card for
 *     collabs. the pinstripes one", and of the drawing with the wash, "C1-B is g2g"). And on EVERY
 *     face its border, its ribbon's outline and lettering, and its seal's rim take the set's FIRST
 *     color, where they took the darker of the two ("the brand's primary color should be the color
 *     of the border and ribbon"). The front's picture changes for a collab word on Stock (light),
 *     and on every face for a collab word whose set was typed lighter color first. No other word's
 *     picture changes: a rarity's stock card, the dark stock card, every place, the letters, and
 *     the back are as they were. Every card picture's address moves with this number all the same
 *     (a collab word's address also names its set and stamp, `c`, which this does not change).
 * 25: vaudeville 3-finger character gloves, cupped diagonal holding-hands clasp, and curved-ground
 *     arm/clasp alignment on hills, globes, bridges, and wires (tileShapes, OgTile, wordCard).
 * 26: Collector's Tabletop Pure Engraved Cross-Twill (#14212b / #eae0c7) behind share cards, videos & banners.
 * 27: Ground-aware card border/shadow (#3d5669 + #091016 on dark, #1b1714 on light) and exact
 *     unclipped outer card box (cardW + 2*bw, concentric radius CARD_CORNER*cardW + bw) so all 4
 *     corners sit symmetrically inside the 2.6% corner radius.
 * 28: Concentric card corner geometry (decisions.md #99; Option B — Balanced Playing Card):
 *     CARD_CORNER = 26/1200 (2.1667%), front corner medallions with outer r=13 / inner r=6 matching
 *     the outer rule (13 + 13 = 26), and concentric back plate rules (o=16 -> rx=10 -> hairline 4;
 *     field 63 rx=8 -> field hairline 57 rx=14).
 * 29: Collector's Case sticker polish (ink-black barcode, "Authenticated", and site; extra right
 *     padding; single-SVG centered seal ring) and 1080p (1920px) saved image & video exports.
 * 30: SVG-native curved-ground pose + Söhne Fett vector glyph outlines in OgTile (zero Satori
 *     2-decimal CSS matrix rounding drift on curved scenes and 1080p canvases).
 * 31: two faces' details (decisions.md #125; the owner, 2026-12-05): Night Rooftop's bulbs hang from
 *     the wire and turn with it, and the Gondola's two poles stand behind the boat, by the sidewalk.
 *     No other face, the letters, the ribbon, or the back changed. A picture is kept for a week at
 *     the edge, so without a new number a kept copy would show the old drawing.
 * 32: the face audit's fixes on thirteen faces (decisions.md #129; the owner, 2026-12-05): fourteen
 *     small details, the Bookshelf's and the Trophy Case's sides run 116 and 124 units deep to one
 *     vanishing point (and the Trophy Case's wall is a darker green), and Night Rooftop's and the Sea
 *     Floor's floor light lies in perspective. The letters, the ribbon, and the back did not change.
 * 33: the Bookshelf's books and the Trophy Case's prizes stand in their cases' own perspective, and the
 *     Bookshelf's top row is taller (decisions.md #145; the owner, 2026-12-23). Nothing else changed.
 */
export const CARD_LOOK = 33;

/** The card picture. X: 1200×630 (1.91:1). Farcaster: 1200×800 (3:2, the embed spec). */
export function showcaseCardUrl(text: string, ratio: "x" | "fc" = "x", scene?: SceneId, saved = false, stage?: number | null, mark?: string | null, caseDay?: string | null): string {
  return `${SITE_URL}${showcaseCardPath(text, ratio, scene, saved, stage, mark, null, caseDay)}`;
}

/**
 * The card's path on this site. The game reads the picture through it (Save image), because
 * `SITE_URL` may name another origin than the page's (a preview build, localhost).
 *
 * `saved`: the picture travels alone (Save image, and later the share video), so it carries a
 * quiet wordmark in its corner. A link card carries no name: X shows the site under it and the
 * post names @lexigotchi, and Farcaster's card has the game's button (decisions.md #23).
 *
 * `ground`: a saved picture's background, the player's choice (decisions.md #84; the share video's
 * two, lib/cardArt/videoGround). Named in the address, since a picture is kept by its address. A
 * link's picture has no choice (it is on the dark one), so the address names none.
 *
 * `caseDay`: the day the word went in its Collector's case (`caseDayOf`), when the game shows it in
 * one. The picture draws the case only where the server says the word shows one (decisions.md #110).
 */
export function showcaseCardPath(text: string, ratio: "x" | "fc" = "x", scene?: SceneId, saved = false, stage?: number | null, mark?: string | null, ground?: Ground | null, caseDay?: string | null): string {
  return `/s/${text}/card${sceneQuery(scene, { ...(ratio === "fc" ? { ratio: "3x2" } : {}), ...(saved ? { saved: "1" } : {}), ...(saved && ground ? { ground } : {}), v: String(CARD_LOOK), ...stageQuery(stage), ...markQuery(mark), ...caseQuery(caseDay) })}`;
}

/** How long a card's picture is kept: a day in browsers and a week at the edge, or five minutes. */
export const CARD_CACHE_LONG = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";
export const CARD_CACHE_SHORT = "public, max-age=300, s-maxage=300";
/**
 * Which of the two a card's picture gets. Long only when nothing on it can still change under
 * this address: its number is known (`waiting` is false), its stage was read (`level` is not
 * null), and the address names the stage it shows (`hint`; none means "not ascended"). So an old
 * link to a word that has since ascended, and an address that names a stage the word isn't at, are
 * asked again soon and never kept for a week.
 */
export function cardPictureCache({
  waiting,
  level,
  hint,
  mark = null,
  look = null,
  caseHint = null,
  caseDay = null,
}: {
  waiting: boolean;
  level: number | null;
  hint: number | null;
  /** the collab look the address names (`c`) */
  mark?: string | null;
  /** the look the word has now */
  look?: string | null;
  /** the case day the address names (`k`) */
  caseHint?: string | null;
  /** the case day the word shows now (none: no case). A read that failed is `waiting`. */
  caseDay?: string | null;
}): string {
  // And its look: an address that names another look than the word's (an old link to a word whose
  // collab set has since been revealed) is asked again soon, never kept for a week. And its case
  // the same way (decisions.md #110): a link made before the word went in its case, or after it
  // came out, is asked again soon.
  return !waiting && level !== null && (hint ?? 0) === level && mark === look && caseHint === caseDay ? CARD_CACHE_LONG : CARD_CACHE_SHORT;
}

/**
 * The share video's pictures of a word in its Collector's case (decisions.md #110): `case=1` asks
 * for the card in its case, and `k` names the day it went in (`caseDayOf`), as a link does. The
 * server draws the case only where it says the word shows one, and otherwise the bare card's very
 * picture. A word the game shows in no case asks for none, so its addresses are what they were.
 */
const videoCaseQuery = (day?: string | null): Record<string, string> => (day ? { case: "1", ...caseQuery(day) } : {});

/**
 * The card's front alone, 1200×675 with clear corners: no table under it. The share loop turns it
 * over (components/cards/loop), so it wants the card itself, the size of the back's picture.
 * `caseDay`: the word is in its case (`videoCaseQuery`).
 */
export function showcaseFacePath(text: string, scene?: SceneId, stage?: number | null, mark?: string | null, caseDay?: string | null): string {
  return `/s/${text}/card${sceneQuery(scene, { face: "1", v: String(CARD_LOOK), ...stageQuery(stage), ...markQuery(mark), ...videoCaseQuery(caseDay) })}`;
}

/**
 * The NFT's picture (decisions.md #73: "Card on a square plate"): the card's front on the engraved
 * table, 2048×2048 (the owner's choice: OpenSea asks for 3000, which took over 30 seconds to draw
 * cold), so a square grid crops nothing. Its address names
 * the look, the stage, and the collab mark, as the other card pictures' do, so a word whose look
 * changes gets a new picture rather than a kept one.
 */
export function showcaseSquarePath(text: string, scene?: SceneId, stage?: number | null, mark?: string | null): string {
  return `/s/${text}/card${sceneQuery(scene, { square: "1", v: String(CARD_LOOK), ...stageQuery(stage), ...markQuery(mark) })}`;
}

/**
 * The card's front WITHOUT its letters: the stage the share video's living letters stand on (the
 * scene, the frame, the ribbon). The player's browser draws the letters over it, a frame at a time,
 * so that they breathe and blink (components/cards/loop/liveFront; decisions.md #48, part 7).
 */
export function showcaseStagePath(text: string, scene?: SceneId, stage?: number | null, mark?: string | null, caseDay?: string | null): string {
  return `/s/${text}/card${sceneQuery(scene, { face: "1", letters: "0", v: String(CARD_LOOK), ...stageQuery(stage), ...markQuery(mark), ...videoCaseQuery(caseDay) })}`;
}

/**
 * The back of the word's card, for the share loop's turning card (`/s/<word>/back`, same origin).
 * Its look is in its address too (CARD_LOOK): the picture is kept for minutes by browsers and the
 * edge, and a redrawn back must not be served from an old copy. `caseDay`: the word is in its case
 * (`videoCaseQuery`), and the back is the case's, seen from behind.
 */
export function showcaseBackPath(text: string, stage?: number | null, caseDay?: string | null): string {
  return `/s/${text}/back${sceneQuery(undefined, { v: String(CARD_LOOK), ...stageQuery(stage), ...videoCaseQuery(caseDay) })}`;
}

/** The cast's words. The link goes separately as the cast's embed. */
export function showcasePostText(text: string): string {
  return `${text} ✨ spelled with letters I raised in Lexigotchi`;
}

/**
 * The X post's words: the same sentence, naming the game's X account. Only on X, because
 * "@lexigotchi" in a cast would name someone else's Farcaster account. The link goes in X's `url`
 * parameter, and its page's og:image is this showcase's own card (`showcaseCardUrl`).
 */
export function showcaseXText(text: string): string {
  return `${text} ✨ spelled with letters I raised in @${X_HANDLE}`;
}

/** Share copy when a word is bought on the Market (CelebrateSheet). */
export function boughtWordPostText(text: string): string {
  return `${text} ✨ just added to my collection in Lexigotchi`;
}

export function boughtWordXText(text: string): string {
  return `${text} ✨ just added to my collection on @${X_HANDLE}`;
}

/**
 * Farcaster share copy for pulling one of the six rarest letters out of an envelope (MailSheet).
 * Never names "@lexigotchi" (on Farcaster that is someone else) and never uses the word "post".
 */
export function rarePullPostText(char: string, rarest: boolean, supply?: number): string {
  const ch = char.toLowerCase();
  const cap = supply && supply > 0 ? ` (${supply.toLocaleString("en-US")} in packs, ever)` : "";
  return rarest
    ? `Just pulled ${article(ch)} ${ch} in Lexigotchi! The rarest letter in the game${cap}.`
    : `Just pulled ${article(ch)} ${ch} in Lexigotchi! One of the rarest letters in the game${cap}.`;
}

/**
 * Active trade-request share (Forever Loops #4A): when a player is 1 letter short of spelling an
 * unclaimed dictionary word, let them ask other players to list or swap that letter on the Market.
 * Cast text never mentions "@lexigotchi" (on Farcaster that's someone else); X text always tags it.
 */
export function askLetterPostText(word: string, letter: string, tier: Tier): string {
  const ch = letter.toLowerCase();
  return `One ${ch} away from spelling ${word.toUpperCase()} (${tier}) in Lexigotchi. Anyone have ${article(ch)} ${ch} to list or swap on the Market?`;
}

export function askLetterXText(word: string, letter: string, tier: Tier): string {
  const ch = letter.toLowerCase();
  return `One ${ch} away from spelling ${word.toUpperCase()} (${tier}) on @${X_HANDLE}. Anyone have ${article(ch)} ${ch} to list or swap on the Market?`;
}

/**
 * X's web composer, prefilled. On a phone with the X app, this link opens the app.
 *
 * Every X post the game opens tags @lexigotchi (starl3xx, 2026-11-24: "all X share posts need to tag
 * @lexigotchi"). A text that doesn't name the account gets it appended here, so no future share can
 * skip it. The tag goes in the text rather than X's `via` parameter, which some X clients drop and
 * which would tag it twice next to an in-sentence mention. The `url` must be a page whose og:image
 * shows what is being shared (for a showcase, its own letter card), never just the generic card.
 */
export function xIntentUrl(text: string, url: string): string {
  const tag = `@${X_HANDLE}`;
  const u = new URL("https://x.com/intent/post");
  u.searchParams.set("text", text.toLowerCase().includes(tag) ? text : `${text} ${tag}`);
  u.searchParams.set("url", url);
  return u.toString();
}
