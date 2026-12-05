import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { OgTile } from "../../../_og/tile";
import { CARD_SERIF, CARD_SERIF_FILE } from "../../../_og/wordCard";
import { SOEHNE_BOOK, caseCard } from "../../../_og/caseCard";
import { parseLinkStage } from "@/lib/showcase";
import { parseShowcase } from "@/lib/showcaseServer";
import { cardLevelOf } from "@/lib/onchain/cardLevel";
import type { Tier } from "@/lib/economy";
import { tierCountsWith, tierFn, tierWith } from "@/lib/rarity";
import { SETS_WHOLE_MS, collabSoon, collabSoonRead } from "@/lib/raritySoon";
import { collabBack, tintOf } from "@/lib/collabLook";
import { collabLine } from "@/lib/cardFacts";
import { tierMarkPaths } from "@/lib/tierMark";
import { PIP_Y, pipPath } from "@/components/game/tileShapes";
import { cardDigits, shortTokenId, tierCount, type WordStory } from "@/lib/cardFacts";
import { backFoot, backLedger } from "@/lib/backPicture";
import { NUMBERED_HEADER } from "@/components/cards/stamp";
import { rackPaths } from "@/lib/cardArt/rack";
import { readBackFacts } from "@/lib/backPictureFacts";
import { collabPlate, materialOf, materialPlate } from "@/components/cards/material";
import { PLATE_SEAL } from "@/lib/cardArt/plate";
import { weaveSheet } from "@/lib/cardArt/stock";
import { svgDoc } from "@/lib/cardArt/engrave";
import { SEAL, sealInk } from "@/lib/cardArt/seal";
import { CARD_CORNER } from "@/lib/cardArt/looks";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { readWordStory } from "@/lib/onchain/wordStory";
import { cardNumberOf, cardNumberRead } from "@/lib/onchain/cardNumbers";
import { playerFaces } from "@/lib/profile/faces";
import { isWord } from "@/lib/dictionary";
import { CASE_VIDEO_WAIT_MS, NOT_CASED, caseSoon } from "@/lib/shop/caseSoon";
import { CASE_INK, caseVideoGeometry } from "@/lib/cardArt/caseArt";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { collabCardLook } from "@/lib/collabLook";
import { hiddenFromPages } from "@/lib/sets/pageHidden";

/**
 * The back of a word's card for the share loop (components/cards/loop): its engraved plate with its
 * words and tiles on it, 1200×675, the card's own shape (16:9). ONE picture, the whole back: the
 * video draws nothing under it (a back is paper and ink; decisions.md #58, part 2). Laid out as the game's back is at its
 * full size (components/cards/CardBack; decisions.md #35, #37): the rarity over the card's number
 * (the headline), "One of one", the tiles on their rack, the facts as a ledger, the game's seal
 * pressed in behind them, in the plate's field, the same on every rarity. The card's serif here is Source Serif 4, as
 * in the game (the server has no fonts of its own; the share picture's route says more). The plate is the
 * game's own (lib/cardArt/plate, through components/cards/material), so the video and the game match.
 *
 * The video travels to strangers, so the back speaks of the word, never of "you" (lib/backPicture
 * says which of the game's lines it keeps, rewords, and leaves out; decisions.md #48, part 5): its
 * rarity, its case (from the link, like the share card's front), its points, and from the chain
 * when the game is live, its card number, its ascension and pips, the day it reached its holder,
 * about what it earns a day and costs to make, who first found it, whether the jackpot drew it, and
 * its token. Nothing comes from the query string. The facts can change, so it caches for minutes,
 * not the share card's week.
 *
 * Every read has a short wait, and a fact that doesn't arrive in time is left out: the picture is
 * drawn with what is known, never held up and never guessed.
 *
 * **In its Collector's case, when the address asks (`case=1`) and the server says the word is in
 * one** (decisions.md #110; lib/shop/caseSoon, never the link's say): the case seen from behind, at
 * the video's size (lib/cardArt/caseArt, `caseVideoGeometry`), as the game's case shows its back
 * (components/cards/CardCase): this back, the whole of it, in the well, and the front's sticker
 * seen through the clear plastic, mirrored (app/_og/caseCard, `side: "back"`). The video turns it
 * over and reads it from behind, so it is drawn the way round the back reads. A word the server
 * finds in no case gets this back as it always was, and the video knows it by its size.
 *
 * **`x=1` is the back for the game's own X post** (decisions.md #132): no player is named (the
 * first finder's line is left out: Typefully receives no player data), and the facts a back must
 * not get wrong are read whole, or the answer is a 503 and nothing is drawn: the sets, the card's
 * number, the word's story, and its stage. The video then fails, and the post goes out with its
 * picture. The ledger's lines below them keep their rule: one that doesn't arrive is left out.
 */

// Söhne TTFs: Satori (next/og) can't read the app's woff2. Labels are bold here: Satori has no
// semibold Söhne (the game's labels are semibold). The book weight is also the case's sticker's
// (app/_og/caseCard, under its own name).
const soehneBold = readFileSync(join(process.cwd(), "public/fonts/soehne-fett.ttf"));
const soehneBook = readFileSync(join(process.cwd(), "public/fonts/soehne-buch.ttf"));
const serifBold = readFileSync(join(process.cwd(), CARD_SERIF_FILE));

const W = 1200;
const H = 675;
const fmt = (n: number) => n.toLocaleString("en-US");

/** Each material’s frame line and the rack's dark front (globals.css `.cb.m-*`, the same colors). */
const LOOK: Record<Tier, { line: string; rackFront: string }> = {
  Common: { line: "#9a8164", rackFront: "#2a1e15" },
  Uncommon: { line: "#5cc4a9", rackFront: "#0c3028" },
  Rare: { line: "#7fb0ef", rackFront: "#0b1d3d" },
  Legendary: { line: "#e9b949", rackFront: "#3a2806" },
  Mythic: { line: "#b48cf0", rackFront: "#1d0d36" },
};
/** The rack on this picture, in its pixels (lib/cardArt/rack: the game's own shapes). */
const RACK_W = 430;
const RACK_H = 48;
const RACK = rackPaths(RACK_W, RACK_H);

const TEXT = "#f7efdc";
const SUB = "rgba(247, 239, 220, 0.74)";
const SHADOW = "0 2px 3px rgba(0, 0, 0, 0.45)";
const SERIF = CARD_SERIF;
/** Two colours mixed, `share` of the first: the game's `color-mix` for lettering in the line's colour. */
function mix(a: string, b: string, share: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(ch(a, i) * share + ch(b, i) * (1 - share))).join(", ")})`;
}
/** The seal, pressed in the material's line colour, as an address Satori's `<img>` takes. */
const seal = (ink: string) => `data:image/svg+xml;base64,${Buffer.from(svgDoc(sealInk(ink), SEAL, SEAL)).toString("base64")}`;

type ChainFacts = { number: number | null; finder: string | null; story: WordStory | null };


// Kept per word, not per link: a word's 32 casings are one word's facts. A few minutes on a warm
// instance, and one read for callers that arrive together.
const FACTS_TTL_MS = 5 * 60_000;
const factsCache = new Map<string, { at: number; facts: ChainFacts }>();
const factsInflight = new Map<string, Promise<ChainFacts>>();
function chainFactsOf(word: string): Promise<ChainFacts> {
  const hit = factsCache.get(word);
  if (hit && Date.now() - hit.at < FACTS_TTL_MS) return Promise.resolve(hit.facts);
  let read = factsInflight.get(word);
  if (!read) {
    read = chainFacts(word)
      .then((facts) => {
        factsCache.set(word, { at: Date.now(), facts });
        return facts;
      })
      .finally(() => factsInflight.delete(word));
    factsInflight.set(word, read);
  }
  return read;
}

/**
 * The X post's chain facts (`x=1`): the number and the story read whole, never a finder, never
 * kept (a failed read must not be kept as "none" for the next ask). Throws when a read fails.
 */
async function wholeChainFacts(word: string): Promise<ChainFacts> {
  if (!isSuiteDeployed()) return { number: null, finder: null, story: null };
  const [number, story] = await Promise.all([cardNumberRead(word), readWordStory(word)]);
  if (number === undefined) throw new Error("the number couldn’t be read");
  return { number, finder: null, story };
}

/** Card number, ascension, and first finder, from the chain, when the game is live; nothing otherwise. */
async function chainFacts(word: string): Promise<ChainFacts> {
  if (!isSuiteDeployed()) return { number: null, finder: null, story: null };
  const [number, story] = await Promise.all([cardNumberOf(word), readWordStory(word).catch(() => null)]);
  const first = story?.claims[0]?.owner ?? null;
  let finder: string | null = null;
  if (first) {
    const faces = await playerFaces([first]).catch(() => null);
    const name = faces?.profiles[first]?.username;
    finder = name ? `@${name}` : `${first.slice(0, 6)}…${first.slice(-4)}`;
  }
  return { number, finder, story };
}

export async function GET(req: Request, { params }: { params: Promise<{ text: string }> }) {
  const tiles = parseShowcase((await params).text);
  if (!tiles) return new Response("No such card", { status: 404 });
  // A word held back for a set has no card to show (decisions.md #111). Kept only a minute: it
  // draws once its set unlocks.
  if (await hiddenFromPages(tiles.map((t) => t.char).join(""))) return new Response("No such card", { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
  const word = tiles.map((t) => t.char).join("");
  // The X post's back (`x=1`): no player named, and the facts it must not get wrong read whole.
  const whole = new URL(req.url).searchParams.get("x") === "1";
  const notDrawn = (what: string) => new Response(`Not drawn: ${what} couldn’t be read`, { status: 503, headers: { "cache-control": "no-store" } });
  // The tier the game treats it as: a collab word is Legendary on its back as on its front.
  let collab;
  if (whole) {
    const sets = await collabSoonRead(SETS_WHOLE_MS);
    if (!sets.known) return notDrawn("the sets");
    collab = sets.looks;
  } else collab = await collabSoon();
  const tier = tierWith(word, collab);
  // A collab word's back is its set's colorway in place of its rarity's material (the game's
  // CardBack does the same): the two colors, deepened until the cream type reads on them.
  const mine = collab.get(word.toUpperCase());
  const colorway = mine ? collabBack(mine) : null;
  const look = colorway ? { line: colorway.line, rackFront: colorway.rack } : LOOK[tier];
  // The rack's tiles are the word's own: a collab word's wear its set's two colors, as on its front.
  const tileTier = mine ? tintOf(mine) : tier;
  // The stage has its own read (lib/onchain/cardLevel), which the stage this address names can ask
  // to be read again: a video made the moment after an ascension must not draw the stage before it.
  // And whether the word is in its case, only when the address asks (the video of a cased word).
  const url = new URL(req.url);
  const casing = url.searchParams.get("case") === "1" && isWord(word) ? caseSoon(word, CASE_VIDEO_WAIT_MS) : Promise.resolve(NOT_CASED);
  const chain = whole ? wholeChainFacts(word).catch(() => null) : chainFactsOf(word);
  const [read, level, cased] = await Promise.all([chain, cardLevelOf(word, parseLinkStage(url.searchParams.get("g"))), casing]);
  const live = isSuiteDeployed();
  if (!read) return notDrawn("the number or the story");
  if (whole && live && level === null) return notDrawn("the stage");
  if (whole && !cased.known) return notDrawn("the case");
  const { number, finder, story } = read;
  const more = live ? await readBackFacts(word, level, story, tierFn(collab)) : { since: null, perDay: null, cost: null, drawn: null };
  // A word released in a reserved set carries its set's name, as the game's back does. Only a
  // RELEASED set's: nothing of a set that isn't public can reach a picture. Unknown is left out.
  // Loaded here, at the moment of use: the sets module brings the database and the chain reads with
  // it, and this route's other answers (a 404 for anything that isn't a word) need none of that.
  const set =
    (await import("@/lib/sets/server").then((m) => m.loadSets()).catch(() => null))?.sets.find((s) => s.status === "released" && s.words.some((w) => w.word === word))?.name ?? null;
  const facts = { word, upper: tiles.map((t) => t.upper), level, finder, ...more, token: live ? shortTokenId(word) : null, set };
  const stats = backLedger(facts);
  const foot = backFoot(facts);

  const digits = cardDigits(number);
  // The game's back at its full size (globals.css, `.cb`), in the same measures: a share of the
  // card's width each (cqw there, U here), without the caps the game puts on type for a screen.
  const U = W / 100;
  const tint = mix(look.line, TEXT, 0.74);
  const plate = `data:image/svg+xml;base64,${Buffer.from(svgDoc(colorway ? collabPlate(colorway) : materialPlate(materialOf(tier)))).toString("base64")}`;
  const weave = `data:image/svg+xml;base64,${Buffer.from(svgDoc(weaveSheet("back"))).toString("base64")}`;
  const back = (
    <div style={{ position: "relative", display: "flex", width: W, height: H, fontFamily: "Soehne", color: TEXT, textShadow: SHADOW }}>
      {/* the plate: the back's ground and its engraving, the game's own drawing (a rarity's inks, or a
          collab set's two). It is the whole ground, so the picture alone is the whole back. */}
      <img src={plate} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, borderRadius: CARD_CORNER * W }} />
      {/* the card's stock, over the plate and under the seal and the lettering, as in the game (lib/cardArt/stock) */}
      <img src={weave} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, borderRadius: CARD_CORNER * W }} />
      {/* the game's seal, pressed into the plate's field, behind the facts: the same on every rarity */}
      <img src={seal(look.line)} width={PLATE_SEAL.d} height={PLATE_SEAL.d} style={{ position: "absolute", left: PLATE_SEAL.cx - PLATE_SEAL.d / 2, top: PLATE_SEAL.cy - PLATE_SEAL.d / 2, opacity: 0.2 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, display: "flex", alignItems: "center", padding: `${7.5 * U}px ${7.3 * U}px ${8.3 * U}px`, gap: 4 * U }}>
        {/* the left column: the rarity, the number (the headline), "One of one", how many share the rarity, the tiles */}
        <div style={{ display: "flex", flexDirection: "column", width: 0.475 * (W - 18.6 * U), gap: 1.1 * U }}>
          {/* the tier's mark, the game's own (lib/tierMark): plain paths, every attribute given (Satori's rules) */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: SERIF, fontWeight: 700, fontSize: 2.3 * U, lineHeight: 1.15, color: tint }}>
            <svg width={2.65 * U} height={2.65 * U} viewBox="0 0 20 20">
              {tierMarkPaths(tier).map((p, i) => (
                <path key={i} d={p.d} fill={p.fill} opacity={p.opacity} stroke={p.stroke} strokeWidth={p.strokeWidth} strokeLinejoin="round" />
              ))}
            </svg>
            {tier}
          </div>
          {/* only when known (the practice game has no chain to number it). "No." is lifted onto the
              digits' baseline by hand: this renderer lines up boxes, not baselines. */}
          {digits ? (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 0.16 * 10.5 * U, fontFamily: SERIF, fontWeight: 700, fontSize: 10.5 * U, lineHeight: 0.9 }}>
              <div style={{ display: "flex", fontSize: 0.34 * 10.5 * U, lineHeight: 1, color: tint, marginBottom: 0.115 * 10.5 * U }}>No.</div>
              {digits}
            </div>
          ) : null}
          <div style={{ display: "flex", width: "100%", height: 0.3 * U, backgroundImage: `linear-gradient(90deg, ${look.line}, rgba(0, 0, 0, 0))` }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", fontFamily: SERIF, fontWeight: 700, fontSize: 2.7 * U, lineHeight: 1.05 }}>One of one</div>
            <div style={{ display: "flex", fontSize: 1.9 * U, lineHeight: 1.2, color: SUB }}>
              One of {fmt(tierCount(tier, tierCountsWith(collab)))} {tier} words
            </div>
            {/* a collab word: its partner, and its place among the set's five. In the back's full cream, as
                the game's back letters it (globals.css, .cb-collab), not the muted tone of the line above. */}
            {mine && <div style={{ display: "flex", fontSize: 1.9 * U, lineHeight: 1.2, color: TEXT }}>{collabLine(mine.partner, true)}</div>}
          </div>
          {/* the tiles on their rack: the word itself, in Söhne, and nowhere else on the back */}
          <div style={{ position: "relative", display: "flex", width: 430, height: 118, marginTop: 0.6 * U, alignItems: "flex-end", justifyContent: "center" }}>
            {/* the rack, engraved: the game's own shapes (lib/cardArt/rack), in this picture's pixels.
                Its top, behind the tiles; its front is drawn after them, below. */}
            <svg width={RACK_W} height={RACK_H} viewBox={`0 0 ${RACK_W} ${RACK_H}`} style={{ position: "absolute", left: 0, bottom: 0 }}>
              <path d={RACK.top} fill={look.line} fillOpacity={0.1} stroke={look.line} strokeOpacity={0.8} strokeWidth={1.8} strokeLinejoin="round" />
              <path d={RACK.topRules} fill="none" stroke={look.line} strokeOpacity={0.5} strokeWidth={1.3} strokeLinecap="round" />
            </svg>
            <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
              {tiles.map((t, i) => (
                <div key={i} style={{ display: "flex" }}>
                  <OgTile char={t.char} upper={t.upper} w={74} limbs={false} tier={tileTier} gild={level ?? 0} index={i} uid={`b${i}`} />
                </div>
              ))}
            </div>
            {/* the rack's front, before the tiles: dark, under closer ruling, with the bright edge they stand behind */}
            <svg width={RACK_W} height={RACK_H} viewBox={`0 0 ${RACK_W} ${RACK_H}`} style={{ position: "absolute", left: 0, bottom: 0 }}>
              <path d={RACK.front} fill={look.rackFront} stroke={look.line} strokeOpacity={0.8} strokeWidth={1.8} strokeLinejoin="round" />
              <path d={RACK.frontRules} fill="none" stroke={look.line} strokeOpacity={0.34} strokeWidth={1.3} strokeLinecap="round" />
              <path d={RACK.edge} fill="none" stroke={look.line} strokeWidth={2.6} strokeLinecap="round" />
            </svg>
          </div>
        </div>
        {/* the ledger: a name, a row of dots, a value */}
        <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 1.5 * U }}>
          {stats.map(([label, value]) => (
            <div key={label} style={{ display: "flex", alignItems: "flex-end", gap: 12, fontSize: 2.05 * U, lineHeight: 1.15 }}>
              <div style={{ display: "flex", fontWeight: 800, color: SUB }}>{label}</div>
              <div style={{ display: "flex", flex: 1, height: 0, marginBottom: 8, borderBottom: "3px dashed rgba(247, 239, 220, 0.4)" }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: SERIF, fontWeight: 700 }}>
                {value}
                {/* the stage's pips, as on the tile (tileShapes, pipPath), in the back's own ink: solid where earned, an outline where not */}
                {label === "Ascension" && level ? (
                  <svg width={5.9 * U} height={1.45 * U} viewBox={`69 ${PIP_Y - 9} 102 18`}>
                    {[0, 1, 2, 3, 4].map((i) => (
                      <path key={i} d={pipPath(i)} fill={i < level ? look.line : "none"} stroke={look.line} strokeOpacity={i < level ? 1 : 0.55} strokeWidth={1.6} strokeLinejoin="round" />
                    ))}
                  </svg>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* the line along the bottom, inside the frame: the jackpot, then the token */}
      {foot.length > 0 && (
        <div style={{ position: "absolute", left: 11 * U, right: 11 * U, bottom: 6.1 * U, display: "flex", justifyContent: "center", fontSize: 1.75 * U, lineHeight: 1.15, color: SUB }}>{foot.join("  ·  ")}</div>
      )}
    </div>
  );
  // In its case: the slab seen from behind, this back in its well (the case's ink edge round it, as
  // `.cc-card`), the whole back drawn at its own 1200 by 675 and scaled to the well's card.
  // Bare backs also support `?hd=1` (1920×1080) for 1080p share videos while keeping default 1200×675.
  const hd = url.searchParams.get("hd") === "1";
  const outW = hd ? 1920 : W;
  const outH = hd ? 1080 : H;
  const g = cased.since ? caseVideoGeometry() : null;
  const c = g?.card;
  return new ImageResponse(
    g && c && cased.since ? (
      <div style={{ position: "relative", display: "flex", width: g.w, height: g.h, fontFamily: "Soehne" }}>
        {caseCard({
          g,
          at: { x: 0, y: 0 },
          card: (
            <div style={{ display: "flex", width: c.outerW, height: c.outerH, border: `${c.bw}px solid ${CASE_INK}`, borderRadius: c.r, overflow: "hidden" }}>
              <div style={{ display: "flex", flexShrink: 0, width: W, height: H, transform: `scale(${c.w / W}, ${c.h / H})`, transformOrigin: "top left" }}>{back}</div>
            </div>
          ),
          // the sticker in the card's look's ink, as on the game's case
          ink: (mine ? collabCardLook(mine) : CARD_LOOKS[tier]).ink,
          since: cased.since,
          code: word,
          side: "back",
          gloss: false,
        })}
      </div>
    ) : hd ? (
      <div style={{ display: "flex", width: outW, height: outH }}>
        <div style={{ display: "flex", flexShrink: 0, width: W, height: H, transform: `scale(${outW / W}, ${outH / H})`, transformOrigin: "top left" }}>{back}</div>
      </div>
    ) : (
      back
    ),
    {
      width: g ? g.w : outW,
      height: g ? g.h : outH,
      fonts: [
        { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
        { name: "Soehne", data: soehneBook, weight: 400, style: "normal" },
        { name: SERIF, data: serifBold, weight: 700, style: "normal" },
        { name: SOEHNE_BOOK, data: soehneBook, weight: 400, style: "normal" },
      ],
      // Ascension and the first finder's name can change: minutes, not the share card's week.
      // and whether this picture has the card's number on it: the share video places the holder's stamp by it (cards/stamp)
      headers: { "cache-control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600", [NUMBERED_HEADER]: digits ? "1" : "0" },
    },
  );
}
