/**
 * The letter character's shapes, as numbers and paths: one source for the two things that draw it.
 * The game's rig (TileCharacter, a client component with CSS motion) and the share card's still
 * (app/_og/tile.tsx, drawn by Satori on the server, which can render neither) each used to carry
 * their own copy of these, and the card's had drifted (arms at rest inside a word, simpler eyes).
 *
 * Pure (no React, no "use client"), so the server can read the values. Everything is in the rig's
 * 240 × 340 space (design handoff §1): the tile is 150 × 150 at (45, 100).
 */
import { LINK_OVERLAP } from "@/components/scenes/layout";
import { LETTERS_BY_FREQUENCY } from "@/lib/economy";

export const VB = { w: 240, h: 340 };
export const T = { x: 45, y: 100, w: 150, h: 150, r: 20 };
export const CX = T.x + T.w / 2; // 120
export const TOP = T.y; //          100
export const BOT = T.y + T.h; //    250
export const MID = T.y + T.h / 2; // 175

// ── feet ─────────────────────────────────────────────────────────────────────────────────────────
export const FOOT_Y = 300;
export const FOOT_LX = CX - 30; // 90
export const FOOT_RX = CX + 30; // 150
/**
 * The ground shadow under the shoes: its place and size, an oval.
 *
 * It reaches 86 units to each side of the letter's middle. It reached 76 (starl3xx, 2026-11-28:
 * "the characters' shadow underneath the feet should be a little bit wider. That goes for the
 * letters on the cards and it goes for anywhere else there are letter animations or letters that
 * show the shadow like that"; shown two wider amounts, he chose the smaller, "globally":
 * decisions.md #76). Wider only: its depth, its place, and its lines' heights and weights are as
 * they were. The shoes end about 63 units from the middle, so the shadow shows about 23 units past
 * each shoe, where it showed about 13. In a word the letters stand 206.4 units apart (PITCH), so
 * two neighbours' shadows are 34.4 apart and never touch, and the widest line (34 to 206) is well
 * inside the rig's own 240 units.
 */
export const SHADOW = { cx: CX, cy: FOOT_Y + 3, rx: 86, ry: 10 };
/**
 * The shadow as it is drawn (decisions.md #48): ruled lines in the shape of the shadow, heavier
 * toward its middle, the way an engraving makes tone. What is on a letter is flat and colourful;
 * what is around a letter is drawn like the cards, and the shadow is the one such thing under every
 * letter. It was a grey oval. One list for the rig and the share card's still, typed out (not
 * computed with a square root at run time) so the server and the browser can't differ in a digit.
 *
 * A line's ends are the oval's width at its height: SHADOW.cx ∓ SHADOW.rx × sqrt(1 − ((y −
 * SHADOW.cy) / SHADOW.ry)²), to one decimal. So a change to SHADOW is typed here again, and
 * tests/tile-size.test.tsx holds the two together.
 */
export const SHADOW_LINES: readonly { y: number; x0: number; x1: number; w: number }[] = [
  { y: 295.2, x0: 66.2, x1: 173.8, w: 1.15 },
  { y: 297.8, x0: 46.5, x1: 193.5, w: 1.34 },
  { y: 300.4, x0: 37, x1: 203, w: 1.52 },
  { y: 303, x0: 34, x1: 206, w: 1.7 },
  { y: 305.6, x0: 37, x1: 203, w: 1.52 },
  { y: 308.2, x0: 46.5, x1: 193.5, w: 1.34 },
  { y: 310.8, x0: 66.2, x1: 173.8, w: 1.15 },
];
export const SHADOW_LINE_OPACITY = 0.62;
/**
 * The shadow of a letter that stands on a CREST: only the lines at or below the line its shoes
 * rest on (y = FOOT_Y + 2, the feet line every layout stands a letter on: scenes/layout,
 * FOOT_SHARE). Four of the seven.
 *
 * On a flat floor the floor runs on behind the feet, so the shadow's far half has something to
 * fall on. On a crest (a hill's top, a small world's horizon: lib/cardArt/scenes, CREST_SCENES) the
 * ground's top edge IS that line and behind it is sky (starl3xx, 2026-11-28: "the shadows shouldn't
 * go above the arc. There's nothing for the shadow to land on."). The rule is which lines are
 * drawn, never a clip: a kept line is straight and the ground curves away under it, so on the
 * tighter of the two curves (Outer Space's world) the first kept line's tips stand about a third
 * of a card unit above the arc, which is a quarter of that line's own weight.
 *
 * One list for everything that draws a letter on a face: the rig (and so the share video, which
 * cuts its pieces from the rig's drawing) and the share picture's still.
 */
export const SHADOW_LINES_CREST = SHADOW_LINES.filter((l) => l.y >= FOOT_Y + 2);
/**
 * The shadow of a letter that PERCHES: no line at all.
 *
 * A perch is a line with air behind it AND under it (a wire between two poles: lib/cardArt/scenes,
 * PERCH_SCENES). It is the crest's rule taken to its end: on a crest the lines above the feet line
 * would fall on sky; under a wire the lines below it would too, so nothing is left to draw. The
 * owner approved it with the face that needs it, the Telephone Wire (2026-11-29: "omfg telephone
 * wire is PERFECT... lock it in"). Only the shadow goes: the shoes stay, on the cable.
 *
 * A list of its own, empty, so that "no shadow" is said here beside the other two shadows and
 * every renderer takes its lines from this one file.
 */
export const SHADOW_LINES_PERCH: typeof SHADOW_LINES = [];
/**
 * The shadow's lines for a letter: all of them, a crest's, or a perch's none.
 *
 * Two yes-or-no questions, never one name, because a card can truly answer yes to both: while a
 * face change is in flight the game asks the old face and the new one (scenes/SceneFrame), and a
 * change from a hill to the wire has a crest and a perch on the card at once. **A perch wins:**
 * the least shadow is the safe side, since a line left hanging in the air is the fault both rules
 * exist to prevent.
 */
export const shadowLines = (crest: boolean, perch = false) => (perch ? SHADOW_LINES_PERCH : crest ? SHADOW_LINES_CREST : SHADOW_LINES);
/** Where the ground starts, a little above the shadow's top line: what stands behind a letter (the rays of a raised one) ends here. */
export const GROUND_Y = FOOT_Y - 8;
/**
 * The shoe (local: ankle at 0,-6, toe toward +x, sole on y = 3): a bean. A round heel, a dip at the
 * instep, a taller round toe. (The old shoe was a small heel with a long, low toe, 3 px tall on the
 * stage: a point.)
 */
export const SHOE = "M -12 3 C -17 3 -18 -3 -17 -8 C -16 -15 -9 -17 -2 -15 C 4 -14 8 -14 13 -17 C 20 -22 32 -18 33 -8 C 34 -1 31 3 25 3 Z";
/** A highlight on the toe: drawn only where the tile is big enough to show it (SHINE_FROM px wide). */
export const SHOE_SHINE = "M 18 -16 Q 25 -16 27 -10";
export const SHINE_FROM = 110;
/** The legs, from under the tile to the ankles. */
export const LEG_L = `M ${CX - 24} ${BOT - 8} Q ${CX - 36} 275 ${FOOT_LX} ${FOOT_Y - 6}`;
export const LEG_R = `M ${CX + 24} ${BOT - 8} Q ${CX + 36} 275 ${FOOT_RX} ${FOOT_Y - 6}`;
/** Arms and legs are one stroke of this width, in ink. */
export const LIMB_W = 9;

// ── arms and mitts ───────────────────────────────────────────────────────────────────────────────
export interface Hand {
  /** the wrist */
  x: number;
  y: number;
  /** degrees: 0 hangs straight down (fingers toward +y) */
  rot: number;
  /** 1: thumb toward +x · -1: toward -x */
  flip: 1 | -1;
}
export interface Arm {
  d: string;
  hand: Hand;
  /** the mitt sits in front of the tile (it rests on the face or its corner) */
  front: boolean;
}
export const mirrorArm = (a: Arm): Arm => ({
  ...a,
  d: a.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${VB.w - Number(x)} ${y}`),
  hand: { x: VB.w - a.hand.x, y: a.hand.y, rot: -a.hand.rot, flip: (a.hand.flip * -1) as 1 | -1 },
});
// The left arm of each pose (the right mirrors it, except the hero's). An arm starts well inside
// the tile, behind its face, so a lean never uncovers the shoulder.
/** at rest: out at the shoulder, then down, clear of the tile */
export const ARM_REST: Arm = { d: "M 58 158 C 30 158 24 178 25 210", hand: { x: 25, y: 210, rot: 6, flip: 1 }, front: false };
export const ARM_REST_R = mirrorArm(ARM_REST);
/** rolling: both hands up on the top corners, holding on */
export const ARM_BRACE: Arm = { d: "M 58 170 C 24 172 20 142 36 128", hand: { x: 36, y: 128, rot: -142, flip: -1 }, front: true };
export const ARM_BRACE_R = mirrorArm(ARM_BRACE);
/** the hero pose: a hand on the hip, the other waved up */
export const ARM_HIP: Arm = { d: "M 58 172 C 30 178 34 200 52 204", hand: { x: 52, y: 204, rot: -72, flip: 1 }, front: true };
export const ARM_WAVE: Arm = { d: "M 182 172 C 214 168 218 138 210 124", hand: { x: 210, y: 124, rot: 168, flip: -1 }, front: false };

/** A mitt in its own space (wrist at 0,0, fingers toward +y, thumb toward +x): a thumb, a palm over
 *  its base, a cuff where the arm goes in, and two stitches on the back (big tiles only: DARTS_FROM
 *  px wide). Two plain circles read as a ball. */
export const MITT = {
  thumb: { cx: 9.5, cy: 9.5, rx: 5, ry: 7, rot: -30 },
  palm: { cx: 0, cy: 13.5, rx: 12, ry: 12.6 },
  cuff: { x: -8.5, y: -3.5, width: 17, height: 8, rx: 4 },
  darts: "M -4 13 L -4 20 M 1.5 13.5 L 1.5 21",
};
export const DARTS_FROM = 120;
/** Where a mitt goes: the transform that carries MITT to a hand. */
export const mittAt = (h: Hand) => `translate(${h.x} ${h.y}) rotate(${h.rot}) scale(${h.flip} 1)`;

// ── holding hands ────────────────────────────────────────────────────────────────────────────────
// In a word each letter stands 0.86 of its width from the last (LINK_OVERLAP), so two tile faces
// are 56 units apart and the hands meet in the middle of that gap, low, the arms making a V. Both
// hands of a pair are drawn by the letter on the RIGHT (it is the later sibling, so it paints over
// its neighbour): one hand under, one over with its thumb across. Each arm ends deep under its
// hand, so a body can breathe, lean, and rise while the hands stay joined.
/** How far apart two letters of a word stand, in units. */
export const PITCH = VB.w * (1 - LINK_OVERLAP);
/** Where a pair's hands meet, in the right-hand letter's space. */
export const CLASP_X = (VB.w - PITCH) / 2; // 16.8
export const CLASP_Y = 207;
/** the arm to my left neighbour, and to my right */
export const LINK_L = `M 58 162 C 38 163 27 176 ${CLASP_X + 6.2} ${CLASP_Y + 1}`;
export const LINK_R = `M 182 162 C 202 163 213 176 ${PITCH + CLASP_X - 6.2} ${CLASP_Y + 2}`;
// A curtain call (a woken word, decisions.md #64): the joined hands raised. The same clasp, turned
// over (its cuffs under the hands, since the arms now come from below) and lifted beside the top of
// the tiles; the two end letters wave their free arms up. A second drawing of the arms, swapped in
// for a moment, as a blink swaps the eye: nothing is animated inside the layer.
export const CLASP_UP_Y = 124;
/** the raised arm to my left neighbour, and to my right */
export const LINK_L_UP = `M 58 164 C 40 162 27 150 ${CLASP_X + 6.2} ${CLASP_UP_Y + 3}`;
export const LINK_R_UP = `M 182 164 C 200 162 213 150 ${PITCH + CLASP_X - 6.2} ${CLASP_UP_Y + 2}`;
/** carries CLASP to the raised hands: mirrored top to bottom about its own height, then lifted */
export const CLASP_UP = `translate(0 ${CLASP_UP_Y + CLASP_Y}) scale(1 -1)`;
/** an end letter's free arm, up: the wave, on either side */
export const ARM_UP_R: Arm = ARM_WAVE;
export const ARM_UP_L = mirrorArm(ARM_WAVE);

/** The clasp, back to front: two cuffs (each along its own arm), the hand under (my neighbour's),
 *  my thumb across it, my hand over, and its stitches. */
export const CLASP = (() => {
  const ux = CLASP_X - 6.2;
  const ox = CLASP_X + 6.2;
  const y = CLASP_Y;
  return {
    cuff: { x: -8, y: -4, width: 16, height: 8, rx: 4 },
    cuffs: [`translate(${ux - 2.5} ${y - 10}) rotate(18)`, `translate(${ox + 2.5} ${y - 10}) rotate(-18)`],
    under: { cx: ux, cy: y + 1, rx: 11.6, ry: 12 },
    thumb: { cx: ox - 9.5, cy: y - 5.5, rx: 7, ry: 4.4, rot: 24 },
    over: { cx: ox, cy: y, rx: 12, ry: 12.4 },
    darts: `M ${ox - 1.5} ${y - 1} L ${ox - 1.5} ${y + 6} M ${ox + 4} ${y - 0.5} L ${ox + 4} ${y + 6.5}`,
  };
})();

// ── the UPPERCASE ring and the gilding ───────────────────────────────────────────────────────────
/** An UPPERCASE tile's blue border. */
export const BORDER_UP = 12;
/** A lowercase tile's ink outline (its stroke), centred on the tile's edge. */
export const BORDER_LOW = 4;
/** The pale ring outside it, on a letter that is not gilded. */
export const RING_PB = 10;
/**
 * The gilding, by stage: a gold ring, a pale line outside it, and from Gilded 4 a second gold ring.
 * Slim (decisions.md #48; starl3xx: "they're too thick", then "slim gilding"): 8, 9, 10, 13.5, 13.5
 * units outside the blue border, where it was 13, 15, 17, 22, 22. The ring no longer tries to count
 * the stage (stages 1 to 3 differed by 2 units, which nobody could read): it says gilded, doubled
 * from Gilded 4, and foil at Holographic. The pips say the stage.
 */
export const GILD = { gold: [0, 5, 6, 7, 7, 7], pale: 3, gold2: 3.5 } as const;
export type RingPart = "plain" | "gold" | "pale";
/** The rings outside the blue border, from the border outward. */
export function ringParts(gild: number): { w: number; part: RingPart }[] {
  if (gild <= 0) return [{ w: RING_PB, part: "plain" }];
  const out: { w: number; part: RingPart }[] = [
    { w: GILD.gold[Math.min(5, Math.round(gild))], part: "gold" },
    { w: GILD.pale, part: "pale" },
  ];
  if (gild >= 4) out.push({ w: GILD.gold2, part: "gold" });
  return out;
}
/** How far the rings reach past the tile's edge. */
export function ringOuter(gild: number): number {
  return ringParts(gild).reduce((e, r) => e + r.w, BORDER_UP / 2);
}
/**
 * The glow behind a Legendary or Mythic tile, engraved (decisions.md #48, part 8): a halo of fine
 * ruled rays standing just off the tile, all the way round it, in three lengths. It was a soft blur
 * (a rounded box filled with a radial gradient). The glow is around the letter, not on it, so it is
 * drawn like the cards and not like the letter.
 *
 * - It starts `gap` units outside whatever the tile wears: a lowercase tile's own outline, an
 *   UPPERCASE tile's pale ring, or its gilding. So it stands the same distance off every tile.
 * - It never reaches past `reach` units from the tile's edge. In a word the letters stand 206.4
 *   units apart (240, less the 14% they overlap to hold hands), so two tiles' edges are 56.4
 *   apart: half of that each, and two neighbours' halos never cross. A tile in wide gilding has
 *   less room, so its rays are shorter in the same proportions.
 * - 16 rays along each side, and round each corner as many as keep that spacing.
 */
export const HALO = { gap: 3, reach: 28, lengths: [9, 4.5, 6.5, 4.5], side: 16 } as const;
/** How far outside the tile's edge its own drawing ends: a lowercase tile's outline, or an UPPERCASE tile's rings. */
export const tileOuter = (upper: boolean, gild: number): number => (upper ? ringOuter(gild) : BORDER_LOW / 2);
const haloPaths = new Map<number, string>();
/**
 * The halo round a tile whose own drawing ends `outer` units outside its edge (tileOuter), as one
 * path. Every number is rounded: the server draws this too, and engines differ in a sine's last digit.
 */
export function haloPath(outer: number): string {
  const kept = haloPaths.get(outer);
  if (kept) return kept;
  const d = outer + HALO.gap;
  const scale = Math.min(1, (HALO.reach - d) / HALO.lengths[0]);
  const R = T.r + d;
  const [x0, y0, x1, y1] = [T.x - d, T.y - d, T.x + T.w + d, T.y + T.h + d];
  const run = T.w - 2 * T.r; // a side's straight part (the tile is square)
  const corner = Math.max(4, Math.round(((Math.PI / 2) * R) / (run / HALO.side)));
  const n2 = (v: number) => v.toFixed(2);
  let k = 0;
  let path = "";
  const ray = (px: number, py: number, nx: number, ny: number) => {
    const len = HALO.lengths[k++ % HALO.lengths.length] * scale;
    path += `M ${n2(px)} ${n2(py)} L ${n2(px + nx * len)} ${n2(py + ny * len)}`;
  };
  // clockwise from the top side's left end: a side, then the corner after it
  // each: start x, start y, step x, step y, normal x, normal y, the next corner's centre x, y
  const sides: [number, number, number, number, number, number, number, number][] = [
    [x0 + R, y0, 1, 0, 0, -1, x1 - R, y0 + R],
    [x1, y0 + R, 0, 1, 1, 0, x1 - R, y1 - R],
    [x1 - R, y1, -1, 0, 0, 1, x0 + R, y1 - R],
    [x0, y1 - R, 0, -1, -1, 0, x0 + R, y0 + R],
  ];
  sides.forEach(([sx, sy, dx, dy, nx, ny, cx, cy], s) => {
    for (let j = 0; j < HALO.side; j++) {
      const at = ((j + 0.5) / HALO.side) * run;
      ray(sx + dx * at, sy + dy * at, nx, ny);
    }
    const a0 = -Math.PI / 2 + (s * Math.PI) / 2; // the angle this corner starts from
    for (let j = 0; j < corner; j++) {
      const a = a0 + ((j + 0.5) / corner) * (Math.PI / 2);
      ray(cx + R * Math.cos(a), cy + R * Math.sin(a), Math.cos(a), Math.sin(a));
    }
  });
  haloPaths.set(outer, path);
  return path;
}

/** Each ring as a rounded rectangle's numbers (a stroke of width `sw`), each abutting the last. */
export function ringRects(gild: number): { x: number; y: number; w: number; h: number; rx: number; sw: number; part: RingPart }[] {
  let edge = BORDER_UP / 2; // the outer face of the blue border
  return ringParts(gild).map((r) => {
    const off = edge + r.w / 2;
    edge += r.w;
    return { x: T.x - off, y: T.y - off, w: T.w + 2 * off, h: T.h + 2 * off, rx: T.r + off, sw: r.w, part: r.part };
  });
}

/** Holographic's foil (stage 5), in place of the gold: the colours of its gradient, in order. */
export const HOLO_STOPS: readonly (readonly [number, string])[] = [
  [0, "#ff9ad5"],
  [0.25, "#ffe28a"],
  [0.5, "#8ff0d0"],
  [0.75, "#8ec5ff"],
  [1, "#c7a0ff"],
];

// ── the stage's pips ─────────────────────────────────────────────────────────────────────────────
/**
 * One pip a stage, on the tile's lower face: black diamonds (decisions.md #48; starl3xx: "black
 * diamonds... let's make all of them like that, including holographic"). An earned pip is solid
 * ink at every stage; one not yet reached is a faint outline, which reads on every rarity's face, so
 * no white plate sits under them. They were gold on white squares with a grey line, the fifth foil.
 */
export const PIP_Y = BOT - 22;
export const PIP_SIZE = 7.4;
/** The printed letter rises by this when pips sit under it. */
export const PIP_NUDGE = 12;
/** Pip i (0 to 4) as a path. */
export function pipPath(i: number, s = PIP_SIZE): string {
  const cx = CX + (i - 2) * 22;
  return `M ${cx} ${PIP_Y - s} L ${cx + s} ${PIP_Y} L ${cx} ${PIP_Y + s} L ${cx - s} ${PIP_Y} Z`;
}

// ── the laurels ──────────────────────────────────────────────────────────────────────────────────
/**
 * What a letter wears from Gilded 4: two laurel sprigs arching over its head from the top corners,
 * open at the top (decisions.md #48; starl3xx: "laurels for now"). It replaces a crown 36 units
 * wide that sat between the eyes, where the eyes hid all of it but the peak. Worn by the letter, so
 * it is flat and outlined like the rest of it.
 */
/** A leaf, pointing along +x from its stem end. */
export const LAUREL_LEAF = "M 0 0 C 5 -6.5 15 -6.5 22 0 C 15 6.5 5 6.5 0 0 Z";
/**
 * The LEFT sprig for a ring that reaches `ro` past the tile: its stem, and where each leaf goes
 * (a transform for LAUREL_LEAF). The right sprig is its mirror: `translate(${VB.w} 0) scale(-1 1)`.
 * Rounded: the server draws this too, and engines differ in a sine's last digit.
 */
export function laurel(ro: number): { stem: string; leaves: string[] } {
  const R = T.w / 2 + ro + 25;
  const at = (deg: number) => `${(CX + R * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(MID + R * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
  const leaf = (deg: number, turn: number, scale = 1) => `translate(${at(deg)}) rotate(${deg + turn})${scale === 1 ? "" : ` scale(${scale})`}`;
  return {
    stem: `M ${at(-142)} A ${R} ${R} 0 0 1 ${at(-98)}`,
    leaves: [
      // outside the stem, leaning out
      ...[-139, -128, -117, -106].map((d) => leaf(d, 56)),
      // inside it, leaning in, a little smaller
      ...[-134, -123, -112].map((d) => leaf(d, 124, 0.86)),
      // the tip
      leaf(-98, 90, 0.9),
    ],
  };
}

// ── eyes ─────────────────────────────────────────────────────────────────────────────────────────
/** How far the plain UPPERCASE ring reaches past the tile (half the blue border + the pale ring). */
export const RING_PLAIN = 16;
/**
 * The eyes: tall ovals perched on the tile's top edge, a little closer together than circles would
 * sit. On an UPPERCASE tile they ride its ring's outer edge (`ring`: how far the ring stack reaches
 * past the tile), so they stay near the top as gilding thickens it.
 */
export function eyeBox(upper: boolean, ring = RING_PLAIN) {
  const rx = upper ? 20 : 19;
  const ry = upper ? 22.5 : 21.5;
  return { rx, ry, dx: upper ? 24 : 23, y: upper ? TOP + ry - 2.5 - ring : TOP + 3 };
}
/**
 * The pupil of the eye at (ex, ey): one big oval set a touch toward the nose (they look at you, not
 * past you), with the pie-slice cut that makes it a vaudeville eye. `side` is -1 for the left eye.
 * `smiling` lifts it, to show over a lower lid pushed up by a smile.
 */
export function pupilOf(ex: number, ey: number, rx: number, ry: number, side: -1 | 1, smiling = false) {
  const prx = rx * 0.5;
  const pry = ry * 0.56;
  const px = ex - side * 1.6;
  const py = ey + ry * (smiling ? -0.16 : 0.12);
  return {
    cx: px,
    cy: py,
    rx: prx,
    ry: pry,
    cut: `M ${px} ${py} L ${px + prx * 1.2} ${py - pry * 0.3} A ${prx * 1.25} ${pry * 1.25} 0 0 0 ${px + prx * 0.5} ${py - pry * 1.15} Z`,
  };
}

// ── the lean ─────────────────────────────────────────────────────────────────────────────────────
/** The most a letter leans at rest in a word, in degrees (starl3xx, 2026-11-25: "lean looks good"). */
export const WORD_LEAN = 2;
/**
 * A letter's resting lean in a word, in degrees, about its feet (CX, BOT): uneven, like tiles set
 * down by hand, and the same every time for the same word, in the app and on the share card. Never
 * more than `max`, so it stays clear of a mood's slump (3° and 6°, the whole word one way).
 */
export function leanFor(word: string, i: number, max = WORD_LEAN): number {
  if (!max) return 0;
  // An integer hash of the letter, its place, and the word's length. Not Math.sin: engines may
  // differ in its last bit, and the server draws this too (the share card, and a share page that
  // the browser then takes over), so "the same every time" has to mean exactly the same.
  let h = Math.imul(word.toUpperCase().charCodeAt(i), 73856093) ^ Math.imul(i + 1, 19349663) ^ Math.imul(word.length, 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  const unit = ((h >>> 0) / 4294967295) * 2 - 1;
  return Number((unit * max).toFixed(2));
}

/**
 * The letters that wear a twinkle in their tile's corner: the six rarest. One more than the grails
 * (lib/economy `GRAILS`, the five rarest), so W has the twinkle and is not a grail. One set for the
 * rig and for a letter's own picture (app/_og/letterPicture).
 */
export const TWINKLE_LETTERS: ReadonlySet<string> = new Set(LETTERS_BY_FREQUENCY.slice(-6));

/**
 * The four-point star, as a path: the letters' twinkle (a rare letter's corner mark, a gilded
 * ring's glint, a piece of confetti). Here because the rig and the share letter both draw it.
 */
export function star4(cx: number, cy: number, R = 7, r = 2.6) {
  const p: string[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? R : r;
    // rounded: the server draws these too, and engines differ in the last digit of a sine, which
    // React then reports as a mismatch when the browser takes the page over
    p.push(`${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`);
  }
  return `M ${p.join(" L ")} Z`;
}
