/**
 * Concentric card corner geometry (decisions.md #48, amended by #99; Option B — Balanced Playing Card):
 * every layer obeys `R_outer = R_inner + Padding`:
 *   - Front frame inset (13u) + corner medallion outer corner (13u) = card paper corner (26u = 2.1667%).
 *   - Ink outline adds `+ borderWidth` in both CSS (`calc(var(--card-rx) + var(--card-bw))`) and
 *     server PNGs (`wordCard.tsx`), so the inner paper edge stays exact at every card width.
 *   - Back plate rules step concentrically from 26u inward (`o=16` -> `rx=10` -> `o+6` -> `rx=4`;
 *     field `63` `rx=8` -> field hairline `57` `rx=14`).
 *   - Plastic collector case nests concentrically (`.cc-card` -> `.cc-well` -> `.cc-face`).
 */
import { PLATE_BORDER } from "@/lib/cardArt/plate";
import { materialPlate } from "@/components/cards/material";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";
import {
  CARD_CORNER,
  CARD_CORNER_UNITS,
  CARD_FRAME_PAD,
  CARD_MEDALLION_INNER_R,
  CARD_MEDALLION_OUTER_R,
} from "@/lib/cardArt/looks";
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";
import { cardFrame } from "@/lib/cardArt/scenes";
import { LOOP_CORNER } from "@/components/cards/loop/loopRenderer";
import { CARD_EDGE, CARD_SHADOW, wordCard } from "@/app/_og/wordCard";
import { NO_LOOKS } from "@/lib/collabLook";
import { renderToStaticMarkup } from "react-dom/server";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const css = read("src/app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
/** The declarations of every rule with exactly this selector (a selector may have more than one rule). */
const rule = (selector: string) => {
  const all = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((x) => x[1].trim() === selector);
  if (all.length === 0) throw new Error(`no rule ${selector}`);
  return all.map((x) => x[2]).join("\n");
};

const CONCENTRIC_CSS_RADIUS = "border-radius: calc(var(--card-rx) + var(--card-bw)) / calc(var(--card-ry) + var(--card-bw))";

describe("concentric card corners (decisions.md #99)", () => {
  it("obeys R_paper = r_medallion_outer + frame_pad on the front SVG frame (zero 45° corner pinch)", () => {
    const units = CARD_CORNER * CARD_W;
    expect(units).toBeCloseTo(CARD_CORNER_UNITS, 6);
    expect(CARD_CORNER_UNITS).toBe(CARD_FRAME_PAD + CARD_MEDALLION_OUTER_R);

    const frame = cardFrame("Legendary");
    // outer printed rule at o = 13 has rx = 13 (exact concentric match with 26 - 13)
    const outer = /<rect x="13" y="13" width="1174" height="649" rx="(\d+)"/.exec(frame);
    expect(outer, "the frame's outer line").not.toBeNull();
    expect(CARD_FRAME_PAD + Number(outer![1])).toBe(CARD_CORNER_UNITS);

    // corner medallions are 4 asymmetric paths whose outer corner arc matches CARD_MEDALLION_OUTER_R (13)
    // and whose 3 inner corner arcs stay crisp at CARD_MEDALLION_INNER_R (6)
    const medallions = [...frame.matchAll(/<path d="([^"]+)" fill="#fcf7ea" stroke="[^"]+" stroke-width="2\.2"\/>/g)];
    expect(medallions).toHaveLength(4);
    for (const [, d] of medallions) {
      const arcs = [...d.matchAll(/A(\d+) (\d+)/g)].map((m) => Number(m[1]));
      expect(arcs).toHaveLength(4);
      expect(arcs.filter((r) => r === CARD_MEDALLION_OUTER_R)).toHaveLength(1);
      expect(arcs.filter((r) => r === CARD_MEDALLION_INNER_R)).toHaveLength(3);
    }
  });

  it("sets one concentric formula in CSS adding + var(--card-bw) outside the card paper corner", () => {
    const rx = (CARD_CORNER * 100).toFixed(4);
    const ry = ((CARD_CORNER * 100 * CARD_W) / CARD_H).toFixed(4);
    const root = rule(":root");
    expect(root).toContain(`--card-rx: ${rx}%`);
    expect(root).toContain(`--card-ry: ${ry}%`);
    expect(root).toContain(`--card-r: ${rx}% / ${ry}%`);
    expect(rule(".card-corner")).toContain(CONCENTRIC_CSS_RADIUS);
  });

  it.each([".tt-card", ".sc-framed .sc-face", ".sc-open", ".cc-card"])("%s uses the concentric calc radius and no fixed pixel radius", (selector) => {
    const body = rule(selector);
    expect(body).toContain(CONCENTRIC_CSS_RADIUS);
    expect(body).not.toMatch(/border-radius:\s*\d+px/);
  });

  it("a thumbnail's card adjusts --card-bw (2px) without overriding border-radius", () => {
    expect(rule(".sc-framed.sc-small .sc-face")).not.toContain("border-radius");
    expect(rule(".sc-framed.sc-small .sc-face")).toContain("--card-bw: 2px");
  });

  it("keeps the back plate's nested rules concentric with CARD_CORNER_UNITS", () => {
    const plate = materialPlate("common");
    const outerRx = Number(new RegExp(`<rect x="${PLATE_BORDER.edge}" y="${PLATE_BORDER.edge}" [^>]*rx="(\\d+)"`).exec(plate)?.[1]);
    const hairRx = Number(new RegExp(`<rect x="${PLATE_BORDER.edge + 6}" y="${PLATE_BORDER.edge + 6}" [^>]*rx="(\\d+)"`).exec(plate)?.[1]);
    const fieldHairRx = Number(new RegExp(`<rect x="${PLATE_BORDER.field - 6}" y="${PLATE_BORDER.field - 6}" [^>]*rx="(\\d+)"`).exec(plate)?.[1]);
    const fieldRx = Number(new RegExp(`<rect x="${PLATE_BORDER.field}" y="${PLATE_BORDER.field}" [^>]*rx="(\\d+)"`).exec(plate)?.[1]);

    expect(outerRx).toBe(CARD_CORNER_UNITS - PLATE_BORDER.edge); // 26 - 16 = 10
    expect(hairRx).toBe(outerRx - 6); // 10 - 6 = 4
    expect(fieldRx).toBe(8);
    expect(fieldHairRx).toBe(fieldRx + 6); // 8 + 6 = 14
    // and no style rule draws a frame line on a back any more
    expect(css).not.toMatch(/\.cb-frame|\.cb-fire|--cb-frame-r|--cb-edge/);
  });

  it("nests the plastic collector case's well and outer slab concentrically around the card", () => {
    expect(rule(".cc-well")).toContain("border-radius: calc(3.11cqw + 2px)");
    expect(rule(".cc-slab")).toContain("--cc-r: calc(5.71cqw + 5px)");
  });

  // The owner, 2026-12-02, on the first case in the live game: "I'm not convinced the case respects
  // the corner radius rules". The label plate sits in the slab's top corners exactly as the well sits
  // in its bottom ones (both at the face's padding edge: --cc-r - 3px border - 2.6cqw padding), so it
  // takes the well's radius. It was a flat 2.4cqw: 14.4px where 20.66px is concentric, at 600px.
  it("gives the case's label plate the well's radius, so the slab's top corners are concentric too", () => {
    expect(rule(".cc-label")).toContain("border-radius: calc(3.11cqw + 2px)");
    expect(rule(".cc-face")).toContain("padding: 2.6cqw");
    expect(rule(".cc-face")).toContain("border: 3px solid");
  });

  it("fills .sc-face edge-to-edge on card fronts (CSS + SVG preserveAspectRatio=none) so all four cream margins are equal", () => {
    const faceFront = rule(".sc-face .cf");
    expect(faceFront).toContain("position: absolute");
    expect(faceFront).toContain("inset: 0");
    expect(faceFront).toContain("height: 100%");
    expect(faceFront).toContain("aspect-ratio: auto");
    expect(read("src/components/scenes/SceneFrame.tsx")).toContain("svgDataUri(svgDoc(make(), CARD_W, CARD_H, true))");
  });

  it("nothing that clips a card rounds it with a Tailwind class: every wrapper of a card takes .card-corner", () => {
    // the files that put a card's front in a box of their own
    const wrappers: Record<string, RegExp> = {
      "src/components/game/sheets/SceneSheet.tsx": /className="card-corner border-\[3px\]/,
      "src/components/scenes/ScenePicker.tsx": /card-corner block overflow-hidden/,
      "src/components/game/screens/ShopScreen.tsx": /className="card-corner mb-2 overflow-hidden/,
      "src/components/game/sheets/ShopItemSheet.tsx": /className="card-corner overflow-hidden border-\[3px\] border-ink"/,
      "src/components/game/sheets/CelebrateSheet.tsx": /className="card-corner overflow-hidden border-\[3px\] border-ink"/,
      "src/app/s/[text]/page.tsx": /className="card-corner overflow-hidden border-\[3px\] border-ink"/,
    };
    for (const [file, has] of Object.entries(wrappers)) expect(read(file), file).toMatch(has);
    // and no box anywhere clips a card's front with a rounded-* class on the same element
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx$/.test(f)) files.push(p);
      }
    };
    walk(join(process.cwd(), "src/components"));
    walk(join(process.cwd(), "src/app"));
    const bad: string[] = [];
    for (const f of files) {
      const lines = readFileSync(f, "utf8").split("\n");
      lines.forEach((line, i) => {
        // a box that hides its overflow and is rounded, right before a card's front
        if (/overflow-hidden[^"`]*rounded-(lg|xl|2xl|3xl|\[)|rounded-(lg|xl|2xl|3xl|\[)[^"`]*overflow-hidden/.test(line) && /<Scene(Frame|Thumb)\b/.test(lines.slice(i + 1, i + 3).join(" "))) bad.push(`${f.replace(process.cwd() + "/", "")}:${i + 1}`);
        // a card's front rounded by its own class
        if (/<SceneFrame\b/.test(line) || /className="rounded-/.test(line)) {
          const near = lines.slice(Math.max(0, i - 8), i + 1).join(" ");
          if (/<SceneFrame\b[^>]*className="[^"]*rounded-/.test(near.replace(/\s+/g, " "))) bad.push(`${f.replace(process.cwd() + "/", "")}:${i + 1}`);
        }
      });
    }
    expect(bad).toEqual([]);
  });

  it("is the same number on the server's pictures and in the share video", () => {
    expect(read("src/app/_og/wordCard.tsx")).toContain("borderRadius: Math.round(CARD_CORNER * cardW)");
    // the server's picture of a back clips its plate to the card's own corner
    expect(read("src/app/s/[text]/back/route.tsx")).toContain("<img src={plate} width={W} height={H} style={{ position: \"absolute\", left: 0, top: 0, borderRadius: CARD_CORNER * W }} />");
    // the video's shader measures in the card's height and draws the ink border strictly outside the face
    expect(Number(LOOP_CORNER)).toBeCloseTo((CARD_CORNER * CARD_W) / CARD_H, 4);
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("rounded(faceUv, uAspect, ${LOOP_CORNER})");
    expect(read("src/components/cards/loop/loopRenderer.ts")).toContain("rounded(vUv, uPlaneAspect, ${LOOP_OUTER_CORNER})");
  });

  it("frames wordCard outside its cardW × cardH face so zero right/bottom pixels clip, and respects dark/light ground borders", () => {
    const tiles = [..."NIGHT"].map((char) => ({ char, upper: false }));
    const cardW = 960;
    const cardH = Math.round((CARD_H * cardW) / CARD_W);
    const bw = Math.round(4 * (cardW / CARD_W));
    const innerR = Math.round(CARD_CORNER * cardW);

    const darkHtml = renderToStaticMarkup(wordCard({ tiles, scene: "winterhill", cardW, collab: NO_LOOKS, ground: "dark" }));
    expect(darkHtml).toContain(`width:${cardW + 2 * bw}px;height:${cardH + 2 * bw}px`);
    expect(darkHtml).toContain(`border-radius:${innerR + bw}px`);
    expect(darkHtml).toContain(`border:${bw}px solid ${CARD_EDGE.dark}`);
    expect(darkHtml).toContain(CARD_SHADOW.dark);

    const lightHtml = renderToStaticMarkup(wordCard({ tiles, scene: "winterhill", cardW, collab: NO_LOOKS, ground: "light" }));
    expect(lightHtml).toContain(`width:${cardW + 2 * bw}px;height:${cardH + 2 * bw}px`);
    expect(lightHtml).toContain(`border-radius:${innerR + bw}px`);
    expect(lightHtml).toContain(`border:${bw}px solid ${CARD_EDGE.light}`);

    // bare mode (video face) keeps exact cardW × cardH with no outer border or radius
    const bareHtml = renderToStaticMarkup(wordCard({ tiles, scene: "winterhill", cardW: CARD_W, collab: NO_LOOKS, bare: true }));
    const bareOuter = bareHtml.slice(0, bareHtml.indexOf(">"));
    expect(bareOuter).toContain(`width:${CARD_W}px;height:${CARD_H}px`);
    expect(bareOuter).not.toContain("border-radius:");
    expect(bareOuter).not.toContain("border:");

    // bare mode with clipCorners (Card Studio standalone front) clips to concentric CARD_CORNER with no outer border
    const clippedHtml = renderToStaticMarkup(
      wordCard({ tiles, scene: "winterhill", cardW: CARD_W, collab: NO_LOOKS, bare: true, clipCorners: true }),
    );
    const clippedOuter = clippedHtml.slice(0, clippedHtml.indexOf(">"));
    expect(clippedOuter).toContain(`width:${CARD_W}px;height:${CARD_H}px`);
    expect(clippedOuter).toContain(`border-radius:${Math.round(CARD_CORNER * CARD_W)}px`);
    expect(clippedOuter).not.toContain("border:");
  });
});
