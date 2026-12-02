/**
 * A collab set's card look, as numbers (lib/collabLook.ts; decisions.md, "Collab sets", item 3).
 * The two colors are any two colors, so every color drawn from them is held to what must stay
 * readable on it: a tile's letter, a card's lettering on paper, cream type on the back. The spec's
 * test: "the card theme falls back safely on low-contrast colors".
 */
import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { BACK_TEXT, collabBack, collabCardLook, collabLooksOf, lookOf } from "@/lib/collabLook";
import { READS, SHOWS, contrast, luminance, mixHex } from "@/lib/contrast";
import { CARD_PAPER, GRAPHITE, NEUTRAL } from "@/lib/cardArt/looks";
import { COLLAB_WALL, collabStockInks } from "@/lib/cardArt/collabStock";
import { FINISH, TILE_CASE, collabFinish, finishFor } from "@/lib/rarityFinish";
import { STANDARD_FIELDS, publicSets, type WordSet } from "@/lib/sets/rules";
import { collabWordsOf } from "@/lib/rarity";

/** Pairs chosen to break things: both dark, both pale, one of each, the same color twice, mid greys, pure hues. */
const HARD: [string, string][] = [
  ["#000000", "#000000"],
  ["#ffffff", "#ffffff"],
  ["#000000", "#ffffff"],
  ["#ffffff", "#000000"],
  ["#777777", "#777777"],
  ["#767676", "#959595"],
  ["#ffff00", "#fffde0"],
  ["#0000ff", "#ff0000"],
  ["#00ff00", "#ff00ff"],
  ["#1f6f8b", "#f2a65a"], // the test collab's
  ["#fcf7ea", "#f8efdd"], // the paper's and the tile's own colors
  ["#111827", "#2a1e1a"], // the two inks
];
/** A sweep of the color cube too: every corner and edge midpoint against every other. */
const GRID = ["00", "80", "ff"].flatMap((r) => ["00", "80", "ff"].flatMap((g) => ["00", "80", "ff"].map((b) => `#${r}${g}${b}`)));
const ALL: [string, string][] = [...HARD, ...GRID.flatMap((a) => GRID.map((b): [string, string] => [a, b]))];

describe("contrast", () => {
  it("is the WCAG ratio", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#777777")).toBe(1);
    expect(contrast("#767676", "#ffffff")).toBeGreaterThanOrEqual(4.5); // the well-known lightest grey that reads on white
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("the tile: the letter always reads", () => {
  it("on both cases, at both ends of the tint and its middle, for any two colors", () => {
    for (const [a, b] of ALL) {
      const fin = collabFinish({ a, b });
      for (const k of ["upper", "lower"] as const) {
        for (const stop of fin.face) {
          const face = mixHex(TILE_CASE[k].face, stop, fin.alpha);
          expect(contrast(TILE_CASE[k].ink, face), `${a} ${b} ${k} ${stop} at ${fin.alpha}`).toBeGreaterThanOrEqual(READS);
        }
      }
    }
  });
  it("tints as strongly as the letter allows: pale colors keep the full tint, dark ones are thinned", () => {
    expect(collabFinish({ a: "#ffe9a6", b: "#c8f0ff" }).alpha).toBe(0.62);
    const dark = collabFinish({ a: "#000000", b: "#101010" });
    expect(dark.alpha).toBeLessThan(0.62); // thinned: at full strength a dark letter would sit on a dark tile
    expect(dark.alpha).toBeGreaterThan(0); // and still a tint
  });
  it("is a stock, not a material: its own kind, three stops from the two colors, and a calm beat", () => {
    const fin = collabFinish({ a: "#1f6f8b", b: "#f2a65a" });
    expect(fin.material).toBe("collab");
    expect(fin.face).toEqual(["#1f6f8b", mixHex("#1f6f8b", "#f2a65a", 0.5), "#f2a65a"]);
    expect(fin.period).toBeGreaterThan(0);
    for (const c of [fin.glow, fin.deep]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("a tile is given it IN PLACE of a rarity: the two colors where a tier would go", () => {
    expect(finishFor({ a: "#1f6f8b", b: "#f2a65a" })).toEqual(collabFinish({ a: "#1f6f8b", b: "#f2a65a" }));
    expect(finishFor({ a: "#1f6f8b", b: "#f2a65a" })).toBe(finishFor({ a: "#1f6f8b", b: "#f2a65a" })); // worked out once a pair
    expect(finishFor("Legendary")).toBe(FINISH.Legendary); // a rarity is what it was
    expect(finishFor("Common")).toBeUndefined();
    expect(finishFor(undefined)).toBeUndefined();
  });
  it("uses the tile's own face and ink, as TileCharacter draws them", () => {
    const src = readFileSync(join(__dirname, "..", "src/components/game/TileCharacter.tsx"), "utf8");
    const named = (name: string) => new RegExp(`const ${name} = "(#[0-9a-fA-F]{6})"`).exec(src)?.[1];
    expect(TILE_CASE.lower).toEqual({ face: named("TILE_FACE"), ink: named("INK") });
    expect(TILE_CASE.upper.ink).toBe(named("LHAW_INK"));
    expect(src).toContain('const faceFill = upper ? "#ffffff" : TILE_FACE;');
  });
});

describe("the card's front: the lettering always reads on the paper", () => {
  it("for any two colors: the ink on paper, the ink on the ribbon's tails, and the seal's line shows", () => {
    for (const [a, b] of ALL) {
      const L = collabCardLook({ a, b });
      expect(contrast(L.ink, CARD_PAPER), `ink ${a} ${b}`).toBeGreaterThanOrEqual(READS);
      expect(contrast(L.ink, L.ground), `tails ${a} ${b}`).toBeGreaterThanOrEqual(READS);
      expect(contrast(L.accent, CARD_PAPER), `accent ${a} ${b}`).toBeGreaterThanOrEqual(SHOWS);
      for (const c of [L.ink, L.tint, L.tint2, L.ground, L.accent]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it("keeps a color that already reads, darkens one that doesn't, and never leaves the two colors' wash", () => {
    expect(collabCardLook({ a: "#1f6f8b", b: "#f2a65a" }).ink).toBe("#1f6f8b"); // the first color reads on paper as it is
    const pale = collabCardLook({ a: "#fff6c9", b: "#e8fbff" });
    expect(pale.ink).not.toBe("#fff6c9");
    expect(contrast(pale.ink, CARD_PAPER)).toBeGreaterThanOrEqual(READS);
    expect(pale.tint).toBe("#fff6c9"); // the wash is still the partner's colors
    expect(pale.tint2).toBe("#e8fbff");
    expect(GRAPHITE).toMatch(/^#/); // the last resort exists; darkening reaches it for no color in the sweep above
  });

  // The owner, 2026-11-29: "the brand's primary color should be the color of the border and
  // ribbon, like [the second entry's collab pitch page]". Until then the ink was the DARKER of the
  // two, whichever was typed first, so a brand whose primary is its lighter color got its second
  // color as its border.
  describe("the first color is the card's ink, whichever of the two is darker", () => {
    /** `c` is `from`, moved toward `toward` by some whole number of tenths (lib/contrast `moved`). */
    const movedFrom = (c: string, from: string, toward: string) => Array.from({ length: 11 }, (_, i) => mixHex(from, toward, i / 10)).includes(c);

    it("takes the first color for the border, the ribbon's lettering, and the seal's rim, when it is the LIGHTER one too", () => {
      // a made-up blue and coral, typed both ways round: each card's ink is its OWN first color
      const blueFirst = collabCardLook({ a: "#2f46a6", b: "#de6b48" });
      const coralFirst = collabCardLook({ a: "#de6b48", b: "#2f46a6" });
      expect(blueFirst.ink).toBe("#2f46a6"); // the blue reads on paper as it is
      expect(coralFirst.ink).toBe("#a45238"); // the coral, darkened only until it reads: never the blue
      expect(coralFirst.ink).toBe(mixHex("#de6b48", "#1b1714", 0.3));
      expect(contrast(mixHex("#de6b48", "#1b1714", 0.2), CARD_PAPER)).toBeLessThan(READS); // one step less would not read
      expect(luminance("#de6b48")).toBeGreaterThan(luminance("#2f46a6")); // and the coral IS the lighter of the two
      // the old rule gave both cards the blue: that is what changed
      expect(coralFirst.ink).not.toBe(blueFirst.ink);
    });

    it("takes the second color for the ribbon's tails and the seal's line (the owner: \"maybe the tails should take secondary?\")", () => {
      const blueFirst = collabCardLook({ a: "#2f46a6", b: "#de6b48" });
      const coralFirst = collabCardLook({ a: "#de6b48", b: "#2f46a6" });
      // the tails: a pale shade of the second color; the seal's line: the second color, as given where it shows
      expect(blueFirst).toMatchObject({ ground: "#f2c4b6", accent: "#de6b48" });
      expect(coralFirst).toMatchObject({ ground: "#e6e9f4", accent: "#2f46a6" });
      expect(blueFirst.ground).toBe(mixHex("#de6b48", "#ffffff", 0.6));
      // the wash is the two colors as typed, in the order typed: the first behind the word
      expect([blueFirst.tint, blueFirst.tint2]).toEqual(["#2f46a6", "#de6b48"]);
      expect([coralFirst.tint, coralFirst.tint2]).toEqual(["#de6b48", "#2f46a6"]);
    });

    it("for any two colors: the ink is made from the first alone, the tails and the seal's line from the second", () => {
      for (const [a, b] of ALL) {
        const L = collabCardLook({ a, b });
        // the first color, taken toward the game's ink until it reads; graphite only if it never does
        expect(L.ink === GRAPHITE || movedFrom(L.ink, a, "#1b1714"), `ink ${a} ${b}`).toBe(true);
        // so the second color never changes the ink: any second color gives the same border
        expect(collabCardLook({ a, b: "#808080" }).ink, `ink ${a} ${b}`).toBe(L.ink);
        // the tails: the second color's pale shade, taken toward white until the ink reads on it
        expect(movedFrom(L.ground, mixHex(b, "#ffffff", 0.6), "#ffffff"), `tails ${a} ${b}`).toBe(true);
        // the seal's line: the second color, taken toward the ink until it shows on paper (one color twice: the ink itself)
        expect(L.accent === L.ink || movedFrom(L.accent, b, L.ink), `accent ${a} ${b}`).toBe(true);
        if (a === b) expect(L.accent, `accent ${a} ${b}`).toBe(L.ink);
      }
    });

    // THE TWO RULES, WRITTEN HERE, never taken from lib/collabLook. This test first built "what
    // the rule was" by calling the shipped function, so for a set typed darker color first it
    // compared the function with itself and could not fail (Cursor Bugbot on #414). That is the
    // guarantee the change leans on: a set whose first color is its darker one does not move.
    // The old rule below is main's own arithmetic from before 2026-11-29 (the darker of the two
    // by luminance gave the ink, the lighter the tails and the seal's line), and the walk is
    // lib/contrast's `moved`, written again.
    /** `color` taken toward `toward` a tenth at a time until `ok(color)`; null when it never is. */
    const walk = (color: string, toward: string, ok: (c: string) => boolean): string | null => {
      for (let i = 0; i <= 10; i++) {
        const c = mixHex(color, toward, i / 10);
        if (ok(c)) return c;
      }
      return null;
    };
    /** A card's look when `inkFrom` gives the ink and `restFrom` the ribbon's tails and the seal's line. The wash is the two colors as typed, under either rule. */
    const lookFrom = (inkFrom: string, restFrom: string, a: string, b: string) => {
      const ink = walk(inkFrom, "#1b1714", (c) => contrast(c, CARD_PAPER) >= READS) ?? GRAPHITE;
      const ground = walk(mixHex(restFrom, "#ffffff", 0.6), "#ffffff", (c) => contrast(ink, c) >= READS) ?? "#ffffff";
      const accent = walk(restFrom === inkFrom ? ink : restFrom, ink, (c) => contrast(c, CARD_PAPER) >= SHOWS) ?? ink;
      return { ink, tint: a, tint2: b, wash: 0.6, ground, accent };
    };
    /** THE OLD RULE: the DARKER of the two gives the ink and the lighter the tails and the seal's line, whichever was typed first. */
    const oldRule = (a: string, b: string) => (luminance(a) <= luminance(b) ? lookFrom(a, b, a, b) : lookFrom(b, a, a, b));
    /** THE NEW RULE: the FIRST color gives the ink, and the second the tails and the seal's line. */
    const newRule = (a: string, b: string) => lookFrom(a, b, a, b);
    /** The first color is the darker one, or the two are equally light: the sets the new rule must not move. */
    const darkerFirst = ([a, b]: [string, string]) => luminance(a) <= luminance(b);

    it("changes nothing for a set whose first color was already the darker one: every field is what the old rule gave", () => {
      const kept = ALL.filter(darkerFirst);
      for (const [a, b] of kept) expect(collabCardLook({ a, b }), `${a} ${b}`).toEqual(oldRule(a, b));
      expect(kept.length).toBeGreaterThan(300); // more than half of the sweep, not a handful
    });

    it("moves a set typed lighter color first, to what the new rule says: the ink from the first color, the tails and the seal's line from the second", () => {
      const turned = ALL.filter((p) => !darkerFirst(p));
      let moved = 0;
      for (const [a, b] of turned) {
        const now = collabCardLook({ a, b });
        expect(now, `${a} ${b}`).toEqual(newRule(a, b));
        if (now.ink !== oldRule(a, b).ink) moved++;
      }
      expect(turned.length).toBeGreaterThan(300);
      // under the old rule each of these had its SECOND color as its border (today every one of them gets another ink)
      expect(moved).toBeGreaterThan(300);
    });
  });
});

/**
 * The collab stock card's wall (lib/cardArt/collabStock): pinstripes in the set's two colors under
 * the stock's two-color wash. Its inks are worked out for ANY two colors, and each is held to a
 * bound. The bounds were proven on a sweep of 92,590 pairs before the drawing shipped; here they
 * are held over this file's own pairs (the hard ones and the grid), so a change to the wash, to a
 * collab look, or to the wall's measures that breaks one fails the build.
 *
 * Everything is measured UNDER THE WASH, at 64 places from its centre to past its last stop (every
 * 0.025 of its radius, and every 0.01 where its colour changes from the first color to the
 * second): a stripe as it stands there, against the washed wall there. The dado's rules are
 * measured at 13 places along the part of the wash they lie under.
 *
 * **The arithmetic here is this file's own** (WCAG's formulas, written again below), never the
 * drawing's: a test that borrowed the drawing's solver would only agree with itself. Each bound is
 * held twice where a picture could differ: on colours as they are worked out, and on the same
 * colours rounded to 8 bits at each layer, as a picture has them.
 */
describe("the collab stock's wall: its stripes show and never shout, for any two colors", () => {
  type Rgb = number[];
  const rgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rnd = (c: Rgb): Rgb => c.map(Math.round);
  const lin = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const lum = (c: Rgb) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const con = (x: Rgb, y: Rgb) => (Math.max(lum(x), lum(y)) + 0.05) / (Math.min(lum(x), lum(y)) + 0.05);
  /** A gradient's own arithmetic: a value at `t`, straight from stop to stop. */
  function along<T>(ats: number[], values: T[], t: number, blend: (p: T, q: T, u: number) => T): T {
    if (t <= ats[0]) return values[0];
    for (let i = 1; i < ats.length; i++) if (t <= ats[i]) return blend(values[i - 1], values[i], (t - ats[i - 1]) / (ats[i] - ats[i - 1]));
    return values[values.length - 1];
  }
  const num = (p: number, q: number, u: number) => p + (q - p) * u;
  const PLACES = [...Array.from({ length: 43 }, (_, i) => i * 0.025), ...Array.from({ length: 21 }, (_, i) => 0.5 + (i + 1) * 0.01)];
  /** The letters' arms, legs, and shoes. */
  const LETTER_INK = rgb("#1b1714");

  /**
   * How far apart a pair's two inks are IN COLOUR: both as they would stand on the plain wall at
   * one strength (the hairline's), so it measures colour and never weight. Worked out here again.
   */
  function colourApart(plain: string, hair: string, bold: string): number {
    const at = (ink: string) => {
      for (let i = 1; i < 100; i++) if (contrast(mixHex(plain, ink, i / 100), plain) >= COLLAB_WALL.hairAt) return mixHex(plain, ink, i / 100);
      return ink;
    };
    const [x, y] = [rgb(at(hair)), rgb(at(bold))];
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  }

  // One pass over every pair: the worst case of each reading, and the pair that gives it.
  const worst: Record<string, { value: number; pair: string }> = {};
  const note = (key: string, value: number, better: (a: number, b: number) => boolean, pair: string) => {
    if (!(key in worst) || better(value, worst[key].value)) worst[key] = { value, pair };
  };
  const lo = (a: number, b: number) => a < b;
  const hi = (a: number, b: number) => a > b;
  for (const [a, b] of ALL) {
    const pair = `${a} ${b}`;
    const L = collabCardLook({ a, b });
    const I = collabStockInks(L);
    const d = colourApart(I.plain, I.hair, I.bold);
    const [ground, hair, bold, inkA, inkB] = [rgb(I.wall), rgb(I.hair), rgb(I.bold), rgb(I.dadoA), rgb(I.dadoB)];
    const ats = I.wash.stops.map((s) => s.at);
    const colors = I.wash.stops.map((s) => rgb(s.color));
    const ops = I.wash.stops.map((s) => s.op);
    for (const t of PLACES) {
      const [T, al] = [along(ats, colors, t, mix), along(ats, ops, t, num)];
      const [oh, ob] = [along(I.stripeAt, I.hairStops, t, num), along(I.stripeAt, I.boldStops, t, num)];
      const wall = mix(ground, T, al);
      const [H, B] = [mix(mix(ground, hair, oh), T, al), mix(mix(ground, bold, ob), T, al)];
      const [h, bo] = [con(H, wall), con(B, wall)];
      note("hair least", h, lo, pair);
      note("hair most", h, hi, pair);
      note("bold least", bo, lo, pair);
      note("bold most", bo, hi, pair);
      note("letters on the wall", con(LETTER_INK, wall), lo, pair);
      note("letters on a bolder stripe", con(LETTER_INK, B), lo, pair);
      const weight = (I.boldW * (bo - 1)) / (I.hairW * (h - 1));
      note("weight", weight, lo, pair);
      if (d < 10) note("weight, one colour", weight, lo, pair);
      // the same readings on 8-bit colours: each layer rounded, as a picture has it
      const wall8 = rnd(wall);
      const [h8, bo8] = [con(rnd(mix(rnd(mix(ground, hair, oh)), T, al)), wall8), con(rnd(mix(rnd(mix(ground, bold, ob)), T, al)), wall8)];
      note("hair least, 8-bit", h8, lo, pair);
      note("hair most, 8-bit", h8, hi, pair);
      note("bold least, 8-bit", bo8, lo, pair);
      note("bold most, 8-bit", bo8, hi, pair);
    }
    for (let i = 0; i <= 12; i++) {
      const t = I.dadoSpan[0] + ((I.dadoSpan[1] - I.dadoSpan[0]) * i) / 12;
      const [T, al] = [along(ats, colors, t, mix), along(ats, ops, t, num)];
      const wall = mix(ground, T, al);
      note("dado upper most", con(mix(mix(ground, inkA, I.dadoAOp), T, al), wall), hi, pair);
      note("dado lower most", con(mix(mix(ground, inkB, I.dadoBOp), T, al), wall), hi, pair);
    }
  }
  const at = (key: string) => worst[key].value;
  const by = (key: string) => `${key}: ${worst[key].value.toFixed(3)} for ${worst[key].pair}`;

  it("1 SHOWS: under the wash, everywhere on it, the hairline stands on the wall at 1.68 or more and the bolder stripe at 1.9 or more", () => {
    expect(at("hair least"), by("hair least")).toBeGreaterThanOrEqual(1.68);
    expect(at("bold least"), by("bold least")).toBeGreaterThanOrEqual(1.9);
    expect(at("hair least, 8-bit"), by("hair least, 8-bit")).toBeGreaterThanOrEqual(1.68);
    expect(at("bold least, 8-bit"), by("bold least, 8-bit")).toBeGreaterThanOrEqual(1.9);
  });

  it("2 SHOUTS: no stripe does. The hairline stands at no more than 1.75 and the bolder stripe at no more than 2.15, so a black pair rules the wall in grey", () => {
    expect(at("hair most"), by("hair most")).toBeLessThanOrEqual(1.75);
    expect(at("bold most"), by("bold most")).toBeLessThanOrEqual(2.15);
    expect(at("hair most, 8-bit"), by("hair most, 8-bit")).toBeLessThanOrEqual(1.75);
    expect(at("bold most, 8-bit"), by("bold most, 8-bit")).toBeLessThanOrEqual(2.15);
  });

  it("2 SHOUTS: the dado's two rules stand at no more than 3.15 and 7.9, where they lie", () => {
    expect(at("dado upper most"), by("dado upper most")).toBeLessThanOrEqual(3.15);
    expect(at("dado lower most"), by("dado lower most")).toBeLessThanOrEqual(7.9);
  });

  it("3 LIGHT: the wall is the stock's own field under the stock's own wash, and the letters' dark ink reads on it and on a stripe", () => {
    for (const [a, b] of ALL) {
      const I = collabStockInks(collabCardLook({ a, b }));
      expect(I.wall, `${a} ${b}`).toBe(NEUTRAL.field);
      expect(luminance(I.disc), `${a} ${b}`).toBeGreaterThan(luminance(I.wall)); // the disc behind the medallion is paler still
    }
    expect(at("letters on the wall"), by("letters on the wall")).toBeGreaterThanOrEqual(10);
    expect(at("letters on a bolder stripe"), by("letters on a bolder stripe")).toBeGreaterThanOrEqual(4.9);
  });

  it("4 TWO: the bolder stripe carries 1.7 times the hairline's weight or more, and 2.1 times or more where the two inks are one colour", () => {
    // weight: width times contrast over 1. Where colour cannot tell the two stripes apart (the
    // same color twice, two near-blacks, black and white: all thin to greys), only weight can.
    expect(at("weight"), by("weight")).toBeGreaterThanOrEqual(1.7);
    expect(at("weight, one colour"), by("weight, one colour")).toBeGreaterThanOrEqual(2.1);
    for (const [a, b] of ALL) {
      const I = collabStockInks(collabCardLook({ a, b }));
      expect(I.hairW, `${a} ${b}`).toBe(COLLAB_WALL.hairW);
      expect(I.boldW >= COLLAB_WALL.boldW && I.boldW <= COLLAB_WALL.boldWSame, `${a} ${b} ${I.boldW}`).toBe(true);
    }
    // one color twice takes the whole of the extra width; two colors far apart take none
    expect(collabStockInks(collabCardLook({ a: "#777777", b: "#777777" })).boldW).toBe(COLLAB_WALL.boldWSame);
    expect(collabStockInks(collabCardLook({ a: "#0000ff", b: "#ff0000" })).boldW).toBe(COLLAB_WALL.boldW);
  });

  it("gives the drawing colors and short numbers only, built from the look's two inks and never from the colors as typed", () => {
    for (const [a, b] of ALL) {
      const L = collabCardLook({ a, b });
      const I = collabStockInks(L);
      for (const c of [I.wall, I.disc, I.hair, I.bold, I.dadoA, I.dadoB, I.plain]) expect(c, `${a} ${b}`).toMatch(/^#[0-9a-f]{6}$/);
      // opacities in thousandths at most, widths in tenths: a path never carries a float's long tail
      for (const v of [...I.hairStops, ...I.boldStops, I.dadoAOp, I.dadoBOp, I.hairW, I.boldW]) expect(v > 0 && v <= 3.4 && String(v).length <= 5, `${a} ${b} ${v}`).toBe(true);
      expect([I.bold, I.dadoA, I.dadoB], `${a} ${b}`).toEqual([L.accent, L.accent, L.ink]);
      // the two colors as typed reach the wall only through the wash
      expect(collabStockInks({ ...L, tint: "#123456", tint2: "#654321" }).hair, `${a} ${b}`).toBe(I.hair);
    }
  });
});

describe("the card's back: cream type always reads", () => {
  it("for any two colors: on both grounds, and the frame's line shows on both", () => {
    for (const [a, b] of ALL) {
      const B = collabBack({ a, b });
      for (const ground of [B.base, B.base2]) {
        expect(contrast(BACK_TEXT, ground), `text ${a} ${b}`).toBeGreaterThanOrEqual(7);
        expect(contrast(B.line, ground), `line ${a} ${b}`).toBeGreaterThanOrEqual(READS); // it letters the rarity's name and "No."
      }
      expect(B.rack).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it("a deep color is kept as it is; a pale one is deepened", () => {
    expect(collabBack({ a: "#10243a", b: "#2a0f1f" }).base).toBe("#10243a");
    expect(luminance(collabBack({ a: "#ffe9a6", b: "#c8f0ff" }).base)).toBeLessThan(luminance("#ffe9a6"));
  });
});

describe("the one lookup: a word to its look", () => {
  const five = ["CRANE", "MOTEL", "GRAPE", "BLAZE", "QUILT"];
  const set = (id: number, status: WordSet["status"], type: WordSet["type"], words: string[]): WordSet => ({
    id, name: `S${id}`, status, revealAt: null, releaseAt: null, gateHours: 24, perPlayerLimit: 1, sort: id,
    revealedAt: null, releasedAt: null, gateUntil: null, releaseBlock: null, releaseRoot: null,
    words: words.map((word) => ({ word, headliner: false })),
    ...STANDARD_FIELDS, type,
    ...(type === "collab" ? { partnerName: "Test partner", partnerUrl: "https://partner.example/", colorA: "#1f6f8b", colorB: "#f2a65a", stampAt: new Date(1_800_000_000_000) } : {}),
  });
  it("gives every word of a revealed or released collab set its set's look; a draft and a standard set give none", () => {
    const sets = [set(1, "draft", "collab", ["ABOUT"]), set(2, "revealed", "collab", five), set(3, "released", "standard", ["OTHER"])];
    const looks = collabLooksOf(publicSets(sets));
    expect([...looks.keys()].sort()).toEqual([...five].sort());
    expect(looks.get("CRANE")).toEqual({
      setId: 2, partner: "Test partner", url: "https://partner.example/", a: "#1f6f8b", b: "#f2a65a",
      stamp: "/api/sets/2/stamp?v=1800000000", mark: "2-1800000000",
    });
    expect(looks.get("ABOUT")).toBeUndefined();
    expect(looks.get("OTHER")).toBeUndefined();
  });
  it("holds exactly the words the rarity layer raises (one membership, asked two ways)", () => {
    for (const status of ["draft", "revealed", "released"] as const) {
      for (const type of ["standard", "collab"] as const) {
        const sets = [set(1, status, type, five)];
        expect([...collabLooksOf(publicSets(sets)).keys()].sort(), `${status} ${type}`).toEqual([...collabWordsOf(sets).keys()].sort());
      }
    }
  });
  it("the mark for a picture's address names the set and its stamp, so a new stamp is a new address", () => {
    const c = { partner: "P", url: null, colorA: "#112233", colorB: "#aabbcc" };
    expect(lookOf(7, { ...c, stamp: "/api/sets/7/stamp?v=123" }).mark).toBe("7-123");
    expect(lookOf(7, { ...c, stamp: "/api/sets/7/stamp?v=456" }).mark).toBe("7-456");
    expect(lookOf(7, { ...c, stamp: null }).mark).toBe("7-0");
  });
});
