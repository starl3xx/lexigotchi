import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { CARD_EDGE, CARD_SERIF, CARD_SERIF_FILE, CARD_SHADOW, cardTier, cornerMark, wordCard } from "./wordCard";
import { SOEHNE_BOOK, SOEHNE_BOOK_FILE } from "./caseCard";
import { CARD_H, CARD_W, svgDoc } from "@/lib/cardArt/engrave";
import { CARD_CORNER, CARD_PAPER } from "@/lib/cardArt/looks";
import { tableImage } from "@/lib/cardArt/table";
import { GROUND_INK, LINK_GROUND } from "@/lib/cardArt/videoGround";
import { SEAL, sealInk } from "@/lib/cardArt/seal";
import { MATERIAL_LINE, materialPlate } from "@/components/cards/material";
import { cardNo } from "@/lib/cardFacts";
import { cardNumberRead } from "@/lib/onchain/cardNumbers";
import { cardLevelOf } from "@/lib/onchain/cardLevel";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { SETS_WHOLE_MS, collabSoonRead } from "@/lib/raritySoon";
import { stampDataOf } from "@/lib/sets/stampData";
import { DEFAULT_SCENE } from "@/lib/scenes";
import { parseShowcase } from "@/lib/showcaseServer";
import type { RevealPictureText, RevealTag } from "@/lib/revealPicture";

/**
 * The daily reveal's picture for the game's X account (/api/cron/x-posts; the words are
 * lib/revealPicture's): the day's word as its card, on the share video's dark table, and beside it
 * a paper tag with the day and what happened to the jackpot. The earnings picture's design
 * (app/e/[token]/card), at the size of a saved picture: 1920 by 1080, X's shape for a picture that
 * travels alone.
 *
 * - **Drawn where it is posted, from the chain's facts, never at an address.** A public address
 *   that took the figures would let anyone make the game's picture say any amount; one that read
 *   the chain would be a second reader of the day. The X job has the facts in hand.
 * - **The card is the stock card, in lowercase, as the game draws an unclaimed word** (the picture
 *   the X post had before this one): the word's rarity and its collab look, its number and its
 *   gilding when it has an owner, never its case.
 * - **Every fact on the card is read whole, or nothing is drawn** (Bugbot on #594): X keeps a post
 *   for good, so a read that failed or ran late is never drawn as "no number", "not gilded", or a
 *   collab word in its rarity's look. The job isn't a crawler, so it waits for the reads (never the
 *   link picture's short waits), and `RevealFactsUnread` tells it to try at its next run.
 * - **A held-back day's card lies face down** (decisions.md #97): `faceDownCard` takes no word and
 *   no rarity, on purpose, as the Jackpot page's face-down card (cards/FaceDownCard): Common's plate
 *   and the game's seal, whatever the word is worth.
 * - **The tag is lettered as the earnings tag is:** a name in Söhne, a figure in the card's serif,
 *   the amount in the game's gold.
 *
 * The fonts are read when a picture is drawn, not when this file loads, so a missing file fails
 * the picture (the caller falls back to the word's own picture), never the X job. next.config.mjs
 * names them for the X job's function (`outputFileTracingIncludes`).
 */

export const REVEAL_W = 1920;
export const REVEAL_H = 1080;
/** Everything below is laid out in the earnings picture's 1200-wide units, then scaled. */
const S = REVEAL_W / CARD_W;
const u = (n: number) => Math.round(n * S);

const INK = "#1b1714";
const SOFT = "rgba(27, 23, 20, 0.66)";
const GOLD_DEEP = "#b07d20"; // the sheet's number (tailwind gold.deep: display numbers)
const TABLE_INK = GROUND_INK[LINK_GROUND];
const TAG_EDGE = CARD_EDGE[LINK_GROUND];
const SHADOW = `${u(7)}px ${u(9)}px 0 ${CARD_SHADOW[LINK_GROUND]}`;
const RULE = `${u(3)}px dashed rgba(27, 23, 20, 0.3)`;

const CARD_UNITS = 680;
const GAP_UNITS = 30;
const TAG_UNITS = CARD_W - 2 * 38 - CARD_UNITS - GAP_UNITS;

/** A fact the card needs couldn't be read: nothing is drawn, and the X job tries again at its next run. */
export class RevealFactsUnread extends Error {
  constructor(what: string) {
    super(`the card's ${what} couldn't be read`);
    this.name = "RevealFactsUnread";
  }
}


const svgImage = (doc: string) => `data:image/svg+xml;base64,${Buffer.from(doc).toString("base64")}`;

/**
 * How wide an amount sets in the card's serif, in ems: Source Serif 4 Bold's own advance widths,
 * read from the font file (its figures are 0.569 em, a letter as wide as an M where it isn't
 * listed). The earnings tag's measure (a figure at half an em) set "213.40M" past the tag's edges.
 */
const SERIF_EMS: Record<string, number> = { ".": 0.312, ",": 0.312, " ": 0.218, K: 0.744, M: 0.925, B: 0.686, T: 0.671 };
export const figureEms = (text: string) => [...text].reduce((w, ch) => w + (/[0-9]/.test(ch) ? 0.569 : (SERIF_EMS[ch] ?? 0.925)), 0);

/** A card face down: Common's plate and the game's seal. No word, no rarity: nothing about the day's word can show. */
export function faceDownCard(cardW: number) {
  const k = cardW / CARD_W;
  const cardH = Math.round(CARD_H * k);
  const bw = Math.round(4 * k);
  const seal = Math.round(cardH * 0.74); // globals.css .fd-seal: 74% of the card's height, centred, at half strength
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        width: cardW + 2 * bw,
        height: cardH + 2 * bw,
        overflow: "hidden",
        background: INK,
        borderRadius: Math.round(CARD_CORNER * cardW) + bw,
        border: `${bw}px solid ${TAG_EDGE}`,
        boxShadow: `${Math.round(7 * k)}px ${Math.round(9 * k)}px 0 ${CARD_SHADOW[LINK_GROUND]}`,
      }}
    >
      <img src={svgImage(svgDoc(materialPlate("common"), CARD_W, CARD_H, true))} width={cardW} height={cardH} style={{ position: "absolute", left: 0, top: 0 }} />
      <img src={svgImage(svgDoc(sealInk(MATERIAL_LINE.common), SEAL, SEAL))} width={seal} height={seal} style={{ position: "absolute", left: Math.round((cardW - seal) / 2), top: Math.round((cardH - seal) / 2), opacity: 0.5 }} />
    </div>
  );
}

/** The tag: a slip of the card's paper with a punched hole, a little askew, as the earnings tag lies. */
function tag(t: RevealTag) {
  const w = u(TAG_UNITS);
  const pad = u(30);
  const amountSize = t.amount ? Math.min(u(112), Math.floor((w - pad * 2) / figureEms(t.amount))) : 0;
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: w,
        padding: `${pad + u(30)}px ${pad}px ${pad}px`,
        background: CARD_PAPER,
        border: `${u(4)}px solid ${TAG_EDGE}`,
        borderRadius: u(22),
        boxShadow: SHADOW,
        transform: "rotate(2deg)",
        color: INK,
      }}
    >
      {/* the punched hole: the table shows through it */}
      <div style={{ position: "absolute", left: w / 2 - u(12) - u(4), top: u(16), width: u(24), height: u(24), borderRadius: u(12), border: `${u(4)}px solid ${TAG_EDGE}`, background: TABLE_INK.ground, display: "flex" }} />
      <div style={{ display: "flex", fontFamily: SOEHNE_BOOK, fontWeight: 400, fontSize: u(27), color: SOFT }}>{t.kicker}</div>
      <div style={{ display: "flex", fontFamily: "Soehne", fontWeight: 800, fontSize: u(40), lineHeight: 1.15, marginTop: u(2) }}>{t.date}</div>
      {t.what && t.amount && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", alignSelf: "stretch", marginTop: u(18), paddingTop: u(16), borderTop: RULE }}>
          <div style={{ display: "flex", fontFamily: SOEHNE_BOOK, fontWeight: 400, fontSize: u(27), color: SOFT }}>{t.what}</div>
          {/* the figure, in the card's serif and the game's gold */}
          <div style={{ display: "flex", fontFamily: CARD_SERIF, fontWeight: 700, fontSize: amountSize, lineHeight: 1, marginTop: u(4), color: GOLD_DEEP }}>{t.amount}</div>
          <div style={{ display: "flex", fontFamily: "Soehne", fontWeight: 800, fontSize: u(30), lineHeight: 1.15, color: SOFT }}>{t.unit}</div>
        </div>
      )}
    </div>
  );
}

/**
 * What the chain and the sets say of the day's card, every fact read whole (Bugbot on #594), or
 * `RevealFactsUnread`: the word's tiles in lowercase, its sets' looks, the game's tier, the stamp,
 * its number, and its stage. The picture draws from it, and the X job sends the tier and the stage
 * to the video's run (decisions.md #132), so the two never disagree.
 */
export async function readRevealCard(revealed: string) {
  // The stock card in lowercase, as the game draws an unclaimed word, with what the chain says of it.
  const tiles = parseShowcase(revealed.toLowerCase());
  if (!tiles) throw new Error(`not a word: ${revealed}`);
  const word = tiles.map((t) => t.char).join("");
  const { looks: collab, known } = await collabSoonRead(SETS_WHOLE_MS);
  if (!known) throw new RevealFactsUnread("look (the sets)");
  const tier = cardTier(tiles, collab);
  const mine = collab.get(word.toUpperCase());
  const [stamp, number, level] = await Promise.all([
    mine ? stampDataOf(mine) : null,
    tier ? cardNumberRead(word) : null,
    tier && isSuiteDeployed() ? cardLevelOf(word) : 0,
  ]);
  if (mine?.stamp && !stamp) throw new RevealFactsUnread("stamp");
  if (number === undefined) throw new RevealFactsUnread("number");
  if (level === null) throw new RevealFactsUnread("gilding");
  return { tiles, collab, tier, stamp, number, level };
}

/**
 * The reveal's picture as PNG bytes, 1920 by 1080. Throws `RevealFactsUnread` when a fact on the
 * card couldn't be read (the caller waits a run), anything else when it can't be drawn (the caller
 * falls back to the word's saved picture).
 */
export async function drawRevealPicture(text: RevealPictureText): Promise<ArrayBuffer> {
  const cardW = u(CARD_UNITS);
  let card;
  if (text.word === null) card = faceDownCard(cardW);
  else {
    const { tiles, collab, stamp, number, level } = await readRevealCard(text.word);
    card = wordCard({ tiles, scene: DEFAULT_SCENE, cardW, collab, stamp, no: cardNo(number), gild: level, ground: LINK_GROUND });
  }
  const font = (file: string) => readFileSync(join(process.cwd(), file));
  const res = new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: u(GAP_UNITS),
          width: REVEAL_W,
          height: REVEAL_H,
          fontFamily: "Soehne",
          backgroundColor: TABLE_INK.ground,
        }}
      >
        {/* the engraved table the word's own pictures lie on (lib/cardArt/table) */}
        <img src={tableImage(REVEAL_W, REVEAL_H, TABLE_INK)} width={REVEAL_W} height={REVEAL_H} style={{ position: "absolute", left: 0, top: 0 }} />
        {card}
        {tag(text.tag)}
        {cornerMark(false, LINK_GROUND, S)}
      </div>
    ),
    {
      width: REVEAL_W,
      height: REVEAL_H,
      fonts: [
        { name: "Soehne", data: font("public/fonts/soehne-fett.ttf"), weight: 800, style: "normal" },
        { name: SOEHNE_BOOK, data: font(SOEHNE_BOOK_FILE), weight: 400, style: "normal" },
        { name: CARD_SERIF, data: font(CARD_SERIF_FILE), weight: 700, style: "normal" },
      ],
    },
  );
  return res.arrayBuffer();
}
