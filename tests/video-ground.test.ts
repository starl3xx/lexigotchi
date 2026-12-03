/**
 * The share video's background (decisions.md #83; lib/cardArt/videoGround): the link picture's
 * engraved table behind the turning card, light or dark as the player chooses (cards/ShareVideo).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { GROUND_INK, GROUNDS, rgbOf, videoGroundDoc } from "@/lib/cardArt/videoGround";
import { EDGES } from "@/components/cards/loop/loopRenderer";
import { LINK_PICTURE, NAVY_TABLE, TABLE, TABLE_LIGHT, tableArt, tableDoc } from "@/lib/cardArt/table";
import { PAPER } from "@/lib/cardArt/paper";
import { LOOP_CAMERA, restingCardWidth } from "@/components/cards/loop/camera";
import { VIDEO } from "@/components/cards/live/support";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const W = VIDEO.width;
const H = VIDEO.height;
const CARD = restingCardWidth(H);

describe("the share video's background", () => {
  it("uses Pure Engraved Cross-Twill in Daylight Linen (#eae0c7) and Night Table (#14212b)", () => {
    expect(GROUNDS).toEqual(["light", "dark"]);
    expect(GROUND_INK.dark).toEqual({ ground: TABLE.ground, line: TABLE.line, ridge: "#091016", strength: 0.54, ridgeOpacity: 0.24 });
    expect(GROUND_INK.light).toEqual({ ground: TABLE_LIGHT.ground, line: TABLE_LIGHT.line, ridge: "#fffcf4", strength: 0.68, ridgeOpacity: 0.26 });
  });

  it("renders a subtle 20x20 double-diagonal Engraved Cross-Twill pattern in both light and dark", () => {
    for (const g of GROUNDS) {
      expect(GROUND_INK[g].strength).toBeGreaterThan(0);
      expect(GROUND_INK[g].strength).toBeLessThan(1);
      const doc = videoGroundDoc(g, W, H, CARD);
      const s = GROUND_INK[g].strength;
      expect(doc).toContain('<pattern id="tb-twill" width="20" height="20" patternUnits="userSpaceOnUse">');
      expect(doc).toContain(`stroke-opacity="${+(0.1 * s).toFixed(3)}"`);
      expect(doc).toContain(`stroke-opacity="${+(0.074 * s).toFixed(3)}"`);
    }
  });

  it("shares identical cross-twill geometry between light, dark, and the link picture", () => {
    const art = (g: "light" | "dark") => videoGroundDoc(g, W, H, CARD).replace(/(stroke-)?opacity="[\d.]+"/g, "").replace(/fill="#[0-9a-f]+"|stroke="#[0-9a-f]+"/gi, "");
    // the light and the dark are one Pure Engraved Cross-Twill drawing in two inks
    expect(art("light")).toBe(art("dark"));
    const reach = Math.hypot(1200, 630);
    expect(tableArt(1200, 630, { cx: 600, cy: 264.6, size: 1200, r0: 120, reach, near: Math.round(reach * 0.46 * 10) / 10 }, NAVY_TABLE)).toBe(tableDoc(1200, 630));
  });

  it("is Pure Engraved Cross-Twill: no framing circles, ellipses, or squashed scales", () => {
    for (const g of GROUNDS) {
      const doc = videoGroundDoc(g, W, H, CARD);
      expect(doc).not.toMatch(/scale\(|<ellipse|preserveAspectRatio|tb-g\d/);
    }
  });

  it("knows where the video's card stands: the camera's own numbers", () => {
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("new Camera(gl, { fov: LOOP_CAMERA.fov,");
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("camera.position.set(0, 0, LOOP_CAMERA.distance);");
    expect(LOOP_CAMERA).toEqual({ fov: 30, distance: 2.65 });
    expect(Math.round(CARD)).toBe(1352);
    expect(Math.round(restingCardWidth(720))).toBe(901);
  });

  it("follows the engraving rules: no text, filter, mask, or anything fetched", () => {
    for (const g of GROUNDS) {
      const doc = videoGroundDoc(g, W, H, CARD);
      expect(doc).not.toMatch(/<text|<filter|filter=|<mask|mask=|<image|https?:\/\/(?!www\.w3\.org)/);
      expect(doc).not.toMatch(/NaN|Infinity/);
    }
  });

  it("keeps the flat colour under the picture the background's own", () => {
    expect(rgbOf(PAPER).map((v) => v.toFixed(3))).toEqual(["0.957", "0.918", "0.824"]);
    expect(rgbOf("#000000")).toEqual([0, 0, 0]);
  });
});

describe("the video drawn on it", () => {
  const maker = read("src/components/cards/loop/makeLoop.ts");
  const renderer = read("src/components/cards/loop/loopRenderer.ts");

  it("draws the background first, pixel for pixel, and the card over it", () => {
    expect(renderer).toContain("gl_Position = vec4(position.xy, 0.0, 1.0);");
    expect(renderer).toContain("minFilter: gl.NEAREST, magFilter: gl.NEAREST");
    expect(renderer).toContain("if (groundScene) renderer.render({ scene: groundScene, camera });");
    expect(renderer).toContain("renderer.render({ scene, camera, clear: groundScene ? false : undefined });");
  });

  it("puts the game's mark on the dark background in its dark-ground drawing (the eyes never invert)", () => {
    expect(maker).toContain('lockupDoc({ pose, tone: ground === "dark" ? "dark" : "paper" })');
    expect(maker).toContain('ground === "dark" ? "rgba(244, 234, 210, 0.75)"');
  });

  it("is always made: a background that doesn't load leaves its flat colour", () => {
    expect(maker).toMatch(/async function loadGround[\s\S]*?catch \(err\) \{\s*if \(err instanceof LoopCancelled\) throw err;\s*return null;/);
    expect(maker).toContain("ground: { picture: groundPicture, paper: rgbOf(GROUND_INK[ground].ground), shadow: SHADOWS[ground], edge: EDGES[ground] }");
  });

  it("matches the card's outline edge to the ground (#1b1714 on light, #3d5669 on dark)", () => {
    expect(renderer).toContain("uniform vec3 uEdge;");
    expect(renderer).toContain("col = mix(col, uEdge, smoothstep(-0.002, 0.001, sd));");
    expect(renderer).toContain("uEdge: { value: ground?.edge ?? EDGES.light }");
    expect(EDGES.light.map((v) => Math.round(v * 255))).toEqual([27, 23, 20]);
    expect(EDGES.dark.map((v) => Math.round(v * 255))).toEqual([61, 86, 105]);
  });
});

// The player's choice (C1) is held in tests/picture-ground.test.ts, since it is Save image's too (decisions.md #84).
