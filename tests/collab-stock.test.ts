/**
 * The collab stock card (lib/cardArt/collabStock): a collab word's Stock (light) face, pinned to
 * the drawing the owner approved.
 *
 * starl3xx designed a stock card of its own for collab words (2026-11-29: "i want a modified
 * version of the stock card for collabs. the pinstripes one"), was shown two drawings of it, asked
 * for the wash back ("i like C1 v1, but I'd like to see a version with the color wash
 * reintroduced"), and locked the second, the pinstripes under the stock's own two-color wash:
 * "C1-B is g2g... make sure the collab pages are updates as well! excellent work".
 *
 * A collab card is drawn in ANY two colors, so there is no one picture to pin. Each pin is the
 * SHA-256, and the length, of `cardArt("stock", "Legendary", collabCardLook({ a, b }))` for one
 * made-up pair of colors, as the drawing was when he approved it: the whole picture, character for
 * character. The eight pairs pull the drawing every way it goes: the pair he was shown, the same
 * pair the other way round (so the first color is the lighter one), two near-blacks, two pastels,
 * one color twice, black and white, a yellow and white, and two colors that fight. **None is a
 * real company's**: the repository names one in components/landing/collabPitches alone.
 *
 * **The drawing changes only with the owner's word, and then its pins change in the same commit.**
 * Never change a pin to make this test pass. If it fails and nobody meant to change the drawing,
 * the drawing is what is wrong: write the old and the new markup to two files and diff them. A
 * change to the stock's wash, its plan, its floor, or its medallion (lib/cardArt/stockParts,
 * scenes) moves these pins too, because this card is the stock card with another wall.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { TIERS } from "@/lib/economy";
import { collabCardLook } from "@/lib/collabLook";
import { CARD_W, beadRing, guilloche, sunburst } from "@/lib/cardArt/engrave";
import { CARD_LOOKS, FEET_Y, GRAPHITE, NEUTRAL, WINDOW } from "@/lib/cardArt/looks";
import { COLLAB_SEAL } from "@/lib/cardArt/collabSeal";
import { COLLAB_WALL, collabStock, collabStockInks, isCollabStockLook } from "@/lib/cardArt/collabStock";
import { WASH, stockPlan, wash, washStops } from "@/lib/cardArt/stockParts";
import { RARITY_FACES, cardArt } from "@/lib/cardArt/scenes";
import { SCENE_IDS } from "@/lib/scenes";

const APPROVED: Record<string, { a: string; b: string; sha256: string; length: number }> = {
  // the pair the owner was shown: a blue and a coral
  shown: { a: "#2f46a6", b: "#de6b48", sha256: "8cc94f566ad3353dc97cce034b62a4e22f9ac3c5494dd182ecb5fdb6374c2a16", length: 34033 },
  // the same pair the other way round: the first color is the lighter one, and it is still the card's ink
  swapped: { a: "#de6b48", b: "#2f46a6", sha256: "854cc066603bf23bb1b9aedf23b27d373cfdd483e9f448871de9f3db708b87dd", length: 34041 },
  twoDark: { a: "#14213d", b: "#3b1d5e", sha256: "e82bab3d8c9f08cf90c6f5df12894f95ff02a6eb628e8041c2ea90777816d72c", length: 34046 },
  twoPale: { a: "#ffe9a8", b: "#cfe8ff", sha256: "796531710414209838aab5f5fa21383897b7a954c67f9fa939f9d3468dedbb87", length: 34038 },
  oneColorTwice: { a: "#d9381e", b: "#d9381e", sha256: "124a9856fd347504876e2626e1b4968c4c3428b8cd4054545382dbc605a13184", length: 34041 },
  blackAndWhite: { a: "#000000", b: "#ffffff", sha256: "781a24babe6c27af10aa3f6d787551eb4d6ab08d81f9c3ce3c4bc8c82deea6e2", length: 34044 },
  yellowAndWhite: { a: "#ffd400", b: "#ffffff", sha256: "08b419ced3f1cc737517fb84b7d23a89f580ff2d81c5972cf257831699468a25", length: 34035 },
  twoThatFight: { a: "#0a9f5c", b: "#e0218a", sha256: "672cf4240931e575eb9cd5c70c56750ebd74cbaeeb3468da045918a9f6ab919b", length: 34040 },
};
const PAIRS = Object.entries(APPROVED);
const lookOf = (p: { a: string; b: string }) => collabCardLook({ a: p.a, b: p.b });
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

describe("the collab stock card is the drawing the owner approved", () => {
  for (const [name, want] of PAIRS) {
    it(`${name} (${want.a}, ${want.b}) is its approved drawing, character for character`, () => {
      const art = cardArt("stock", "Legendary", lookOf(want));
      // the length first: when the drawing has changed, it says by how much before the hash says "different"
      expect(art.length, `${name}'s markup length`).toBe(want.length);
      expect(sha256(art), `${name}'s fingerprint`).toBe(want.sha256);
    });
  }

  it("pins eight pairs, and is the same picture whatever rarity is asked with the look: a collab look stands in for the rarity", () => {
    expect(PAIRS).toHaveLength(8);
    for (const [name, want] of PAIRS) for (const tier of TIERS) expect(sha256(cardArt("stock", tier.name, lookOf(want))), `${name}, ${tier.name}`).toBe(want.sha256);
  });

  it("is what a look with a second color draws, and only that: a rarity's stock card is the stock card it was", () => {
    for (const [name, want] of PAIRS) {
      const L = lookOf(want);
      expect(isCollabStockLook(L), name).toBe(true);
      expect(cardArt("stock", "Legendary", L), name).toBe(collabStock(L));
    }
    for (const tier of TIERS) {
      expect(isCollabStockLook(CARD_LOOKS[tier.name]), tier.name).toBe(false);
      const art = cardArt("stock", tier.name);
      expect(art, tier.name).toContain(`<path d="${sunburst(CARD_W / 2, stockPlan().cy, 250, 900, 48, 0.5)}"`); // the rays
      expect(art, tier.name).not.toMatch(/id="cs[dhb]"/); // and none of the collab wall's names
    }
  });

  it("reaches the two stock faces and no place: every other face is the same picture with a collab look as without", () => {
    for (const [name, want] of PAIRS) {
      const L = lookOf(want);
      for (const id of SCENE_IDS) expect(cardArt(id, "Legendary", L) !== cardArt(id, "Legendary"), `${id}, ${name}`).toBe(RARITY_FACES.has(id));
    }
  });
});

describe("it is the stock card with a different wall", () => {
  const plan = stockPlan();
  // the stock's medallion, as `stock()` draws it (lib/cardArt/scenes): the same calls, the same numbers
  const medallion = (ink: string) => [
    guilloche("r1", plan.cx, plan.cy, 194, 26, 18, 6, GRAPHITE, 1.1, 0.3),
    guilloche("r2", plan.cx, plan.cy, 136, 32, 12, 5, GRAPHITE, 1.1, 0.22),
    `<circle cx="${plan.cx}" cy="${plan.cy}" r="232" fill="none" stroke="${GRAPHITE}" stroke-width="2" opacity="0.5"/>`,
    beadRing(plan.cx, plan.cy, 241, 10.1, 1.8, ink, 0.85),
    `<circle cx="${plan.cx}" cy="${plan.cy}" r="250" fill="none" stroke="${GRAPHITE}" stroke-width="1" opacity="0.5"/>`,
  ];

  it("keeps the stock's own floor, medallion, and wash, and drops its rays", () => {
    const plain = cardArt("stock", "Legendary");
    const rays = sunburst(plan.cx, plan.cy, 250, 900, 48, 0.5);
    expect(plain).toContain(rays);
    for (const piece of medallion(CARD_LOOKS.Legendary.ink)) expect(plain.split(piece).length - 1, piece.slice(0, 48)).toBe(1);
    for (const [name, want] of PAIRS) {
      const L = lookOf(want);
      const art = collabStock(L);
      // the floor's tiles and its lines, each drawn once and the same as the stock's
      expect(art, name).toContain(`<path d="${plan.checks}" fill="${GRAPHITE}" opacity="0.065"/>`);
      expect(art, name).toContain(`<path d="${plan.lines}" fill="none" stroke="${GRAPHITE}" stroke-width="1" opacity="0.2"/>`);
      // the medallion is the stock's own: its two woven rings, its two ring lines, and its beads, each once in both
      for (const piece of medallion(L.ink)) expect(art.split(piece).length - 1, `${name}: ${piece.slice(0, 48)}`).toBe(1);
      // the wash is the stock's own gradient for this look, laid over the whole window
      expect(art.split(wash(L)).length - 1, name).toBe(1);
      expect(art, name).toContain(`<rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.w}" height="${WINDOW.h}" fill="url(#tint)"/>`);
      // the wall under it is the stock's plain field, and the rays are gone
      expect(art, name).toContain(`<rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.w}" height="${WINDOW.h}" fill="${NEUTRAL.field}"/>`);
      expect(art, name).not.toContain(rays);
      // the look's ink is on the beads and on the line where the wall meets the floor, as on the stock card
      expect(art, name).toContain(`fill="${L.ink}" opacity="0.85"`);
      expect(art, name).toContain(`y1="${plan.yh}" x2="${WINDOW.x + WINDOW.w}" y2="${plan.yh}" stroke="${L.ink}" stroke-width="3.2"/>`);
    }
  });

  it("rules the wall in two kinds of stripe in turn, 27 units apart, the same on both sides of the centre line", () => {
    for (const [name, want] of PAIRS) {
      const art = collabStock(lookOf(want));
      const ink = collabStockInks(lookOf(want));
      const stripes = (paint: string) => {
        const d = new RegExp(`<path d="([^"]+)" fill="none" stroke="url\\(#${paint}\\)" stroke-width="([\\d.]+)"/>`).exec(art)!;
        expect(d, `${name} ${paint}`).toBeTruthy();
        // every stripe runs from the window's top to the wall's foot, and is nothing else
        const xs = [...d[1].matchAll(/M([\d.]+) (\d+)V(\d+)/g)].map((m) => {
          expect([Number(m[2]), Number(m[3])], name).toEqual([WINDOW.y, plan.yh]);
          return Number(m[1]);
        });
        expect(d[1].replace(/M[\d.]+ \d+V\d+/g, ""), `${name} ${paint}`).toBe("");
        return { xs: xs.sort((p, q) => p - q), w: Number(d[2]) };
      };
      const [hair, bold] = [stripes("csh"), stripes("csb")];
      expect(hair.w, name).toBe(COLLAB_WALL.hairW);
      expect(bold.w, name).toBe(ink.boldW);
      expect(bold.w, name).toBeGreaterThan(hair.w);
      // a hairline on the centre line, then outward in turn
      expect(hair.xs, name).toContain(plan.cx);
      const all = [...hair.xs.map((x) => ({ x, kind: "hair" })), ...bold.xs.map((x) => ({ x, kind: "bold" }))].sort((p, q) => p.x - q.x);
      for (let i = 1; i < all.length; i++) {
        expect(all[i].x - all[i - 1].x, name).toBe(COLLAB_WALL.pitch);
        expect(all[i].kind, name).not.toBe(all[i - 1].kind);
      }
      for (const s of all) expect(all.some((t) => t.kind === s.kind && t.x === 2 * plan.cx - s.x), `${name} mirror of ${s.x}`).toBe(true);
      // every stripe on a whole unit (so the server's 1,200 px picture draws each kind alike), inside the window, the last 18 units in
      for (const s of all) expect(Number.isInteger(s.x), name).toBe(true);
      expect(all[0].x - WINDOW.x, name).toBe(18);
      expect(WINDOW.x + WINDOW.w - all[all.length - 1].x, name).toBe(18);
      // and none nearer than 7 units to the seal's rim, where the set's mark stands
      for (const edge of [COLLAB_SEAL.x, COLLAB_SEAL.x + COLLAB_SEAL.size]) expect(Math.min(...all.map((s) => Math.abs(s.x - edge))), `${name} seal edge ${edge}`).toBeGreaterThanOrEqual(7);
    }
  });

  it("has a dado of two level rules at the wall's foot, and a pale disc where the stripes and the rules stop", () => {
    for (const [name, want] of PAIRS) {
      const L = lookOf(want);
      const art = collabStock(L);
      const ink = collabStockInks(L);
      const level = (y: number) => `M${WINDOW.x} ${y}H${WINDOW.x + WINDOW.w}`;
      const upper = `<path d="${level(plan.yh - 12)}" fill="none" stroke="${ink.dadoA}" stroke-width="${COLLAB_WALL.dadoAW}" stroke-opacity="${ink.dadoAOp}"/>`;
      const lower = `<path d="${level(plan.yh - 6)}" fill="none" stroke="${ink.dadoB}" stroke-width="${COLLAB_WALL.dadoBW}" stroke-opacity="${ink.dadoBOp}"/>`;
      const disc = `<circle cx="${plan.cx}" cy="${plan.cy}" r="250" fill="${ink.disc}"/>`;
      for (const piece of [upper, lower, disc]) expect(art.split(piece).length - 1, `${name}: ${piece.slice(0, 40)}`).toBe(1);
      // the second color above, the ink below
      expect([ink.dadoA, ink.dadoB], name).toEqual([L.accent, L.ink]);
      // the disc is drawn AFTER the stripes and the rules, so it is where they stop; and the stock's white glow is cut to it
      expect(art.indexOf(disc), name).toBeGreaterThan(art.indexOf(lower));
      expect(art.indexOf(lower), name).toBeGreaterThan(art.indexOf('stroke="url(#csb)"'));
      expect(art, name).toContain(`fill="url(#glow)" clip-path="url(#csd)"/>`);
      expect(art, name).toContain(`<clipPath id="csd"><circle cx="${plan.cx}" cy="${plan.cy}" r="250"/></clipPath>`);
      // the wall's foot is where the stock's is: 64 units over the feet line
      expect(plan.yh, name).toBe(FEET_Y - 64);
    }
  });
});

describe("the wash's numbers are shared as numbers (lib/cardArt/stockParts)", () => {
  // What `wash` PRINTS, read back here: the test may read markup, the drawing may not.
  const printed = (markup: string) => ({
    head: /^<radialGradient id="tint" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)">/.exec(markup)!.slice(1).map(Number),
    stops: [...markup.matchAll(/<stop offset="([\d.]+)" stop-color="(#[0-9a-f]{6})" stop-opacity="([\d.]+)"\/>/g)].map((m) => ({ at: Number(m[1]), color: m[2], op: Number(m[3]) })),
    count: (markup.match(/<stop /g) ?? []).length,
  });

  it("the stops the collab stock solves its stripes against are the stops the wash prints, for a rarity and for a collab look", () => {
    const looks = [...TIERS.map((t) => CARD_LOOKS[t.name]), ...PAIRS.map(([, p]) => lookOf(p))];
    for (const L of looks) {
      const p = printed(wash(L));
      expect(p.head).toEqual([WASH.cx, WASH.cy, WASH.r]);
      expect(p.stops).toEqual(washStops(L));
      expect(p.count).toBe(p.stops.length); // nothing in the markup the numbers leave out
      expect(p.stops.every((s, i) => i === 0 || s.at > p.stops[i - 1].at)).toBe(true);
    }
    // a rarity's wash is one tint in three stops; a collab set's is its two colors, two stops each
    expect(washStops(CARD_LOOKS.Rare).map((s) => s.color)).toEqual(Array(3).fill(CARD_LOOKS.Rare.tint));
    expect(washStops(lookOf(APPROVED.shown)).map((s) => s.color)).toEqual(["#2f46a6", "#2f46a6", "#de6b48", "#de6b48"]);
    // and the collab stock's own record of the wash is those numbers, placed on the card
    const ink = collabStockInks(lookOf(APPROVED.shown));
    expect(ink.wash.stops).toEqual(washStops(lookOf(APPROVED.shown)));
    expect([ink.wash.cx, ink.wash.cy, ink.wash.rx, ink.wash.ry]).toEqual([WINDOW.x + WASH.cx * WINDOW.w, WINDOW.y + WASH.cy * WINDOW.h, WASH.r * WINDOW.w, WASH.r * WINDOW.h]);
  });

  it("each stripe's paint has the wash's own shape: a stop at each of the wash's, and one halfway between each two", () => {
    for (const [name, want] of PAIRS) {
      const L = lookOf(want);
      const ink = collabStockInks(L);
      expect(ink.stripeAt, name).toEqual([0, 0.25, 0.5, 0.61, 0.72, 0.86, 1]);
      const art = collabStock(L);
      for (const [id, color, ops] of [["csh", ink.hair, ink.hairStops], ["csb", ink.bold, ink.boldStops]] as const) {
        const g = new RegExp(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="([\\d.]+)" cy="([\\d.]+)" r="([\\d.]+)" gradientTransform="translate\\(([\\d.]+) 0\\) scale\\(([\\d.]+) 1\\) translate\\((-[\\d.]+) 0\\)">(.*?)</radialGradient>`).exec(art)!;
        expect(g, `${name} ${id}`).toBeTruthy();
        // the wash's centre on the card, its shorter radius, widened to its longer one about that centre
        expect(g.slice(1, 7).map(Number), `${name} ${id}`).toEqual([600, 373, 425.5, 600, 1.888, -600]);
        expect(g[7], `${name} ${id}`).toBe(ink.stripeAt.map((at, i) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${ops[i]}"/>`).join(""));
        expect(ops, `${name} ${id}`).toHaveLength(7);
      }
    }
  });
});

describe("what the server's renderer needs of the collab stock (lib/cardArt/engrave says why)", () => {
  const arts = PAIRS.map(([name, p]) => ({ name, art: collabStock(lookOf(p)) }));
  const plain = cardArt("stock", "Legendary");
  const ids = (markup: string, tag: string) => [...markup.matchAll(new RegExp(`<${tag}\\b[^>]*\\bid="([^"]+)"`, "g"))].map((m) => m[1]).sort();

  it("adds no pattern: the only one is the stock's own floor tone, and the stripes are real lines", () => {
    expect(ids(plain, "pattern")).toEqual(["far"]);
    for (const { name, art } of arts) expect(ids(art, "pattern"), name).toEqual(["far"]);
  });

  it("gives every gradient it adds the card's own units, and names three things the stock does not", () => {
    for (const { name, art } of arts) {
      const added = [...art.matchAll(/<(?:radial|linear)Gradient\b[^>]*>/g)].map((m) => m[0]).filter((tag) => !plain.includes(tag) && !tag.includes('id="tint"'));
      expect(added.map((tag) => /id="([^"]+)"/.exec(tag)![1]).sort(), name).toEqual(["csb", "csh"]);
      for (const tag of added) expect(tag, name).toContain('gradientUnits="userSpaceOnUse"');
      const all = [...art.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(all).size, name).toBe(all.length);
      expect(all.filter((id) => !plain.includes(`id="${id}"`)).sort(), name).toEqual(["csb", "csd", "csh"]);
    }
  });

  it("puts every opacity on the element it belongs to: a group never hands one down (the renderer draws an inherited one as solid)", () => {
    const strokeOpacities = (markup: string) => (markup.match(/stroke-opacity="[\d.]+"/g) ?? []).length;
    for (const { name, art } of [...arts, { name: "the plain stock", art: plain }]) {
      for (const g of art.matchAll(/<g\b[^>]*>/g)) expect(g[0], name).not.toMatch(/\b(stroke|fill)-opacity=/);
    }
    for (const { name, art } of arts) {
      // The wall adds two: the dado's two rules, each on its own path. A stripe's strength is in
      // its own paint's stops (so it can follow the wash), and every stop's is a number from 0 to 1.
      expect(strokeOpacities(art) - strokeOpacities(plain), name).toBe(2);
      const ruled = [...art.matchAll(/<path\b[^>]*stroke-opacity="[\d.]+"[^>]*>/g)].map((m) => m[0]);
      expect(ruled, name).toHaveLength(2);
      for (const tag of ruled) expect(tag, name).toMatch(/^<path d="M42 \d+H1158" fill="none" stroke="#[0-9a-f]{6}"/);
      const stops = [...art.matchAll(/stop-opacity="([^"]+)"/g)].map((m) => Number(m[1]));
      for (const v of stops) expect(v >= 0 && v <= 1, `${name} ${v}`).toBe(true);
    }
  });

  it("stays a few hundred shapes, as the stock card does", () => {
    const shapes = (markup: string) => (markup.match(/<[a-z]/g) ?? []).length;
    for (const { name, art } of arts) {
      expect(shapes(art), name).toBeLessThan(400);
      expect(shapes(art) - shapes(plain), name).toBeLessThan(40); // the wall adds two paints, a clip, a disc, and four paths, and drops the rays
    }
  });
});
