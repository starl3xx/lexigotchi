/**
 * The game's own link picture (`/embed-image`), and the address it is asked for by.
 *
 * starl3xx, 2026-11-28, of a link to `/collab` pasted into Telegram, which drew June's four LEXI
 * letters under it: "some of them are out of date". The picture itself was not: it had been the
 * lockup for a day (decisions.md #56, part 2). Its ADDRESS had never changed, and an app that shows
 * link pictures keeps one by its address, for good. So the address names the look
 * (lib/site SITE_CARD_LOOK), as a word's card does (lib/showcase CARD_LOOK), and this file holds
 * the two halves of that: every place asks by the address with the look in it, and the look's
 * number moves when the picture does.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { metadata as home } from "@/app/page";
import { metadata as collab } from "@/app/collab/[partner]/page";
import { lockupDoc } from "@/lib/cardArt/logo";
import { SITE_CARD_IMAGE, SITE_CARD_LOOK, SITE_CARD_PATH, SITE_CARD_URL, SITE_URL, embedsWithImage, farcasterManifest, frameEmbed, miniAppEmbed } from "@/lib/site";

const ROOT = resolve(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : /\.(ts|tsx|mjs|json)$/.test(p) ? [p] : [];
  });
}

/**
 * What each look was drawn from: the route, the lockup it places, and the two font files, hashed.
 * A new look is a new line here AND a new SITE_CARD_LOOK. Never edit a line that has shipped,
 * unless the picture it draws is, pixel for pixel, the one that shipped (a comment, a rename).
 */
const DRAWN: Record<number, string> = {
  2: "9d9929e1626840e320a3",
  3: "3e45ea49bea43b662c6b",
};

function drawnNow(): string {
  const h = createHash("sha256");
  h.update(read("src/app/embed-image/route.tsx"));
  h.update(lockupDoc().svg);
  for (const font of ["public/fonts/soehne-fett.ttf", "public/fonts/soehne-buch.ttf"]) h.update(readFileSync(join(ROOT, font)));
  return h.digest("hex").slice(0, 20);
}

describe("the address names the look", () => {
  it("is the route, with the look's number", () => {
    expect(SITE_CARD_PATH).toBe(`/embed-image?v=${SITE_CARD_LOOK}`);
    expect(SITE_CARD_URL).toBe(`${SITE_URL}/embed-image?v=${SITE_CARD_LOOK}`);
    expect(SITE_CARD_IMAGE).toEqual({ url: SITE_CARD_PATH, width: 1200, height: 800, alt: "Lexigotchi" });
  });

  it("the look's number moves when the picture does", () => {
    expect(
      DRAWN[SITE_CARD_LOOK],
      "The game's link picture is drawn from something new. If it LOOKS different, raise SITE_CARD_LOOK in src/lib/site.ts and add that look's line to DRAWN: X, Farcaster, and Telegram keep the old picture at the old address for good. If it looks exactly the same (a comment, a rename), replace this look's line.",
    ).toBe(drawnNow());
    // a look that shipped keeps its line: the numbers only go up
    expect(Math.max(...Object.keys(DRAWN).map(Number))).toBe(SITE_CARD_LOOK);
  });
});

describe("every place asks for the picture by that address", () => {
  it("the launch embeds, and the mini app's manifest", () => {
    for (const embed of [miniAppEmbed, frameEmbed]) expect(embed.imageUrl).toBe(SITE_CARD_URL);
    const manifest = farcasterManifest();
    expect(manifest.miniapp.imageUrl).toBe(SITE_CARD_URL);
    expect(manifest.frame.imageUrl).toBe(SITE_CARD_URL);
    // a share with a picture of its own (a word's card, the earnings picture) keeps its own
    expect(embedsWithImage("https://example.com/card.png").miniapp.imageUrl).toBe("https://example.com/card.png");
  });

  it("the front door's embeds, and the collab page's link picture", () => {
    const other = home.other as Record<string, string>;
    expect(JSON.parse(other["fc:miniapp"]).imageUrl).toBe(SITE_CARD_URL);
    expect(JSON.parse(other["fc:frame"]).imageUrl).toBe(SITE_CARD_URL);
    expect((collab.openGraph as { images: unknown[] }).images).toEqual([SITE_CARD_IMAGE]);
  });

  it("the site's own link picture, on every page that has none of its own (the root layout)", () => {
    // read as text: the layout imports the stylesheet
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('import { SITE_CARD_IMAGE } from "@/lib/site";');
    expect(layout).toContain("images: [SITE_CARD_IMAGE],");
  });

  it("nothing names the picture by a bare address: lib/site is the one place that spells it", () => {
    const spelled = ["src", "config", ".github"]
      .flatMap((d) => sources(join(ROOT, d)))
      .filter((f) => /embed-image["'`?]|embed-image\$|\/embed-image`/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(ROOT.length + 1));
    expect(spelled).toEqual(["src/lib/site.ts"]);
  });
});
