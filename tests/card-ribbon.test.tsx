// @vitest-environment jsdom
/**
 * The ribbon on a card's front, as the owner approved it on 2026-11-28, in the game and on the
 * server's pictures alike:
 *
 * - ONE PIECE: the band turns back into each flag at a fold ("make it so that the ribbon is actually
 *   connected to the part underneath (rather than just floating on top ...)").
 * - The flags are "always ... slightly higher than the card's border, in every size", and the band's
 *   top edge is where it was, so no face lost room under it.
 * - The diamonds are one graphite on every card ("The colors of these seem arbitrary to me").
 * - The diamonds and the rarity's mark stand on the middle of the CAPITALS (the rarity's icon
 *   "always needs to be lined up vertically with the rarity itself"), worked out from the font's
 *   own measures and never from a text box, which a browser rounds to whole pixels.
 *
 * tests/card-ribbon-picture.test.ts draws a real picture with the server's renderer and measures
 * the same things on it by colour. The game's ribbon was measured in two browser engines when it
 * was built (the numbers are in the pull request); nothing here runs a browser.
 */
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { CARD_SERIF_FILE, CARD_SERIF_MEASURES, ribbonCapsMiddle, ribbonMeasures, wordCard } from "@/app/_og/wordCard";
import { TIERS as TIER_LIST, type Tier } from "@/lib/economy";
import { CARD_LOOKS, GRAPHITE, RIBBON_DIAMOND } from "@/lib/cardArt/looks";
import { mix } from "@/lib/cardArt/faceParts";
import { NO_LOOKS, collabCardLook } from "@/lib/collabLook";

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const ROOT = join(__dirname, "..");
const css = readFileSync(join(ROOT, "src/app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** A rule's declarations, by its exact selector. */
const rule = (selector: string) => {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].trim() === selector);
  expect(found, selector).toHaveLength(1);
  return found[0][2];
};
/** One declaration's value in a rule. */
const value = (selector: string, property: string) => {
  const m = new RegExp(`(?:^|[;\\s])${property.replace(/[-]/g, "\\-")}:\\s*([^;]+);`).exec(rule(selector));
  expect(m, `${selector} { ${property} }`).not.toBeNull();
  return m![1].trim();
};

const TIERS: readonly Tier[] = TIER_LIST.map((t) => t.name);
/** One word of each rarity (the dictionary's own tiers). */
const WORD: Record<Tier, string> = { Common: "CRANE", Uncommon: "ABOUT", Rare: "ALBUM", Legendary: "BANJO", Mythic: "DIZZY" };
const front = (tier: Tier, props: Partial<Parameters<typeof SceneFrame>[0]> = {}) =>
  render(<SceneFrame scene="stock" word={WORD[tier]} upper={[true, true, false, false, false]} tier={tier} number={20} animated={false} collab={null} {...props} />).container;

describe("the game's ribbon is one piece", () => {
  it("has a fold at each lower corner of the band, for every rarity, and the folds are no part of the lettering's row", () => {
    for (const tier of TIERS) {
      const ribbon = front(tier).querySelector(".cf-ribbon")!;
      const folds = [...ribbon.querySelectorAll(".cf-fold")];
      expect(folds.map((f) => f.className), tier).toEqual(["cf-fold cf-fold-l", "cf-fold cf-fold-r"]);
      for (const f of folds) {
        // beside the band, never inside it: inside, the diamonds' rule (.cf-ribbon-in > i) would size and turn them
        expect(f.parentElement, tier).toBe(ribbon);
        expect(f.getAttribute("aria-hidden")).toBe("true");
        expect(f.textContent).toBe("");
      }
      // the two flags, the two folds, then the band over them
      expect([...ribbon.children].map((c) => String(c.getAttribute("class")).split(" ")[0])).toEqual(["cf-tail", "cf-tail", "cf-fold", "cf-fold", "cf-ribbon-in"]);
      cleanup();
    }
  });

  it("the fold is a dark piece with no outline of its own, from where the band's round corner ends to the flag's lower edge", () => {
    const fold = rule(".cf-fold");
    // the rarity's ink, 66% into the ribbon's ground
    expect(value(".cf-fold", "background")).toBe("color-mix(in srgb, var(--cf-ink) 66%, var(--cf-ground))");
    // no line of its own, so it can never poke out past the band or the flag
    expect(fold).not.toMatch(/border|outline|box-shadow|stroke/);
    // one pixel tucked up under the band, and down to the flag's lower edge (--rb-d below the band)
    expect(value(".cf-fold", "top")).toBe("calc(100% - 1px)");
    expect(value(".cf-fold", "height")).toBe("calc(var(--rb-d) + 1px)");
    // it starts where the band's round corner ends, and is as wide as the flag's reach under the band
    const corner = value(".cf-ribbon-in", "border-radius");
    expect(corner).toBe("0.26em");
    expect(value(".cf-fold-l", "clip-path")).toBe(`polygon(${corner} 0, 100% 0, 100% 100%, ${corner} 1px)`);
    expect(value(".cf-fold-r", "clip-path")).toBe(`polygon(calc(100% - ${corner}) 0, 0 0, 0 100%, calc(100% - ${corner}) 1px)`);
    const reach = value(".cf-fold", "width");
    expect(reach).toBe("0.85em");
    expect(value(".cf-tail-l", "right")).toBe(`calc(100% - ${reach})`);
    expect(value(".cf-tail-r", "left")).toBe(`calc(100% - ${reach})`);
    // the flags hang --rb-d lower than the band, and are as tall as it
    expect(value(".cf-tail", "top")).toBe("var(--rb-d)");
    expect(value(".cf-tail", "height")).toBe("100%");
  });
});

describe("the game's ribbon: its measures at every card size", () => {
  // the stylesheet's own arithmetic, for a card `w` pixels wide
  const cqw = (w: number, n: number) => (w / 100) * n;
  const at = (w: number) => {
    const em = Math.min(16, Math.max(12, cqw(w, 2.05)));
    const sw = Math.max(1.5, cqw(w, 0.22));
    const b = Math.max(5.5, cqw(w, 1.2));
    const g = Math.max(1.6, cqw(w, 0.3));
    const d = Math.min(0.52 * em, b - g - sw / 2);
    const was = Math.max(3, cqw(w, 1.05));
    const h = 2.05 * em - (b - was);
    return { em, sw, b, g, d, was, h };
  };
  const WIDTHS = [150, 240, 300, 352, 358, 390, 470, 610, 762, 900, 1200, 1600, 2400];

  it("is written as the owner's three measures: the band's height above the edge, the gap that is always left, and how far the flags hang", () => {
    expect(value(".cf-ribbon", "--rb-sw")).toBe("max(1.5px, 0.22cqw)");
    expect(value(".cf-ribbon", "--rb-b")).toBe("max(5.5px, 1.2cqw)");
    expect(value(".cf-ribbon", "--rb-g")).toBe("max(1.6px, 0.3cqw)");
    expect(value(".cf-ribbon", "--rb-d")).toBe("min(0.52em, calc(var(--rb-b) - var(--rb-g) - var(--rb-sw) / 2))");
    expect(value(".cf-ribbon", "bottom")).toBe("var(--rb-b)");
    expect(value(".cf-ribbon", "font-size")).toBe("clamp(12px, 2.05cqw, 16px)");
    expect(value(".cf-ribbon-in", "border")).toBe("var(--rb-sw) solid var(--cf-ink)");
    expect(value(".cf-tail polygon", "stroke-width")).toBe("var(--rb-sw)");
  });

  it("the flags are always higher than the card's border: their lowest ink leaves the gap, at every size", () => {
    for (const w of WIDTHS) {
      const { sw, b, g, d } = at(w);
      // the flags' lowest ink: their lower edge (--rb-d below the band) and half their outline
      const lowest = d + sw / 2;
      expect(b - lowest, `a card ${w} px wide`).toBeGreaterThanOrEqual(g - 1e-9);
      expect(g, `a card ${w} px wide`).toBeGreaterThanOrEqual(1.6);
      // and they do hang below the band (a flag level with it would hide the fold)
      expect(d, `a card ${w} px wide`).toBeGreaterThan(2);
    }
  });

  it("the band's top edge is where it was: it is slimmer by exactly what it was raised", () => {
    expect(value(".cf-ribbon-in", "--rb-h")).toBe("calc(2.05em - (var(--rb-b) - max(3px, 1.05cqw)))");
    expect(value(".cf-ribbon-in", "height")).toBe("var(--rb-h)");
    // the height is the inside's: the outline is added to it, as it was to the old padding
    expect(value(".cf-ribbon-in", "box-sizing")).toBe("content-box");
    expect(value(".cf-ribbon-in", "padding")).toBe("0 1.1em");
    for (const w of WIDTHS) {
      const { em, sw, b, was, h } = at(w);
      // before: 3px or 1.05cqw above the edge, 0.45em of padding above and below the 1.15em mark
      const before = was + (0.45 * 2 + 1.15) * em + 2 * sw;
      expect(b + h + 2 * sw, `a card ${w} px wide`).toBeCloseTo(before, 9);
      // and it is still tall enough for the mark, its tallest item
      expect(h, `a card ${w} px wide`).toBeGreaterThan(1.15 * em);
    }
  });
});

describe("the game's ribbon: one grey for the diamonds, on every card", () => {
  it("is the card's graphite, named once in the styles, and no card sets a colour of its own for it", () => {
    expect(RIBBON_DIAMOND).toBe("#3a3734");
    expect(RIBBON_DIAMOND).toBe(GRAPHITE);
    expect(value(".cf-ribbon", "--cf-diamond")).toBe(RIBBON_DIAMOND);
    expect(rule(".cf-ribbon-in > i")).toContain("background: var(--cf-diamond);");
    // named in that one rule and read in that one: no face, rarity, or state changes it
    expect(css.match(/--cf-diamond\s*:/g)).toHaveLength(1);
    expect(css.match(/var\(--cf-diamond\)/g)).toHaveLength(1);
    // the accent a rarity's look had for them is gone, from the styles and from the card
    expect(css).not.toContain("--cf-accent");
    expect(readFileSync(join(ROOT, "src/components/scenes/SceneFrame.tsx"), "utf8")).not.toContain("--cf-accent");
    for (const tier of TIERS) expect(Object.keys(CARD_LOOKS[tier]).sort(), tier).toEqual(["ground", "ink", "tint", "wash"]);
  });

  it("every rarity's card, and a collab word's, has the same diamonds: two with a number, and none carries a colour", () => {
    const cards: [string, Element][] = TIERS.map((tier) => [tier, front(tier)]);
    cards.push(["collab", front("Legendary", { collab: { id: 7, mark: "7-123", a: "#1f6f8b", b: "#f2a65a", partner: "Test collab", url: null, stamp: null } as never })]);
    for (const [name, card] of cards) {
      const diamonds = [...card.querySelectorAll(".cf-ribbon-in > i")];
      expect(diamonds, name).toHaveLength(2);
      for (const d of diamonds) expect(d.getAttribute("style"), name).toBeNull();
      const style = (card.querySelector(".cf") as HTMLElement).getAttribute("style") ?? "";
      expect(style, name).toContain("--cf-ink");
      expect(style, name).not.toMatch(/accent|diamond/);
    }
    // a card with no number has one diamond (after "one of one")
    expect(front("Rare", { number: null }).querySelectorAll(".cf-ribbon-in > i")).toHaveLength(1);
  });
});

describe("the game's ribbon: the diamonds and the mark stand on the capitals' middle", () => {
  it("everything in the band shares one baseline, set by the band's own height and never by a text box", () => {
    expect(value(".cf-ribbon-in", "align-items")).toBe("baseline");
    expect(value(".cf-rarity", "align-items")).toBe("baseline");
    // an empty first item says where the baseline is: the band's middle, plus half the capitals' height
    const before = rule(".cf-ribbon-in::before");
    expect(before).toContain('content: "";');
    expect(value(".cf-ribbon-in::before", "height")).toBe("calc(var(--rb-h) / 2 + var(--rb-cap))");
    expect(value(".cf-ribbon-in::before", "width")).toBe("0");
    // it takes no room: the gap after it is taken back
    expect(value(".cf-ribbon-in::before", "margin-right")).toBe(`-${value(".cf-ribbon-in", "gap")}`);
  });

  it("half the capitals' height is the font's: Source Serif 4's bold capitals, at the size the ribbon sets them", () => {
    const capsSize = Number(/^([\d.]+)em$/.exec(value(".cf-caps", "font-size"))![1]);
    expect(capsSize).toBe(0.86);
    // the same capital height the server's ribbon is built on
    expect(value(".cf-ribbon", "--rb-cap")).toBe(`${((CARD_SERIF_MEASURES.caps * capsSize) / 2).toFixed(3)}em`);
    expect(value(".cf-ribbon", "--rb-cap")).toBe("0.283em");
  });

  it("each diamond and the mark stands on the baseline and is moved by half its own height less half the capitals'", () => {
    const em = (v: string) => Number(/^([\d.]+)em$/.exec(v)![1]);
    const diamond = em(value(".cf-ribbon-in > i", "height"));
    expect(value(".cf-ribbon-in > i", "width")).toBe(`${diamond}em`);
    expect(value(".cf-ribbon-in > i", "transform")).toBe(`translateY(calc(${diamond / 2}em - var(--rb-cap))) rotate(45deg)`);
    const mark = em(value(".cf-mark", "height"));
    expect(value(".cf-mark", "width")).toBe(`${mark}em`);
    expect(value(".cf-mark", "transform")).toBe(`translateY(calc(${mark / 2}em - var(--rb-cap)))`);
    // neither is stretched or shrunk by the row
    expect(value(".cf-ribbon-in > i", "flex")).toBe("none");
    expect(value(".cf-mark", "flex")).toBe("none");
  });
});

describe("the server's picture has the same ribbon", () => {
  const tiles = (word: string) => [...word].map((char, i) => ({ char, upper: i < 2 }));
  const html = (tier: Tier, no: string | null = "No. 0020") => renderToStaticMarkup(wordCard({ tiles: tiles(WORD[tier]), scene: "stock", cardW: 1200, collab: NO_LOOKS, no, bare: true }));
  /** The polygons drawn with one fill. */
  const polygons = (markup: string, fill: string) => [...markup.matchAll(/<polygon ([^>]*)>/g)].map((m) => m[1]).filter((a) => a.includes(`fill="${fill}"`));

  it("for every rarity: two flags, a fold to each with no outline, and graphite diamonds", () => {
    for (const tier of TIERS) {
      const look = CARD_LOOKS[tier];
      const markup = html(tier);
      const flags = polygons(markup, look.ground);
      expect(flags, tier).toHaveLength(2);
      for (const f of flags) expect(f, tier).toContain(`stroke="${look.ink}"`);
      // the fold: the rarity's ink 66% into the ribbon's ground, as the game mixes it, and no line of its own
      const folds = polygons(markup, mix(look.ground, look.ink, 0.66));
      expect(folds, tier).toHaveLength(2);
      for (const f of folds) expect(f, tier).not.toMatch(/stroke/);
      const diamonds = polygons(markup, RIBBON_DIAMOND);
      expect(diamonds, tier).toHaveLength(2);
      for (const d of diamonds) expect(d, tier).not.toMatch(/stroke/);
      // no colour is left from the accents the diamonds used to take
      for (const old of ["#b07d20", "#b8431c", "#b03a7e"]) expect(markup, tier).not.toContain(old);
      expect(markup).toContain(tier);
    }
    expect(polygons(html("Rare", null), RIBBON_DIAMOND)).toHaveLength(1);
  });

  it("a collab word's diamonds are the same graphite, and its fold is its own look's ink and ground", () => {
    const LOOK = { id: 7, mark: "7-123", a: "#1f6f8b", b: "#f2a65a", partner: "Test collab", url: null, stamp: null };
    const markup = renderToStaticMarkup(wordCard({ tiles: tiles("CRANE"), scene: "stock", cardW: 1200, collab: new Map([["CRANE", LOOK as never]]), no: "No. 0012", bare: true }));
    const look = collabCardLook(LOOK);
    expect(polygons(markup, RIBBON_DIAMOND)).toHaveLength(2);
    expect(polygons(markup, mix(look.ground, look.ink, 0.66))).toHaveLength(2);
    expect(polygons(markup, look.ground)).toHaveLength(2);
  });

  // every width a route draws a card at: the earnings picture (680, 800), X's (960), Farcaster's (1080), the front alone (1200), the NFT's square (1802)
  const WIDTHS = [680, 800, 960, 1080, 1200, 1802];

  it("the band's top edge is where it was at every width, and the flags always clear the card's edge by the game's gap or more", () => {
    for (const w of WIDTHS) {
      const m = ribbonMeasures(w);
      // before: `was` above the edge, 0.46em of padding above and below the 1.15em mark, and the outline
      expect(m.up + m.bandH, `${w}`).toBe(m.was + Math.round(m.font * 2.07) + 2 * m.line);
      expect(m.up, `${w}`).toBeGreaterThan(m.was);
      // the gap under the flags' lowest ink: never less than the game's 0.3% of the width
      expect(m.up - m.low, `${w}`).toBeGreaterThanOrEqual(w * 0.003);
      // the flags hang below the band, and never more than the game lets them
      expect(m.hang, `${w}`).toBeGreaterThan(2);
      expect(m.hang, `${w}`).toBeLessThanOrEqual(m.font * 0.52);
      expect(m.hang, `${w}`).toBe(m.low - m.line / 2);
      // whole pixels wherever an edge shows
      for (const v of [m.up, m.inner, m.bandH, m.low, m.under, m.out]) expect(Number.isInteger(v), `${w}`).toBe(true);
      // the mark, the band's tallest item, still fits inside
      expect(m.inner, `${w}`).toBeGreaterThan(m.font * 1.15);
      // the game's own proportions: the corner, and the flags' reach under and beyond the band
      expect(m.round).toBeCloseTo(m.font * 0.26, 9);
      expect(Math.abs(m.under - m.font * 0.85)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(m.out - m.font * 1.05)).toBeLessThanOrEqual(0.5);
    }
  });

  it("the picture is drawn from those measures: the band's place, its height, its corners", () => {
    const m = ribbonMeasures(1200);
    const markup = html("Rare");
    expect(markup).toContain(`bottom:${m.up}px`);
    expect(markup).toContain(`height:${m.bandH}px`);
    expect(markup).toContain(`border-radius:${m.round}px`);
    expect(markup).toContain(`border:${m.line}px solid ${CARD_LOOKS.Rare.ink}`);
  });

  it("the font's measures are the file's own, and the capitals' middle follows the renderer's rule for a line", () => {
    // the card serif's `hhea` table: the ascender and descender the renderer sets a line by
    const b = readFileSync(join(ROOT, CARD_SERIF_FILE));
    const tables = new Map<string, number>();
    for (let i = 0; i < b.readUInt16BE(4); i++) tables.set(b.toString("latin1", 12 + i * 16, 16 + i * 16), b.readUInt32BE(12 + i * 16 + 8));
    const unitsPerEm = b.readUInt16BE(tables.get("head")! + 18);
    const hhea = tables.get("hhea")!;
    expect(b.readInt16BE(hhea + 4) / unitsPerEm).toBe(CARD_SERIF_MEASURES.ascent);
    expect(b.readInt16BE(hhea + 6) / unitsPerEm).toBe(CARD_SERIF_MEASURES.descent);
    // What was MEASURED on the renderer's own drawing, 2026-11-28: "HEFT" at 400 px in a line 600 px
    // tall covered rows 177.25 to 440.00, in a line 601 tall rows 178.25 to 441.00, and in a line 487
    // tall rows 121.25 to 384.00. So the baseline is rounded to a whole pixel, and a capital is
    // 262.75 rows of 400.
    for (const [line, top, baseline] of [[600, 177.25, 440], [601, 178.25, 441], [487, 121.25, 384]]) {
      expect(ribbonCapsMiddle(line, 400), `a line ${line} tall`).toBeCloseTo((top + baseline) / 2, 0);
      expect(Math.abs(ribbonCapsMiddle(line, 400) - (top + baseline) / 2)).toBeLessThan(0.05);
    }
    expect(CARD_SERIF_MEASURES.caps).toBeCloseTo(262.75 / 400, 3);
  });

  it("each diamond and the mark's box are drawn on the capitals' middle, to a part of a pixel", () => {
    for (const w of WIDTHS) {
      const m = ribbonMeasures(w);
      const mid = ribbonCapsMiddle(m.inner, m.font * 0.9);
      const markup = renderToStaticMarkup(wordCard({ tiles: tiles("ALBUM"), scene: "stock", cardW: w, collab: NO_LOOKS, no: "No. 0020", bare: true }));
      // the lettering: a line as tall as the band's inside, so its baseline is known
      expect(markup, `${w}`).toContain(`height:${m.inner}px;text-transform:uppercase`);
      expect(markup, `${w}`).toContain(`line-height:${m.inner / (m.font * 0.9)}`);
      // a diamond: its four points are half its width from the capitals' middle, in a box as tall as the band's inside
      const dw = m.font * 0.46;
      for (const d of polygons(markup, RIBBON_DIAMOND)) expect(d, `${w}`).toContain(`points="${dw / 2},${mid - dw / 2} ${dw},${mid} ${dw / 2},${mid + dw / 2} 0,${mid}"`);
      expect(markup, `${w}`).toContain(`viewBox="0 0 ${dw} ${m.inner}"`);
      // the mark: its 20-unit box's middle (10) is moved onto the capitals' middle
      const unit = (m.font * 1.15) / 20;
      expect(markup, `${w}`).toContain(`viewBox="0 0 20 ${m.inner / unit}"`);
      expect(markup, `${w}`).toContain(`<g transform="translate(0 ${mid / unit - 10})">`);
    }
  });
});
