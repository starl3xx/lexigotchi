/**
 * What every face's drawing shares: the window's edges and its clip, a colour taken part of the way
 * to another, a pool of light, and the ground a word stands on where it is curved.
 *
 * A module of its own because both sides need it: ./scenes draws the two stock faces with these and
 * registers every face, and each face in ./faces draws with them too. In ./scenes they would make a
 * circle (scenes imports the faces, the faces import scenes).
 */
import { n1 } from "./engrave";
import { WINDOW as WIN } from "./looks";

/** The window's edges: the art is drawn between them, and the frame's paper shows around it. */
export const X0 = WIN.x;
export const X1 = WIN.x + WIN.w;
export const Y0 = WIN.y;
export const Y1 = WIN.y + WIN.h;
/** The window as a clip, under the id a face gives it (every face clips its art with `clip("w")`). */
export const clip = (id: string) => `<clipPath id="${id}"><rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}" rx="${WIN.r}"/></clipPath>`;

const channels = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** One colour taken a share `t` of the way to another. */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
/** A soft ellipse of light: a radial gradient in the card's own units, squashed to `ry`. */
export function lightPool(id: string, cx: number, cy: number, rx: number, ry: number, color: string, at: number): string {
  const squash = n1((ry / rx) * 1000) / 1000;
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${rx}" gradientTransform="translate(0 ${cy}) scale(1 ${squash}) translate(0 ${-cy})"><stop offset="0" stop-color="${color}" stop-opacity="${n1(at * 100) / 100}"/><stop offset="0.5" stop-color="${color}" stop-opacity="${n1(at * 52) / 100}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}

// ---------------------------------------------------------------------------------------------
// Standing on a curve. A scene whose ground isn't level gives ONE thing: its height under the
// word, as a function of how far along the card you are (s, from the card's centre; down is
// positive; 0 is the feet line). Each letter is lowered to the curve under its own feet and turned
// to the curve's slope there (./scenes `footingFor`; the card and the share picture both use it).
// Nothing else is special-cased, so a new scene with a curved ground (a hill, a bridge, a wave) is
// a new function here, its entry in ./scenes GROUND, and its drawing.
//
// Why the hands hold: a pair's two hands sit at the same height above the ground, each half a
// letter's pitch from its own letter, so by symmetry they stay level with each other; the curve
// only moves them a few units apart (a hill) or together (a dip). That is safe while the curve is
// gentle: a slope under about 12°, and a bend no tighter than a circle of about 1,500 units.
// ---------------------------------------------------------------------------------------------
export interface Footing {
  /** how far below the feet line this letter stands, in scene units */
  drop: number;
  /** how far it turns, in degrees: the ground's slope under it */
  deg: number;
}
export type Ground = (s: number) => Footing;
/** A ground from its height curve. */
export function groundOf(y: (s: number) => number): Ground {
  return (s) => ({ drop: y(s), deg: (Math.atan(y(s + 0.5) - y(s - 0.5)) * 180) / Math.PI });
}
/** The top of a circle of radius r: a small world, or a low hill. */
export const dome = (r: number) => (s: number) => r - Math.sqrt(r * r - s * s);

/** Spring's knoll, and Outer Space's little planet: each face draws its ground as this circle, and
 *  ./scenes GROUND stands the word on the same one. Winter Hill's hill of snow is Spring's knoll,
 *  the same circle exactly (./faces/winterhill says so, and draws it with KNOLL). */
export const KNOLL = 3300;
export const PLANET = 2000;

/** The bottom of a circle of radius r, the opposite of a dome: a HOLLOW. The middle letter is the
 *  lowest and stands on the feet line, upright, and the ground RISES to both sides, so every other
 *  letter is lifted above the feet line (its `drop` is negative) and leans in toward the middle. A
 *  rope bridge's sag, a boat's deck, a wire between two poles. */
export const hollow = (r: number) => (s: number) => -(r - Math.sqrt(r * r - s * s));
/** The sag of a deck: the Zen Garden's rope bridge and the Gondola's boat each draw the line the
 *  shoes rest on as this circle, and ./scenes GROUND stands the word on the same one. */
export const SAG = 2000;
/** A wire between two poles sags more than a deck does: the Telephone Wire draws its line as this
 *  circle. It is the tightest bend any face has, and near the limit the note above gives (a circle
 *  of about 1,500 units): a five-letter word's end letters lean a little over 11° on it. */
export const WIRE = 1600;
