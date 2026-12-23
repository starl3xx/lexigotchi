/**
 * The Gondola. A long black gondola lies across a Venetian canal, and the word stands along its
 * deck. Behind it, across the water, a sidewalk runs along the foot of a row of house fronts; at
 * each side a striped mooring pole stands in the water at the sidewalk's foot, behind the boat.
 *
 * The idea is the owner's own draft. How it is built on the game's card:
 *
 * - THE DECK IS THE GROUND, AND IT IS ONE CIRCLE. The shoes rest on `FEET_Y + hollow(SAG)`
 *   (../faceParts; ../scenes GROUND.gondola stands the word on the same circle, the Zen Garden's).
 *   The deck is seen from a little above: its far gunwale is 13 units above the shoes' line at the
 *   card's middle and its near gunwale 24 below. Both are that same circle made smaller and larger
 *   about ONE vanishing point, (600, -50), above the card's middle. Every seam that runs across the
 *   boat runs to that point, so a seam stands upright under the middle letter and leans more and
 *   more toward the boat's two ends. The sidewalk's paving runs to the same point.
 * - THE BOAT: pale boards between the two gunwales from x 205 to 995 on the shoes' line (under
 *   every shoe and every ruled shadow: the first letter's shadow begins at about x 228 and the
 *   last one's ends at about x 972, measured on the card), then a short black deck at each end,
 *   where the two gunwales come together and the hull sweeps up into a curl. Both ends stay
 *   outside the letters' outer hands (about x 233 and x 969, y 356). The boards are laid in panels:
 *   the seams between panels run across the boat to the vanishing point, and each panel is three
 *   boards laid along it, their seams stepped from one panel to the next (seams that only ran along
 *   the boat would lie parallel to the letters' ruled shadows). Below the near gunwale is the hull's
 *   black side, with the red line along it, down to a level waterline at y 522; the hull's two ends
 *   rise clear of the water.
 * - BLACK IS DRAWN, NOT FILLED: the hull is a deep blue-black, with long pale lines that follow it
 *   (a sheen under the gunwale, a highlight where the side turns), darker lines that close up
 *   toward the water, and the water's own light waving along its foot. The far gunwale is the one
 *   dark line that crosses the whole word at shoe height, so it is thin and a step lighter than
 *   the near one.
 * - THE HOUSES stand across the canal, so they are pale and cool and fine in line (every house
 *   colour is the draft's, taken about half way to a cool pale grey; their ink is at half
 *   strength). Five fronts: ochre, terracotta, pink, cream, brick. Three run off the card's top;
 *   the terracotta and the cream one are lower and show a tiled eave and a chimney against a
 *   little sky.
 * - THE WATER is level strokes, close together at the far bank and open toward the viewer; each
 *   house's colour is let down into it as short ruled smears; the boat's reflection is broken dark
 *   strokes under the hull; the ripples come in sizes by distance.
 * - THE MOORING POLES' stripes wind round them: each stripe's edge is half a turn of a screw seen
 *   from a little above. Each has a gilded cap in the Stage's golds, rings on the water round its
 *   foot, and a reflection that wriggles under it. They stand in the water by the sidewalk, behind
 *   the boat (version 3, below).
 *
 * The light comes from the upper left: a form's right side is ruled, and a sill, a shutter, or a
 * door throws a short ruled shade down and to the right. The houses' and the poles' shade is never
 * flipped (the right pole is the left pole stood in another place). The boat's right end IS the
 * left end mirrored, and its curl's one pale sheen line is mirrored with it: the owner asked for two
 * ends that look the same, and that outweighs a fine line lying on the curl's far side from the light.
 *
 * VERSION 2 (the owner's four notes on version 1, 2026-11-29: "good first pass"). Everything he did
 * not name is as it was: the deck and its boards, the hull's ink, highlights, and red line, the
 * water, the houses' colours and their paleness, the sky, the left pole. (The two versions were
 * compared element by element: 52 of version 1's 155 changed, each under one of the four notes. The
 * water's strokes and smears are drawn from the same random numbers as before: no new number is
 * taken from the old generators, and the houses' widths did not change. Three of the changes are
 * small ones that follow from a note: the hull's long lines, its dark strakes, its sheen, and its
 * red line, are the same lines run to ends that are now the same at both sides, so their left
 * halves moved by less than a unit; the first-floor windows were re-spaced into bays, three to each
 * low front where there were two, so that they stand over the ground floor's openings; and two
 * ripples moved, see 1.)
 *
 * 1. "the pole on the right should be the same as the pole on the left". Version 1's right pole was
 *    nearer and wider, and ran off the card's top, bottom, and side (the round's notes had asked for
 *    near things cut by the frame). Now ONE pole is drawn by one function (`mooring`) and stood
 *    twice, at x 78 and at x 1122: the same distance in from the window's two sides, whole inside
 *    the frame, with its cap, its foot in the water, its rings, and its reflection. The right one is
 *    the same pole, not a flipped copy: flipped, its ruled shade and its cap's highlight would be
 *    on the side toward the light. Two ripples that the right pole would now stand on were moved
 *    clear of it (the only change to the water).
 * 2. "the gondola's ends should both look like the left one". The boat is the same about its own
 *    middle, which is the card's (x 600): only the left end's points are written down, and the
 *    right end is those points mirrored (`mirAll`, `mir`), so the two cannot differ: the hull's
 *    sweep, the end deck, and the curl. **The steel ferro with its comb, which stood on the right
 *    end in version 1, is gone on his word** (it was the round's notes' "signature"; version 1's
 *    drawing was kept with the review's working files, outside the repository, if he asks for it back).
 * 3. "the sidewalk at the base of the buildings should be more recognizable as a sidewalk". Version
 *    1's quay was a pale strip 11 units tall. Now it is a walkway seen from a little above (see THE
 *    SIDEWALK below): a paved surface 23 units deep from the houses' foot (y 345) to the kerb
 *    (y 368), its joints running to the vanishing point and across; then a wall of three stone
 *    courses down to the water (y 387, where version 1's waterline was, so there is as much water
 *    between the far bank and the boat as before), darker and damp at its foot. It reads by three
 *    tones: the paving is the picture's palest band, the kerb a clear dark line, the wall darker
 *    than both the paving and the pale water under it. What says "street": every house's door opens
 *    onto it; a flight of water steps goes down the wall's face under the ochre house's door; a
 *    stone bollard stands on the kerb behind each end of the boat, between the curl and the outer
 *    letter's hand (x 194 and x 1006); an iron mooring ring hangs on the wall at the right. The
 *    joined hands lie over the wall in every gap between two letters, so nothing but the wall is
 *    drawn there. (The steps go down the wall's FACE, toward the viewer. A flight cut back into the
 *    walkway would need sides that lean to the vanishing point as the paving's joints do, about 48
 *    degrees at that place, over a depth of 9 units: it read as a crate, not as steps.)
 * 4. "the windows (+doors?) on the buildings don't have to start above the word... they can be
 *    behind the words and be structured like 'normal' buildings". Version 1 kept everything coloured
 *    over the letters' heads and drew only soft arches behind the tiles (the round's notes had asked
 *    for that). Now each front is a facade (see THE FRONTS below): a ground floor at the sidewalk
 *    with a door and grilled windows, a first floor of shuttered windows, and on the three tall
 *    fronts a second floor cut by the card's top. The same bay carries an opening on every floor,
 *    so the columns line up. Nothing in a front knows where the letters stand (rule 6): on the card
 *    without letters nobody can tell where they go. One thing was LIGHTENED where it stands, never
 *    moved: the pink house's fanlight is behind the middle letter's eyes, so its glass is pale and
 *    its bars are faint.
 *
 * VERSION 3 (the owner, 2026-12-05: "I want the poles in the Gondola face to be in the background
 * (behind the boat, closer to the sidewalk) rather than in the foreground"). Only the two poles
 * changed. Each is the same drawing as before, made smaller about its own foot (`POLE_K`) and stood
 * in the water 17 units out from the sidewalk's wall, at the same two places across the card (x 78
 * and x 1122), so the pair still matches and stays whole. Its size was chosen beside what stands at
 * that distance: it is about two doors tall, and its cap stops under the first floor's sills. Its
 * inks are taken a little toward the distance's grey (`POLE_FAR`, less than the houses', which are
 * farther), and its lines are finer with its size. It is drawn after the water and before the boat.
 *
 * VERSION 4 (the owner, 2026-12-23: "should probably also take another look at the gondola face btw,
 * before we release it", after the harbour's posts). Details only; nothing moved behind the word.
 * The boat's reflection is the hull turned over, so its raised ends are in it too; the hull runs into
 * the water with no notch; each pole's gilded collar curves as the stripes under it do, the stripes are
 * a little flatter toward the cap, and the pole's reflection is longer; the two chimneys are lower, so
 * neither nearly touches the frame; and the pink house's upper shutters stand clear of the next house.
 *
 * NO <pattern> ANYWHERE: every tone is real lines, cut to its shape. Every gradient is in the
 * card's own units, and every opacity is on its own element.
 *
 * A LINE'S STRENGTH IS `stroke-opacity`, NEVER `opacity`. The server's renderer draws an element
 * that has an `opacity` through a layer the size of the element's own box, and one level or
 * upright line has a box with no height or no width: at 960 wide (the link picture) the roofs' top
 * line and the quay's top line came out faint, and `tone.sh` found them (0.26% of the picture).
 * With `stroke-opacity` on every stroke-only element the two renderers agree (0.00%). `opacity` is
 * left only on a few filled shapes.
 */
import { n1, rng } from "../engrave";
import { CARD_PAPER, FEET_Y, WINDOW as WIN } from "../looks";
import { SAG, X0, X1, Y0, Y1, clip, mix } from "../faceParts";
import { pathD, type Pt } from "../kit";

const W = 1200;
const CX = W / 2;
const RAD = Math.PI / 180;
/** A round shape as a piece of a path. */
const oval = (x: number, y: number, rx: number, ry: number) => `M${n1(x - rx)} ${n1(y)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(rx * 2)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-rx * 2)} 0Z`;
const rect = (x: number, y: number, w: number, h: number) => `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}Z`;
const poly = (p: readonly Pt[]) => `${pathD(p)}Z`;
/** A smooth line through points (each piece a cubic). */
function smooth(p: readonly Pt[], move = "M"): string {
  let d = `${move}${n1(p[0][0])} ${n1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
  }
  return d;
}
/** The same smooth line as points, to measure along it (`steps` to a piece). */
function sampled(p: readonly Pt[], steps = 5): Pt[] {
  const out: Pt[] = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    const [c1x, c1y, c2x, c2y] = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const u = 1 - t;
      out.push([u * u * u * b[0] + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * c[0], u * u * u * b[1] + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * c[1]]);
    }
  }
  return out;
}
/** The height of a sampled line at x (the line runs left to right). */
function yOn(p: readonly Pt[], x: number): number {
  let k = 1;
  while (k < p.length - 1 && p[k][0] < x) k++;
  const [ax, ay] = p[k - 1];
  const [bx, by] = p[k];
  return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
}
/** An arched opening: straight sides from the sill up, a half circle on top. */
const arch = (x: number, top: number, sill: number, w: number) => `M${n1(x - w / 2)} ${n1(sill)}V${n1(top + w / 2)}A${n1(w / 2)} ${n1(w / 2)} 0 0 1 ${n1(x + w / 2)} ${n1(top + w / 2)}V${n1(sill)}Z`;

// ---------------------------------------------------------------------------------------------
// The deck's geometry. The shoes' line is the hollow's circle; a point of the deck is that line's
// point at x, taken toward the vanishing point (k < 1, farther) or away from it (k > 1, nearer).
// ---------------------------------------------------------------------------------------------
const VY = -50;
const CYC = FEET_Y - SAG;
const shoeY = (x: number) => CYC + Math.sqrt(SAG * SAG - (x - CX) * (x - CX));
const FAR = (FEET_Y - 13 - VY) / (FEET_Y - VY);
const NEAR = (FEET_Y + 24 - VY) / (FEET_Y - VY);
const deck = (x: number, k: number): Pt => [CX + k * (x - CX), VY + k * (shoeY(x) - VY)];
const edge = (k: number, x0: number, x1: number, steps = 14): Pt[] => Array.from({ length: steps + 1 }, (_, i) => deck(x0 + ((x1 - x0) * i) / steps, k));
/** The boards lie between these two places on the shoes' line. */
const [B0, B1] = [205, 995];
/** The rails: the far one's inner edge, the near one's inner edge. */
const RAIL_FAR = FAR + 0.008;
const RAIL_NEAR = NEAR - 0.013;
/** The level of the water at the hull. */
const WL = 522;
/**
 * The sidewalk along the houses' foot (version 2): the houses stand on its far edge (`FOOT`), its
 * near edge is the kerb (`KERB`), and under the kerb a stone wall goes down to the water (`BANK`,
 * where version 1 had it, so the water did not move).
 */
const [FOOT, KERB, BANK] = [345, 368, 387];
/** A point mirrored about the card's middle, and a list of points mirrored (and turned, so that it still runs left to right). */
const mir = (p: Pt): Pt => [W - p[0], p[1]];
const mirAll = (p: readonly Pt[]): Pt[] => p.map(mir).reverse();

export function gondola(): string {
  const ink = "#2f2623";
  /** distance: each far thing's colour is taken toward this */
  const cool = "#e6e8e2";
  const skyTop = "#d3e2e0";
  const skyLow = "#ebe9da";
  const ochre = mix("#d9a566", cool, 0.5);
  const terra = mix("#c8735a", cool, 0.58);
  const pink = mix("#e2a898", cool, 0.46);
  const cream = mix("#e6d2a6", cool, 0.42);
  const brick = mix("#b96a50", cool, 0.52);
  const stone = "#f1ecde";
  const stoneDeep = "#d6d0c0";
  const glass = "#b4c1c2";
  const green = "#8fa98f";
  const red = "#c2543f";
  const leaf = "#8aa173";
  const roof = "#cf9a80";
  const waterFar = "#bfd5cc";
  const waterMid = "#93b8b0";
  const waterNear = "#74a39d";
  const waterInk = "#2f5552";
  const hull = "#2e3543";
  const hullLite = "#465163";
  const hullDeep = "#1d222b";
  const sheen = "#c5d0dc";
  const plank = "#e9d9b3";
  const plankLite = mix(plank, "#ffffff", 0.3);
  const plankDeep = mix(plank, ink, 0.09);
  // the doors: painted wood, each taken toward the same cool grey as its house (they are across the canal)
  const doorGreen = mix("#5f7a63", cool, 0.44);
  const doorBrown = mix("#8a5f45", cool, 0.46);
  const doorBlue = mix("#54707f", cool, 0.44);
  // the sidewalk: its paving (the palest band), the kerb stones, the wall under the kerb, and the
  // wall's damp foot (a step lighter than seems right: the letters' dark arms cross it)
  const pave = "#ebe5d5";
  const kerbStone = "#f6f1e5";
  const quayWall = "#b0aa96";
  const quayDamp = "#9ba795";
  const poleWhite = "#f4ecdb";
  const poleRed = "#bf4b3c";
  const gold = "#c9a65c";
  const goldDeep = "#a8853f";
  const goldLite = "#ecd9a0";
  const r = rng(12);

  // -------------------------------------------------------------------------------------------
  // The sky and the houses.
  // -------------------------------------------------------------------------------------------
  let skyRule = "";
  for (let y = Y0 + 4; y < 134; y += 5.5) skyRule += `M${X0} ${n1(y)}H${X1}`;
  interface House {
    x0: number;
    x1: number;
    /** the top of its wall: above the card for a house that runs off it */
    top: number;
    fill: string;
  }
  const HOUSES: House[] = [
    { x0: X0 - 4, x1: 204, top: Y0 - 8, fill: ochre },
    { x0: 204, x1: 500, top: 128, fill: terra },
    { x0: 500, x1: 700, top: Y0 - 8, fill: pink },
    { x0: 700, x1: 990, top: 114, fill: cream },
    { x0: 990, x1: X1 + 4, top: Y0 - 8, fill: brick },
  ];
  let walls = "";
  let wallRule = "";
  let joins = "";
  HOUSES.forEach((h, i) => {
    walls += `<rect x="${n1(h.x0)}" y="${n1(h.top)}" width="${n1(h.x1 - h.x0)}" height="${n1(FOOT - h.top)}" fill="${h.fill}"/>`;
    for (let x = Math.max(X0, h.x0) + 3.4; x < Math.min(X1, h.x1) - 1; x += 6.4) wallRule += `M${n1(x)} ${n1(Math.max(Y0, h.top))}V${FOOT}`;
    if (i) joins += `M${h.x0} ${n1(Math.max(Y0, Math.min(h.top, HOUSES[i - 1].top)))}V${FOOT}`;
  });

  // windows and doors
  let stoneD = "";
  let glassD = "";
  let barD = "";
  let shutD = "";
  let louvD = "";
  let grilleD = "";
  let fanGlassD = "";
  let fanBarD = "";
  let doorLine = "";
  let knobD = "";
  let stepD = "";
  const doorFill: Record<string, string> = {};
  let closedD = "";
  let closedBar = "";
  let revealD = "";
  let shadeD = "";
  let troughD = "";
  let foliageD = "";
  let bloomD = "";
  let vineD = "";
  /**
   * A window: a stone surround and a sill, the glass and its bars. `shut` 1 = green shutters folded
   * back on the wall at each side; 2 = the shutters closed over the opening; 0 = none. The light is
   * from the upper left, so the sill and the right shutter throw a short ruled shade down and right.
   */
  const windowAt = (x: number, top: number, sill: number, w: number, shut: 0 | 1 | 2) => {
    stoneD += arch(x, top - 3.2, sill, w + 6.4) + rect(x - w / 2 - 6, sill, w + 12, 4.6);
    const spring = top + w / 2;
    const sw = w * 0.45;
    if (shut === 2) {
      closedD += arch(x, top, sill - 0.6, w);
      for (let y = top + 6; y < sill - 2; y += 4.3) {
        const half = y < spring ? Math.sqrt(Math.max(0, (w / 2) ** 2 - (spring - y) ** 2)) : w / 2;
        if (half > 4) louvD += `M${n1(x - half + 1.6)} ${n1(y)}H${n1(x - 1.6)}M${n1(x + 1.6)} ${n1(y)}H${n1(x + half - 1.6)}`;
      }
      closedBar += `M${n1(x)} ${n1(top)}V${n1(sill)}`;
    } else {
      glassD += arch(x, top, sill - 0.6, w);
      barD += `M${n1(x)} ${n1(top)}V${n1(sill)}M${n1(x - w / 2)} ${n1(spring)}H${n1(x + w / 2)}M${n1(x - w / 2)} ${n1((spring + sill) / 2)}H${n1(x + w / 2)}`;
      // the reveal's shade on the glass, under the arch and down the left side
      revealD += `M${n1(x - w / 2 + 2.6)} ${n1(sill - 2)}V${n1(spring)}A${n1(w / 2 - 2.6)} ${n1(w / 2 - 2.6)} 0 0 1 ${n1(x + w / 2 - 2.6)} ${n1(spring)}M${n1(x - w / 2 + 5)} ${n1(sill - 2)}V${n1(spring + 1)}A${n1(w / 2 - 5)} ${n1(w / 2 - 5)} 0 0 1 ${n1(x + w * 0.3)} ${n1(top + 8)}`;
    }
    if (shut === 1) {
      for (const s of [-1, 1]) {
        const sx = s < 0 ? x - w / 2 - 3.6 - sw : x + w / 2 + 3.6;
        shutD += rect(sx, spring - 3, sw, sill - spring + 3);
        for (let y = spring + 1.2; y < sill - 2; y += 4.3) louvD += `M${n1(sx + 1.6)} ${n1(y)}h${n1(sw - 3.2)}`;
      }
    }
    const edge = x + w / 2 + (shut === 1 ? 3.6 + sw : 3.2);
    shadeD += `M${n1(edge + 1.6)} ${n1(Math.max(Y0, spring + 2))}V${n1(sill + 4)}M${n1(edge + 3.6)} ${n1(Math.max(Y0, spring + 5))}V${n1(sill + 6)}M${n1(edge + 5.6)} ${n1(Math.max(Y0, spring + 9))}V${n1(sill + 7)}`;
    shadeD += `M${n1(x - w / 2 - 3)} ${n1(sill + 6.4)}h${n1(w + 13)}M${n1(x - w / 2 - 1)} ${n1(sill + 8.8)}h${n1(w + 13)}M${n1(x - w / 2 + 2)} ${n1(sill + 11.4)}h${n1(w + 11)}`;
  };
  const flowerBox = (x: number, y: number, w: number, seed: number) => {
    const q = rng(seed);
    troughD += `M${n1(x - w / 2 - 2)} ${n1(y)}h${n1(w + 4)}l-2 7h${n1(-w)}Z`;
    const n = Math.round((w + 12) / 7);
    const dx = (w + 12) / n;
    let f = `M${n1(x - w / 2 - 6)} ${n1(y + 1)}`;
    for (let i = 0; i < n; i++) f += `q${n1(dx / 2)} ${n1(-(7 + q() * 6))} ${n1(dx)} 0`;
    foliageD += `${f}Z`;
    for (let i = 0; i < n + 2; i++) bloomD += oval(x - w / 2 - 4 + q() * (w + 8), y - 1.5 - q() * 6.5, 2.5, 2.5);
    for (const t of [0.14, 0.52, 0.88]) vineD += `M${n1(x - w / 2 + t * w)} ${n1(y + 7)}q${n1(2 - q() * 4)} ${n1(5)} ${n1(1 - q() * 2)} ${n1(8 + q() * 5)}`;
  };
  /** A ground-floor window: square-headed, in a stone surround, behind an iron grille. */
  const grilleAt = (x: number, top: number, sill: number, w: number) => {
    const a = x - w / 2;
    stoneD += rect(a - 3.2, top - 3.2, w + 6.4, sill - top + 3.2) + rect(a - 5.4, sill, w + 10.8, 4.4);
    glassD += rect(a, top, w, sill - top - 0.6);
    for (let i = 1; i < 5; i++) grilleD += `M${n1(a + (w * i) / 5)} ${top}V${n1(sill - 0.6)}`;
    grilleD += `M${n1(a)} ${n1(top + (sill - top) / 3)}h${w}M${n1(a)} ${n1(top + ((sill - top) * 2) / 3)}h${w}`;
    shadeD += `M${n1(a - 2)} ${n1(sill + 6.2)}h${n1(w + 10)}M${n1(a)} ${n1(sill + 8.6)}h${n1(w + 9)}`;
  };
  /**
   * A door, standing on the sidewalk (its foot is `FOOT`): two panelled leaves in a stone surround.
   * "arch" = an arched door; "fan" = an arched door with a fanlight over the leaves; "square" = a
   * square-headed door with a barred light over it. `step` = a stone step at its foot.
   */
  const doorAt = (x: number, top: number, w: number, kind: "arch" | "fan" | "square", fill: string, step: boolean) => {
    const [a, b, half] = [x - w / 2, x + w / 2, w / 2];
    const spring = top + half;
    let leaf = spring; // where the leaves' panels begin
    let d = "";
    if (kind === "square") {
      stoneD += rect(a - 3.4, top - 3.4, w + 6.8, FOOT - top + 3.4);
      glassD += rect(a, top, w, 9.4);
      for (let i = 1; i < 6; i++) grilleD += `M${n1(a + (w * i) / 6)} ${top}v9.4`;
      leaf = top + 11.6;
      d = rect(a, leaf, w, FOOT - leaf);
    } else {
      stoneD += arch(x, top - 3.4, FOOT, w + 6.8);
      if (kind === "fan") {
        // The fanlight. On the pink house it stands behind the middle letter's eyes, so its glass is
        // a pale one and its bars are faint (lightened where it is, never moved: rule 6).
        fanGlassD += `M${n1(a)} ${n1(spring)}A${n1(half)} ${n1(half)} 0 0 1 ${n1(b)} ${n1(spring)}Z`;
        for (const deg of [36, 72, 108, 144]) fanBarD += `M${n1(x)} ${n1(spring)}L${n1(x - half * Math.cos(deg * RAD))} ${n1(spring - half * Math.sin(deg * RAD))}`;
        fanBarD += `M${n1(x - half * 0.42)} ${n1(spring)}A${n1(half * 0.42)} ${n1(half * 0.42)} 0 0 1 ${n1(x + half * 0.42)} ${n1(spring)}`;
        leaf = spring + 2.4;
        d = rect(a, leaf, w, FOOT - leaf);
      } else {
        d = arch(x, top, FOOT, w);
        // the arched head is one board, with a round-headed panel in each leaf
        doorLine += `M${n1(a + 3)} ${n1(spring - 1)}A${n1(half - 3)} ${n1(half - 3)} 0 0 1 ${n1(x - 2)} ${n1(top + 3.4)}M${n1(x + 2)} ${n1(top + 3.4)}A${n1(half - 3)} ${n1(half - 3)} 0 0 1 ${n1(b - 3)} ${n1(spring - 1)}M${n1(a)} ${n1(spring)}H${n1(b)}`;
      }
    }
    doorFill[fill] = (doorFill[fill] ?? "") + d;
    const mid = leaf + (FOOT - leaf) * 0.56;
    doorLine += `M${n1(x)} ${n1(kind === "arch" ? top : leaf)}V${FOOT}`;
    for (const s of [-1, 1]) {
      const pa = s < 0 ? a + 3 : x + 3;
      doorLine += rect(pa, leaf + 3, half - 6, mid - leaf - 5) + rect(pa, mid + 1.6, half - 6, FOOT - mid - 5);
    }
    knobD += oval(x - 2.8, mid - 0.4, 1.1, 1.1) + oval(x + 2.8, mid - 0.4, 1.1, 1.1);
    if (step) stepD += rect(a - 7, FOOT - 0.4, w + 14, 3.8);
    // its shade on the wall, down its right side
    shadeD += `M${n1(b + 5)} ${n1(top + 8)}V${FOOT}M${n1(b + 7)} ${n1(top + 12)}V${FOOT}M${n1(b + 9)} ${n1(top + 17)}V${FOOT}`;
  };

  // -------------------------------------------------------------------------------------------
  // THE FRONTS (version 2: "structured like 'normal' buildings"). Each front is a table: its BAYS
  // (the columns its openings stand in) and its FLOORS (a row of openings at one height). A ground
  // floor at the sidewalk with a door and grilled windows; a first floor of shuttered windows over
  // the letters' heads; and, on the three fronts that run off the card's top, a second floor cut by
  // the frame. The same bay carries a window on every floor, so the columns line up. Floors differ
  // a little from house to house, as they do along a real canal. Nothing here knows where the
  // letters stand: the ground floors are behind the tiles, and the letters stand before them.
  // -------------------------------------------------------------------------------------------
  /** a ground-floor window's top and sill, and a shuttered window's width */
  const [G_TOP, G_SILL, WIN_W] = [286, 322, 36];
  // A, ochre, off the top. Bays at 38 (cut by the card's left edge) and 121. Floors: 6 to 86, 118 to 198.
  for (const x of [38, 121]) {
    windowAt(x, 6, 86, WIN_W, 1);
    windowAt(x, 118, 198, WIN_W, 1);
  }
  flowerBox(121, 198, WIN_W, 5);
  grilleAt(38, G_TOP, G_SILL, 30);
  doorAt(121, 266, 34, "arch", doorGreen, false);
  // B, terracotta, with its eave. Bays at 268, 363, 458. One floor of windows, 150 to 226; the door under the middle one.
  windowAt(268, 150, 226, WIN_W, 2);
  windowAt(363, 150, 226, WIN_W, 1);
  windowAt(458, 150, 226, WIN_W, 1);
  flowerBox(363, 226, WIN_W, 9);
  grilleAt(268, G_TOP, G_SILL, 30);
  grilleAt(458, G_TOP, G_SILL, 30);
  doorAt(363, 270, 36, "square", doorBlue, true);
  // C, pink, off the top. Bays at 541, 600, 659. The first floor is one window of three lights over
  // a balcony (it stands on the middle bay); the second floor's two windows are cut by the card's top.
  for (const x of [556, 600, 644]) windowAt(x, 140, 224, 32, 0);
  windowAt(541, 8, 92, 32, 1);
  windowAt(659, 8, 92, 32, 1);
  grilleAt(541, G_TOP, G_SILL, 30);
  grilleAt(659, G_TOP, G_SILL, 30);
  doorAt(600, 264, 44, "fan", doorBrown, true);
  // D, cream, with its eave. Bays at 742, 837, 932. One floor of windows, 142 to 222; the door under the middle one.
  windowAt(742, 142, 222, WIN_W, 1);
  windowAt(837, 142, 222, WIN_W, 2);
  windowAt(932, 142, 222, WIN_W, 1);
  flowerBox(742, 222, WIN_W, 21);
  grilleAt(742, G_TOP, G_SILL, 30);
  grilleAt(932, G_TOP, G_SILL, 30);
  doorAt(837, 266, 36, "arch", doorGreen, false);
  // E, brick, off the top. Bays at 1079 and 1162 (cut by the card's right edge). Floors: 10 to 90, 122 to 202.
  for (const x of [1079, 1162]) {
    windowAt(x, 10, 90, WIN_W, 1);
    windowAt(x, 122, 202, WIN_W, 1);
  }
  flowerBox(1079, 202, WIN_W, 33);
  grilleAt(1162, G_TOP, G_SILL, 30);
  doorAt(1079, 270, 34, "square", doorBrown, true);
  // C's balcony
  let balusters = "";
  for (let x = 532; x <= 668; x += 7.5) balusters += `M${n1(x)} 207.6V225.6`;
  const balcony = `<path d="${rect(526, 207, 148, 19)}" fill="${stoneDeep}" opacity="0.6"/><path d="${balusters}" fill="none" stroke="${stone}" stroke-width="3.6"/><path d="${balusters}" fill="none" stroke="${ink}" stroke-width="0.7" stroke-opacity="0.4"/>
    <path d="${rect(524, 202, 152, 5.6)}${rect(520, 225.6, 160, 6.4)}M532 232h12l-2.4 9h-7.2ZM594 232h12l-2.4 9h-7.2ZM656 232h12l-2.4 9h-7.2Z" fill="${stone}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.55" stroke-linejoin="round"/>`;
  flowerBox(600, 200, 52, 44);
  shadeD += "M524 243.4H684M526 246.2H686M530 249.4H684";

  // the two lower houses' roofs: a cornice on small blocks, the tiles' ends over it, and a chimney
  // (the draft's own: a shaft, a flared head, a small tiled cap). `k` is its size: the taller
  // house's is a little smaller, so that its cap just clears the card's top edge.
  const chimney = (x: number, y: number, k = 1) =>
    `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-7 0V-30L-16 -48H16L7 -30V0Z" fill="${mix(roof, cool, 0.35)}" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.6" stroke-linejoin="round"/><path d="M-18.5 -48h37v-3.6h-37ZM-15 -51.6L0 -61L15 -51.6Z" fill="${roof}" stroke="${ink}" stroke-width="1.2" stroke-opacity="0.6" stroke-linejoin="round"/>
     <path d="M-7 -30h14M2 -2v-27M4.6 -2v-27M5 -33l6.6 -13M1.6 -33l4 -13" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.32"/></g>`;
  const roofOf = (h: House) => {
    const [a, b, t] = [h.x0 - 3, h.x1 + 3, h.top];
    // two courses of pan tiles, seen from below: each course's lower edge is a row of scallops,
    // and the upper course is laid half a tile along
    // (a whole number of tiles from end to end, so no scallop runs past the eave)
    const count = Math.round((b - a) / 7.4);
    const p = (b - a) / count;
    let tiles = "";
    let lip = `M${a} ${t - 7}`;
    let lip2 = `M${a} ${t - 14.4}Q${n1(a + p / 4)} ${t - 12.8} ${n1(a + p / 2)} ${t - 14.4}`;
    for (let i = 0; i < count; i++) {
      const x = a + i * p;
      tiles += `M${n1(x + p / 2)} ${n1(t - 8.4)}v-5.4${i ? `M${n1(x)} ${n1(t - 15.6)}v-5` : ""}`;
      lip += `Q${n1(x + p / 2)} ${t - 3.6} ${n1(x + p)} ${t - 7}`;
      if (i < count - 1) lip2 += `Q${n1(x + p)} ${t - 11.6} ${n1(x + p * 1.5)} ${t - 14.4}`;
    }
    lip2 += `Q${n1(b - p / 4)} ${t - 12.8} ${b} ${t - 14.4}`;
    let blocks = "";
    for (let x = a + 6; x < b - 6; x += 9.6) blocks += rect(x, t, 4.4, 3.6);
    return `<path d="M${a} ${t - 21}H${b}V${t - 7}H${a}Z" fill="${roof}"/><path d="M${a} ${t - 14.4}H${b}V${t - 7}H${a}Z" fill="${mix(roof, "#ffffff", 0.16)}"/><path d="${tiles}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.3"/><path d="${lip}${lip2}" fill="none" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.46"/>
      <path d="M${a} ${t - 21}H${b}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.55"/>
      <path d="${rect(a, t - 6.4, b - a, 6.4)}" fill="${stone}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.55"/><path d="${blocks}" fill="${stone}" stroke="${ink}" stroke-width="0.8" stroke-opacity="0.45"/>
      <path d="M${h.x0} ${t + 6}H${h.x1}M${h.x0} ${t + 9.4}H${h.x1}M${h.x0} ${t + 13.4}H${h.x1}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.14"/>`;
  };
  const roofs = `${chimney(262, 110, 0.84)}${roofOf(HOUSES[1])}${chimney(934, 96, 0.74)}${roofOf(HOUSES[3])}`;

  // -------------------------------------------------------------------------------------------
  // THE SIDEWALK (version 2: "more recognizable as a sidewalk"). A walkway along the houses' foot,
  // seen from a little above like the deck: a paved surface from the houses' foot (`FOOT`) to the
  // kerb (`KERB`), then a stone wall down to the water (`BANK`). The paving is the picture's palest
  // band, the kerb is a clear dark line, and the wall is darker than both the paving and the pale
  // water at its foot: on a phone the whole walkway is 12 px tall, so it reads by those three tones.
  // The slabs are large and few, because a joint that runs to the vanishing point leans a long way
  // at the card's sides, and many of them would read as hatching. Two rows of slabs, laid half a
  // slab along from each other, then a row of long kerb stones.
  // -------------------------------------------------------------------------------------------
  const ROWS = [FOOT, 352.6, 360.6, KERB];
  /** Where the line from a place on the kerb to the vanishing point is, at a height. */
  const toVP = (xk: number, y: number) => CX + ((xk - CX) * (y - VY)) / (KERB - VY);
  const SLAB = 62;
  // the water steps: a flight down the face of the quay, under the ochre house's door (between these two places)
  const [SX0, SX1] = [100, 142];
  let slabJoints = "";
  for (let row = 0; row < 3; row++) {
    const [ya, yb] = [ROWS[row], ROWS[row + 1]];
    for (let xk = CX - 10 * SLAB + (row === 1 ? SLAB / 2 : row === 2 ? SLAB / 4 : 0); xk < X1 + 70; xk += row === 2 ? SLAB * 2 : SLAB) {
      const [xa, xb] = [toVP(xk, ya), toVP(xk, yb)];
      slabJoints += `M${n1(xa)} ${ya}L${n1(xb)} ${yb}`;
    }
  }
  // the wall under the kerb: three courses of stone, their upright joints stepped
  let wallJoints = "";
  [[KERB + 1.6, 374.4, 12], [374.4, 380.6, 35], [380.6, BANK - 1.4, 12]].forEach(([ya, yb, off]) => {
    for (let x = X0 + off; x < X1; x += 46) wallJoints += `M${n1(x)} ${ya}V${yb}`;
  });
  /** A gently waving level line. */
  const wave = (xa: number, xb: number, y: number, pitch: number, amp: number) => {
    let d = `M${n1(xa)} ${n1(y)}q${n1(pitch / 4)} ${n1(-amp)} ${n1(pitch / 2)} 0`;
    for (let x = xa + pitch / 2; x < xb - 1; x += pitch / 2) d += `t${n1(pitch / 2)} 0`;
    return d;
  };
  // the water's light on the wall's damp foot: a few pale waving strokes
  let wallLight = "";
  for (const [xa, xb] of [[48, 92], [150, 236], [262, 330], [384, 500], [530, 594], [640, 742], [770, 842], [884, 1010], [1040, 1100], [1124, 1154]]) wallLight += wave(xa, xb, 383.8, 15, 1.2);
  // The steps: three, going down the wall's face from the kerb to the water, toward the viewer. Seen
  // from a little above, each riser shows over its tread; each step lower is nearer, so it is a
  // little wider and taller, and damper; the lowest tread is awash. The flight stands out from the
  // wall, so it throws a short ruled shade on the wall to its right (the light is from the upper left).
  const FLIGHT = [
    { y: KERB, rise: 2.2, go: 3.8, out: 0, fill: kerbStone },
    { y: KERB + 6, rise: 2.4, go: 4.4, out: 1, fill: mix(kerbStone, quayDamp, 0.34) },
    { y: KERB + 12.8, rise: 2.6, go: 3.8, out: 2, fill: mix(quayDamp, waterFar, 0.7) },
  ];
  let stepsArt = "";
  let stepLines = "";
  for (const s of FLIGHT) {
    const [xa, w] = [SX0 - s.out, SX1 - SX0 + s.out * 2];
    stepsArt += `<path d="${rect(xa, s.y, w, s.rise)}" fill="${mix(quayWall, ink, 0.3)}"/><path d="${rect(xa, s.y + s.rise, w, s.go)}" fill="${s.fill}"/>`;
    stepLines += `M${xa} ${n1(s.y + s.rise)}h${w}M${xa} ${n1(s.y + s.rise + s.go)}h${w}M${xa} ${n1(s.y)}v${n1(s.rise + s.go)}M${xa + w} ${n1(s.y)}v${n1(s.rise + s.go)}`;
  }
  stepsArt += `<path d="${stepLines}" fill="none" stroke="${ink}" stroke-width="1" stroke-opacity="0.55" stroke-linejoin="round"/>
    <path d="${wave(SX0, SX1 - 1, BANK - 1.8, 9, 0.9)}" fill="none" stroke="#eef5ee" stroke-width="1" stroke-opacity="0.7" stroke-linecap="round"/>
    <path d="M${SX1 + 2.4} ${KERB + 3}V${BANK - 1.4}M${SX1 + 4.4} ${KERB + 5}V${BANK - 1.4}M${SX1 + 6.4} ${KERB + 8}V${BANK - 1.4}M${SX1 + 8.4} ${KERB + 12}V${BANK - 1.4}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.3"/>`;
  // a mooring post on the kerb: a small stone bollard with a rounded head, its shade to the right
  const bollard = (x: number) => {
    const post = `M${x - 5} 366.6V356.4Q${x - 5} 350.6 ${x} 350.6Q${x + 5} 350.6 ${x + 5} 356.4V366.6Z`;
    return `<path d="M${x + 5.6} 366.4h11M${x + 5.6} 368h7" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.3"/>
    <path d="${post}" fill="${kerbStone}"/><path d="M${x + 1} 366.6V350.7Q${x + 5} 351 ${x + 5} 356.4V366.6Z" fill="${mix(quayWall, ink, 0.1)}"/>
    <path d="${post}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-opacity="0.8" stroke-linejoin="round"/>
    <path d="M${x - 5} 356.6H${x + 5}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.45"/>`;
  };
  // an iron mooring ring on the wall
  const ring = (x: number) => `<path d="M${x - 1.6} 372.6h3.2v2.4h-3.2Z" fill="${ink}" opacity="0.6"/><circle cx="${x}" cy="378.2" r="3.3" fill="none" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.7"/>`;
  const quay = `<rect x="${X0}" y="${FOOT}" width="${WIN.w}" height="${KERB - FOOT}" fill="${pave}"/><rect x="${X0}" y="${ROWS[2]}" width="${WIN.w}" height="${n1(KERB - ROWS[2])}" fill="${kerbStone}"/>
    <path d="M${X0} ${FOOT + 1.6}H${X1}M${X0} ${FOOT + 3.4}H${X1}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.16"/>
    <path d="${slabJoints}M${X0} ${ROWS[1]}H${X1}M${X0} ${ROWS[2]}H${X1}" fill="none" stroke="${ink}" stroke-width="1" stroke-opacity="0.34"/>
    <path d="${stepD}" fill="${kerbStone}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.6" stroke-linejoin="round"/>
    <path d="M${X0} ${FOOT}H${X1}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.5"/>
    <rect x="${X0}" y="${KERB}" width="${WIN.w}" height="${BANK - KERB}" fill="${quayWall}"/><rect x="${X0}" y="380.6" width="${WIN.w}" height="${n1(BANK - 380.6)}" fill="${quayDamp}"/>
    <path d="${wallJoints}M${X0} 374.4H${X1}M${X0} 380.6H${X1}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.3"/>
    <path d="${wallLight}" fill="none" stroke="#eef5ee" stroke-width="1.1" stroke-opacity="0.55" stroke-linecap="round"/>
    <path d="M${X0} ${KERB + 1.7}H${X1}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-opacity="0.26"/><path d="M${X0} ${KERB}H${X1}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-opacity="0.8"/>
    ${stepsArt}${bollard(194)}${bollard(W - 194)}${ring(1080)}
    <path d="M${X0} ${BANK - 1.2}H${X1}" fill="none" stroke="#6f8a7c" stroke-width="2.2" stroke-opacity="0.6"/>`;

  // -------------------------------------------------------------------------------------------
  // The water: level strokes, close together far off and open toward the viewer. Under each house
  // its colour is let down into the water as short ruled smears.
  // -------------------------------------------------------------------------------------------
  const rw = rng(41);
  const strokes = ["", "", ""];
  for (let y = BANK + 3, gap = 3.2; y < Y1; gap = 3.2 + (y - BANK) * 0.036, y += gap) {
    const depth = (y - BANK) / (Y1 - BANK);
    for (let x = X0 - rw() * 60; x < X1; ) {
      const w = (50 + rw() * 150) * (0.6 + depth);
      strokes[depth < 0.2 ? 0 : depth < 0.56 ? 1 : 2] += `M${n1(Math.max(X0, x))} ${n1(y)}H${n1(Math.min(X1, x + w))}`;
      x += w + (8 + rw() * 30) * (0.6 + depth * 1.6);
    }
  }
  let smears = "";
  HOUSES.forEach((h) => {
    let near = "";
    let far = "";
    [4.6, 8.4, 13, 18.6, 25.4, 33.4].forEach((dy, j) => {
      for (let x = Math.max(X0, h.x0) + rw() * 30; x < Math.min(X1, h.x1) - 20; ) {
        const w = 26 + rw() * 70;
        if (j < 3) near += `M${n1(x)} ${n1(BANK + dy)}H${n1(Math.min(h.x1 - 4, x + w))}`;
        else far += `M${n1(x)} ${n1(BANK + dy)}H${n1(Math.min(h.x1 - 4, x + w))}`;
        x += w + 14 + rw() * (30 + j * 14);
      }
    });
    const tint = mix(h.fill, "#b9836a", 0.3);
    smears += `<path d="${near}" fill="none" stroke="${tint}" stroke-width="2.4" stroke-opacity="0.8" stroke-linecap="round"/><path d="${far}" fill="none" stroke="${tint}" stroke-width="2.6" stroke-opacity="0.5" stroke-linecap="round"/>`;
  });
  smears += `<path d="M${X0} ${BANK + 1.6}H${X1}" fill="none" stroke="${stone}" stroke-width="1.6" stroke-opacity="0.5"/>`;

  // -------------------------------------------------------------------------------------------
  // The gondola. Its top is seen from a little above: the far gunwale, the boards, the near
  // gunwale. Past the boards the two gunwales come together at the stern post and at the stem.
  // -------------------------------------------------------------------------------------------
  // Version 2 ("the gondola's ends should both look like the left one"): the boat is the same about
  // its own middle, which is the card's (x 600). Only the LEFT end is written down; the right end is
  // those same points mirrored (`mirAll`), so the two cannot differ. The steel ferro with its comb,
  // which stood on the right end in version 1, is gone on the owner's word.
  const farEnd: Pt[] = [[151, 330], [155, 348], [166, 367], [184, 383], [202, 393.6]];
  const nearEnd: Pt[] = [[149, 336], [152, 368], [159, 396], [171, 418]];
  const farPts: Pt[] = [...farEnd, ...edge(FAR, B0, B1), ...mirAll(farEnd)];
  const nearPts: Pt[] = [...nearEnd, ...edge(NEAR, B0, B1), ...mirAll(nearEnd)];
  const sternOut: Pt[] = [[145.6, 322], [146, 344], [149.6, 378], [160, 418], [182, 458], [214, 492], [252, 511.5], [290, 520], [326, WL]];
  const bowOut: Pt[] = mirAll(sternOut);
  const NS = sampled(nearPts, 4);
  const BS = [...sampled(sternOut, 4), ...sampled(bowOut, 4)];
  const topD = `${smooth(farPts)}${smooth([...nearPts].reverse(), "L")}Z`;
  const hullD = `${smooth(nearPts)}${smooth([...bowOut].reverse(), "L")}${smooth([...sternOut].reverse(), "L")}Z`;
  /** A line along the hull's side: `t` of the way from the near gunwale down to the hull's foot. */
  const strake = (t: number, xa: number, xb: number, n = 16) => smooth(Array.from({ length: n + 1 }, (_, i) => {
    const x = xa + ((xb - xa) * i) / n;
    const top = yOn(NS, x);
    return [x, top + (yOn(BS, x) - top) * t] as Pt;
  }));
  /** A line along the hull's side a set distance under the near gunwale. */
  const under = (d: number, xa: number, xb: number, n = 16) => smooth(Array.from({ length: n + 1 }, (_, i) => {
    const x = xa + ((xb - xa) * i) / n;
    return [x, yOn(NS, x) + d] as Pt;
  }));

  /** The water's light on the lacquer, low on the hull: the same waving line as on the quay's wall. */
  const wavy = wave;

  // the boards: panels between seams that run across the boat (to the vanishing point), each of
  // three boards laid along it, the lengthwise seams stepped from one panel to the next
  const tones = ["", "", ""];
  let grain = "";
  const PANELS = 11;
  const [P0, P1] = [B0 + 6, B1 - 6];
  for (let i = 0; i < PANELS; i++) {
    const [xa, xb] = [P0 + ((P1 - P0) * i) / PANELS, P0 + ((P1 - P0) * (i + 1)) / PANELS];
    const ks = i % 2 ? [RAIL_FAR, 0.994, 1.016, RAIL_NEAR] : [RAIL_FAR, 1.001, 1.022, RAIL_NEAR];
    for (let j = 0; j < 3; j++) {
      tones[Math.floor(r() * 3)] += poly([deck(xa, ks[j]), deck(xb, ks[j]), deck(xb, ks[j + 1]), deck(xa, ks[j + 1])]);
      const k = ks[j] + (ks[j + 1] - ks[j]) * (0.3 + r() * 0.4);
      const [ga, gb] = [xa + 6 + r() * 20, xb - 6 - r() * 20];
      grain += pathD([deck(ga, k), deck(gb, k)]);
    }
  }
  const beam = (x: number) => poly([deck(x, FAR + 0.002), deck(x + 6, FAR + 0.002), deck(x + 6, NEAR - 0.004), deck(x, NEAR - 0.004)]);
  const farRail = `${pathD(edge(FAR, B0, B1))}${pathD(edge(RAIL_FAR, B0, B1).reverse(), "L")}Z`;
  const nearRail = `${pathD(edge(RAIL_NEAR, B0, B1))}${pathD(edge(NEAR, B0, B1).reverse(), "L")}Z`;
  // the two black end decks: their boards run on to the post, and come together there
  const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const p2 = (p: Pt) => `${n1(p[0])} ${n1(p[1])}`;
  let endLines = "";
  for (const f of [0.3, 0.64]) {
    endLines += `M${p2(lerp(deck(B0, FAR), deck(B0, NEAR), f))}Q${p2(lerp([166, 367], [159, 396], f))} 151.4 340M${p2(lerp(deck(B1, FAR), deck(B1, NEAR), f))}Q${p2(lerp(mir([166, 367]), mir([159, 396]), f))} ${p2(mir([151.4, 340]))}`;
  }
  const boat = `<path d="${topD}" fill="${hullLite}"/><path d="${endLines}" fill="none" stroke="${sheen}" stroke-width="1" stroke-opacity="0.5" stroke-linecap="round"/>
    <path d="${tones[0]}" fill="${plank}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.6" stroke-linejoin="round"/><path d="${tones[1]}" fill="${plankLite}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.6" stroke-linejoin="round"/><path d="${tones[2]}" fill="${plankDeep}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.6" stroke-linejoin="round"/>
    <path d="${grain}" fill="none" stroke="${ink}" stroke-width="0.8" stroke-opacity="0.26" stroke-linecap="round"/>
    <path d="${beam(B0)}${beam(B1 - 6)}" fill="${hullLite}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="${farRail}" fill="#5c6778" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.8" stroke-linejoin="round"/><path d="${smooth(edge(FAR + 0.0035, B0 + 8, B1 - 8))}" fill="none" stroke="${sheen}" stroke-width="1.1" stroke-opacity="0.62"/>
    <path d="${nearRail}" fill="${hullLite}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="${smooth(edge(NEAR - 0.0066, B0 + 14, B1 - 14))}" fill="none" stroke="${sheen}" stroke-width="1.5" stroke-opacity="0.62"/>
    <path d="${smooth(farPts)}" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${hullD}" fill="${hull}"/>
    <clipPath id="gdh"><path d="${hullD}"/></clipPath>
    <g clip-path="url(#gdh)">
      <path d="${[0.58, 0.67, 0.75, 0.82, 0.88, 0.93, 0.97].map((t) => strake(t, 150, 1050, 13)).join("")}" fill="none" stroke="${hullDeep}" stroke-width="1.2" stroke-opacity="0.8"/>
      <path d="${under(4.4, 176, 1024, 13)}" fill="none" stroke="${sheen}" stroke-width="1.1" stroke-opacity="0.5"/>
      <path d="${strake(0.4, 214, 560, 7)}${strake(0.4, 596, 990, 8)}${strake(0.47, 262, 470, 5)}${strake(0.47, 520, 944, 8)}" fill="none" stroke="${sheen}" stroke-width="1.3" stroke-opacity="0.5" stroke-linecap="round"/>
      <path d="${under(12.4, 188, 1012, 13)}" fill="none" stroke="${red}" stroke-width="3" stroke-linecap="round"/>
      <path d="${wavy(310, 424, WL - 3.6, 19, 1.5)}${wavy(452, 642, WL - 4, 19, 1.5)}${wavy(674, 769, WL - 3.6, 19, 1.5)}${wavy(800, 895, WL - 4, 19, 1.5)}${wavy(350, 540, WL - 7.6, 19, 1.3)}${wavy(610, 838, WL - 7.8, 19, 1.3)}" fill="none" stroke="#9cc3bc" stroke-width="1.1" stroke-opacity="0.5" stroke-linecap="round"/>
    </g>
    <path d="${smooth(nearPts)}" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${smooth(sternOut)}${smooth(bowOut)}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;

  // each end's curl: the post turned over into a scroll, toward the boat's middle. The right one is
  // the left one's points mirrored.
  const curlPts: Pt[] = [[148.4, 338], [148, 322]];
  for (let a = 180, rad = 15; a <= 620; a += 22, rad -= 0.52) curlPts.push([163 + rad * Math.cos(a * RAD), 313 + rad * Math.sin(a * RAD)]);
  const curlOf = (pts: Pt[]) => {
    const curlD = smooth(pts);
    return `<path d="${curlD}" fill="none" stroke="${ink}" stroke-width="8.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${curlD}" fill="none" stroke="${hull}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${smooth(pts.slice(1, 12))}" fill="none" stroke="${sheen}" stroke-width="1" stroke-opacity="0.6"/>`;
  };
  const curl = curlOf(curlPts) + curlOf(curlPts.map(mir));

  // The gondola's reflection: the hull turned over in the water, in broken dark strokes. What stands
  // `dy` above the waterline lies `dy` under it, so the reflection widens as the hull's ends rise; and
  // deeper than the hull is tall at its middle, only the two raised ends are left in it.
  const rr = rng(77);
  const SO = sampled(sternOut, 4);
  /** Where the hull's outline is at a height (the left end). */
  const outAt = (y: number) => {
    let k = 1;
    while (k < SO.length - 1 && SO[k][1] < y) k++;
    const [a, b] = [SO[k - 1], SO[k]];
    return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1);
  };
  /** Where the near gunwale comes down to a height (the left half), or the middle if it never does. */
  const inAt = (y: number) => {
    let x = 172;
    while (x < CX && yOn(NS, x) < y) x += 3;
    return x;
  };
  const glassRows = ["", "", ""];
  [2.6, 6, 10, 14.6, 20, 26.4, 34, 43, 53, 64, 76, 89].forEach((dy, j) => {
    const y = WL + dy;
    const xa = outAt(WL - dy) + 3;
    const xi = inAt(WL - dy);
    const runs: Pt[] = xi >= CX ? [[xa, W - xa]] : [[xa, xi], [W - xi, W - xa]];
    for (const [x0, x1] of runs) {
      for (let x = x0 + rr() * 12; x < x1 - 6; ) {
        const w = (30 + rr() * 110) * Math.max(0.3, 1 - j * 0.07);
        glassRows[j < 4 ? 0 : j < 8 ? 1 : 2] += `M${n1(x)} ${n1(y)}H${n1(Math.min(x1, x + w))}`;
        x += w + 6 + rr() * (12 + Math.min(j, 7) * 12);
      }
    }
  });
  const reflection = `<path d="${glassRows[0]}" fill="none" stroke="${hull}" stroke-width="2.4" stroke-opacity="0.72" stroke-linecap="round"/><path d="${glassRows[1]}" fill="none" stroke="${hull}" stroke-width="2.2" stroke-opacity="0.42" stroke-linecap="round"/><path d="${glassRows[2]}" fill="none" stroke="${hull}" stroke-width="2.2" stroke-opacity="0.26" stroke-linecap="round"/>
    <path d="M322 ${WL + 0.6}H878" fill="none" stroke="${hullDeep}" stroke-width="2.6" stroke-opacity="0.85"/><path d="M330 ${WL + 2.8}H470M486 ${WL + 2.8}H720M744 ${WL + 2.8}H872" fill="none" stroke="#dcebe5" stroke-width="1" stroke-opacity="0.6"/>`;

  // -------------------------------------------------------------------------------------------
  // The mooring poles: barber stripes that wind round the pole, seen from a little above.
  // -------------------------------------------------------------------------------------------
  // VERSION 3 (the owner, 2026-12-05: "I want the poles in the Gondola face to be in the background
  // (behind the boat, closer to the sidewalk) rather than in the foreground"). The pole is the same
  // drawing, made smaller about its own foot and stood in the water a little out from the sidewalk's
  // wall (`POLE_FOOT`, 17 units under the wall's foot): it is as far off as the water steps, so it is
  // sized beside a door across the canal, and its inks are taken a little toward the distance's grey
  // as the houses' are (less, since it is nearer than they are). It is drawn after the water and
  // before the boat, so the boat is in front of it.
  const [POLE_K, POLE_FOOT, POLE_FAR] = [0.4, BANK + 17, 0.22];
  const [pWhite, pRed, pGold, pGoldDeep, pGoldLite] = [poleWhite, poleRed, gold, goldDeep, goldLite].map((c) => mix(c, cool, POLE_FAR));
  const poleAt = (id: string, cx: number, rad: number, y0: number, y1: number, pitch: number, sag: number, phase: number) => {
    // A stripe's edge is half a turn of a screw seen from a little above: it climbs half the pitch
    // from the pole's left edge to its right, and bellies down in the middle as a level ring would.
    // One cubic draws it (the handles are 4/3 of the edge's own speed at each end, as for an ellipse).
    const [xa, xb] = [n1(cx - rad), n1(cx + rad)];
    // (nearer the eye's height a level ring is flatter, so the stripes belly less toward the cap)
    const ha = (y: number) => (4 / 3) * (sag * (0.72 + (0.28 * (y - y0)) / (y1 - y0)) - pitch / (2 * Math.PI));
    const hb = (y: number) => ha(y) + (4 / 3) * (pitch / Math.PI);
    const up = (y: number, move = "M") => `${move}${xa} ${n1(y)}C${xa} ${n1(y + ha(y))} ${xb} ${n1(y - pitch / 2 + hb(y))} ${xb} ${n1(y - pitch / 2)}`;
    const down = (y: number) => `L${xb} ${n1(y - pitch / 2)}C${xb} ${n1(y - pitch / 2 + hb(y))} ${xa} ${n1(y + ha(y))} ${xa} ${n1(y)}`;
    let bands = "";
    let edges = "";
    for (let y = y0 - pitch + phase; y < y1 + pitch; y += pitch) {
      bands += `${up(y)}${down(y + pitch / 2)}Z`;
      edges += up(y) + up(y + pitch / 2);
    }
    let shade = "";
    // the pole is round: ruled shade that closes up toward its right edge, and a little where its
    // left edge turns away
    for (const f of [-0.95, -0.86, 0.3, 0.5, 0.66, 0.79, 0.89, 0.96]) shade += `M${n1(cx + rad * f)} ${n1(y0)}V${n1(y1)}`;
    const body = `M${n1(cx - rad)} ${n1(y0)}H${n1(cx + rad)}V${n1(y1)}A${n1(rad)} ${n1(sag)} 0 0 1 ${n1(cx - rad)} ${n1(y1)}Z`;
    return `<clipPath id="${id}"><path d="${body}"/></clipPath><path d="${body}" fill="${pWhite}"/>
      <g clip-path="url(#${id})"><path d="${bands}" fill="${pRed}"/><path d="${edges}" fill="none" stroke="${ink}" stroke-width="1" stroke-opacity="0.5"/>
        <path d="${shade}" fill="none" stroke="${ink}" stroke-width="1" stroke-opacity="0.26"/><path d="M${n1(cx - rad * 0.56)} ${n1(y0)}V${n1(y1)}" fill="none" stroke="#fffaf0" stroke-width="1.6" stroke-opacity="0.5"/></g>
      <path d="M${n1(cx - rad)} ${n1(y0)}V${n1(y1)}A${n1(rad)} ${n1(sag)} 0 0 0 ${n1(cx + rad)} ${n1(y1)}V${n1(y0)}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`;
  };
  // A MOORING POLE (version 2: "the pole on the right should be the same as the pole on the left").
  // One pole, drawn about its own middle: its gilded cap, its foot in the water, the rings round it,
  // its wet foot, and its reflection. It is called twice, at x 78 and at x 1122 (the same distance
  // in from the window's two sides). The right pole is the SAME pole, not a flipped copy: a flipped
  // copy would put its ruled shade and its cap's highlight on the side toward the light.
  const [LR, LTOP, LFOOT] = [17, 258, 600];
  const mooring = (id: string, LX: number) => {
    const cap = `<g transform="translate(0 ${LTOP - 240})"><path d="M${LX - LR - 3} 236Q${LX} 244 ${LX + LR + 3} 236V244Q${LX} 252.4 ${LX - LR - 3} 244Z" fill="${pGold}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M${LX - LR + 1} 236C${LX - LR - 5} 222 ${LX - 7} 218 ${LX} 204C${LX + 7} 218 ${LX + LR + 5} 222 ${LX + LR - 1} 236Q${LX} 243.4 ${LX - LR + 1} 236Z" fill="${pGold}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${LX}" cy="201" r="5" fill="${pGold}" stroke="${ink}" stroke-width="1.8"/>
      <path d="M${LX - 9} 232C${LX - 11} 224 ${LX - 5} 219 ${LX - 2.4} 212" fill="none" stroke="${pGoldLite}" stroke-width="2" stroke-linecap="round"/><path d="M${LX + 5} 233C${LX + 9} 226 ${LX + 5} 221 ${LX + 2.6} 214M${LX + 10} 233C${LX + 13} 228 ${LX + 9} 224 ${LX + 7} 221" fill="none" stroke="${pGoldDeep}" stroke-width="1.2"/>
      <path d="M${LX - LR - 1} 240.4Q${LX} 248.4 ${LX + LR + 1} 240.4" fill="none" stroke="${pGoldDeep}" stroke-width="1.2"/></g>`;
    let wriggle = "";
    // (its reflection is as long as the pole is tall, broken shorter and fainter as it comes toward us)
    [[604.6, 30, 3, 1], [610.6, 27, -5, 0], [616.8, 25, 6, 1], [623.4, 23, -4, 0], [631, 21, 4, 1], [640, 20, -5, 0], [650, 18, 3, 1], [661, 17, -4, 0], [674, 15, 5, 1], [689, 14, -3, 0], [706, 12, 4, 1], [726, 10, -3, 0], [750, 9, 3, 1]].forEach(([y, w, dx, c], i) => {
      wriggle += `<path d="M${n1(LX + dx - w / 2)} ${y}q${n1(w / 4)} -2.4 ${n1(w / 2)} 0t${n1(w / 2)} 0" fill="none" stroke="${c ? pRed : pWhite}" stroke-width="3.4" stroke-opacity="${n1(Math.max(0.3, 0.8 - i * 0.05))}" stroke-linecap="round"/>`;
    });
    const rings = `<path d="M${LX - 34} ${LFOOT + 1}a34 8.6 0 0 0 68 0M${LX - 50} ${LFOOT + 3}a50 12 0 0 0 40 11.4M${LX + 22} ${LFOOT + 13.4}a50 12 0 0 0 28 -10.4" fill="none" stroke="${waterInk}" stroke-width="1.3" stroke-opacity="0.5" stroke-linecap="round"/>
      <path d="M${LX - 30} ${LFOOT + 3.6}a30 7 0 0 0 60 0" fill="none" stroke="#e9f3ee" stroke-width="1.4" stroke-opacity="0.6" stroke-linecap="round"/>`;
    // the pole is dark and wet for a hand's height above the water
    const wet = `<path d="M${LX - LR} ${LFOOT - 15}H${LX + LR}V${LFOOT}A${LR} 5.6 0 0 1 ${LX - LR} ${LFOOT}Z" fill="#33473f" opacity="0.34"/><path d="M${LX - LR + 2} ${LFOOT - 15}H${LX + LR - 2}M${LX - LR + 2} ${LFOOT - 10}h${LR * 2 - 4}M${LX - LR + 2} ${LFOOT - 5.4}h${LR * 2 - 4}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.4"/>`;
    // drawn at its full size about x LX, then made smaller about its foot and stood at POLE_FOOT
    return `<g transform="translate(${n1(LX * (1 - POLE_K))} ${n1(POLE_FOOT - POLE_K * LFOOT)}) scale(${POLE_K})">${wriggle}${rings}${poleAt(id, LX, LR, LTOP, LFOOT, 56, 5.6, 10)}${wet}${cap}</g>`;
  };
  const poles = mooring("gdp1", 78) + mooring("gdp2", W - 78);

  // ripples: a pale crest over a dark trough, in sizes by distance
  let crest = "";
  let trough = "";
  const ripple = (x: number, y: number, w: number) => {
    crest += `M${n1(x - w / 2)} ${n1(y)}q${n1(w / 4)} ${n1(-w * 0.09)} ${n1(w / 2)} 0t${n1(w / 2)} 0`;
    trough += `M${n1(x - w / 2 + 2)} ${n1(y + 1.6 + w * 0.03)}q${n1(w / 4)} ${n1(-w * 0.09)} ${n1(w / 2)} 0t${n1(w / 2)} 0`;
  };
  [[118, 398, 16], [1084, 402, 16], [470, 404, 14], [742, 410, 14], [132, 452, 24], [1078, 470, 26], [214, 540, 30], [988, 548, 32], [150, 566, 40], [1052, 586, 44], [236, 606, 52], [968, 612, 54], [1066, 626, 62], [176, 626, 66]].forEach(([x, y, w]) => ripple(x, y, w));

  return `<defs>${clip("gdw")}
    <linearGradient id="gdsk" gradientUnits="userSpaceOnUse" x1="0" y1="${Y0}" x2="0" y2="132"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>
    <linearGradient id="gdwt" gradientUnits="userSpaceOnUse" x1="0" y1="${BANK}" x2="0" y2="${Y1}"><stop offset="0" stop-color="${waterFar}"/><stop offset="0.45" stop-color="${waterMid}"/><stop offset="1" stop-color="${waterNear}"/></linearGradient></defs>
  <g clip-path="url(#gdw)">
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="140" fill="url(#gdsk)"/>
    <path d="${skyRule}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.1"/>
    ${walls}
    <path d="${wallRule}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.1"/>
    <path d="${joins}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-opacity="0.42"/>
    <path d="${shadeD}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.2"/>
    ${roofs}
    <path d="${stoneD}" fill="${stone}" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.55" stroke-linejoin="round"/>
    ${Object.entries(doorFill).map(([fill, d]) => `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="1" stroke-opacity="0.55" stroke-linejoin="round"/>`).join("")}
    <path d="${doorLine}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.34" stroke-linejoin="round"/><path d="${knobD}" fill="${goldDeep}"/>
    <path d="${shutD}${closedD}" fill="${green}" stroke="${ink}" stroke-width="1" stroke-opacity="0.55"/><path d="${louvD}" fill="none" stroke="${ink}" stroke-width="0.8" stroke-opacity="0.3"/><path d="${closedBar}" fill="none" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.5"/>
    <path d="${glassD}" fill="${glass}" stroke="${ink}" stroke-width="1" stroke-opacity="0.5"/><path d="${revealD}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.24"/><path d="${barD}" fill="none" stroke="${stone}" stroke-width="1.6" stroke-opacity="0.9"/>
    <path d="${grilleD}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.5"/>
    <path d="${fanGlassD}" fill="${mix(glass, pink, 0.6)}" stroke="${ink}" stroke-width="1" stroke-opacity="0.4"/><path d="${fanBarD}" fill="none" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.26"/>
    ${balcony}
    <path d="${troughD}" fill="${mix(roof, cool, 0.2)}" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.55" stroke-linejoin="round"/><path d="${vineD}" fill="none" stroke="${leaf}" stroke-width="1.4" stroke-linecap="round"/>
    <path d="${foliageD}" fill="${leaf}" stroke="${ink}" stroke-width="0.9" stroke-opacity="0.5" stroke-linejoin="round"/><path d="${bloomD}" fill="${red}"/>
    ${quay}
    <rect x="${X0}" y="${BANK}" width="${WIN.w}" height="${Y1 - BANK}" fill="url(#gdwt)"/>
    ${smears}
    <path d="${strokes[0]}" fill="none" stroke="${waterInk}" stroke-width="0.9" stroke-opacity="0.22"/><path d="${strokes[1]}" fill="none" stroke="${waterInk}" stroke-width="1.1" stroke-opacity="0.3"/><path d="${strokes[2]}" fill="none" stroke="${waterInk}" stroke-width="1.4" stroke-opacity="0.36"/>
    ${reflection}
    <path d="${trough}" fill="none" stroke="${waterInk}" stroke-width="1.3" stroke-opacity="0.5" stroke-linecap="round"/><path d="${crest}" fill="none" stroke="#eef6f0" stroke-width="1.7" stroke-opacity="0.62" stroke-linecap="round"/>
    ${poles}
    ${boat}${curl}
    <rect x="${X0}" y="${Y0}" width="${WIN.w}" height="${WIN.h}" fill="${CARD_PAPER}" opacity="0.06"/>
  </g>`;
}
