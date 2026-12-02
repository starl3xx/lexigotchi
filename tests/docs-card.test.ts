/**
 * The player docs' link picture (lib/cardArt/docsCard): one picture in the game's look under a
 * link to any docs page. The owner's choice 3B from the share picture audit (decisions.md #74).
 *
 * Three things are held here. The docs platform is told to use it, for X as well. The file is
 * there, at the size the address promises. And its look's number, which is in its NAME, moves
 * when the picture does: an app keeps a link picture by its address for good, so new bytes at an
 * old address are never seen (lib/site SITE_CARD_LOOK says how that was learned).
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOCS_CARD, DOCS_CARD_FILE, DOCS_CARD_LOOK, DOCS_CARD_URL, docsCardPage } from "@/lib/cardArt/docsCard";
import { lockupDoc } from "@/lib/cardArt/logo";

const ROOT = resolve(__dirname, "..");
const FONT = join(ROOT, "public/fonts/soehne-fett.ttf");

/**
 * What each look was drawn from: the page (with the lockup in it) and the font file, hashed. A new
 * look is a new line here, a new DOCS_CARD_LOOK, and `npm run brand:art`. Never edit a line that
 * has shipped, unless the picture it draws is, pixel for pixel, the one that shipped.
 */
const DRAWN: Record<number, string> = {
  1: "a26a991551774c766b86",
  2: "0887d76a1f2958ec7b58",
};

const drawnNow = () => createHash("sha256").update(docsCardPage("FONT")).update(readFileSync(FONT)).digest("hex").slice(0, 20);

describe("the docs' link picture", () => {
  it("is the game's paper, the lockup once, and where the link goes; the name is never set in type", () => {
    const page = docsCardPage("data:font/ttf;base64,AAAA");
    expect(page).toContain(`src="data:image/svg+xml;base64,${Buffer.from(lockupDoc().svg).toString("base64")}"`);
    expect(page.match(/<img /g)).toHaveLength(1);
    expect(page).toContain('<div class="where">Docs</div>');
    expect(page).not.toMatch(/>\s*LEXIGOTCHI\s*</i);
    expect(page).toContain("background:#eae0c7");
    // it fetches nothing: the lockup and the font are both in the page
    expect(page).not.toMatch(/https?:\/\//);
    expect(page).toContain("url(data:font/ttf;base64,AAAA)");
  });

  it("the file is there, and it is the size the docs platform's own pictures were", () => {
    const file = join(ROOT, DOCS_CARD_FILE);
    expect(existsSync(file), `${DOCS_CARD_FILE}: run npm run brand:art`).toBe(true);
    const png = readFileSync(file);
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([DOCS_CARD.width, DOCS_CARD.height]);
    expect([DOCS_CARD.width, DOCS_CARD.height]).toEqual([1200, 630]);
  });

  it("its look is in its name, and the look's number moves when the picture does", () => {
    expect(DOCS_CARD_FILE).toBe(`docs-site/images/docs-card-${DOCS_CARD_LOOK}.png`);
    expect(DOCS_CARD_URL).toBe(`https://lexigotchi.fun/docs/images/docs-card-${DOCS_CARD_LOOK}.png`);
    expect(
      DRAWN[DOCS_CARD_LOOK],
      "The docs' link picture is drawn from something new. If it LOOKS different, raise DOCS_CARD_LOOK in src/lib/cardArt/docsCard.ts, run npm run brand:art, and add that look's line to DRAWN: apps keep the old picture at the old address for good. If it looks exactly the same, replace this look's line.",
    ).toBe(drawnNow());
    expect(Math.max(...Object.keys(DRAWN).map(Number))).toBe(DOCS_CARD_LOOK);
  });

  it("the docs platform is told to use it for every page, and for X too", () => {
    const tags = JSON.parse(readFileSync(join(ROOT, "docs-site/docs.json"), "utf8")).seo.metatags as Record<string, string>;
    expect(tags["og:image"]).toBe(DOCS_CARD_URL);
    expect(tags["twitter:image"]).toBe(DOCS_CARD_URL);
    // no docs page sets a picture of its own over it
    for (const page of ["index", "quickstart", "faq", "words"]) expect(readFileSync(join(ROOT, `docs-site/${page}.mdx`), "utf8").split("---")[1] ?? "").not.toMatch(/og:image/);
  });
});
