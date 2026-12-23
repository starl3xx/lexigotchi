/**
 * The game's marks as files: the app's icons, and the exports in docs/brand.
 *
 *   npm run brand:art
 *
 * One source draws them all (src/lib/cardArt/logo.ts for A and B in colour, seal.ts for B in one
 * ink), so the icon, the exports, and the seal on a card's back can't drift apart.
 *
 * - **A, the primary logo,** is the app icon. Its pictures carry a paper grain on the cream field
 *   and the tile's face (docs/icon/make_grain.py makes it, seeded, and this script runs it when
 *   the grain is missing). A's SVG is the drawing alone, with no grain: a grain is pixels.
 * - **B, the seal,** square, round with a clear ground, and in one ink.
 *
 * Pictures are drawn by Playwright's Chromium, each at its own size (a small icon is drawn small,
 * not shrunk from a big one). No font is needed: the letter is its own outline.
 */
import React from "react";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { BANNER_WORDS, COLLECTION_BANNER, COLLECTION_PICTURE, collectionArtFile, collectionPicture, lettersBannerPage, wordsBannerPage } from "../src/lib/cardArt/collectionArt";
import { DOCS_CARD, DOCS_CARD_FILE, docsCardPage } from "../src/lib/cardArt/docsCard";
import { svgDoc } from "../src/lib/cardArt/engrave";
import { FAVICON_FILE, FAVICON_SIZES, icoOf } from "../src/lib/cardArt/ico";
import { EMAIL_MARK, LOGO, logoA, logoB, lockup, nameAlone } from "../src/lib/cardArt/logo";
import { SEAL, sealInk } from "../src/lib/cardArt/seal";

const ROOT = process.cwd();
const ICON = join(ROOT, "docs", "icon");
const OUT = join(ROOT, "docs", "brand");
const INK = "#1b1714";
/** Every square size asked for: a store listing down to a browser tab. */
const SIZES = [1024, 512, 192, 180, 64, 32, 16];
const ROUND_SIZES = [1024, 512, 256];
/** The lockup's pictures, by height: a banner, and a header. */
const LOCKUP_HEIGHTS = [512, 128];
/** The grain's strength over A (docs/icon). */
const GRAIN_OPACITY = 0.07;

const uri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const grainPath = join(ICON, "grain.png");
  if (!existsSync(grainPath)) {
    console.log("making the paper grain (docs/icon/make_grain.py)…");
    execFileSync("python3", ["make_grain.py"], { cwd: ICON, stdio: "inherit" });
  }
  const grain = `data:image/png;base64,${readFileSync(grainPath).toString("base64")}`;

  const a = svgDoc(logoA(), LOGO, LOGO);
  const b = svgDoc(logoB(), LOGO, LOGO);
  const bRound = svgDoc(logoB({ round: true }), LOGO, LOGO);
  const bInk = svgDoc(sealInk(INK), SEAL, SEAL);
  // The lockup (the tile that is the name's L, then EXIGOTCHI) and the name alone: on a light ground, on a dark one, and in one ink.
  const doc = (l: { markup: string; width: number; height: number }) => svgDoc(l.markup, l.width, l.height);
  const svgs: [string, string][] = [
    ["logo-a.svg", a], ["logo-b.svg", b], ["logo-b-round.svg", bRound], ["logo-b-one-ink.svg", bInk],
    ["lockup.svg", doc(lockup())], ["lockup-on-dark.svg", doc(lockup({ tone: "dark" }))],
    ["lockup-one-ink.svg", doc(lockup({ oneInk: true }))], ["lockup-one-ink-on-dark.svg", doc(lockup({ tone: "dark", oneInk: true }))],
    ["name.svg", doc(nameAlone())], ["name-on-dark.svg", doc(nameAlone("dark"))],
  ];
  for (const [name, svg] of svgs) writeFileSync(join(OUT, name), svg + "\n");

  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  /** One picture: the drawing at `size`, with the grain over it when asked, on a clear ground. Written to `file` when one is given. */
  const shot = async (svg: string, size: number, file?: string, withGrain = false): Promise<Buffer> => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0;background:transparent"><img src="${uri(svg)}" style="position:absolute;left:0;top:0;width:${size}px;height:${size}px">${
        withGrain ? `<img src="${grain}" style="position:absolute;left:0;top:0;width:${size}px;height:${size}px;opacity:${GRAIN_OPACITY}">` : ""
      }</body>`,
    );
    await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
    return page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };

  for (const size of SIZES) {
    await shot(a, size, join(OUT, `logo-a-${size}.png`), true);
    await shot(b, size, join(OUT, `logo-b-${size}.png`));
  }
  for (const size of ROUND_SIZES) await shot(bRound, size, join(OUT, `logo-b-round-${size}.png`));

  // The emails' header (lib/notify/email): the lockup on the card's own paper, three pixels to the point. The paper
  // is IN the picture: a clear ground would vanish in a mail program that turns a page dark.
  {
    const l = lockup();
    const height = EMAIL_MARK.height * 3;
    const width = EMAIL_MARK.width * 3;
    await page.setViewportSize({ width, height });
    await page.setContent(`<body style="margin:0;background:${EMAIL_MARK.paper}"><img src="${uri(doc(l))}" style="position:absolute;left:0;top:0;width:${width}px;height:${height}px"></body>`);
    await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
    mkdirSync(join(ROOT, "public", "brand"), { recursive: true });
    await page.screenshot({ path: join(ROOT, "public", "brand", "lockup-email.png"), clip: { x: 0, y: 0, width, height } });
  }
  // The player docs' logo (docs-site/docs.json): the same two drawings, where the docs platform reads them.
  mkdirSync(join(ROOT, "docs-site", "logo"), { recursive: true });
  writeFileSync(join(ROOT, "docs-site", "logo", "lockup.svg"), doc(lockup()) + "\n");
  writeFileSync(join(ROOT, "docs-site", "logo", "lockup-on-dark.svg"), doc(lockup({ tone: "dark" })) + "\n");

  // The player docs' link picture (lib/cardArt/docsCard; docs-site/docs.json names it): the paper is IN the
  // picture, as in the email's, and its look's number is in its name, so a new look is a new file.
  {
    const fett = `data:font/ttf;base64,${readFileSync(join(ROOT, "public", "fonts", "soehne-fett.ttf")).toString("base64")}`;
    await page.setViewportSize({ width: DOCS_CARD.width, height: DOCS_CARD.height });
    await page.setContent(docsCardPage(fett));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.fonts.check("800 54px Soehne") && Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
    await page.screenshot({ path: join(ROOT, DOCS_CARD_FILE), clip: { x: 0, y: 0, width: DOCS_CARD.width, height: DOCS_CARD.height } });
  }

  // The NFT collections' pictures and banners (lib/cardArt/collectionArt; `/api/collection/{name}` names them).
  // Each look's number is in its file's name, so a new look is a new file.
  {
    const dir = join(ROOT, "public", "brand", "collection");
    mkdirSync(dir, { recursive: true });
    // Each collection's picture is a mark the game has: A for Letters (with its grain), B for Words.
    for (const name of ["letters", "words"] as const) {
      const mark = collectionPicture(name);
      await shot(mark.svg, COLLECTION_PICTURE, join(ROOT, collectionArtFile(name, "picture")), mark.grain);
    }
    const { width, height } = COLLECTION_BANNER;
    const photograph = async (html: string, file: string, font: boolean) => {
      await page.setViewportSize({ width, height });
      await page.setContent(html, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction((needsFont) => (!needsFont || document.fonts.check("800 54px Soehne")) && Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0), font);
      await page.screenshot({ path: file, clip: { x: 0, y: 0, width, height } });
    };
    const fettFile = readFileSync(join(ROOT, "public", "fonts", "soehne-fett.ttf"));
    // The rig and the card are the game's own components: React must be in scope before they load.
    (globalThis as unknown as { React: typeof React }).React = React;
    // The Letters banner: the rig's own letters, still, on the paper stage.
    const { bannerLetters } = await import("../src/components/brand/bannerLetters");
    await photograph(lettersBannerPage(bannerLetters(), `data:font/ttf;base64,${fettFile.toString("base64")}`), join(ROOT, collectionArtFile("letters", "banner")), true);
    // The Words banner: three fronts, each the server's own picture of that card (no number, no gilding).
    const { ImageResponse } = await import("next/og");
    const { wordCard, CARD_SERIF, CARD_SERIF_FILE } = await import("../src/app/_og/wordCard");
    const { parseShowcase } = await import("../src/lib/showcaseServer");
    const { NO_LOOKS } = await import("../src/lib/collabLook");
    const { CARD_W, CARD_H } = await import("../src/lib/cardArt/engrave");
    const fonts = [
      { name: "Soehne", data: fettFile, weight: 800 as const, style: "normal" as const },
      { name: CARD_SERIF, data: readFileSync(CARD_SERIF_FILE), weight: 700 as const, style: "normal" as const },
    ];
    const fronts: string[] = [];
    for (const word of BANNER_WORDS) {
      const res = new ImageResponse(wordCard({ tiles: parseShowcase(word)!, scene: "stock", cardW: CARD_W, collab: NO_LOOKS, bare: true }), { width: CARD_W, height: CARD_H, fonts });
      fronts.push(`data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`);
    }
    await photograph(wordsBannerPage(fronts), join(ROOT, collectionArtFile("words", "banner")), false);
  }

  // The lockup and the name alone as pictures, on a clear ground: every drawing, at each height.
  const wide: [string, { markup: string; width: number; height: number }][] = [
    ["lockup", lockup()], ["lockup-on-dark", lockup({ tone: "dark" })],
    ["lockup-one-ink", lockup({ oneInk: true })], ["lockup-one-ink-on-dark", lockup({ tone: "dark", oneInk: true })],
    ["name", nameAlone()], ["name-on-dark", nameAlone("dark")],
  ];
  for (const [name, l] of wide) {
    for (const height of LOCKUP_HEIGHTS) {
      const width = Math.round((height * l.width) / l.height);
      await page.setViewportSize({ width, height });
      await page.setContent(`<body style="margin:0;background:transparent"><img src="${uri(doc(l))}" style="position:absolute;left:0;top:0;width:${width}px;height:${height}px"></body>`);
      await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
      await page.screenshot({ path: join(OUT, `${name}-${height}.png`), omitBackground: true, clip: { x: 0, y: 0, width, height } });
    }
  }

  // The app's own icons are A (src/app/icon-image, the manifest, the tab's icon, the docs' favicon).
  for (const [size, file] of [[1024, "public/icon.png"], [512, "public/icon-512.png"], [192, "public/icon-192.png"], [192, "docs-site/favicon.png"]] as const) {
    await shot(a, size, join(ROOT, file), true);
  }
  // B as a static 192 px square for circular profile avatars in the app (e.g. @lexigotchi in LandingXPopup).
  await shot(b, 192, join(ROOT, "public", "brand", "logo-b-192.png"));
  // /favicon.ico (lib/cardArt/ico): A again, at the three sizes a reader of that old address asks for. Each is
  // photographed as every other icon is, and its pixels are read back out of that photograph, so the drawing is
  // never put through a second renderer.
  {
    const pictures = [];
    for (const size of FAVICON_SIZES) {
      const png = await shot(a, size, undefined, true);
      const rgba = await page.evaluate(
        async ({ src, size }) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          return Array.from(ctx.getImageData(0, 0, size, size).data);
        },
        { src: `data:image/png;base64,${png.toString("base64")}`, size },
      );
      pictures.push({ size, rgba: Uint8Array.from(rgba) });
    }
    writeFileSync(join(ROOT, FAVICON_FILE), icoOf(pictures));
  }
  await browser.close();
  console.log(`wrote ${svgs.length} SVGs and ${SIZES.length * 2 + ROUND_SIZES.length + wide.length * LOCKUP_HEIGHTS.length} pictures to docs/brand, the app's 4 icons and its favicon, and the docs' link picture`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
