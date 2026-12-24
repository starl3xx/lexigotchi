// @vitest-environment node
/**
 * The NFT collections' pictures and banners, and a letter's own picture (decisions.md #73, part 2;
 * lib/cardArt/collectionArt, lib/cardArt/paper, app/_og/letterPicture).
 *
 * A marketplace keeps a picture by its address, for good. So every one of these has its look's
 * number in its address, and this file holds each number to what the picture is drawn from: change
 * the drawing and the number must move, or nobody who already has the picture ever sees the new one.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { letterPicture, LETTER_PICTURE, LETTER_PICTURE_TILE } from "@/app/_og/letterPicture";
import { bannerLetters } from "@/components/brand/bannerLetters";
import {
  BANNER_LETTERS,
  BANNER_WORDS,
  COLLECTION_ART_LOOK,
  COLLECTION_BANNER,
  COLLECTION_PICTURE,
  LETTERS_BANNER,
  WORDS_BANNER,
  collectionArtFile,
  collectionArtPath,
  collectionPicture,
  lettersBannerPage,
  wordsBannerPage,
} from "@/lib/cardArt/collectionArt";
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";
import { CARD_CORNER } from "@/lib/cardArt/looks";
import { PAPER, paperMedal, paperStage } from "@/lib/cardArt/paper";
import { WEAVE, weaveOver } from "@/lib/cardArt/stock";
import { GRAILS, wordTier } from "@/lib/economy";
import { TWINKLE_LETTERS } from "@/components/game/tileShapes";
import { isWord } from "@/lib/dictionary";
import { LETTER_IDS, LETTER_LOOK } from "@/lib/letterMetadata";
import { CARD_LOOK } from "@/lib/showcase";

const ROOT = resolve(__dirname, "..");
const FONT = readFileSync(join(ROOT, "public/fonts/soehne-fett.ttf"));
const sha = (...parts: (string | Buffer)[]) => parts.reduce((h, p) => h.update(p), createHash("sha256")).digest("hex").slice(0, 20);
const size = (file: string) => {
  const b = readFileSync(join(ROOT, file));
  expect(b.subarray(1, 4).toString("latin1"), file).toBe("PNG");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
/** The middle 16:9 of a banner: all a phone shows of it. */
const PHONE = (COLLECTION_BANNER.height * 16) / 9;

/**
 * What each look of the collection art was drawn from. A new look is a new line here, a new
 * COLLECTION_ART_LOOK, and `npm run brand:art`. Never edit a line that has shipped, unless
 * `npm run brand:art` leaves every file of that look as it was, byte for byte (`git status` says).
 *
 * - `pictures`: the two marks, as drawn.
 * - `letters`: the Letters banner's whole page (the paper stage and the rig's seven letters) and the font.
 * - `words`: the Words banner's page around its three cards, the three words, and the look of the
 *   cards themselves (CARD_LOOK: the cards on the banner are pictures of the game's cards).
 */
const DRAWN: Record<number, { pictures: string; letters: string; words: string }> = {
  1: { pictures: "0a66c58bf540f7ce8ea2", letters: "c48a21c473b736b0772a", words: "4173700d73754593497c" },
  // 2: the Words banner's three cards wear the ribbon in one piece (CARD_LOOK 20). The marks and the
  //    Letters banner are drawn as they were (the same bytes as look 1's files).
  //    Its `words` line was corrected once, from e2279a7f4e43dc89c4fd, when CARD_LOOK went to 21 for the
  //    Marquee's truer red (decisions.md #82): the banner's three cards stand on Stock (light), and
  //    `npm run brand:art` left all four files of this look byte for byte as they were.
  //    Corrected again, from 62ea553f3402c3eff81b, when CARD_LOOK went to 22 and the table's drawing
  //    learned to take other inks (decisions.md #84): the banner keeps the navy table, and
  //    `npm run brand:art` again left all four files byte for byte as they were.
  //    Corrected a third time, from 8db3439fc0f1c75e4ec6, when CARD_LOOK went to 23 for seven more
  //    card faces and the rule that a letter on a perch has no ground shadow (2026-11-29): the
  //    banner's three cards stand on Stock (light), a flat floor, so their letters keep the whole
  //    shadow, and `npm run brand:art` once more left all four files byte for byte as they were.
  //    Corrected a fourth time, from ceb4569acf0edc65d288, when CARD_LOOK went to 24 for a collab word's
  //    card (decisions.md #87: the pinstriped collab stock, and the first color as a collab card's ink): the banner's
  //    three cards are words of no set, on Stock (light) in their own rarities, which is drawn as it
  //    was, and `npm run brand:art` again left all four files byte for byte as they were.
  2: { pictures: "0a66c58bf540f7ce8ea2", letters: "c48a21c473b736b0772a", words: "ede37ef4513a56e39111" },
  // 3: vaudeville 3-finger gloves + cupped diagonal holding-hands clasp (CARD_LOOK 25, LETTER_LOOK 3).
  3: { pictures: "0a66c58bf540f7ce8ea2", letters: "95ad7137e34de21a32ec", words: "60062c7c61d7040b0dd4" },
  // 4: Collector’s Tabletop Night Table Engraved Cross-Twill ground behind the Words banner (CARD_LOOK 26).
  //    Corrected once, from 79aed8a3d38aea216e21, when CARD_LOOK went to 27 for framed share cards'
  //    ground-aware border and unclipped outer box: the banner draws `bare: true` fronts, unchanged.
  4: { pictures: "0a66c58bf540f7ce8ea2", letters: "95ad7137e34de21a32ec", words: "2e6957988832710bcb32" },
  // 5: Concentric card corner geometry (decisions.md #99, CARD_LOOK 28): 2.1667% card corners and
  //    r=13 outer medallion arcs on the Words banner's three cards.
  5: { pictures: "0a66c58bf540f7ce8ea2", letters: "95ad7137e34de21a32ec", words: "beab2335117f94e53e93" },
  // 6: Outer-box concentric framing on the Words banner's three cards (w + 2*bw, innerR + bw),
  //    matching wordCard.tsx so the ink border never squeezes the inner cream margins.
  6: { pictures: "0a66c58bf540f7ce8ea2", letters: "95ad7137e34de21a32ec", words: "bcb8114cad1ef1fb3ae4" },
  // 7: the Words banner's third card is FUZZY, a Mythic word on offer (decisions.md #111). The marks and
  //    the Letters banner are drawn as they were (the same bytes as look 6's files).
  //    Corrected once, from 1f797c7a00f6cfa42994, when CARD_LOOK went to 29 for Collector's Case sticker
  //    polish and 1080p saved exports (decisions.md #112): the banner draws uncased `bare: true` fronts,
  //    and `npm run brand:art` left all collection art files byte for byte as they were.
  7: { pictures: "0a66c58bf540f7ce8ea2", letters: "95ad7137e34de21a32ec", words: "5a59c798661c7fe2ac3a" },
  // 8: SVG-native Söhne Fett vector glyph outlines in OgTile (CARD_LOOK 30), removing Satori's
  //    2-decimal CSS transform drift on the Words banner's three card fronts.
  //    Corrected once, from 61dfc2a6f1b9be39441e, when CARD_LOOK went to 31 for Night Rooftop's bulbs
  //    and the Gondola's poles (decisions.md #125): the banner's three cards stand on Stock (light), and
  //    `npm run brand:art` left all collection art files byte for byte as they were.
  //    Corrected again, from 84c1d1b7cd2e0404d1be, when CARD_LOOK went to 32 for the face audit's fixes
  //    (decisions.md #129), for the same reason: `npm run brand:art` again changed no file.
  //    Corrected a third time, from 8894dc8f8dcab11707f3, when CARD_LOOK went to 33 for the Bookshelf's and
  //    the Trophy Case's perspective (decisions.md #145), for the same reason, and again no file changed.
  8: { pictures: "0a66c58bf540f7ce8ea2", letters: "95ad7137e34de21a32ec", words: "ddfdc03dfb17084c53a3" },
};
const drawnNow = () => ({
  pictures: sha(collectionPicture("letters").svg, collectionPicture("words").svg),
  letters: sha(lettersBannerPage(bannerLetters(), "FONT"), FONT),
  words: sha(wordsBannerPage(BANNER_WORDS.map((w) => `CARD:${w}`)), BANNER_WORDS.join(","), `card look ${CARD_LOOK}`),
});

/**
 * What each look of a letter's own picture was drawn from: the paper, and all 52 letters as the
 * picture route draws them. A new look is a new line here and a new LETTER_LOOK. Look 1 (the letter
 * on the dark table) was read by no marketplace and has no line.
 */
const LETTER_DRAWN: Record<number, string> = {
  2: "124c96f379594cfa8187",
  3: "02616137e0f3fa44eee3",
};
const letterDrawnNow = () =>
  sha(paperMedal(LETTER_PICTURE), ...Array.from({ length: LETTER_IDS }, (_, id) => renderToStaticMarkup(letterPicture(id)).replace(/src="data:image\/svg\+xml[^"]*"/, 'src="GROUND"')));

describe("the collections' pictures and banners", () => {
  it("each look's number is in its file's name, and the look is what the files were drawn from", () => {
    expect(collectionArtPath("letters", "picture")).toBe(`/brand/collection/letters-${COLLECTION_ART_LOOK}.png`);
    expect(collectionArtPath("words", "banner")).toBe(`/brand/collection/words-banner-${COLLECTION_ART_LOOK}.png`);
    expect(collectionArtFile("words", "banner")).toBe(`public/brand/collection/words-banner-${COLLECTION_ART_LOOK}.png`);
    expect(
      drawnNow(),
      "The collection art's source changed. Run `npm run brand:art`. If a file of this look changed (git status), raise COLLECTION_ART_LOOK, run it again, and add the new look's line to DRAWN; if none did, correct this look's line. Then the owner's setContractURI tells marketplaces to read the metadata again.",
    ).toEqual(DRAWN[COLLECTION_ART_LOOK]);
  });

  it("the four files are there, at the sizes the source promises", () => {
    for (const name of ["letters", "words"] as const) {
      expect(existsSync(join(ROOT, collectionArtFile(name, "picture"))), `${name}: run npm run brand:art`).toBe(true);
      expect(size(collectionArtFile(name, "picture"))).toEqual([COLLECTION_PICTURE, COLLECTION_PICTURE]);
      expect(size(collectionArtFile(name, "banner"))).toEqual([COLLECTION_BANNER.width, COLLECTION_BANNER.height]);
    }
    // 8:3, the wide shape a computer shows
    expect(COLLECTION_BANNER.width / COLLECTION_BANNER.height).toBeCloseTo(8 / 3, 2);
  });

  it("each collection's picture is a mark the game has: A for Letters, B for Words", () => {
    expect(collectionPicture("letters").svg).toBe(readFileSync(join(ROOT, "docs/brand/logo-a.svg"), "utf8").trimEnd());
    expect(collectionPicture("letters").grain).toBe(true);
    expect(collectionPicture("words").svg).toBe(readFileSync(join(ROOT, "docs/brand/logo-b.svg"), "utf8").trimEnd());
  });
});

describe("the Letters banner", () => {
  const letters = bannerLetters();
  const page = lettersBannerPage(letters, "data:font/ttf;base64,AAAA");

  it("spells the collection's name in loose letters: the first raised, the rest lowercase, none holding hands", () => {
    expect(BANNER_LETTERS.map((l) => l.char).join("")).toBe("Letters");
    expect(BANNER_LETTERS.map((l) => l.upper)).toEqual([true, false, false, false, false, false, false]);
    expect(BANNER_LETTERS.filter((l) => l.raised)).toHaveLength(1);
    expect(letters).toHaveLength(7);
    expect(page.match(/<svg/g)).toHaveLength(7);
    // letters that hold hands are a word: these stand apart, and the rig is never asked to link them
    expect(LETTERS_BANNER.gap).toBeGreaterThan(0);
    expect(readFileSync(join(ROOT, "src/components/brand/bannerLetters.ts"), "utf8")).not.toMatch(/link(Left|Right)/);
    // each letter's ids are its own (seven drawings on one page)
    const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("stands on the game's paper under the card stock's crosshatch, and the crosshatch is under the letters", () => {
    const stage = paperStage(COLLECTION_BANNER.width, COLLECTION_BANNER.height, LETTERS_BANNER.horizon, LETTERS_BANNER.medallion, LETTERS_BANNER.weave);
    expect(page).toContain(`src="data:image/svg+xml;base64,${Buffer.from(stage).toString("base64")}"`);
    expect(stage).toContain(`fill="${PAPER}"`);
    // the weave is the card's own lines, at the banner's repeat, laid last: over the engraving
    const weave = weaveOver("front", COLLECTION_BANNER.width, COLLECTION_BANNER.height, LETTERS_BANNER.weave, "psw");
    expect(stage.endsWith(`${weave}</svg>`)).toBe(true);
    // and the letters come after the ground in the page, so no line of it crosses a letter
    expect(page.indexOf("<img ")).toBeLessThan(page.indexOf("<svg"));
    expect(page.match(/<img /g)).toHaveLength(1);
    // the game's six pixels a repeat when a computer shows the banner 1,400 wide
    expect((LETTERS_BANNER.weave * 1400) / COLLECTION_BANNER.width).toBe(WEAVE.pitch);
  });

  it("keeps every letter, and room for the raised one's glory, inside the middle a phone shows", () => {
    const row = letters.reduce((a, l) => a + l.w, 0) + LETTERS_BANNER.gap * (letters.length - 1);
    expect((PHONE - row) / 2).toBeGreaterThanOrEqual(80);
    // the shoes stand a little onto the floor, below the line where wall meets floor
    expect(LETTERS_BANNER.feet).toBeGreaterThan(LETTERS_BANNER.horizon);
  });

  it("fetches nothing, and never sets the game's name in type", () => {
    expect(page.replace(/http:\/\/www\.w3\.org\/[\w/]+/g, "")).not.toMatch(/https?:\/\//);
    expect(page).not.toMatch(/exigotchi/i);
  });
});

describe("the Words banner", () => {
  const page = wordsBannerPage(["data:image/png;base64,AAAA", "data:image/png;base64,BBBB", "data:image/png;base64,CCCC"]);

  it("is three real words, each at the rarity its card shows: a Legendary, an Uncommon, and a Mythic", () => {
    expect(BANNER_WORDS).toHaveLength(3);
    for (const w of BANNER_WORDS) expect(isWord(w), w).toBe(true);
    // a change to the dictionary's tiers that moves one of these must redraw the banner (or pick another word)
    expect(BANNER_WORDS.map((w) => wordTier(w))).toEqual(["Legendary", "Uncommon", "Mythic"]);
  });

  it("lays three whole cards on the table, with the card's own corner, the middle one whole on a phone", () => {
    const { card: w, gap } = WORDS_BANNER;
    const h = Math.round((w * CARD_H) / CARD_W);
    const bw = Math.max(2, Math.round(4 * (w / CARD_W)));
    const lefts = [...page.matchAll(/left:([\d.]+)px;top:([\d.]+)px;width:(\d+)px;height:(\d+)px;box-sizing/g)].map((m) => m.slice(1).map(Number));
    expect(lefts).toHaveLength(3);
    for (const [x, y, cw, ch] of lefts) {
      expect([cw, ch]).toEqual([w + 2 * bw, h + 2 * bw]);
      expect(x).toBeGreaterThan(0);
      expect(x + cw).toBeLessThan(COLLECTION_BANNER.width);
      expect(y).toBeGreaterThan(0);
      expect(y + ch).toBeLessThan(COLLECTION_BANNER.height);
    }
    expect(lefts[1][0] - lefts[0][0]).toBe(w + gap);
    // the row is centred, and the middle card is inside the middle a phone shows
    expect(lefts[0][0]).toBe(COLLECTION_BANNER.width - (lefts[2][0] + w + 2 * bw));
    expect(w + 2 * bw).toBeLessThan(PHONE);
    expect(page).toContain(`border-radius:${Math.round(CARD_CORNER * w) + bw}px`);
    expect(page.replace(/http:\/\/www\.w3\.org\/[\w/]+/g, "")).not.toMatch(/https?:\/\//);
  });
});

describe("the paper a letter stands on (lib/cardArt/paper)", () => {
  const docs = [
    ["a letter's ground", paperMedal(LETTER_PICTURE)],
    ["the banner's stage", paperStage(COLLECTION_BANNER.width, COLLECTION_BANNER.height, LETTERS_BANNER.horizon, LETTERS_BANNER.medallion, LETTERS_BANNER.weave)],
  ] as const;

  it("is plain shapes: no text, filters, scripts, or anything fetched, and no number that isn't one", () => {
    for (const [name, doc] of docs) {
      expect(doc, name).not.toMatch(/<(text|filter|script|style|foreignObject|image|animate)\b/i);
      expect(doc.replace(/http:\/\/www\.w3\.org\/[\w/]+/g, ""), name).not.toMatch(/https?:|url\((?!#)/);
      expect(doc, name).not.toMatch(/NaN|Infinity|undefined|null/);
    }
  });

  it("names each id once, and uses none it didn't make", () => {
    for (const [name, doc] of docs) {
      const ids = [...doc.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size, name).toBe(ids.length);
      for (const used of [...doc.matchAll(/url\(#([^)]+)\)/g), ...doc.matchAll(/\bhref="#([^"]+)"/g)].map((m) => m[1])) expect(ids, `${name}: ${used}`).toContain(used);
    }
  });

  it("the crosshatch is the card stock's own lines at any repeat, on either side", () => {
    const front = weaveOver("front", 800, 600, 12);
    expect(front).toContain('<pattern id="weave" width="12" height="12" patternUnits="userSpaceOnUse">');
    expect(front).toContain('<rect width="800" height="600" fill="url(#weave)"/>');
    // both directions, a dark line and a light one each, in the stock's own inks
    expect(front.match(/<path /g)).toHaveLength(4);
    expect(front).toContain(`stroke="${WEAVE.front.dark[0]}" stroke-opacity="${WEAVE.front.dark[1]}"`);
    expect(front).toContain(`stroke="${WEAVE.front.light[0]}" stroke-opacity="${WEAVE.front.light[1]}"`);
    // a hairline keeps its share of the repeat
    expect(front).toContain(`stroke-width="${+((WEAVE.weight * 12) / WEAVE.pitch).toFixed(2)}"`);
    expect(weaveOver("back", 10, 10, 6, "x")).toContain(`fill="url(#x)" opacity="${WEAVE.back.share}"`);
  });
});

describe("a letter's own picture", () => {
  const html = (id: number) => renderToStaticMarkup(letterPicture(id));

  it("its look's number is what it is drawn from", () => {
    expect(
      letterDrawnNow(),
      "A letter's picture changed (its paper, or the letter as the share pictures draw it). Raise LETTER_LOOK (lib/letterMetadata) and add the new look's line to LETTER_DRAWN; then the owner's Letters.refreshMetadata (or setURI) tells marketplaces to read all 52 again.",
    ).toBe(LETTER_DRAWN[LETTER_LOOK]);
  });

  it("stands on the game's paper, never the dark table", () => {
    const q = html(16);
    expect(q).toContain(`background-color:${PAPER}`);
    expect(q).toContain(`width="${LETTER_PICTURE}" height="${LETTER_PICTURE}"`);
    expect(q).not.toContain("#16293a"); // the table's ground (lib/cardArt/table)
    expect(LETTER_PICTURE_TILE / LETTER_PICTURE).toBeLessThan(0.5);
  });

  it("a lowercase letter shows its points and an UPPERCASE one does not; a rare letter has its twinkle", () => {
    const star = /<path d="M [\d. ]+(L [\d. ]+)+Z" fill="#f0a617" stroke="#2a1e1a" stroke-width="0.8"/;
    const q = html(16);
    expect(q).toMatch(/>10<\/div>/);
    expect(q).toMatch(star);
    const e = html(4);
    expect(e).toMatch(/>1<\/div>/);
    expect(e).not.toMatch(star);
    const Q = html(42);
    expect(Q).not.toMatch(/>10<\/div>/);
    expect(Q).toMatch(star);
    // the twinkle is the game's own rule, the six rarest letters: every grail and one more (W),
    // so W's picture has a twinkle beside the trait "Grail: No"
    const twinkles = [..."abcdefghijklmnopqrstuvwxyz"].filter((_, id) => star.test(html(id))).join("").toUpperCase();
    expect([...twinkles].sort()).toEqual([...TWINKLE_LETTERS].sort());
    for (const g of GRAILS) expect(TWINKLE_LETTERS.has(g), g).toBe(true);
    expect(TWINKLE_LETTERS.size).toBe(GRAILS.length + 1);
  });
});
