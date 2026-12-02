/**
 * The share video's Collector's case (decisions.md #110; the owner, 2026-12-02: "When cased, Share
 * should generate images/video of the card *in its case*, not uncased"): a word in its case turns
 * in its case, in the card's place in ./loopRenderer, on the same turn (`loopPose`).
 *
 * It is the game's case (components/cards/CardCase, the `.cc-*` rules) as a solid slab:
 * - **Two faces, a slab's thickness apart** (`--cc-t`), each one of the server's pictures of the
 *   case at the video's size (lib/cardArt/caseArt, `caseVideoGeometry`): the front, with the card
 *   in its well and its living letters on it (./liveFront), and the back, drawn as it is read from
 *   behind (the card's back in the well, the front's sticker seen through the plastic, mirrored).
 *   The back has no label of its own (the owner, 2026-11-30).
 * - **The side runs all the way round** (`.cc-edge`): one band along the slab's whole outline,
 *   its straight runs and its rounded corners together, light blue-white across its thickness,
 *   with the game's ink line along each face's edge. So a slab turned edge-on is a closed side.
 * - **The plastic's streak of light** (`.cc-gloss`) is drawn here, over everything on each face,
 *   the letters and the holder's stamp too: two bands at 115 degrees, fixed to the plastic, as in
 *   the game and the case's still pictures (`caseGlossDoc`). The case keeps its shine (decisions.md
 *   #58: the cards are matte; the case is not a card). The light crossing it as it turns is the
 *   card's own veil (`VEIL`), never a glare.
 *
 * Its corners are the case's (one concentric chain from the card outward, decisions.md #99), in
 * the pictures' pixels, so the outline the faces are cut to, the side, and the pictures meet.
 */
import { Geometry, Mesh, Plane, Program, Transform, type OGLRenderingContext, type Texture } from "ogl";
import { CASE_INK, CASE_UNDER, type CaseGeometry } from "@/lib/cardArt/caseArt";
import { rgbOf } from "@/lib/cardArt/videoGround";

/** The case in the scene: its measures (in its pictures' pixels), and how many of those pixels are one unit of the scene (the bare card's height). */
export interface LoopSlab {
  g: CaseGeometry;
  perUnit: number;
}

/** The slab's size in the scene's units: its width and height, its thickness (the side), and its corner. */
export function slabMeasures({ g, perUnit }: LoopSlab) {
  return { width: g.w / perUnit, height: g.h / perUnit, thick: g.thick / perUnit, r: g.r / perUnit };
}

/** How many chords draw each rounded corner of the side: enough that each is under a tenth of a pixel from the faces' true curve. */
export const SIDE_CORNER_STEPS = 16;

/** `.cc-edge`'s two blue-whites (its gradient, 0.9 over the page the game's case is seen on: CASE_UNDER), from the back face's edge to the front's. */
const over = (hex: string, a: number): [number, number, number] => {
  const c = rgbOf(hex);
  const u = rgbOf(CASE_UNDER);
  return [0, 1, 2].map((i) => a * c[i] + (1 - a) * u[i]) as [number, number, number];
};
export const SIDE_BACK = over("#e8f2fa", 0.9);
export const SIDE_FRONT = over("#bed4e4", 0.9);

const VERT = /* glsl */ `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/**
 * A face of the slab. Both faces are this, a thickness apart: the one turned toward the viewer is
 * drawn, from the front's picture or the back's (seen from behind, so read the other way round,
 * as the bare card's back is). Everything is in the pictures' own pixels, from the middle, y down.
 */
const FACE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tFront;
uniform sampler2D tBack;
uniform vec2 uSize;
uniform float uR;
uniform float uEdge;
uniform float uFaceR;
uniform float uGlare;
uniform float uGlareX;
uniform float uVeil;
varying vec2 vUv;
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float band(float at, float from, float to, float soft) {
  return smoothstep(from - soft, from + soft, at) * (1.0 - smoothstep(to - soft, to + soft, at));
}
void main() {
  vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
  vec2 p = (vec2(uv.x, 1.0 - uv.y) - 0.5) * uSize;
  // the outline of the slab: its corner, the outer end of the chain
  if (box(p, 0.5 * uSize, uR) > 0.0) discard;
  vec3 col = gl_FrontFacing ? texture2D(tFront, uv).rgb : texture2D(tBack, uv).rgb;
  // the streak of light on the plastic (.cc-gloss): a CSS linear-gradient(115deg) over the face inside
  // the ink edge, its gradient line through the middle, as long as the corners of the face reach along it
  vec2 face = 0.5 * uSize - uEdge;
  if (box(p, face, uFaceR) < 0.0) {
    vec2 d = vec2(0.906308, 0.422618);
    float reach = 2.0 * (face.x * d.x + face.y * d.y);
    float at = 0.5 + dot(p, d) / reach;
    float soft = 0.6 / reach;
    col = mix(col, vec3(1.0), 0.5 * band(at, 0.18, 0.22, soft) + 0.28 * band(at, 0.26, 0.28, soft));
  }
  // the light crossing as it turns: the veil of the card, which lifts the inks and never passes the paper
  float g = exp(-pow((vUv.x - uGlareX) * 3.2 + (vUv.y - 0.5) * 1.2, 2.0) * 6.0) * uGlare;
  col = 1.0 - (1.0 - col) * (1.0 - g * uVeil);
  gl_FragColor = vec4(col, 1.0);
}
`;

/** The side (`.cc-edge`): across its thickness from the back's edge (v 0) to the front's (v 1), with the ink line along each. */
const SIDE_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uBackSide;
uniform vec3 uFrontSide;
uniform vec3 uInk;
uniform float uLine;
varying vec2 vUv;
void main() {
  vec3 col = mix(uBackSide, uFrontSide, vUv.y);
  float e = min(vUv.y, 1.0 - vUv.y);
  col = mix(uInk, col, smoothstep(uLine * 0.8, uLine * 1.2, e));
  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * The slab's outline, round from its top right corner: each rounded corner in `steps` chords whose
 * ends lie on the corner's curve, and the straight runs between the corners.
 */
export function slabOutline(width: number, height: number, r: number, steps = SIDE_CORNER_STEPS): [number, number][] {
  const hw = width / 2;
  const hh = height / 2;
  const corners: [number, number, number][] = [
    [hw - r, hh - r, 0],
    [-hw + r, hh - r, 90],
    [-hw + r, -hh + r, 180],
    [hw - r, -hh + r, 270],
  ];
  return corners.flatMap(([cx, cy, from]) =>
    Array.from({ length: steps + 1 }, (_, k): [number, number] => {
      const a = ((from + (90 * k) / steps) * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }),
  );
}

/** The side as triangles: the outline at the front face (v 1) and at the back (v 0), joined all the way round. */
function sideGeometry(gl: OGLRenderingContext, width: number, height: number, thick: number, r: number): Geometry {
  const ring = slabOutline(width, height, r);
  const n = ring.length;
  const position = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  let along = 0;
  ring.forEach(([x, y], i) => {
    if (i) along += Math.hypot(x - ring[i - 1][0], y - ring[i - 1][1]);
    position.set([x, y, thick / 2, x, y, -thick / 2], i * 6);
    uv.set([along, 1, along, 0], i * 4);
  });
  const index = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    index.set([2 * i, 2 * i + 1, 2 * j, 2 * j, 2 * i + 1, 2 * j + 1], i * 6);
  }
  return new Geometry(gl, { position: { size: 3, data: position }, uv: { size: 2, data: uv }, index: { data: index } });
}

/**
 * The case, ready to turn: `slab` is its transform (turn and lift it as the card is), `program` the
 * faces' (the light crossing it is set there each frame), and its width and height in the scene,
 * for the shadow under it. `veil` is the card's (./loopRenderer, VEIL).
 */
export function caseSlab(gl: OGLRenderingContext, { front, back, slab, veil }: { front: Texture; back: Texture; slab: LoopSlab; veil: number }) {
  const { g } = slab;
  const m = slabMeasures(slab);
  const program = new Program(gl, {
    vertex: VERT,
    fragment: FACE_FRAG,
    cullFace: false,
    uniforms: {
      tFront: { value: front },
      tBack: { value: back },
      uSize: { value: [g.w, g.h] },
      uR: { value: g.r },
      uEdge: { value: g.edge },
      uFaceR: { value: g.faceR },
      uGlare: { value: 0 },
      uGlareX: { value: 0 },
      uVeil: { value: veil },
    },
  });
  const root = new Transform();
  // the front face toward the viewer, the back a thickness behind it
  for (const z of [m.thick / 2, -m.thick / 2]) {
    const face = new Mesh(gl, { geometry: new Plane(gl, { width: m.width, height: m.height }), program });
    face.position.z = z;
    face.setParent(root);
  }
  const sideProgram = new Program(gl, {
    vertex: VERT,
    fragment: SIDE_FRAG,
    cullFace: false,
    uniforms: { uBackSide: { value: SIDE_BACK }, uFrontSide: { value: SIDE_FRONT }, uInk: { value: rgbOf(CASE_INK) }, uLine: { value: g.sideLine / g.thick } },
  });
  new Mesh(gl, { geometry: sideGeometry(gl, m.width, m.height, m.thick, m.r), program: sideProgram }).setParent(root);
  return { slab: root, program, width: m.width, height: m.height };
}
