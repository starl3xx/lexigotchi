/**
 * What a link says of its page, under the link, in an app that shows previews (the share picture
 * audit of 2026-11-28; the owner chose 1A and 2A).
 *
 * - A word's link is titled as a word, never as a "showcase": that screen folded into the word
 *   cards (decisions.md #25).
 * - The game's own link says it is the game, at its own address. It carried the landing page's
 *   title and address, because a page that gives no `openGraph` of its own takes the root
 *   layout's whole.
 * - The operator console and the tile lab give no preview at all, and neither is for search.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { metadata as play } from "@/app/play/layout";
import { metadata as tileLab } from "@/app/tile-lab/layout";
import { metadata as videoLab } from "@/app/video-lab/layout";
import { HOUSE_CARDS, showcaseTitle } from "@/lib/showcase";
import { SITE_CARD_IMAGE } from "@/lib/site";

const ROOT = resolve(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("a word's link", () => {
  it("is titled as a word of the game, in the case the link names", () => {
    expect(showcaseTitle("CRANE", true)).toBe("CRANE · a word on Lexigotchi");
    expect(showcaseTitle("jazzy", true)).toBe("jazzy · a word on Lexigotchi");
    expect(showcaseTitle("QuInn", true)).toBe("QuInn · a word on Lexigotchi");
  });

  it("a house card is no word of the dictionary, and its title does not call it one", () => {
    for (const card of HOUSE_CARDS) {
      expect(showcaseTitle(card, false)).toBe(`${card} · Lexigotchi`);
      expect(showcaseTitle(card, false)).not.toMatch(/a word/);
    }
  });

  it("nothing a link or a picture route says is a \"showcase\" any more", () => {
    for (const f of ["src/app/s/[text]/page.tsx", "src/app/s/[text]/card/route.tsx", "src/app/s/[text]/back/route.tsx", "src/app/e/[token]/page.tsx"]) {
      // strings and templates only: the code still names its modules "showcase", and comments say why
      const strings = read(f)
        .split("\n")
        .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*|import )/.test(l))
        .join("\n")
        .match(/(["'`])(?:(?!\1)[^\\\n]|\\.)*\1/g) ?? [];
      expect(strings.filter((s) => /showcase/i.test(s) && !/^["'`]@\/lib\//.test(s)), f).toEqual([]);
    }
    expect(read("src/app/s/[text]/page.tsx")).toContain("const title = showcaseTitle(text, isWord(");
  });
});

describe("the game's own link", () => {
  it("says it is the game, at its own address, with the site's link picture", () => {
    expect(play.title).toBe("Play Lexigotchi");
    expect(play.alternates).toEqual({ canonical: "/play" });
    const og = play.openGraph as { title: string; description: string; url: string; siteName: string; images: unknown[] };
    expect(og.title).toBe(play.title);
    expect(og.description).toBe(play.description);
    expect(og.url).toBe("/play");
    // a page's openGraph replaces the layout's whole, so these two are named again
    expect(og.siteName).toBe("Lexigotchi");
    expect(og.images).toEqual([SITE_CARD_IMAGE]);
  });
});

describe("the operator console and the tile lab", () => {
  it("the tile lab gives no preview and is kept out of search", () => {
    expect(tileLab.openGraph).toBeNull();
    expect(tileLab.twitter).toBeNull();
    expect(tileLab.robots).toEqual({ index: false, follow: false });
    expect(String(tileLab.title)).not.toMatch(/word-pet game/);
  });

  it("the video lab gives no preview and is kept out of search (decisions.md #130)", () => {
    expect(videoLab.openGraph).toBeNull();
    expect(videoLab.twitter).toBeNull();
    expect(videoLab.robots).toEqual({ index: false, follow: false });
    expect(String(videoLab.title)).toBe("Video lab · Lexigotchi");
  });

  it("the console the same (read as text: its layout loads the wallet providers)", () => {
    const src = read("src/app/admin/layout.tsx");
    expect(src).toMatch(/robots: \{ index: false, follow: false \},[\s\S]*openGraph: null,\s*twitter: null,/);
  });
});
