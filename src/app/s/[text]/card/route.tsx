import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { CARD_SERIF, CARD_SERIF_FILE, cardTier, cornerMark, cornerMarkBox, wordCard } from "../../../_og/wordCard";
import { SOEHNE_BOOK, SOEHNE_BOOK_FILE, caseCard } from "../../../_og/caseCard";
import { cardPictureCache, parseLinkCase, parseLinkMark, parseLinkStage } from "@/lib/showcase";
import { parseShowcase } from "@/lib/showcaseServer";
import { parseLinkScene } from "@/lib/scenes";
import { cardNo } from "@/lib/cardFacts";
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";
import { NAVY_TABLE, tableImage } from "@/lib/cardArt/table";
import { GROUND_INK, LINK_GROUND, parseGround } from "@/lib/cardArt/videoGround";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { SETS_WHOLE_MS, collabSoonRead } from "@/lib/raritySoon";
import { stampDataOf } from "@/lib/sets/stampData";
import { cardNumberOf, cardNumberRead, cardNumberSoon } from "@/lib/onchain/cardNumbers";
import { cardLevelOf, cardLevelSoon } from "@/lib/onchain/cardLevel";
import { isWord } from "@/lib/dictionary";
import { CASE_VIDEO_WAIT_MS, NOT_CASED, caseSoon } from "@/lib/shop/caseSoon";
import { caseFit, caseVideoGeometry } from "@/lib/cardArt/caseArt";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { collabCardLook } from "@/lib/collabLook";
import { hiddenFromPages } from "@/lib/sets/pageHidden";

/**
 * A word's share picture: its card (decisions.md #34), as the game draws it. The card's own paper,
 * the scene's art in the frame's window (`?scene=`, lib/scenes; the Stage when a link names none),
 * the word's tile characters standing in it in the finish of the word's rarity (lib/rarityFinish,
 * still: a picture has no light passing), the frame in the rarity's ink, and the ribbon.
 *
 * - **The card lies on a dark table.** Default 1200×630, X's large-card shape (1.91:1).
 *   `?ratio=3x2` gives 1200×800 for the Farcaster embed, whose spec requires 3:2. The card itself
 *   is always 16:9, as in the game.
 * - **`?face=1&letters=0` is that front without its letters:** the stage the share video's living
 *   letters stand on (cards/loop/liveFront draws them in the player's browser).
 * - **`?face=1` is the card's front alone,** 1200×675, edge to edge with no table: the share loop
 *   turns it over (components/cards/loop), beside the back's picture.
 * - **`?square=1` is the NFT's picture** (decisions.md #73): the card on the table, 2048×2048 (the
 *   owner's choice over OpenSea's 3000: a cold 3000 took 34 to 37 seconds on Vercel); the token
 *   metadata names it (lib/wordMetadata, `showcaseSquarePath`).
 * - **The card is drawn by `_og/wordCard`,** which the earnings share's picture draws too.
 * - **The art and the frame are the game's own pictures** (lib/cardArt), each placed as one image.
 * - **The ribbon's lettering is Source Serif 4,** the card's serif in the game too (decisions.md
 *   #52: one face for every player and every picture). A server has no fonts of its own, so the
 *   bold file is loaded here. Its license is beside it (public/fonts/sourceserif4-LICENSE.txt).
 *   The picture's figures are lining ones: this renderer sets no old-style figures.
 * - **The card's number is the chain's,** never the link's: nothing in the query can put a number
 *   on a card. A word with no number yet, and a house card, have none on the ribbon. The picture
 *   waits a second and a half for the number at most, then is drawn without it.
 *
 * - **The letters' gilding is the chain's too** (decisions.md #48): the word's ascension stage is
 *   read as its number is, and its letters wear it as they do in the game. The address may name a
 *   stage (`g`), but only so that a word's picture gets a new address when its stage changes:
 *   nothing in the query is drawn. A picture whose address doesn't name the stage it shows is kept
 *   for minutes, not a week (lib/showcase, cardPictureCache).
 *
 * - **A word in its Collector's case is drawn in its case** (decisions.md #110; the owner,
 *   2026-12-02: "When cased, Share should generate images/video of the card *in its case*, not
 *   uncased"): the link's picture and the saved one, never the NFT's square (the case is the
 *   player's, not the token's). Whether it is cased is the SERVER's answer (lib/shop/caseSoon),
 *   never the link's: the address may name the day it went in (`k`), only so that the picture gets
 *   a new address when that changes. A read that fails draws the card out of its case, kept for
 *   minutes. The card shrinks to fit the case on the table (_og/caseCard).
 * - **The video's front is drawn in its case only when its address asks (`face=1&case=1`),** and
 *   then by the same rule: the server says the word is in one. It is the slab alone, edge to edge,
 *   at the video's size (lib/cardArt/caseArt, `caseVideoGeometry`), with the card's front in the
 *   well and no streak of light (the video lays that over its own letters). A word the server
 *   finds in no case gets the bare front, the very picture `face=1` draws, and the video knows it
 *   by its size (cards/loop/makeLoop). `face=1` without `case=1` never asks, as before.
 *
 * - **`?face=1&x=1` is the video's front for the game's own X post** (decisions.md #132): X keeps a
 *   post for good, so every fact on the card is read whole (the sets with a long wait, the number
 *   and the stage told apart from "none"), or the answer is a 503 and nothing is drawn. The video
 *   then fails, and the post goes out with its picture. Only with `face=1`.
 *
 * No name on a link card (decisions.md #23): X prints the site under the card and the post names
 * @lexigotchi; Farcaster's card carries the game's button. `?saved=1` is the picture that travels
 * alone (Save image), so it carries a quiet wordmark in the table's corner.
 */

/**
 * The NFT picture's side. OpenSea asks for 3000×3000, but a cold 3000 card took 34 to 37 seconds on
 * Vercel (2026-11-28), and a marketplace's first fetch may not wait that long: the owner chose
 * "2048" (about half the time). A letter's picture stays 3000 (`/l/{id}/card`, about 11 seconds).
 */
const SQUARE = 2048;
/** A cold card still takes seconds to draw: room for one. */
export const maxDuration = 60;

// TTF and OTF: Satori (next/og) can't read the app's woff2 (same as /embed-image).
const soehneBold = readFileSync(join(process.cwd(), "public/fonts/soehne-fett.ttf"));
const serifBold = readFileSync(join(process.cwd(), CARD_SERIF_FILE));
const soehneBook = readFileSync(join(process.cwd(), SOEHNE_BOOK_FILE));

export async function GET(req: Request, { params }: { params: Promise<{ text: string }> }) {
  const tiles = parseShowcase((await params).text);
  if (!tiles) return new Response("No such card", { status: 404 });
  // A word held back for a set has no card to show (decisions.md #111). Kept only a minute: it
  // draws once its set unlocks.
  if (await hiddenFromPages(tiles.map((t) => t.char).join(""))) return new Response("No such card", { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });

  const url = new URL(req.url);
  const face = url.searchParams.get("face") === "1";
  const hd = url.searchParams.get("hd") === "1";
  const square = !face && url.searchParams.get("square") === "1";
  const tall = !face && !square && url.searchParams.get("ratio") === "3x2";
  const saved = !face && !square && url.searchParams.get("saved") === "1";
  const scene = parseLinkScene(url.searchParams.get("scene"));
  // The picture, and the card on it.
  // Saved images export at 1080p (1920×1080, or 1920×1280 for 3:2); OG crawler links stay 1200×630 / 1200×800.
  // Bare video faces support `?hd=1` (1920×1080) while preserving default 1200×675.
  const W = square ? SQUARE : saved || (face && hd) ? 1920 : CARD_W;
  const H = square ? SQUARE : face ? (hd ? 1080 : CARD_H) : saved ? (tall ? 1280 : 1080) : tall ? 800 : 630;
  const cardW = square ? Math.round(SQUARE * 0.88) : face ? W : saved ? (tall ? 1728 : 1536) : tall ? 1080 : 960;
  const scale = W / CARD_W;
  // The table under the card (decisions.md #84): the NFT's square keeps the navy table; a saved
  // picture lies on the background the player chose (the dark one if the address names none, as
  // the Telegram welcome's does); a link's picture on the dark one, as the share video's dark one.
  const ground = saved ? (parseGround(url.searchParams.get("ground")) ?? LINK_GROUND) : LINK_GROUND;
  const ink = square ? NAVY_TABLE : GROUND_INK[ground];

  // The word's rarity, from the word itself: a link can't claim a tier. A house card (HEYOO) isn't
  // a dictionary word, so it has none and stays plain.
  const word = tiles.map((t) => t.char).join("");
  // Whether the word is in its case, asked at once, beside the sets: for a link's picture or a saved
  // one, and for the video's front when its address asks (`case=1`; the player's browser asks, so
  // it waits longer), and only for a dictionary word (a house card has no case).
  const caseFace = face && url.searchParams.get("case") === "1";
  // The X post's video (`x=1`): every fact read whole, or a 503 (decisions.md #132).
  const whole = face && url.searchParams.get("x") === "1";
  const casing = !isWord(word) ? Promise.resolve(NOT_CASED) : caseFace ? caseSoon(word, CASE_VIDEO_WAIT_MS) : !face && !square ? caseSoon(word) : Promise.resolve(NOT_CASED);
  const { looks: collab, known: setsRead } = await collabSoonRead(whole ? SETS_WHOLE_MS : undefined);
  const tier = cardTier(tiles, collab);
  // A collab word's own look, and its set's stamp as bytes (never fetched from this site's own route).
  const mine = collab.get(word.toUpperCase());
  const stamp = mine ? await stampDataOf(mine) : null;
  // Not for long: a crawler is waiting for this picture (cardNumberSoon). A picture drawn without
  // its number is kept for minutes only, below.
  // The stage the same way. A house card has none; before the game is deployed there is none to read.
  // The stage the address names is passed along only as a reason to read again (cardLevel says why).
  const hint = parseLinkStage(url.searchParams.get("g"));
  // A crawler is waiting for a link picture, so its reads have a short wait and it is drawn with
  // what is known. The video's front (`face`) is asked for by the player's own browser, beside the
  // back's picture (app/s/[text]/back), which waits for its reads: the front waits for the same
  // ones, so the two faces of one video can never disagree about the word's number or its
  // gilding (Bugbot on #247: a slow read gave an ungilded front and a gilded back). The NFT's
  // square picture waits too (Bugbot on #360): a marketplace keeps the first picture it is given at
  // an address, and its metadata waited for the number and the stage, so the picture must as well.
  const waits = face || square;
  const [number, level, cased] = await Promise.all([
    tier ? (whole ? cardNumberRead(word) : waits ? cardNumberOf(word).catch(() => null) : cardNumberSoon(word)) : null,
    tier && isSuiteDeployed() ? (waits ? cardLevelOf(word, hint) : cardLevelSoon(word, hint)) : 0,
    casing,
  ]);
  if (whole) {
    const unread = !setsRead ? "the sets" : mine?.stamp && !stamp ? "the stamp" : number === undefined ? "the number" : level === null ? "the stage" : !cased.known ? "the case" : null;
    if (unread) return new Response(`Not drawn: ${unread} couldn’t be read`, { status: 503, headers: { "cache-control": "no-store" } });
  }
  const no = cardNo(number);
  // In its case: the widest case that fits this picture (clear of a saved picture's corner mark), or
  // the video's front, the video's own case edge to edge; and the card drawn to fit its well.
  const fit = !cased.since ? null : caseFace ? { x: 0, y: 0, g: caseVideoGeometry() } : caseFit(W, H, saved ? cornerMarkBox(tall, ground, W, H, scale) : null, scale);
  // The sticker's ink: the card's look's, as on the game's case.
  const caseInk = (mine ? collabCardLook(mine) : CARD_LOOKS[tier ?? "Common"]).ink;

  // The front without its letters (`letters=0`, only with `face=1`): the share video draws them itself.
  const card = wordCard({
    tiles,
    scene,
    cardW,
    collab,
    stamp,
    no,
    gild: level ?? 0,
    bare: face && !fit,
    letters: !(face && url.searchParams.get("letters") === "0"),
    ground: square ? LINK_GROUND : ground,
    ...(fit ? { cardW: fit.g.card.w, cased: true } : {}),
  });

  // A known number is for good, and so is a card with none to wait for: a day in browsers, a week
  // at the edge (CARD_LOOK in the address starts every cache again when the look changes). A word
  // whose number hasn't been read yet (made a moment ago, or the chain read failed) is asked again soon.
  const waiting = !!tier && !no && isSuiteDeployed();
  return new ImageResponse(
    face ? (
      fit && cased.since ? (
        // the video's front in its case: the slab alone, its streak of light left for the video to lay over the letters
        <div style={{ position: "relative", display: "flex", width: fit.g.w, height: fit.g.h, fontFamily: "Soehne" }}>
          {caseCard({ g: fit.g, at: fit, card, ink: caseInk, since: cased.since, code: word, gloss: false })}
        </div>
      ) : (
        card
      )
    ) : (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: W,
          height: H,
          fontFamily: "Soehne",
          backgroundColor: ink.ground,
        }}
      >
        {/* the table, engraved (lib/cardArt/table): a still picture under the card, placed as a scene is */}
        <img src={tableImage(W, H, ink)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} />
        {fit && cased.since
          ? caseCard({ g: fit.g, at: fit, card, ink: caseInk, since: cased.since, code: word, ground })
          : card}
        {saved && cornerMark(tall, ground, scale)}
      </div>
    ),
    {
      width: face && fit ? fit.g.w : W,
      height: face && fit ? fit.g.h : H,
      fonts: [
        { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
        { name: CARD_SERIF, data: serifBold, weight: 700, style: "normal" },
        { name: SOEHNE_BOOK, data: soehneBook, weight: 400, style: "normal" },
      ],
      // Kept long only when the address names the look the word has (`c`), the sets were read (a
      // failed read draws a collab word in its rarity's look), and the stamp it has was drawn. And
      // its case: the case was read, and the address names the day the word went in it (`k`), or
      // none for a word in no case. The NFT's square never asks, nor the video's front unless its
      // address does (`case=1`).
      headers: {
        "cache-control": cardPictureCache({
          waiting: waiting || !setsRead || (!!mine?.stamp && !stamp) || !cased.known,
          level,
          hint,
          mark: parseLinkMark(url.searchParams.get("c")),
          look: mine?.mark ?? null,
          ...(square || (face && !caseFace) ? {} : { caseHint: parseLinkCase(url.searchParams.get("k")), caseDay: cased.day }),
        }),
      },
    },
  );
}
