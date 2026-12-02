/**
 * The share loop's turning card (decisions.md #27), on OGL: the word's card face on
 * its front, and its back (the `/s/<word>/back` picture: the back's engraved plate with the word's
 * story on it, one picture), turning over and home again in six seconds. `render(t)`
 * draws the frame at time t, the same frame every time, so the video is the same however fast the
 * device: ./makeLoop steps it and encodes each frame.
 *
 * From the "Scene Cards" mock (approved 2026-11-25: "front, rotates, shows back, on a like 5-8s
 * loop"): the scene, a turn with a lift and the light crossing it as it passes edge-on, the back
 * catching the light, and the turn home. The light is a VEIL, never a glare (VEIL, below).
 *
 * A word in its Collector's case turns in its case (decisions.md #110): `slab` puts ./caseSlab in
 * the card's place, on the same turn, with its shadow under it. Without one, nothing here changes.
 */
import { Camera, Mesh, Plane, Program, Renderer, Texture, Transform } from "ogl";
import { CARD_CORNER } from "@/lib/cardArt/looks";
import { LOOP_CAMERA } from "./camera";
import { caseSlab, type LoopSlab } from "./caseSlab";

export const LOOP_SECONDS = 6;
/** One turn of a sine per loop, in radians a second. */
const ONCE = (2 * Math.PI) / LOOP_SECONDS;
/** The card's shape (1200×675, the game's 16:9 card): the card that turns. Its front is the card's
 *  face alone (`/s/<word>/card?face=1`), its back the back's picture, both this size. */
const CARD_ASPECT = 1200 / 675;
/** The card's corner (lib/cardArt/looks, CARD_CORNER of its width), in the inner card's height unit. */
export const LOOP_CORNER = (CARD_CORNER * CARD_ASPECT).toFixed(4);
/** The card's ink outline thickness in inner-card height units (~4 card units on 675, matching wordCard.tsx),
 *  drawn OUTSIDE the 1200×675 card face so zero cream margin is eaten and inner/outer corners stay concentric. */
export const LOOP_EDGE = 0.006;
const PLANE_W = CARD_ASPECT + 2 * LOOP_EDGE;
const PLANE_H = 1 + 2 * LOOP_EDGE;
const PLANE_ASPECT = PLANE_W / PLANE_H;
const LOOP_OUTER_CORNER = ((CARD_CORNER * CARD_ASPECT + LOOP_EDGE) / PLANE_H).toFixed(4);
const LOOP_PAD_X = (LOOP_EDGE / PLANE_W).toFixed(6);
const LOOP_PAD_Y = (LOOP_EDGE / PLANE_H).toFixed(6);
/** The game's paper, behind the card when no background picture is given. */
const PAPER: [number, number, number] = [0.957, 0.918, 0.824];
/** The shadow's ink on paper: the game's ink. */
const SHADOW_RGB: [number, number, number] = [0.106, 0.09, 0.078];
/** The card's outline edge on each background (globals.css --border-ink: #1b1714 on light, #3d5669 on dark). */
export const EDGES: Record<"light" | "dark", [number, number, number]> = {
  light: [0.106, 0.09, 0.078],
  dark: [0.239, 0.337, 0.412],
};

const VERT = /* glsl */ `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/**
 * How strong the light is as it crosses the turning card, of 1 (decisions.md #58, part 1). A card is
 * matte (starl3xx, 2026-11-27: "the cards have *reflections* but they shouldn't be super *shiny* --
 * the cards are matte finish in videos and all outputs and UI locations"; and of frames made with
 * this veil: "14A is good"). It was a glare: white ADDED at 0.55, the strongest light anywhere, and
 * at 0.9 s it hid the word. A veil lifts the inks a little and can never go past the paper, the way
 * a matte card takes light. Kept as a number so a test holds it faint.
 */
export const VEIL = 0.1;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tFront;
uniform sampler2D tBack;
uniform float uAspect;
uniform float uPlaneAspect;
uniform float uGlare;
uniform float uGlareX;
uniform vec3 uEdge;
varying vec2 vUv;
float rounded(vec2 uv, float aspect, float r) {
  vec2 q = abs(vec2((uv.x - 0.5) * aspect, uv.y - 0.5)) - vec2(0.5 * aspect - r, 0.5 - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  // Outer ink edge (concentric: inner corner + LOOP_EDGE) on the expanded plane.
  float sdOuter = rounded(vUv, uPlaneAspect, ${LOOP_OUTER_CORNER});
  if (sdOuter > 0.0) discard;
  // Map expanded plane UV to the exact inner 1200×675 card face UV so zero cream margin is covered.
  vec2 pad = vec2(${LOOP_PAD_X}, ${LOOP_PAD_Y});
  vec2 faceUv = (vUv - pad) / (vec2(1.0) - 2.0 * pad);
  vec2 sampleUv = clamp(faceUv, 0.0, 1.0);
  float sd = rounded(faceUv, uAspect, ${LOOP_CORNER});
  vec3 col;
  if (gl_FrontFacing) {
    col = texture2D(tFront, sampleUv).rgb;
  } else {
    // the back: one picture, the engraved plate with the story of the word on it. Paper and ink: no
    // material is drawn here, and nothing on it catches a light of its own (decisions.md #58, part 2).
    col = texture2D(tBack, vec2(1.0 - sampleUv.x, sampleUv.y)).rgb;
  }
  // the light catching the card as it turns: a veil over a matte card (VEIL), never white added to it
  float g = exp(-pow((sampleUv.x - uGlareX) * 3.2 + (sampleUv.y - 0.5) * 1.2, 2.0) * 6.0) * uGlare;
  col = 1.0 - (1.0 - col) * (1.0 - g * ${VEIL.toFixed(2)});
  // Outer ink outline painted strictly outside the inner card edge (sd >= 0).
  col = mix(col, uEdge, smoothstep(-0.002, 0.001, sd));
  gl_FragColor = vec4(col, 1.0);
}
`;

/** How many ruled lines cross the shadow's plane (about five of them fall where the shadow shows). */
export const SHADOW_ROWS = 12;
/**
 * How dark the shadow's ink is at its darkest (of 1), and how much of its row the heaviest line
 * fills. The owner, 2026-11-27, of the shadow at 0.5 and 0.7: "the shadow on the card video is way
 * too dark". It was a dark band under the card; at these it is a few faint ruled lines, a third as
 * dark and two thirds as heavy. Kept as numbers so a test holds them light.
 */
export const SHADOW_INK = 0.16;
export const SHADOW_WEIGHT = 0.45;
/**
 * The shadow on the dark background (lib/cardArt/videoGround, Night Table #14212b; decisions.md #83):
 * midnight ink (#091016), stronger than SHADOW_INK so it reads as faint ruled lines without a dark band.
 */
export const SHADOW_DARK = { rgb: [0.035, 0.063, 0.086] as [number, number, number], ink: 0.42 };
/** The shadow on each background (lib/cardArt/videoGround). */
export const SHADOWS = { light: { rgb: SHADOW_RGB, ink: SHADOW_INK }, dark: SHADOW_DARK };
/**
 * The shadow under the card, engraved (decisions.md #48, part 9): ruled lines in the shape of the
 * shadow, each as heavy as the shadow is dark there, the way an engraving makes tone, and the way
 * the shadow under every letter is drawn (tileShapes, SHADOW_LINES). It was a soft blot. The
 * shadow is around the card, so it is drawn like the cards.
 *
 * `tone` is the old blot, kept as the measure: it still spreads as the card lifts (uSpread). Each
 * row holds one line, and the line fills as much of its row as the tone says, so the lines thin
 * to nothing toward the shadow's ends. No derivative is asked of the device (a plain soft edge),
 * so every device draws the same lines.
 *
 * The shadow is narrower than the blot was (1.45 across, where the blot had 1): a ruled line shows
 * to its very end, and the blot's faint ends ran under the game's name in the corner.
 */
const SHADOW_FRAG = /* glsl */ `
precision highp float;
uniform float uSpread;
uniform vec3 uInk;
uniform float uInkA;
varying vec2 vUv;
void main() {
  vec2 q = (vUv - 0.5) * vec2(1.45, 2.6);
  float tone = exp(-dot(q, q) * 9.0 / uSpread);
  float f = abs(fract(vUv.y * ${SHADOW_ROWS}.0) - 0.5) * 2.0;
  float w = tone * ${SHADOW_WEIGHT};
  float line = 1.0 - smoothstep(w - 0.14, w + 0.14, f);
  gl_FragColor = vec4(uInk, line * uInkA * smoothstep(0.03, 0.14, tone));
}
`;

/**
 * The background (lib/cardArt/videoGround): one still picture the frame's size, drawn first in each
 * frame, pixel for pixel (a full-frame square, never a plane in the scene, which would resample its
 * fine lines), with nothing written to the depth the card is drawn with.
 */
const GROUND_VERT = /* glsl */ `
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const GROUND_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tGround;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(tGround, vUv).rgb, 1.0); }
`;

/** What the card turns in front of: the background's picture (null: a flat colour), the colour under it, the shadow's ink, and the card's outline edge. */
export interface LoopGround {
  picture: TexImageSource | null;
  paper: [number, number, number];
  shadow: { rgb: [number, number, number]; ink: number };
  edge?: [number, number, number];
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Where the card is at time t of the loop: its turn (degrees), lift, tilt, and the light crossing it (`glare`: how much of the veil, and where). */
export function loopPose(t: number) {
  const s = ((t % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
  const turn1 = ease(clamp01((s - 1.8) / 0.9));
  const turn2 = ease(clamp01((s - 4.7) / 0.9));
  const turn = 180 * turn1 + 180 * turn2;
  const lift = Math.sin(Math.PI * clamp01((s - 1.8) / 0.9)) + Math.sin(Math.PI * clamp01((s - 4.7) / 0.9));
  // Every motion repeats exactly once a loop (ONCE: one turn of a sine per six seconds), so the
  // video loops without a jump at its seam (Bugbot on #214: the tilt used to snap ~5°).
  const tiltY = Math.sin(s * ONCE) * 5;
  const tiltX = Math.sin(s * ONCE + 1) * 3;
  // the light crossing the front early on, and crossing as each turn passes edge-on
  const g1 = Math.max(0, 1 - Math.abs(s - 0.9) / 0.6);
  const g2 = Math.sin(Math.PI * clamp01((s - 1.8) / 0.9));
  const g3 = Math.max(0, 1 - Math.abs(s - 3.6) / 0.7);
  const g4 = Math.sin(Math.PI * clamp01((s - 4.7) / 0.9));
  const glare = Math.max(g1, g2, g3, g4);
  const glareX =
    s < 1.8 ? (s - 0.3) / 1.2 : s < 2.7 ? 1.1 - clamp01((s - 1.8) / 0.9) * 1.2 : s < 4.7 ? (s - 2.9) / 1.4 : 1.1 - clamp01((s - 4.7) / 0.9) * 1.2;
  return { s, turn, lift, tiltX, tiltY, glare, glareX };
}

export interface LoopRenderer {
  /** Draw the frame at time t (seconds). */
  render(t: number): void;
  /** A new picture for the front: the video's living letters are drawn again for each frame (./liveFront). */
  setFront(image: TexImageSource): void;
  /** Let the context go. */
  destroy(): void;
}

/**
 * A turning card on `canvas`, `width`×`height` pixels, its two faces from `front` and `back`, in front of `ground` (the game's paper without one).
 * With `slab`, the card in its case: `front` and `back` are then the case's two pictures (./caseSlab).
 */
export function attachLoop(
  canvas: HTMLCanvasElement,
  { front, back, width, height, ground, slab }: { front: TexImageSource; back: TexImageSource; width: number; height: number; ground?: LoopGround; slab?: LoopSlab },
): LoopRenderer {
  // The frame is read the moment it's drawn (./makeLoop): keep it until then.
  const renderer = new Renderer({ canvas, width, height, dpr: 1, alpha: false, antialias: true, preserveDrawingBuffer: true });
  const gl = renderer.gl;
  const paper = ground?.paper ?? PAPER;
  gl.clearColor(paper[0], paper[1], paper[2], 1);
  const camera = new Camera(gl, { fov: LOOP_CAMERA.fov, aspect: width / height });
  camera.position.set(0, 0, LOOP_CAMERA.distance);
  const scene = new Transform();
  // the background's picture, if there is one: a scene of its own, drawn first
  let groundScene: Transform | null = null;
  if (ground?.picture) {
    const tGround = new Texture(gl, { image: ground.picture as HTMLImageElement, generateMipmaps: false, minFilter: gl.NEAREST, magFilter: gl.NEAREST });
    const groundProgram = new Program(gl, { vertex: GROUND_VERT, fragment: GROUND_FRAG, depthTest: false, depthWrite: false, cullFace: false, uniforms: { tGround: { value: tGround } } });
    groundScene = new Transform();
    const sheet = new Mesh(gl, { geometry: new Plane(gl, { width: 2, height: 2 }), program: groundProgram });
    sheet.frustumCulled = false;
    sheet.setParent(groundScene);
  }
  const tFront = new Texture(gl, { image: front as HTMLImageElement, generateMipmaps: false });
  const tBack = new Texture(gl, { image: back as HTMLImageElement, generateMipmaps: false });
  const program = new Program(gl, {
    vertex: VERT,
    fragment: FRAG,
    cullFace: false,
    uniforms: {
      tFront: { value: tFront },
      tBack: { value: tBack },
      uAspect: { value: CARD_ASPECT },
      uPlaneAspect: { value: PLANE_ASPECT },
      uGlare: { value: 0 },
      uGlareX: { value: 0 },
      uEdge: { value: ground?.edge ?? EDGES.light },
    },
  });
  // In its Collector's case the case turns in the card's place (./caseSlab).
  const cased = slab ? caseSlab(gl, { front: tFront, back: tBack, slab, veil: VEIL }) : null;
  const card: Transform = cased?.slab ?? new Mesh(gl, { geometry: new Plane(gl, { width: PLANE_W, height: PLANE_H }), program });
  card.setParent(scene);
  const shadowProgram = new Program(gl, {
    vertex: VERT,
    fragment: SHADOW_FRAG,
    transparent: true,
    depthWrite: false,
    cullFace: false,
    uniforms: { uSpread: { value: 1 }, uInk: { value: ground?.shadow.rgb ?? SHADOW_RGB }, uInkA: { value: ground?.shadow.ink ?? SHADOW_INK } },
  });
  // under the card, or under the case: as much wider than it, and as far below its bottom edge
  const shadow = new Mesh(gl, { geometry: new Plane(gl, { width: (cased?.width ?? CARD_ASPECT) * 1.25, height: 0.5 }), program: shadowProgram });
  shadow.position.set(0, cased ? -(cased.height / 2 + 0.18) : -0.68, -0.2);
  shadow.rotation.x = -Math.PI / 2.4;
  shadow.setParent(scene);

  return {
    render(t) {
      const p = loopPose(t);
      card.rotation.y = (p.turn + p.tiltY) * (Math.PI / 180);
      card.rotation.x = p.tiltX * (Math.PI / 180);
      card.position.z = p.lift * 0.22;
      card.position.y = p.lift * 0.03;
      shadowProgram.uniforms.uSpread.value = 1 + p.lift * 0.5;
      program.uniforms.uGlare.value = p.glare;
      program.uniforms.uGlareX.value = p.glareX;
      if (cased) {
        cased.program.uniforms.uGlare.value = p.glare;
        cased.program.uniforms.uGlareX.value = p.glareX;
      }
      if (groundScene) renderer.render({ scene: groundScene, camera });
      renderer.render({ scene, camera, clear: groundScene ? false : undefined });
    },
    setFront(image) {
      tFront.image = image as HTMLImageElement;
      tFront.needsUpdate = true;
    },
    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
