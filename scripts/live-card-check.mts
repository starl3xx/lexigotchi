/**
 * Proves a token's live card (lib/nftCard; decisions.md #73, part 3) in the frame a marketplace
 * puts it in: an `<iframe sandbox="allow-scripts">` on another origin, in Chromium, WebKit, and
 * Firefox. A page in such a frame has no origin, no storage, and no cookies, and may not load a
 * font from another origin without leave.
 *
 *   npx tsx scripts/live-card-check.mts <site> <word token id> [letter id] [--shots <dir>]
 *
 *   <site>            where the app answers: http://localhost:3000 for `next start`, or
 *                     https://lexigotchi.fun (it only reads public pages)
 *   <word token id>   a word somebody holds on that site's network, in decimal
 *   [letter id]       0 to 51; 16 (a lowercase q) when left out
 *   --shots <dir>     also photograph each page, front and back
 *
 * Every check is made INSIDE the frame. The server paints the card even when its scripts never
 * run, so a picture of the page proves nothing: what is asked is that the page hydrated, that the
 * corner button turned the card, that the back's picture loaded, that the game's own type loaded
 * (never a fallback), and that nothing threw. Exits 1 if any check fails.
 *
 * It opens nothing a person can see (headless browsers) and changes nothing anywhere.
 */
import http from "node:http";
import { mkdirSync } from "node:fs";
import { chromium, firefox, webkit, type BrowserType } from "playwright";

const args = process.argv.slice(2);
const at = args.indexOf("--shots");
const SHOTS = at >= 0 ? args.splice(at, 2)[1] : null;
const [SITE, WORD_ID, LETTER_ID = "16"] = args;
if (!SITE || !WORD_ID) {
  console.error("usage: npx tsx scripts/live-card-check.mts <site> <word token id> [letter id] [--shots <dir>]");
  process.exit(2);
}
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

/** The frames a card is shown in: a square, a wide one, a tall one, and a small one. */
const FRAMES: [string, number, number][] = [["square", 600, 600], ["wide", 900, 420], ["tall", 420, 760], ["small", 300, 300]];
const PORT = 4312;

// The host page: another origin, with the strictest frame that still runs scripts.
const server = http.createServer((req, res) => {
  const q = new URL(req.url ?? "/", "http://host").searchParams;
  res.setHeader("content-type", "text/html");
  res.end(`<!doctype html><body style="margin:0;background:#888"><iframe sandbox="allow-scripts" src="${SITE}${q.get("p")}" style="display:block;width:${q.get("w")}px;height:${q.get("h")}px;border:0"></iframe></body>`);
});
await new Promise<void>((done) => server.listen(PORT, "127.0.0.1", done));

const engines: [string, BrowserType][] = [["chromium", chromium], ["webkit", webkit], ["firefox", firefox]];
let failed = 0;
for (const [engine, type] of engines) {
  const browser = await type.launch();
  for (const [kind, path] of [["word", `/w/${WORD_ID}`], ["letter", `/l/${LETTER_ID}`]] as const) {
    for (const [shape, w, h] of FRAMES) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`threw: ${String(e).slice(0, 200)}`));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 200)}`);
      });
      await page.goto(`http://127.0.0.1:${PORT}/?p=${encodeURIComponent(path)}&w=${w}&h=${h}`, { waitUntil: "load" });
      const frame = page.frames().find((f) => f.url().startsWith(SITE));
      const problems: string[] = [];
      if (!frame) problems.push("the frame never loaded");
      else {
        await frame.waitForLoadState("load");
        await page.waitForTimeout(2200);
        const seen = await frame.evaluate(async () => {
          await document.fonts.ready;
          const loaded = [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, ""));
          const box = document.querySelector(".sc, .live-letter")?.getBoundingClientRect();
          let storage = "open";
          try {
            void window.localStorage;
          } catch {
            storage = "refused";
          }
          return {
            origin: self.origin,
            storage,
            hydrated: [...document.querySelectorAll("main *")].some((el) => Object.keys(el).some((k) => k.startsWith("__reactFiber"))),
            soehne: loaded.includes("Soehne"),
            serif: loaded.includes("Source Serif 4"),
            inside: !!box && box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && box.width > 0,
          };
        });
        if (seen.origin !== "null" || seen.storage !== "refused") problems.push(`the frame is not sandboxed as meant (origin ${seen.origin}, storage ${seen.storage})`);
        if (!seen.hydrated) problems.push("the page's scripts did not run");
        if (!seen.soehne) problems.push("Söhne did not load: the letters are in fallback type");
        if (kind === "word" && !seen.serif) problems.push("the card's serif did not load: the ribbon is in fallback type");
        if (!seen.inside) problems.push("the card does not fit inside the frame");
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${engine}-${kind}-${shape}.png` });
        if (kind === "word") {
          await frame.locator(".sc-flip").click({ timeout: 5000 }).catch(() => problems.push("the corner button could not be pressed"));
          // the server draws the back's picture when it is first asked for
          await frame.waitForFunction(() => ((document.querySelector(".sc-back img") as HTMLImageElement | null)?.naturalWidth ?? 0) > 0, undefined, { timeout: 30_000 }).catch(() => undefined);
          const back = await frame.evaluate(() => ({ turned: !!document.querySelector(".sc")?.className.includes("is-back"), picture: (document.querySelector(".sc-back img") as HTMLImageElement | null)?.naturalWidth ?? 0 }));
          if (!back.turned) problems.push("the card did not turn");
          if (!back.picture) problems.push("the back's picture did not load");
          await page.waitForTimeout(1000);
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/${engine}-${kind}-${shape}-back.png` });
        }
      }
      for (const e of new Set(errors)) if (e.startsWith("threw")) problems.push(e);
      if (problems.length) failed++;
      console.log(`${problems.length ? "FAIL" : "pass"}  ${engine.padEnd(8)} ${kind.padEnd(6)} ${shape.padEnd(6)} ${w}×${h}${problems.length ? "\n      " + problems.join("\n      ") : ""}`);
      await page.close();
    }
  }
  await browser.close();
}
server.close();
console.log(failed ? `\n${failed} frame(s) failed.` : "\nEvery frame passed: the live card runs in a strictly sandboxed frame in all three engines.");
process.exit(failed ? 1 : 0);
