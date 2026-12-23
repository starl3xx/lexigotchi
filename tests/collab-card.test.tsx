/**
 * @vitest-environment jsdom
 *
 * A collab word's card, where it is drawn (decisions.md, "Collab sets", item 3): its tiles wear
 * its set's two colors in place of its rarity's material, its card's front is the collab stock in
 * those colors with the set's stamp in one fixed place, and its card pictures' addresses name its
 * look. The case still owns the border and ascension its rings: neither reads the look.
 */
import { collabPlate } from "@/components/cards/material";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { collabCardLook, lookOf, type CollabLook } from "@/lib/collabLook";
import { CARD_LOOKS, CARD_PAPER } from "@/lib/cardArt/looks";
import { COLLAB_SEAL, SEAL_AT, collabSeal, collabSealDoc, collabSealUri } from "@/lib/cardArt/collabSeal";
import { cardArt, cardFrame } from "@/lib/cardArt/scenes";
import { FINISH, collabFinish } from "@/lib/rarityFinish";
import { CARD_CACHE_LONG, CARD_CACHE_SHORT, CARD_LOOK, cardPictureCache, parseLinkMark, showcaseCardPath, showcaseCardUrl, showcaseFacePath, showcaseStagePath } from "@/lib/showcase";

const A = "#1f6f8b";
const B = "#f2a65a";
const STAMP = "data:image/png;base64,AAAA";
const LOOK: CollabLook = lookOf(7, { partner: "Test partner", url: null, colorA: A, colorB: B, stamp: "/api/sets/7/stamp?v=123" });

// jsdom has no matchMedia; this viewer doesn't ask for reduced motion
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

// The game's lookup is the sets answer; here a stand-in gives one collab word its look.
const hook = vi.hoisted(() => ({ collab: new Map<string, unknown>() }));
vi.mock("@/components/game/useSets", () => ({ useSets: () => ({ collab: hook.collab }) }));
vi.mock("@/lib/onchain/gameMode", () => ({ isChainBacked: () => true }));

beforeEach(() => {
  hook.collab = new Map([["CRANE", LOOK]]);
});
afterEach(cleanup);

describe("the tiles", () => {
  it("wear the set's two colors in place of the rarity's material, with no gold on them", async () => {
    const { WordTiles } = await import("@/components/game/LetterTile");
    const upper = [true, true, false, false, true];
    const collab = renderToStaticMarkup(<WordTiles word="CRANE" upper={upper} size={48} tier="Legendary" look={LOOK} still />);
    const gold = renderToStaticMarkup(<WordTiles word="CRANE" upper={upper} size={48} tier="Legendary" look={null} still />);
    const fin = collabFinish({ a: A, b: B });
    for (const c of fin.face) expect(collab).toContain(`stop-color="${c}"`);
    for (const c of FINISH.Legendary!.face) expect(collab).not.toContain(`stop-color="${c}"`);
    expect(gold).toContain(`stop-color="${FINISH.Legendary!.face[0]}"`);
    // the case still owns the border, and the letter its ink: the same on both
    const strokes = (html: string) => [...html.matchAll(/stroke="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1].toLowerCase());
    for (const ink of ["#111827", "#2a1e1a"]) expect(collab).toContain(`fill="${ink}"`);
    expect(new Set(strokes(collab).filter((s) => new Set(strokes(gold)).has(s))).size).toBeGreaterThan(0);
    // This file's first test pays for loading the letter characters (the heaviest import in the
    // game). On a busy machine that alone ran past the usual 5 s, twice in one day, with nothing
    // wrong: it gets the room it needs.
  }, 20_000);
  it("is matte: no hot spot and no edge glint, in the game and on the server, as its small tiles have no gloss", async () => {
    const { polished, FINISH: F, collabFinish: cf } = await import("@/lib/rarityFinish");
    expect(polished(cf({ a: A, b: B }))).toBe(false);
    expect(polished(F.Uncommon!)).toBe(false); // satin, as before
    for (const t of ["Rare", "Legendary", "Mythic"] as const) expect(polished(F[t]!)).toBe(true);
    // every "is it polished?" in the two tile renderers asks the one function: a new material can't be missed in one of them
    for (const f of ["src/components/game/TileFinish.tsx", "src/app/_og/tile.tsx"]) {
      const src = readFileSync(join(__dirname, "..", f), "utf8");
      expect(src, f).not.toMatch(/!== "satin"/);
      expect(src, f).toContain("polished(fin)");
    }
    // and a collab tile at rest draws no hot spot (the radial gradient a polished tile has)
    const { WordTiles } = await import("@/components/game/LetterTile");
    const upper = [true, true, false, false, true];
    const collab = renderToStaticMarkup(<WordTiles word="CRANE" upper={upper} size={48} tier="Legendary" look={LOOK} />);
    const gold = renderToStaticMarkup(<WordTiles word="CRANE" upper={upper} size={48} tier="Legendary" look={null} />);
    expect(gold).toContain("radialGradient");
    expect(collab).not.toContain("radialGradient");
  });
  it("ascension still draws on a collab word: its rings and pips are there at a stage", async () => {
    const { WordTiles } = await import("@/components/game/LetterTile");
    const all = [true, true, true, true, true];
    const plain = renderToStaticMarkup(<WordTiles word="CRANE" upper={all} size={48} tier="Legendary" look={LOOK} still />);
    const gilded = renderToStaticMarkup(<WordTiles word="CRANE" upper={all} size={48} tier="Legendary" gild={3} look={LOOK} still />);
    expect(gilded.length).toBeGreaterThan(plain.length); // the rings, laurels, and pips are added
    expect(gilded).toContain(`stop-color="${A}"`); // on the same collab stock
  });
  it("a word draws its own look in the game, with nothing passed: by the word", async () => {
    const { WordTiles } = await import("@/components/game/LetterTile");
    const { MiniTiles } = await import("@/components/game/MiniTiles");
    const { CollabLooksProvider } = await import("@/components/game/collabLooks");
    const upper = [false, false, false, false, false];
    const { container } = render(
      <CollabLooksProvider>
        <div id="collab"><WordTiles word="CRANE" upper={upper} size={48} tier="Legendary" still /></div>
        <div id="other"><WordTiles word="MOTEL" upper={upper} size={48} tier="Legendary" still /></div>
        <div id="mini"><MiniTiles word="CRANE" upper={upper} tier="Legendary" /></div>
        <div id="mini-other"><MiniTiles word="MOTEL" upper={upper} tier="Legendary" /></div>
      </CollabLooksProvider>,
    );
    const html = (id: string) => container.querySelector(`#${id}`)!.innerHTML.toLowerCase();
    expect(html("collab")).toContain(A);
    expect(html("other")).not.toContain(A);
    expect(html("other")).toContain(FINISH.Legendary!.face[0]);
    // the small tiles: the two colors as their background, in place of gold
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
    expect(html("mini")).toContain(`rgba(${rgb(A)}`);
    expect(html("mini-other")).not.toContain(`rgba(${rgb(A)}`);
  });
  it("without the game's lookup (a page outside the game, a test) a word is drawn in its rarity", async () => {
    const { WordTiles } = await import("@/components/game/LetterTile");
    const html = renderToStaticMarkup(<WordTiles word="CRANE" upper={[false, false, false, false, false]} size={48} tier="Legendary" still />);
    expect(html).not.toContain(A);
  });
});

describe("who draws a word's tiles", () => {
  it("the word's row looks its look up itself, and only for a word drawn WITH its rarity", async () => {
    const { TileWord } = await import("@/components/game/TileCharacter");
    const { CollabLooksProvider } = await import("@/components/game/collabLooks");
    const upper = [false, false, false, false, false];
    const { container } = render(
      <CollabLooksProvider>
        <div id="word"><TileWord word="CRANE" upper={upper} size={48} tier="Legendary" still /></div>
        <div id="example"><TileWord word="CRANE" upper={upper} size={48} still /></div>
      </CollabLooksProvider>,
    );
    expect(container.querySelector("#word")!.innerHTML.toLowerCase()).toContain(A);
    // an example word (the onboarding's CRANE) has no rarity and is never dressed as a set's
    expect(container.querySelector("#example")!.innerHTML.toLowerCase()).not.toContain(A);
  });
  it("every tile drawn one by one with a rarity is given the word's look (the list of who may)", () => {
    // `TileWord`, `WordTiles`, `MiniTiles`, `SceneFrame`, and the server's `wordCard` look a word's
    // look up or are handed it. A file that draws `TileCharacter` or `OgTile` itself WITH a tier
    // must pass what `tileTierOf` gave it: otherwise a collab word is gold there (the advisor
    // found five such places before this test existed).
    const { readdirSync, statSync } = require("fs") as typeof import("fs");
    const root = join(__dirname, "..");
    const files = (dir: string): string[] =>
      readdirSync(join(root, dir)).flatMap((name: string) => {
        const rel = `${dir}/${name}`;
        return statSync(join(root, rel)).isDirectory() ? files(rel) : /\.tsx$/.test(name) ? [rel] : [];
      });
    const wrong: string[] = [];
    let seen = 0;
    for (const f of files("src")) {
      if (f === "src/components/game/TileCharacter.tsx") continue; // the row passes its own letters' tier on
      const src = readFileSync(join(root, f), "utf8");
      // Each tag up to its own end: a prop like `linkLeft={i > 0}` holds a `>`, so the tag is read to its `/>`.
      for (const m of src.matchAll(/<(TileCharacter|OgTile)\b/g)) {
        const tag = src.slice(m.index, src.indexOf("/>", m.index) + 2);
        // the milestone picture's loose letters spell no word of the game: their rarities are typed there, as decoration
        if (f === "src/app/_og/milestonePicture.tsx" && /\btier=\{i === 3 \? "Rare" : "Common"\}/.test(tag)) continue;
        const tier = /\btier=\{([^}]*)\}/.exec(tag);
        if (!tier) continue; // no rarity: a loose letter, an example
        seen++;
        if (!/^(tileTier|tileTierOf\(.*\)|spec\.tier)$/.test(tier[1].trim())) wrong.push(`${f}: <${m[1]} tier={${tier[1]}}>`);
      }
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThanOrEqual(6); // SceneFrame, CardBack, LookupSheet, the video's letters, the server's card and back
  });
});

describe("the card's own colors", () => {
  it("every color picked by a word's rarity asks for its collab look first (the list of where)", () => {
    // The tiles are held by the scan above; these are the card's other inks, each from a table
    // keyed by tier: the frame's and the case's ink, the back's line, the band of light. A collab
    // word is Legendary, so any of these read by tier alone comes out gold (a review found the
    // video's stamp, the case's label, and the sheen that way).
    const { readdirSync, statSync } = require("fs") as typeof import("fs");
    const root = join(__dirname, "..");
    const files = (dir: string): string[] =>
      readdirSync(join(root, dir)).flatMap((name: string) => {
        const rel = `${dir}/${name}`;
        return statSync(join(root, rel)).isDirectory() ? files(rel) : /\.tsx?$/.test(name) ? [rel] : [];
      });
    const wrong: string[] = [];
    let seen = 0;
    for (const f of [...files("src/components"), ...files("src/app")]) {
      const src = readFileSync(join(root, f), "utf8");
      src.split("\n").forEach((line, i) => {
        if (!/\b(CARD_LOOKS|MATERIAL_LINE|LIGHT_INK)\[[^\]"']*tier/.test(line)) return; // keyed by a word's tier
        seen++;
        // the same line decides by the look first: `mine ? … :`, `look ? … :`, `collab?.… ??`, `activeCollab ? … :`, `… ?? CARD_LOOKS[…]`
        if (!/\b(mine|look|collab|collabLook|activeCollab)\b[^;]*(\?|\?\?)|\?\?\s*(CARD_LOOKS|MATERIAL_LINE)\[/.test(line)) wrong.push(`${f}:${i + 1} ${line.trim().slice(0, 90)}`);
      });
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThanOrEqual(6); // SceneFrame, wordCard, CardCase, SceneCard, CardBack (twice), ShareVideo
  });

  it("the video's back is one picture for every word: a collab's plate comes with it, and no material is drawn (the back's third renderer)", () => {
    // The video's back was the picture laid over a material by the picture's alpha, and a collab had
    // to be given the plain one. A back is one opaque picture now, its plate with it (decisions.md #58).
    const video = readFileSync(join(__dirname, "..", "src/components/cards/ShareVideo.tsx"), "utf8");
    expect(video).not.toMatch(/\bmaterial:/);
    expect(video.match(/materialOf\(word\.tier\)/g)).toHaveLength(1); // the stamp's ink (which asks the look first)
    const shader = readFileSync(join(__dirname, "..", "src/components/cards/loop/loopRenderer.ts"), "utf8");
    expect(shader).toContain("col = texture2D(tBack, vec2(1.0 - sampleUv.x, sampleUv.y)).rgb;");
    expect(shader).not.toMatch(/material\(|MATERIAL_GLSL|uMat/);
    const route = readFileSync(join(__dirname, "..", "src/app/s/[text]/back/route.tsx"), "utf8");
    // the plate covers the whole picture: a collab set's two colors, or a rarity's inks
    expect(route).toContain("svgDoc(colorway ? collabPlate(colorway) : materialPlate(materialOf(tier)))");
  });
});

describe("the card's front", () => {
  it("the stock card's wash takes the two colors, and the frame the look's ink; a rarity's card is what it was", () => {
    const L = collabCardLook(LOOK);
    const art = cardArt("stock", "Legendary", L);
    expect(art).toContain(`stop-color="${A}"`);
    expect(art).toContain(`stop-color="${B}"`);
    expect(cardFrame("Legendary", L)).toContain(`stroke="${L.ink}"`);
    expect(cardFrame("Legendary", L)).not.toContain(CARD_LOOKS.Legendary.ink);
    // a rarity's own art and frame: one tint, three stops, exactly the strengths they always had
    const plain = cardArt("stock", "Legendary");
    const t = CARD_LOOKS.Legendary;
    const at = (v: number) => Math.round(v * t.wash * 100 * 10) / 10 / 100;
    expect(plain).toContain(
      `<radialGradient id="tint" cx="0.5" cy="0.56" r="0.72"><stop offset="0" stop-color="${t.tint}" stop-opacity="${at(0.28)}"/><stop offset="0.55" stop-color="${t.tint}" stop-opacity="${at(0.11)}"/><stop offset="1" stop-color="${t.tint}" stop-opacity="${at(0.03)}"/></radialGradient>`,
    );
    expect(plain).not.toContain(B);
    // a place has inks of its own: only the stock card takes the two colors
    expect(cardArt("stage", "Legendary", L)).toBe(cardArt("stage", "Legendary"));
  });
  it("in the game: the look's ink on the frame and ribbon, the stamp in its one place, the rarity still named", async () => {
    const { SceneFrame } = await import("@/components/scenes/SceneFrame");
    const upper = [true, true, false, false, true];
    const { container } = render(<SceneFrame scene="stock" word="CRANE" upper={upper} tier="Legendary" number={12} collab={{ ...LOOK, stamp: STAMP }} animated={false} />);
    const card = container.querySelector(".cf") as HTMLElement;
    expect(card.style.getPropertyValue("--cf-ink")).toBe(collabCardLook(LOOK).ink);
    const stamp = container.querySelector("img.cf-stamp") as HTMLImageElement;
    expect(stamp.getAttribute("src")).toBe(STAMP);
    expect(stamp.getAttribute("alt")).toBe(""); // decoration: the partner is named on the back, in words
    // it stands in the seal, which is the card's own drawing in the look's two inks
    const seal = stamp.parentElement as HTMLElement;
    expect(seal.className).toBe("cf-seal");
    const look = collabCardLook(LOOK);
    expect(seal.style.backgroundImage).toBe(`url("${collabSealUri(look.ink, look.accent)}")`);
    expect(stamp.getAttribute("style")).toBeNull(); // nothing of ours is put on the partner's mark
    expect(container.textContent).toContain("Legendary");
    expect(container.innerHTML.toLowerCase()).toContain(A); // the tiles on it wear the look too
  });
  // The collab stock card (lib/cardArt/collabStock; tests/collab-stock.test.ts pins the drawing).
  it("on Stock (light), in the game and in the console's preview: the collab stock card's own picture, pinstripes and all", async () => {
    const { SceneFrame } = await import("@/components/scenes/SceneFrame");
    const { collabStock } = await import("@/lib/cardArt/collabStock");
    const { svgDataUri, svgDoc } = await import("@/lib/cardArt/engrave");
    const upper = [true, true, false, false, true];
    const want = collabStock(collabCardLook(LOOK));
    expect(want).toContain('stroke="url(#csh)"'); // the pinstripes
    const collab = render(<SceneFrame scene="stock" word="CRANE" upper={upper} tier="Legendary" collab={{ ...LOOK, stamp: STAMP }} animated={false} />);
    expect((collab.container.querySelector(".cf-art") as HTMLElement).style.backgroundImage).toBe(`url("${svgDataUri(svgDoc(want, 1200, 675, true))}")`);
    collab.unmount();
    // a word of no set on the same face: the stock card it always was
    const plain = render(<SceneFrame scene="stock" word="CRANE" upper={upper} tier="Legendary" collab={null} animated={false} />);
    expect((plain.container.querySelector(".cf-art") as HTMLElement).style.backgroundImage).toBe(`url("${svgDataUri(svgDoc(cardArt("stock", "Legendary"), 1200, 675, true))}")`);
    // The console's Sets preview is this same card: it draws the game's own front on the stock
    // face, in the look being typed, so an operator sees the wall as a player will.
    const tab = readFileSync(join(__dirname, "..", "src/components/admin/tabs/SetsTab.tsx"), "utf8");
    expect(tab).toContain('<SceneFrame scene="stock" word={word} upper={upper} tier="Legendary" collab={look} animated={false} />');
  });
  // The owner, 2026-11-29: "the brand's primary color should be the color of the border and ribbon".
  // The ink was the darker of the two until then, whichever was typed first (lib/collabLook).
  it("a set typed LIGHTER color first: its first color is the border, the ribbon, and the seal's rim, on every face", async () => {
    const { SceneFrame, cardFrameImage } = await import("@/components/scenes/SceneFrame");
    const { READS, contrast, luminance, mixHex } = await import("@/lib/contrast");
    const { CARD_PAPER } = await import("@/lib/cardArt/looks");
    const { svgDataUri, svgDoc } = await import("@/lib/cardArt/engrave");
    const swapped: CollabLook = { ...LOOK, a: B, b: A, stamp: STAMP };
    expect(luminance(B)).toBeGreaterThan(luminance(A)); // the first color IS the lighter one
    const look = collabCardLook(swapped);
    // the sand, darkened only until lettering reads on paper: never the teal, which was the ink before
    expect(look.ink).toBe(mixHex(B, "#1b1714", 0.5));
    expect(contrast(look.ink, CARD_PAPER)).toBeGreaterThanOrEqual(READS);
    expect(look.ink).not.toBe(collabCardLook(LOOK).ink);
    expect(look.accent).toBe(A); // the second color: the seal's line
    const upper = [true, true, false, false, true];
    for (const scene of ["stock", "darkstock", "stage", "space"] as const) {
      const { container, unmount } = render(<SceneFrame scene={scene} word="CRANE" upper={upper} tier="Legendary" number={12} collab={swapped} animated={false} />);
      const card = container.querySelector(".cf") as HTMLElement;
      // the ribbon's outline and lettering, and its tails: the styles read these two (globals.css, .cf-ribbon)
      expect(card.style.getPropertyValue("--cf-ink"), scene).toBe(look.ink);
      expect(card.style.getPropertyValue("--cf-ground"), scene).toBe(look.ground);
      // the frame's border is the picture drawn in that ink
      expect((container.querySelector(".cf-frame") as HTMLElement).style.backgroundImage, scene).toBe(`url("${svgDataUri(svgDoc(cardFrame("Legendary", look), 1200, 675, true))}")`);
      expect(cardFrameImage("Legendary", swapped), scene).toBe(`url("${svgDataUri(svgDoc(cardFrame("Legendary", look), 1200, 675, true))}")`);
      // the seal's rim in the first color, its line in the second
      expect((container.querySelector(".cf-seal") as HTMLElement).style.backgroundImage, scene).toBe(`url("${collabSealUri(look.ink, A)}")`);
      unmount();
    }
    expect(cardFrame("Legendary", look)).toContain(`stroke="${look.ink}"`);
    expect(cardFrame("Legendary", look)).not.toContain(collabCardLook(LOOK).ink);
    // So the ORDER the two colors are typed in decides the border, and the console says so where
    // an operator types them (before this rule the order decided the wash and the back, never the border).
    const tab = readFileSync(join(__dirname, "..", "src/components/admin/tabs/SetsTab.tsx"), "utf8");
    expect(tab).toContain("Color 1 is the brand’s primary: the card’s border and ribbon. Color 2 is the wall’s bolder stripes and the ribbon’s tails. Neither is drawn as given.");
  });
  it("a word of no collab set has no stamp and its rarity's ink; a collab with no stamp has none either", async () => {
    const { SceneFrame } = await import("@/components/scenes/SceneFrame");
    const upper = [true, true, false, false, true];
    const plain = render(<SceneFrame scene="stock" word="CRANE" upper={upper} tier="Legendary" collab={null} animated={false} />);
    expect(plain.container.querySelector(".cf-stamp, .cf-seal")).toBeNull();
    expect((plain.container.querySelector(".cf") as HTMLElement).style.getPropertyValue("--cf-ink")).toBe(CARD_LOOKS.Legendary.ink);
    cleanup();
    const bare = render(<SceneFrame scene="stock" word="CRANE" upper={upper} tier="Legendary" collab={{ ...LOOK, stamp: null }} animated={false} />);
    expect(bare.container.querySelector(".cf-stamp, .cf-seal")).toBeNull(); // no mark, no empty seal
  });
  it("the seal's one place is clear of the corner piece, the word, and the ribbon; only a card's width hides it", () => {
    const css = readFileSync(join(__dirname, "..", "src/app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const rule = /\.cf-seal \{([^}]*)\}/.exec(css)![1];
    const pct = (name: string) => Number(new RegExp(`${name}: ([0-9.]+)%`).exec(rule)![1]);
    const [left, top, width] = [pct("left") * 12, pct("top") * 6.75, pct("width") * 12]; // in card units (1200 × 675)
    expect(left).toBeGreaterThan(46); // past the corner piece (13 to 46)
    expect(left + width).toBeLessThan(200); // before the word's row
    expect(top).toBeGreaterThan(46);
    expect(top + width).toBeLessThan(224); // above the letters' tops
    // a thumbnail as wide as a card in the Bag's grid on a computer (300 px) shows it (starl3xx, 2026-11-28)
    expect(css).not.toMatch(/\.cf-small \.cf-seal/);
    expect(css).toMatch(/@container \(max-width: 239px\) \{ \.cf-seal \{ display: none; \} \}/);
    // the stylesheet's numbers are the drawing's own (lib/cardArt/collabSeal), and so are the server's
    expect([left, top, width].map((n) => Number(n.toFixed(1)))).toEqual([COLLAB_SEAL.x, COLLAB_SEAL.y, COLLAB_SEAL.size]);
    expect(Number((SEAL_AT.left * 100).toFixed(4))).toBe(pct("left"));
    expect(Number((SEAL_AT.top * 100).toFixed(4))).toBe(pct("top"));
    const og = readFileSync(join(__dirname, "..", "src/app/_og/wordCard.tsx"), "utf8");
    expect(og).toContain("left: Math.round(COLLAB_SEAL.x * k)");
    expect(og).toContain("top: Math.round(COLLAB_SEAL.y * k)");
    expect(og).toContain("width: Math.round(COLLAB_SEAL.size * k)");
  });
});

describe("the seal and the mark in it", () => {
  const css = readFileSync(join(__dirname, "..", "src/app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const og = readFileSync(join(__dirname, "..", "src/app/_og/wordCard.tsx"), "utf8");

  it("the seal is the card's own drawing: a rim in the frame's ink, a disc of the card's paper, a line in the second color", () => {
    const svg = collabSeal("#112233", "#aa5500");
    // the rim, and nothing else, is the ink; the line, and nothing else, is the second color
    expect(svg.match(/fill="#112233"/g)).toHaveLength(1);
    expect(svg.match(/stroke="#aa5500"/g)).toHaveLength(1);
    // the paper: the cut edge outside the rim, the beads, and the disc the mark stands on
    expect(svg.match(new RegExp(`fill="${CARD_PAPER}"`, "g"))).toHaveLength(3);
    // flat inks: no blend of the set's two colors anywhere in it (a brand may forbid one)
    expect(svg).not.toMatch(/gradient|opacity="0\.[0-4]/i);
    // one document, nothing fetched, no text
    const doc = collabSealDoc("#112233", "#aa5500");
    expect(doc).toContain(`viewBox="0 0 ${COLLAB_SEAL.size} ${COLLAB_SEAL.size}"`);
    expect(doc).not.toMatch(/<text|<image|href="http/);
  });

  it("the mark fits on the disc with room at its corners, and is never smaller than it was on the plate", () => {
    expect(COLLAB_SEAL.mark).toBeGreaterThanOrEqual(70); // the plate's mark was 70 units
    // a square mark's corner is half its diagonal from the centre: inside the disc, with room
    expect((COLLAB_SEAL.mark * Math.SQRT2) / 2).toBeLessThan(COLLAB_SEAL.disc - 2);
    expect(COLLAB_SEAL.disc * 2).toBeLessThan(COLLAB_SEAL.size);
    const rule = /\.cf-seal > \.cf-stamp \{([^}]*)\}/.exec(css)![1];
    expect(Number(/width: ([0-9.]+)%/.exec(rule)![1])).toBeCloseTo(SEAL_AT.mark * 100, 1);
    expect(og).toContain("width={Math.round(COLLAB_SEAL.mark * k)} height={Math.round(COLLAB_SEAL.mark * k)}");
  });

  it("the mark is the partner's picture as supplied: only ever scaled, in the game and on the server alike", () => {
    // A brand's own rules say its mark is used exactly as supplied: never tinted, blended, or drawn over.
    const rule = /\.cf-seal > \.cf-stamp \{([^}]*)\}/.exec(css)![1];
    expect(rule).toContain("object-fit: contain"); // a wide or a tall mark keeps its shape
    expect(rule).not.toMatch(/filter|blend|opacity|background|border|transform|mask|clip/);
    expect(css.match(/[^{}]*\.cf-stamp[^{}]*\{/g)).toHaveLength(1); // no other rule reaches it
    const block = og.slice(og.indexOf("{collabLook && stamp && ("), og.indexOf("{/* The ribbon:"));
    expect(block).toContain('<img src={stamp} width={Math.round(COLLAB_SEAL.mark * k)} height={Math.round(COLLAB_SEAL.mark * k)} style={{ objectFit: "contain" }} />');
    // the seal's two inks are the collab look's own: only a collab look has the second (lib/collabLook, CollabCardLook)
    expect(block).toContain("collabSealDoc(collabLook.ink, collabLook.accent)");
  });

  it("nothing of the card is drawn over the mark: it comes after the stock's crosshatch and the light", () => {
    const frame = readFileSync(join(__dirname, "..", "src/components/scenes/SceneFrame.tsx"), "utf8");
    const at = (needle: string) => {
      const i = frame.indexOf(needle);
      expect(i, needle).toBeGreaterThan(-1);
      return i;
    };
    expect(at('className="cf-seal"')).toBeGreaterThan(at('<div className="cf-tex" />'));
    expect(at('className="cf-seal"')).toBeGreaterThan(at('className="cf-light"'));
  });

  it("the seal's picture is kept like the card's other pictures: let be on hydration, and never without end", () => {
    const frame = readFileSync(join(__dirname, "..", "src/components/scenes/SceneFrame.tsx"), "utf8");
    // drawn with sines on the server and in the browser: a last digit may differ, and either is right
    expect(frame).toMatch(/<span className="cf-seal" style=\{\{ backgroundImage: sealImage\(mineLook\.ink, mineLook\.accent\) \}\} suppressHydrationWarning>/);
    // the console's preview makes a new pair of inks at every step of a color being picked
    expect(frame).toContain("if (seals.size > 120) seals.clear();");
    expect(og.indexOf("{collabLook && stamp && (")).toBeGreaterThan(og.indexOf('weaveSheet("front")'));
  });
});

describe("the card's back", () => {
  const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");
  it("its plate fills the back's own box, so its border is whole down each side", async () => {
    // The owner, 2026-11-28, of a collab card's back: "are these non-blue lines on the L and R side
    // of the card intentional? imo it should be a solid border all the way around". A card's face
    // is the card less its ink outline, a little wider than 16:9. A picture that keeps its own
    // shape in that box leaves about 2 px bare down each side (measured in a browser at four card
    // widths), in the ground's color: unseen on a rarity's back, where ground and border are one
    // family, and plain on a collab's, where they are the set's two colors.
    const { svgDoc } = await import("@/lib/cardArt/engrave");
    expect(svgDoc("<g/>")).not.toContain("preserveAspectRatio");
    expect(svgDoc("<g/>", 1200, 675, true)).toContain('preserveAspectRatio="none"');
    const back = read("src/components/cards/CardBack.tsx");
    expect(back).toContain("svgDataUri(svgDoc(make(), CARD_W, CARD_H, true))");
    // EVERY back the game draws: whatever puts a plate on `.cb-mat` stretches it (the face-down
    // Jackpot card draws the same plate, and was left out at first: Bugbot on #353)
    const dir = join(__dirname, "..", "src/components/cards");
    const users = readdirSync(dir).filter((f) => /\.tsx$/.test(f) && readFileSync(join(dir, f), "utf8").includes('className="cb-mat"'));
    expect(users.sort()).toEqual(["CardBack.tsx", "FaceDownCard.tsx"]);
    for (const f of users) {
      const src = readFileSync(join(dir, f), "utf8");
      const docs = src.match(/svgDataUri\(svgDoc\([^`]*?\)\)\}/g) ?? [];
      const plates = docs.filter((d) => /make\(\)|Plate\(/.test(d));
      expect(plates.length, f).toBeGreaterThan(0);
      for (const d of plates) expect(d, f).toContain("CARD_W, CARD_H, true)");
    }
    const css = read("src/app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(/\.cb-mat \{([^}]*)\}/.exec(css)![1]).toContain("background-size: 100% 100%");
    // the border's own shape reaches all four edges of the plate
    expect(collabPlate({ base: "#102030", base2: "#302010", line: "#ffffff" })).toContain('fill="#302010" d="M0 0H1200V675H0Z');
  });
  it("says the partner and “1 of 5”", async () => {
    const { collabLine, BACK_PARTNER_MAX } = await import("@/lib/cardFacts");
    expect(collabLine("Test partner")).toBe("Test partner · 1 of 5");
    expect(collabLine("Test partner", true)).toBe("Test partner · 1 of 5");
    // On the back it is ONE line in a narrow column: a name of 60 characters is cut in the text
    // itself, so the game's back and the server's picture agree and neither runs into the ledger.
    const long = "P".repeat(60);
    expect(collabLine(long, true)).toBe(`${"P".repeat(BACK_PARTNER_MAX - 1)}… · 1 of 5`);
    expect(collabLine(long, true).length).toBeLessThanOrEqual(BACK_PARTNER_MAX + 9);
    expect(collabLine(long)).toBe(`${long} · 1 of 5`); // the row under an opened card wraps: the whole name
  });
  it("the cream type the colorway is deepened for is the back's own", async () => {
    const { BACK_TEXT } = await import("@/lib/collabLook");
    expect(read("src/app/globals.css")).toContain(`--cb-text: ${BACK_TEXT};`);
    expect(read("src/app/s/[text]/back/route.tsx")).toMatch(new RegExp(`const TEXT = "${BACK_TEXT}"`));
  });
  it("in the game: a plate in the set's two colors in place of the rarity's, and the partner's line", () => {
    const src = read("src/components/cards/CardBack.tsx");
    expect(src).toContain('className={`cb ${collab ? "m-collab" : `m-${m}`}`} style={collab?.style}');
    expect(src).toContain("collab ? plateImage(`collab:${collab.base}:${collab.base2}:${collab.line}`, () => collabPlate(collab)) : plateImage(m, () => materialPlate(m))");
    // no back has a material's extras or a live drawing any more: a back is paper and ink (decisions.md #58)
    expect(src).not.toMatch(/cb-brush|cb-glitter|Facets|cb-fire|LiveMaterial|drawLive/);
    expect(src).toContain("{f.collab && <span className=\"cb-collab\">{collabLine(f.collab, true)}</span>}");
    expect(src).toContain('{f.collab && <Row label="Collab">{collabLine(f.collab)}</Row>}'); // a phone-sized back leaves the line out; the rows under the card carry it
    // the colors come from the one function that deepens them until the cream type reads
    expect(src).toContain("const b = collabBack(look);");
  });
  it("on the server: the same plate is the picture's ground, and the partner's line reads", () => {
    const src = read("src/app/s/[text]/back/route.tsx");
    expect(src).toContain("const colorway = mine ? collabBack(mine) : null;");
    expect(src).toContain("svgDoc(colorway ? collabPlate(colorway) : materialPlate(materialOf(tier)))");
    // the partner line: cut to fit, and in the back's full cream in BOTH renderers (the server's was dimmer: Bugbot on #306)
    expect(src).toContain("{mine && <div style={{ display: \"flex\", fontSize: 1.9 * U, lineHeight: 1.2, color: TEXT }}>{collabLine(mine.partner, true)}</div>}");
    expect(read("src/app/globals.css")).toMatch(/\.cb-collab \{[^}]*color: var\(--cb-text\)/);
    // the game's back and the server's draw the set's two colors with ONE function: the field in one, the border in the other, flat
    const plate = collabPlate({ base: "#102030", base2: "#302010", line: "#f0e0c0" });
    expect(plate).toContain('<rect width="1200" height="675" fill="#102030"/>');
    expect(plate).toMatch(/<path fill-rule="evenodd" fill="#302010"/);
    expect(plate).not.toMatch(/Gradient/);
  });
});

describe("the server's card picture", () => {
  const tiles = [..."CRAne"].map((char) => ({ char: char.toUpperCase(), upper: char === char.toUpperCase() }));
  it("draws a collab word in its look, with its stamp as bytes it was handed", async () => {
    const { wordCard } = await import("@/app/_og/wordCard");
    const html = renderToStaticMarkup(wordCard({ tiles, scene: "stock", cardW: 1200, collab: new Map([["CRANE", LOOK]]), stamp: STAMP, no: "0012" }));
    expect(html).toContain(`src="${STAMP}"`);
    // in its seal, the same drawing the game uses, in the look's two inks
    const sealLook = collabCardLook(LOOK);
    expect(html).toContain(`src="data:image/svg+xml;base64,${Buffer.from(collabSealDoc(sealLook.ink, sealLook.accent)).toString("base64")}"`);
    expect(html).toContain(collabCardLook(LOOK).ink); // the ribbon's lettering
    expect(html.toLowerCase()).toContain(`stop-color="${A}"`); // its tiles
    expect(html).not.toContain(`stop-color="${FINISH.Legendary!.face[0]}"`);
    expect(html).toContain("Legendary");
  });
  it("draws any other word as before, and never a stamp for it", async () => {
    const { wordCard } = await import("@/app/_og/wordCard");
    const html = renderToStaticMarkup(wordCard({ tiles, scene: "stock", cardW: 1200, collab: new Map(), stamp: STAMP }));
    expect(html).not.toContain(STAMP);
    expect(html).not.toContain(A);
  });
});

describe("a card picture's address names the word's look", () => {
  it("as `c`, on the link picture, the face, and the video's stage; a word with none has none", () => {
    expect(showcaseCardPath("CRAne", "x", undefined, false, 2, LOOK.mark)).toBe(`/s/CRAne/card?v=${CARD_LOOK}&g=2&c=7-123`);
    expect(showcaseFacePath("CRAne", undefined, null, LOOK.mark)).toBe(`/s/CRAne/card?face=1&v=${CARD_LOOK}&c=7-123`);
    expect(showcaseStagePath("CRAne", undefined, 1, LOOK.mark)).toBe(`/s/CRAne/card?face=1&letters=0&v=${CARD_LOOK}&g=1&c=7-123`);
    expect(showcaseCardUrl("CRAne", "x", undefined, true, null, LOOK.mark)).toContain("&c=7-123");
    expect(showcaseFacePath("CRAne", undefined, 2)).toBe(`/s/CRAne/card?face=1&v=${CARD_LOOK}&g=2`); // unchanged for every other word
    expect(showcaseFacePath("CRAne", undefined, 2, null)).not.toContain("c=");
  });
  it("is read back strictly, and only ever compared", () => {
    expect(parseLinkMark("7-123")).toBe("7-123");
    for (const bad of ["", "7", "7-", "-123", "7-123x", "<script>", "7-123&x=1", null, undefined]) expect(parseLinkMark(bad as string)).toBeNull();
  });
  it("a picture is kept long only when its address names the look the word has", () => {
    const known = { waiting: false, level: 0, hint: null };
    expect(cardPictureCache({ ...known, mark: "7-123", look: "7-123" })).toBe(CARD_CACHE_LONG);
    expect(cardPictureCache({ ...known })).toBe(CARD_CACHE_LONG); // a word of no collab set, as before
    // an old link to a word whose set has since been revealed: asked again soon, never kept a week
    expect(cardPictureCache({ ...known, mark: null, look: "7-123" })).toBe(CARD_CACHE_SHORT);
    expect(cardPictureCache({ ...known, mark: "7-100", look: "7-123" })).toBe(CARD_CACHE_SHORT); // a stamp replaced before the reveal
    expect(cardPictureCache({ ...known, mark: "7-123", look: null })).toBe(CARD_CACHE_SHORT); // an address that claims a look the word doesn't have
  });
  it("the earnings picture is kept long only when it was drawn whole: the sets read, and the hero word's stamp drawn", () => {
    // It used to be a week whatever happened; X and Farcaster keep what they first read (Bugbot on #302).
    const route = readFileSync(join(__dirname, "..", "src/app/e/[token]/card/route.tsx"), "utf8");
    expect(route).toContain("const whole = setsRead && !(mine?.stamp && !stamp);");
    expect(route).toContain('headers: { "cache-control": whole ? CARD_CACHE_LONG : CARD_CACHE_SHORT }');
    expect(CARD_CACHE_LONG).toBe("public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400"); // what the route sent before, unchanged when whole
    // a picture with no word on it reads no sets, and is whole
    expect(route).toContain("tiles ? await collabSoonRead() : { looks: NO_LOOKS, known: true }");
  });
  it("a draft's word gets the same address and the same caching as any word: nothing to read from a header", () => {
    // The look map holds nothing of a draft (lib/collabLook.ts), so the route sees `look: null`
    // and the game builds an address with no `c`: exactly a plain word's.
    expect(cardPictureCache({ waiting: false, level: 0, hint: null, mark: null, look: null })).toBe(CARD_CACHE_LONG);
    const route = readFileSync(join(__dirname, "..", "src/app/s/[text]/card/route.tsx"), "utf8");
    expect(route).toContain("look: mine?.mark ?? null");
    expect(route).toContain("const mine = collab.get(word.toUpperCase());");
  });
});
