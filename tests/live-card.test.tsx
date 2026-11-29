// @vitest-environment jsdom
/**
 * A token's live card (lib/nftCard; decisions.md #73, part 3): the page a word's or a letter's
 * metadata names as `animation_url`, which a marketplace shows in a frame.
 *
 * What is held here: the pages draw the game's own card and letter; a word's page shows what the
 * metadata's own reader read, on Stock (light), and never a card from a failed read; the layout is
 * the still picture's; and the rules a sandboxed frame sets (no storage, and fonts that answer a
 * page with no origin). That it RUNS in such a frame is checked in real browsers, not here: the
 * pull request that built it says how.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import type { WordRead } from "@/lib/onchain/wordFacts";

const chain = vi.hoisted(() => ({ answer: null as unknown, asked: [] as string[] }));
vi.mock("@/lib/onchain/wordFacts", () => ({
  readWord: async (raw: string) => {
    chain.asked.push(raw);
    return chain.answer;
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const { LiveWordCard } = await import("@/components/live/LiveWordCard");
const wordPage = await import("@/app/w/[id]/page");
const letterPage = await import("@/app/l/[id]/page");
const { LIVE_CARD_SHARE, NFT_SCENE, liveLetterPath, liveWordPath } = await import("@/lib/nftCard");
const { DEFAULT_SCENE } = await import("@/lib/scenes");
const { showcaseBackPath } = await import("@/lib/showcase");
const { tableImage } = await import("@/lib/cardArt/table");
const { paperField, paperMedal } = await import("@/lib/cardArt/paper");
const { svgDataUri } = await import("@/lib/cardArt/engrave");
const { LETTER_PICTURE, LETTER_PICTURE_TILE } = await import("@/app/_og/letterPicture");
const { tokenIdOf } = await import("@/lib/onchain/tokenId");

const read = (f: string) => readFileSync(f, "utf8");
/** A file's code, with its block comments left out (a comment may name what the code must not do). */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "");
// jsdom has no media queries: motion is welcome, and nothing else matches
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
const css = read("src/app/globals.css");
const rule = (sel: string) => new RegExp(`${sel.replace(/[.[\]]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";

const WORDY: WordRead = {
  ok: true,
  id: tokenIdOf("WORDY"),
  look: null,
  facts: { word: "WORDY", upper: [true, false, false, true, true], level: 2, number: 37, tier: "Rare", setName: null, collabPartner: null, collabMark: null, claimedAt: 1_795_000_000 },
};
const page = (id: string) => wordPage.default({ params: Promise.resolve({ id }) }) as Promise<ReactElement>;
const letter = (id: string) => letterPage.default({ params: Promise.resolve({ id }) }) as Promise<ReactElement>;

afterEach(() => {
  cleanup();
  chain.asked.length = 0;
});

describe("where a live card is, and the face it wears", () => {
  it("a word's is at its token's id and a letter's at its id; a word wears Stock (light), the face every word starts on", () => {
    expect(liveWordPath(tokenIdOf("CRANE"))).toBe(`/w/${tokenIdOf("CRANE")}`);
    expect(liveLetterPath(16)).toBe("/l/16");
    expect(NFT_SCENE).toBe(DEFAULT_SCENE);
    expect(NFT_SCENE).toBe("stock");
  });
});

describe("a word's live card (components/live/LiveWordCard)", () => {
  const card = () => render(<LiveWordCard word="WORDY" upper={[true, false, false, true, true]} text="WorDY" tier="Rare" number={37} gild={0} look={null} scene={NFT_SCENE} back="/s/WorDY/back?v=1" />);

  it("is the game's own card, standing on the page: the game's front, and the game's turn", () => {
    const { container } = card();
    const root = container.querySelector(".sc");
    expect(root?.className).toMatch(/\bcard-stand\b/);
    expect(root?.className).toMatch(/\blive-card\b/);
    expect(root?.className).toMatch(/\bsc-framed\b/);
    // the front is the game's (scenes/SceneFrame), on the light stock face
    expect(container.querySelector(".sc-front .cf-pale")).not.toBeNull();
    // the ribbon says what the card's front says: one of one, the chain's number, the rarity
    expect(container.querySelector(".sc-front")?.textContent).toContain("One of oneNo. 0037Rare");
    // and its source hands the game's own pieces what they need, with nothing of its own drawn
    const src = read("src/components/live/LiveWordCard.tsx");
    expect(src).toContain("<CardTurn");
    expect(src).toMatch(/<SceneFrame scene=\{scene\}[^>]* watch /);
    // no hunger and no mood: a live card shows what the pictures show
    expect(src).not.toMatch(/\btone=|\bstate=|hunger/);
  });

  it("turns over to the server's picture of its back, which is not asked for until it turns", () => {
    const { container } = card();
    expect(container.querySelector(".sc-back")).toBeNull();
    const button = container.querySelector<HTMLButtonElement>(".sc-flip");
    expect(button?.getAttribute("aria-label")).toBe("Turn WORDY over");
    fireEvent.click(button!);
    expect(container.querySelector(".sc")?.className).toMatch(/\bis-back\b/);
    const back = container.querySelector<HTMLImageElement>(".sc-back img");
    expect(back?.getAttribute("src")).toBe("/s/WorDY/back?v=1");
    expect(back?.getAttribute("alt")).toBe("The back of WorDY’s card.");
    fireEvent.click(container.querySelector(".sc-flip")!);
    expect(container.querySelector(".sc")?.className).not.toMatch(/\bis-back\b/);
  });
});

describe("a word's live page (/w/{id})", () => {
  it("shows what the metadata's own reader read: the word in its case, on the table, turning to that word's back", async () => {
    chain.answer = WORDY;
    const { container } = render(await page(String(WORDY.ok && WORDY.id)));
    expect(chain.asked).toEqual([String(tokenIdOf("WORDY"))]);
    const main = container.querySelector("main");
    expect(main?.className).toBe("live live-table");
    // the still's own table, at the still's size (app/s/[text]/card, `square`)
    expect(main?.style.backgroundImage).toContain(tableImage(2048, 2048).slice(0, 60));
    expect(container.querySelector("h1")?.textContent).toBe("WorDY");
    expect(container.querySelector(".sc-front .cf-pale")).not.toBeNull();
    fireEvent.click(container.querySelector(".sc-flip")!);
    // the back's address names the word as it stands and its stage, as every card picture's does
    expect(container.querySelector(".sc-back img")?.getAttribute("src")).toBe(showcaseBackPath("WorDY", 2));
  });

  it("a read that failed shows no card at all, and says to try again", async () => {
    chain.answer = { ok: false, reason: "try_again" };
    const { container } = render(await page("1"));
    expect(container.querySelector(".sc")).toBeNull();
    expect(container.querySelector("main")?.className).toBe("live live-table");
    expect(container.textContent).toBe("This card can’t be read right now. Try again in a moment.");
  });

  it("an id that is no word, and a word nobody holds, are a 404", async () => {
    for (const reason of ["not_a_word", "not_minted"] as const) {
      chain.answer = { ok: false, reason };
      await expect(page("1")).rejects.toThrow("NOT_FOUND");
    }
  });

  it("is read from the chain on every request, and is a frame's contents: no link picture, no place in a search engine", () => {
    expect(wordPage.dynamic).toBe("force-dynamic");
    for (const m of [wordPage.metadata, letterPage.metadata]) {
      expect(m.robots).toEqual({ index: false, follow: false });
      expect(m.openGraph).toBeNull();
      expect(m.twitter).toBeNull();
    }
  });

  it("the page and the metadata route read a word with ONE reader, so they cannot disagree", () => {
    const route = code("src/app/api/word/[id]/route.ts");
    expect(route).toContain("await readWord(");
    expect(route).not.toMatch(/multicall|loadSets|cardNumberOf/);
    const live = code("src/app/w/[id]/page.tsx");
    expect(live).toContain("await readWord(");
    expect(live).not.toMatch(/multicall|loadSets|cardNumberOf|searchParams/);
  });
});

describe("a letter's live page (/l/{id})", () => {
  it("is made for all 52 letters when the game is built", () => {
    expect(letterPage.generateStaticParams()).toEqual(Array.from({ length: 52 }, (_, id) => ({ id: String(id) })));
  });

  it("is the letter's own character on the paper its picture stands on", async () => {
    const q = renderToStaticMarkup(await letter("16"));
    expect(q).toContain('class="live live-paper"');
    expect(q).toContain('<h1 class="sr-only">lowercase q</h1>');
    expect(q).toContain('class="live-letter"');
    // the paper is the picture's own ground, drawn three times as wide (globals.css, .live-paper)
    expect(q).toContain(svgDataUri(paperField(1000, 3)).slice(0, 80).replace(/&/g, "&amp;"));
    expect(renderToStaticMarkup(await letter("42"))).toContain('<h1 class="sr-only">UPPERCASE Q</h1>');
    // the id as ERC-1155 writes it reads too; anything that is no letter is a 404
    expect(renderToStaticMarkup(await letter((16).toString(16).padStart(64, "0")))).toContain("lowercase q");
    await expect(letter("52")).rejects.toThrow("NOT_FOUND");
    await expect(letter("q")).rejects.toThrow("NOT_FOUND");
  });

  it("is alive as a letter at rest is in the game: the rig itself, filling its box", () => {
    const src = read("src/components/live/LiveLetter.tsx");
    expect(src).toMatch(/<TileCharacter [^>]*state="idle"[^>]* fluid \/>/);
    expect(src).toContain("useWordLife(row, !reduced);");
    expect(src).toContain("useGaze(row, !reduced);");
  });

  it("the paper is one drawing: a letter's picture is the same ground, no wider than itself", () => {
    expect(paperField(3000, 1)).toBe(paperMedal(3000));
    const wide = paperField(1000, 3);
    expect(wide).toContain('viewBox="0 0 3000 3000"');
    // the medallion is measured on the letter's own square and stands in the middle of the wider paper
    expect(wide).toContain('<circle cx="1500" cy="1500" r="408"');
  });
});

describe("the layout is the still picture's, measured on the frame (globals.css)", () => {
  it("a word's card takes the share of the frame it takes of its still, or what the frame's height allows", () => {
    expect(LIVE_CARD_SHARE).toBe(0.88);
    // app/s/[text]/card: `cardW = Math.round(SQUARE * 0.88)`
    expect(read("src/app/s/[text]/card/route.tsx")).toContain("Math.round(SQUARE * 0.88)");
    const byHeight = ((LIVE_CARD_SHARE * 100 * 16) / 9).toFixed(2);
    expect(rule(".live-card")).toContain(`width: min(${LIVE_CARD_SHARE * 100}vw, ${byHeight}vh)`);
    expect(rule(".live")).toContain("position: fixed; inset: 0;");
    expect(rule(".live-table")).toContain("background-size: cover");
  });

  it("a letter takes the share of the frame's shorter side it takes of its still, on paper three times that side", () => {
    const share = (LETTER_PICTURE_TILE / LETTER_PICTURE) * 100;
    expect(share).toBe(46);
    expect(rule(".live-letter")).toContain(`width: min(${share}vw, ${share}vh)`);
    expect(rule(".live-paper")).toContain("background-size: min(300vw, 300vh)");
    expect(read("src/app/l/[id]/page.tsx")).toMatch(/const SPREAD = 3;/);
  });
});

describe("the rules of a sandboxed frame", () => {
  // A marketplace's frame gives a page no origin: storage and cookies throw there, and a font is
  // refused unless its answer gives leave. (Vercel gives every static file that leave by its own
  // default, for every origin: the rule below is what a host without that default needs, and it
  // closes nothing. next.config.mjs says so.)
  const LIVE = [
    "src/components/live/LiveWordCard.tsx",
    "src/components/live/LiveLetter.tsx",
    "src/app/w/[id]/page.tsx",
    "src/app/l/[id]/page.tsx",
    "src/components/cards/CardTurn.tsx",
    "src/components/cards/useCardLight.ts",
    "src/components/scenes/SceneFrame.tsx",
    "src/components/scenes/useLinesBitmap.ts",
    "src/components/game/TileCharacter.tsx",
    "src/components/game/TileFinish.tsx",
  ];

  it("nothing a live page runs keeps anything in the browser", () => {
    for (const f of LIVE) expect(read(f), f).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB/);
  });

  it("a live page carries none of the game's own state: its turn is the card's, with the game left out", () => {
    for (const f of ["src/components/live/LiveWordCard.tsx", "src/components/live/LiveLetter.tsx", "src/components/cards/CardTurn.tsx"]) {
      const imports = [...read(f).matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      for (const from of imports) expect(from, `${f} imports ${from}`).not.toMatch(/game\/state|CardBack|SceneCard|wagmi|react-query|useGame|useCardFacts/);
    }
  });

  it("the app's own rule gives the fonts' leave to a page with no origin, and to nothing else", async () => {
    const config = (await import("../next.config.mjs")).default as { headers: () => Promise<{ source: string; has?: { type: string; key: string; value: string }[]; headers: { key: string; value: string }[] }[]> };
    const rules = (await config.headers()).filter((r) => r.source === "/fonts/:path*");
    const leave = rules.filter((r) => r.headers.some((h) => h.key === "Access-Control-Allow-Origin"));
    expect(leave).toHaveLength(1);
    expect(leave[0].has).toEqual([{ type: "header", key: "origin", value: "null" }]);
    expect(leave[0].headers).toEqual([{ key: "Access-Control-Allow-Origin", value: "null" }]);
    // every answer says it depends on who asked, so a cache never hands one request the other's
    expect(rules.some((r) => !r.has && r.headers.some((h) => h.key === "Vary" && h.value === "Origin"))).toBe(true);
    // and no rule of the app's own opens anything to every site (what the host adds is the host's)
    expect(JSON.stringify(await config.headers())).not.toContain('"*"');
  });
});
