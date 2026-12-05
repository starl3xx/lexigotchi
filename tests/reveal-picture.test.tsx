/**
 * The daily reveal's picture on X (lib/revealPicture's words, app/_og/revealPicture's drawing;
 * decisions.md #129): the day's word as its card beside a tag with the day and the jackpot. The
 * guards are the point: no player named, a held-back day's card face down with nothing of the word
 * on it, an unread jackpot left out, "test $WORD" on a test network, and every amount fits.
 */
import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NO_LOOKS } from "@/lib/collabLook";

const reads = vi.hoisted(() => ({ setsKnown: true, number: null as number | null | undefined, level: 0 as number | null, deployed: true }));
vi.mock("@/lib/raritySoon", async (orig) => ({ ...(await orig<typeof import("@/lib/raritySoon")>()), collabSoonRead: async () => ({ looks: NO_LOOKS, known: reads.setsKnown }) }));
vi.mock("@/lib/onchain/cardNumbers", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/cardNumbers")>()), cardNumberRead: async () => reads.number }));
vi.mock("@/lib/onchain/cardLevel", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/cardLevel")>()), cardLevelOf: async () => reads.level }));
vi.mock("@/lib/onchain/addresses", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/addresses")>()), isSuiteDeployed: () => reads.deployed }));

const { revealDate, revealPictureText } = await import("@/lib/revealPicture");
const { REVEAL_H, REVEAL_W, RevealFactsUnread, drawRevealPicture, figureEms } = await import("@/app/_og/revealPicture");

const DEC_5 = 20_792; // 2026-12-05, a Saturday

describe("the tag's words", () => {
  it("names the chain day in UTC", () => {
    expect(revealDate(DEC_5)).toBe("Sat, Dec 5");
    expect(revealDate(0)).toBe("Thu, Jan 1");
  });

  it("says the jackpot rolled over, and to what, with the word's card", () => {
    expect(revealPictureText({ word: "VANES", winner: null }, 213_400_000, DEC_5, true)).toEqual({
      word: "VANES",
      tag: { kicker: "Today’s word", date: "Sat, Dec 5", what: "Rolled over to", amount: "213.40M", unit: "test $WORD" },
      alt: "The Lexigotchi card for VANES beside a tag: today’s word, Sat, Dec 5. Rolled over to 213.40M test $WORD.",
    });
  });

  it("says a player won, never who, and the amount they won", () => {
    const t = revealPictureText({ word: "CRANE", winner: { name: "ann", amount: 221_650_000, address: "0xaa" } }, 5_000_000, DEC_5, false)!;
    expect(t.tag).toMatchObject({ what: "A player won", amount: "221.65M", unit: "$WORD" });
    expect(t.alt).toBe("The Lexigotchi card for CRANE beside a tag: today’s word, Sat, Dec 5. A player won 221.65M $WORD.");
    expect(JSON.stringify(t)).not.toMatch(/ann|0xaa/);
  });

  it("names no word on a held-back day: the card lies face down", () => {
    const t = revealPictureText({ word: null, winner: null, held: true }, 213_400_000, DEC_5, false)!;
    expect(t.word).toBeNull();
    expect(t.alt).toBe("A Lexigotchi card lying face down beside a tag: today’s word, Sat, Dec 5, is part of an upcoming themed set. Rolled over to 213.40M $WORD.");
  });

  it("leaves an unread jackpot out, and makes nothing when the word is unread", () => {
    const t = revealPictureText({ word: "VANES", winner: null }, null, DEC_5, false)!;
    expect(t.tag).toMatchObject({ what: null, amount: null });
    expect(t.alt).toBe("The Lexigotchi card for VANES beside a tag: today’s word, Sat, Dec 5.");
    expect(revealPictureText({ word: null, winner: null }, 213_400_000, DEC_5, false)).toBeNull();
  });

  it("keeps to the house rules", () => {
    const all = [
      revealPictureText({ word: "VANES", winner: null }, 213_400_000, DEC_5, true)!,
      revealPictureText({ word: "CRANE", winner: { name: "ann", amount: 5 } }, 5, DEC_5, true)!,
      revealPictureText({ word: null, winner: null, held: true }, 5, DEC_5, true)!,
    ];
    for (const t of all) expect(JSON.stringify(t)).not.toMatch(/—|'|\$\d|draw\b|hungry|so close|almost/);
  });
});

describe("the picture", () => {
  const png = async (t: ReturnType<typeof revealPictureText>) => sharp(Buffer.from(await drawRevealPicture(t!)));

  it("is a 1920 by 1080 PNG for a rolled-over day, a win, a held-back day, and the biggest amount", async () => {
    for (const t of [
      revealPictureText({ word: "VANES", winner: null }, 213_400_000, DEC_5, true),
      revealPictureText({ word: "CRANE", winner: { name: "ann", amount: 221_650_000 } }, 5_000_000, DEC_5, false),
      revealPictureText({ word: null, winner: null, held: true }, 999_999_999_999, DEC_5, true),
      revealPictureText({ word: "VANES", winner: null }, null, DEC_5, false),
    ]) {
      const meta = await (await png(t)).metadata();
      expect(meta).toMatchObject({ format: "png", width: REVEAL_W, height: REVEAL_H });
    }
  }, 60_000);

  it("draws nothing from a read that failed, so X never keeps a guess (Bugbot on #594)", async () => {
    const t = revealPictureText({ word: "VANES", winner: null }, 213_400_000, DEC_5, true)!;
    for (const [what, set] of [
      ["look (the sets)", () => (reads.setsKnown = false)],
      ["number", () => (reads.number = undefined)],
      ["gilding", () => (reads.level = null)],
    ] as const) {
      Object.assign(reads, { setsKnown: true, number: null, level: 0, deployed: true });
      set();
      await expect(drawRevealPicture(t)).rejects.toThrow(new RevealFactsUnread(what));
    }
    // a word with no number yet, and an undeployed game, are answers, not failures
    Object.assign(reads, { setsKnown: true, number: null, level: 0, deployed: false });
    await expect(drawRevealPicture(t)).resolves.toBeInstanceOf(ArrayBuffer);
    // a held-back day reads nothing about its word
    reads.setsKnown = false;
    await expect(drawRevealPicture(revealPictureText({ word: null, winner: null, held: true }, 5, DEC_5, true)!)).resolves.toBeInstanceOf(ArrayBuffer);
    Object.assign(reads, { setsKnown: true, number: null, level: 0, deployed: true });
  }, 60_000);

  it("measures an amount by the serif's own widths, so the longest one fits its tag", () => {
    // Source Serif 4 Bold, from the font file: a figure is 0.569 em, "." 0.312, M 0.925
    expect(figureEms("213.40M")).toBeCloseTo(5 * 0.569 + 0.312 + 0.925, 5);
    expect(figureEms("1000.00B")).toBeCloseTo(6 * 0.569 + 0.312 + 0.686, 5);
  });

  it("draws the held-back card from nothing of the word: no word and no rarity can reach it", () => {
    const src = readFileSync(join(__dirname, "../src/app/_og/revealPicture.tsx"), "utf8");
    expect(src).toMatch(/export function faceDownCard\(cardW: number\)/);
    expect(src).toContain('materialPlate("common")');
  });
});
