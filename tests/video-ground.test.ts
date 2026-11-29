/**
 * The share video's background (decisions.md #83; lib/cardArt/videoGround): the link picture's
 * engraved table behind the turning card, light or dark as the player chooses (cards/ShareVideo).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { VIDEO_GROUND, VIDEO_GROUNDS, rgbOf, videoGroundDoc } from "@/lib/cardArt/videoGround";
import { LINK_PICTURE, TABLE, TABLE_MIDDLE, tableArt, tableDoc } from "@/lib/cardArt/table";
import { PAPER } from "@/lib/cardArt/paper";
import { PEWTER } from "@/lib/cardArt/scenes";
import { GRAPHITE } from "@/lib/cardArt/looks";
import { LOOP_CAMERA, restingCardWidth } from "@/components/cards/loop/camera";
import { VIDEO } from "@/components/cards/live/support";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const W = VIDEO.width;
const H = VIDEO.height;
const CARD = restingCardWidth(H);
const circles = (doc: string) => [...doc.matchAll(/<path id="tb-g\d" d="M([\d.]+) ([\d.]+)/g)].map((m) => Number(m[1]));

describe("the share video's background", () => {
  it("is the owner's pick: pewter for dark, the game's paper for light, both at the quieter strength", () => {
    // "i like quieter on both" (2026-11-29); the dark one is the Stock (dark) face's plate ("I prefer pewter")
    expect(VIDEO_GROUNDS).toEqual(["light", "dark"]);
    expect(VIDEO_GROUND.dark).toEqual({ ground: PEWTER.field, line: PEWTER.line, strength: 0.32 });
    expect(VIDEO_GROUND.light).toEqual({ ground: PAPER, line: GRAPHITE, strength: 0.19 });
  });

  it("is quieter than the link picture: every line weaker than the link picture's", () => {
    // "it can be even more subtle"
    for (const g of VIDEO_GROUNDS) {
      expect(VIDEO_GROUND[g].strength).toBeGreaterThan(0);
      expect(VIDEO_GROUND[g].strength).toBeLessThan(1);
      const doc = videoGroundDoc(g, W, H, CARD);
      const s = VIDEO_GROUND[g].strength;
      expect(doc).toContain(`stroke-opacity="${+(0.2 * s).toFixed(3)}"`);
      expect(doc).toContain(`opacity="${+(0.4 * s).toFixed(3)}"`);
    }
  });

  it("is the link picture's own drawing: the same lines, with only the place and the strength changed", () => {
    const art = (g: "light" | "dark") => videoGroundDoc(g, W, H, CARD).replace(/(stroke-)?opacity="[\d.]+"/g, "").replace(/fill="#[0-9a-f]+"|stroke="#[0-9a-f]+"/gi, "");
    // the light and the dark are one drawing in two inks
    expect(art("light")).toBe(art("dark"));
    // and the link picture is drawn by the same function, byte for byte as it was
    const reach = Math.hypot(1200, 630);
    expect(tableArt(1200, 630, { cx: 600, cy: 264.6, size: 1200, r0: 120, reach, near: Math.round(reach * 0.46 * 10) / 10 }, { ...TABLE, strength: 1 })).toBe(tableDoc(1200, 630));
  });

  // The owner, of a first try whose bands were ovals kept inside the frame: "the line work
  // (especially the circle and the way the rays work) goes beyond the edges of the frame. It looks
  // like it's framing the card that's in front of it, as opposed to being squashed to fit".
  it("runs past the frame's edges, framing the card: full circles, never squashed to fit", () => {
    for (const g of VIDEO_GROUNDS) {
      const doc = videoGroundDoc(g, W, H, CARD);
      expect(doc).not.toMatch(/scale\(|<ellipse|preserveAspectRatio/);
      // each woven band is a circle round the table's middle, and reaches past the top and the bottom
      const cy = H / 2 - ((LINK_PICTURE.h / 2 - LINK_PICTURE.h * TABLE_MIDDLE) / ((LINK_PICTURE.card * 675) / 1200)) * ((CARD * 675) / 1200);
      for (const startX of circles(doc)) {
        const r = startX - W / 2; // a rosette starts at angle 0, its radius to the right of the middle
        expect(cy - r).toBeLessThan(0);
        expect(cy + r).toBeGreaterThan(H);
      }
      expect(circles(doc)).toHaveLength(2);
    }
  });

  it("frames the video's card as the link picture frames its card: scaled by the two cards' widths", () => {
    const k = CARD / LINK_PICTURE.card;
    const doc = videoGroundDoc("dark", W, H, CARD);
    const [inner] = circles(doc);
    // the inner band's radius, against the card's half width, is the link picture's
    const link = circles(tableDoc(1200, 630))[0] - 600;
    expect((inner - W / 2) / (CARD / 2)).toBeCloseTo(link / (LINK_PICTURE.card / 2), 1);
    expect(k).toBeGreaterThan(0.9);
    expect(k).toBeLessThan(1);
  });

  it("knows where the video's card stands: the camera's own numbers", () => {
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("new Camera(gl, { fov: LOOP_CAMERA.fov,");
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("camera.position.set(0, 0, LOOP_CAMERA.distance);");
    expect(LOOP_CAMERA).toEqual({ fov: 30, distance: 2.65 });
    expect(Math.round(CARD)).toBe(901);
  });

  it("follows the engraving rules: no text, filter, mask, or anything fetched", () => {
    for (const g of VIDEO_GROUNDS) {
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
    expect(maker).toContain("ground: { picture: groundPicture, paper: rgbOf(VIDEO_GROUND[ground].ground), shadow: SHADOWS[ground] }");
  });
});

describe("the player's choice (the owner's C1)", () => {
  const share = read("src/components/cards/ShareVideo.tsx");

  it("is two pictures with the game's radio button, kept on the device, Light first", () => {
    expect(share).toContain('useStoredChoice<VideoGround>(VIDEO_GROUND_KEY, VIDEO_GROUNDS, "light")');
    expect(share).toContain("<Radio name={name} value={gr} checked={ground === gr} onChange={() => onPick(gr)} />");
    // kept as it is while the video is made: ten letters drawn again on each progress tick would slow the phone
    expect(share).toContain("const GroundChooser = memo(function GroundChooser(");
    expect(share).toContain(">Video background</legend>");
  });

  it("makes the video on it, and lets a made video go when it changes", () => {
    expect(share).toMatch(/makeLoop\(\{[\s\S]*?\n\s+ground,\n/);
    expect(share).toContain("}, [text, scene, ground]);");
  });

  it("shows each picture as a thumbnail: the card still, so it doesn't watch the mouse", () => {
    expect(share).toMatch(/<SceneFrame [^>]*animated=\{false\} small \/>/);
  });
});
