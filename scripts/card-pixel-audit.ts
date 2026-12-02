/**
 * Real-Chromium card pixel audit (`npm run cards:audit`).
 *
 * Mounts the real `src/app/globals.css` rules + real front/back SVGs inside headless Playwright
 * Chromium across every card shell and size (160px thumbnail, 320px Bag card, 390px phone stage,
 * 540px desktop stage, 420px Plastic Collector Case, 160px FannedDeck card), screenshots each card
 * at 2x DPR, and measures actual rendered pixels with `sharp` to verify:
 *   - Equal top, bottom, left, right cream margins (within 1 logical px)
 *   - Zero 45° diagonal corner pinch against the concentric outer border
 * Exits non-zero if any card surface regresses.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { CARD_H, CARD_W, svgDataUri, svgDoc } from "../src/lib/cardArt/engrave";
import { CARD_CORNER, CARD_CORNER_UNITS, CARD_PAPER } from "../src/lib/cardArt/looks";
import { cardArt, cardFrame } from "../src/lib/cardArt/scenes";
import { collabBack } from "../src/lib/collabLook";
import { collabPlate, materialPlate } from "../src/components/cards/material";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function dist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

async function measureCardPng(buf: Buffer, bwLogical: number, dpr: number, bgHex = CARD_PAPER) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const BG = hexRgb(bgHex);
  const px = (x: number, y: number): [number, number, number] => {
    const cx = Math.max(0, Math.min(info.width - 1, Math.round(x)));
    const cy = Math.max(0, Math.min(info.height - 1, Math.round(y)));
    const i = (cy * info.width + cx) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };

  // Start right inside the black border (`bw * dpr + 1` px in from outer element edge) and count
  // outer-margin pixels until hitting the engraved outer frame/plate rule.
  const inset = Math.round(bwLogical * dpr) + 1;
  const mx = Math.floor(info.width / 2);
  const my = Math.floor(info.height / 2);
  const scan = (sx: number, sy: number, dx: number, dy: number) => {
    let margin = 0;
    let started = false;
    for (let s = 0; s < 60; s++) {
      const rgb = px(sx + dx * s, sy + dy * s);
      const isBg = dist(rgb, BG) < 35;
      if (isBg) {
        started = true;
        margin++;
      } else if (started) {
        return margin / dpr;
      }
    }
    return margin / dpr;
  };

  const top = scan(mx, inset - 1, 0, 1);
  const bottom = scan(mx, info.height - inset, 0, -1);
  const left = scan(inset - 1, my, 1, 0);
  const right = scan(info.width - inset, my, -1, 0);

  // Measure 45° bottom-left diagonal margin band inside the border arc.
  const innerW = info.width - 2 * bwLogical * dpr;
  const innerH = info.height - 2 * bwLogical * dpr;
  const rx = CARD_CORNER * innerW;
  const ry = (CARD_CORNER_UNITS / CARD_H) * innerH;
  const inv = Math.SQRT1_2;
  const cx = bwLogical * dpr + rx;
  const cy = info.height - bwLogical * dpr - ry;
  const startX = cx - rx * inv;
  const startY = cy + ry * inv;
  let diagMargin = 0;
  let diagStarted = false;
  for (let s = 0; s < 60; s += 0.5) {
    const rgb = px(startX + s * inv, startY - s * inv);
    const isBg = dist(rgb, BG) < 35;
    if (isBg) {
      diagStarted = true;
      diagMargin += 0.5;
    } else if (diagStarted) {
      break;
    }
  }
  const diagBL = diagMargin / dpr;

  return { w: info.width / dpr, h: info.height / dpr, top, bottom, left, right, diagBL };
}

async function main() {
  const css = readFileSync(resolve(ROOT, "src/app/globals.css"), "utf8");
  // Use single quotes inside url('...') so inline style="..." attributes stay valid HTML.
  const artUri = `url('${svgDataUri(svgDoc(cardArt("space", "Rare"), CARD_W, CARD_H, true))}')`;
  const frameUri = `url('${svgDataUri(svgDoc(cardFrame("Rare"), CARD_W, CARD_H, true))}')`;
  const rareBackUri = `url('${svgDataUri(svgDoc(materialPlate("rare"), CARD_W, CARD_H, true))}')`;
  const cb = collabBack({ a: "#1b4965", b: "#d9b99b" });
  const collabBackUri = `url('${svgDataUri(svgDoc(collabPlate(cb), CARD_W, CARD_H, true))}')`;

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
*, *::before, *::after { box-sizing: border-box; }
body { margin: 24px; background: #eae0c7; display: grid; gap: 28px; }
${css}
</style>
</head>
<body>
  <div id="bag-160" style="width:160px">
    <div class="sc sc-small sc-framed"><div class="sc-lean"><div class="sc-inner"><div class="sc-face sc-front">
      <div class="cf cf-small"><div class="cf-arts"><div class="cf-art" style="background-image:${artUri}"></div></div><div class="cf-frame" style="background-image:${frameUri}"></div></div>
    </div></div></div></div>
  </div>

  <div id="bag-320" style="width:320px">
    <div class="sc sc-small sc-framed"><div class="sc-lean"><div class="sc-inner"><div class="sc-face sc-front">
      <div class="cf cf-small"><div class="cf-arts"><div class="cf-art" style="background-image:${artUri}"></div></div><div class="cf-frame" style="background-image:${frameUri}"></div></div>
    </div></div></div></div>
  </div>

  <div id="today-390" style="width:390px">
    <div class="sc sc-framed"><div class="sc-lean"><div class="sc-inner"><div class="sc-face sc-front">
      <div class="cf"><div class="cf-arts"><div class="cf-art" style="background-image:${artUri}"></div></div><div class="cf-frame" style="background-image:${frameUri}"></div></div>
    </div></div></div></div>
  </div>

  <div id="today-540" style="width:540px">
    <div class="sc sc-framed"><div class="sc-lean"><div class="sc-inner"><div class="sc-face sc-front">
      <div class="cf"><div class="cf-arts"><div class="cf-art" style="background-image:${artUri}"></div></div><div class="cf-frame" style="background-image:${frameUri}"></div></div>
    </div></div></div></div>
  </div>

  <div id="cased-420" style="width:420px">
    <div class="cc-slab" style="transform:none"><div class="cc-face cc-frontface"><div class="cc-well">
      <div id="cased-inner" class="cc-card">
        <div class="cf"><div class="cf-arts"><div class="cf-art" style="background-image:${artUri}"></div></div><div class="cf-frame" style="background-image:${frameUri}"></div></div>
      </div>
    </div></div></div>
  </div>

  <div id="fan-160" style="width:160px">
    <div class="fan-card card-corner" style="width:160px;overflow:hidden">
      <div class="cf cf-small"><div class="cf-arts"><div class="cf-art" style="background-image:${artUri}"></div></div><div class="cf-frame" style="background-image:${frameUri}"></div></div>
    </div>
  </div>

  <div id="back-320" style="width:320px">
    <div class="sc sc-small sc-framed"><div class="sc-lean"><div class="sc-inner"><div class="sc-face sc-front">
      <div class="cb m-rare"><div class="cb-mat" style="background-image:${rareBackUri}"></div></div>
    </div></div></div></div>
  </div>

  <div id="back-540" style="width:540px">
    <div class="sc sc-framed"><div class="sc-lean"><div class="sc-inner"><div class="sc-face sc-front">
      <div class="cb m-collab" style="--cb-base:${cb.base}"><div class="cb-mat" style="background-image:${collabBackUri}"></div></div>
    </div></div></div></div>
  </div>
</body>
</html>`;

  const dpr = 2;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 2400 }, deviceScaleFactor: dpr });
  await page.setContent(html, { waitUntil: "networkidle" });

  const cases = [
    { id: "bag-160", selector: "#bag-160 .sc", bw: 2, bg: CARD_PAPER, padU: 13 },
    { id: "bag-320", selector: "#bag-320 .sc", bw: 2, bg: CARD_PAPER, padU: 13 },
    { id: "today-390", selector: "#today-390 .sc", bw: 3, bg: CARD_PAPER, padU: 13 },
    { id: "today-540", selector: "#today-540 .sc", bw: 3, bg: CARD_PAPER, padU: 13 },
    { id: "cased-420", selector: "#cased-inner", bw: 2, bg: CARD_PAPER, padU: 13 },
    { id: "fan-160", selector: "#fan-160 .fan-card", bw: 2, bg: CARD_PAPER, padU: 13 },
    { id: "back-320", selector: "#back-320 .sc", bw: 2, bg: "#0b1f40", padU: 16 },
    { id: "back-540", selector: "#back-540 .sc", bw: 3, bg: cb.base2, padU: 16 },
  ];

  let failed = 0;
  console.log("Card Surface   | Size (CSS px) | Exp   | Top   | Bot   | Left  | Right | DiagBL | MaxΔ");
  console.log("---------------+---------------+-------+-------+-------+-------+-------+--------+-----");
  for (const c of cases) {
    const buf = await page.locator(c.selector).screenshot();
    const m = await measureCardPng(buf, c.bw, dpr, c.bg);
    const innerW = m.w - 2 * c.bw;
    const expected = (c.padU / CARD_W) * innerW;
    const sides = [m.top, m.bottom, m.left, m.right];
    const maxDelta = Math.max(...sides) - Math.min(...sides);
    const diagDelta = Math.abs(m.diagBL - m.top);
    const expDelta = Math.abs(m.top - expected);
    const ok = maxDelta <= 1.0 && diagDelta <= 1.5 && expDelta <= 1.5 && Math.min(...sides) > 0;
    if (!ok) failed++;
    console.log(
      `${c.id.padEnd(14)} | ${`${m.w.toFixed(0)}×${m.h.toFixed(0)}`.padEnd(13)} | ${expected.toFixed(1).padStart(5)} | ${m.top.toFixed(1).padStart(5)} | ${m.bottom.toFixed(1).padStart(5)} | ${m.left.toFixed(1).padStart(5)} | ${m.right.toFixed(1).padStart(5)} | ${m.diagBL.toFixed(1).padStart(6)} | ${maxDelta.toFixed(1)} ${ok ? "✓" : "✗"}`,
    );
  }

  await browser.close();
  if (failed > 0) {
    console.error(`\n${failed} card surface(s) failed pixel-symmetry check.`);
    process.exit(1);
  }
  console.log("\nAll card surfaces passed real-Chromium pixel audit.");
}

void main();
