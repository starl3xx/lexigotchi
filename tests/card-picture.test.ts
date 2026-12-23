/**
 * A word's share picture (`/s/<word>/card`, decisions.md #34): the card on a table in X's and
 * Farcaster's shapes, the card's front alone for the share video, and a number that only the chain
 * can put on it.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// These tests are about a network with no contracts (tests/helpers/practiceRegistry).
vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));

const chain = vi.hoisted(() => ({ deployed: false, waited: [] as string[], numberOf: vi.fn(async (_word: string): Promise<number | null> => null), levelOf: vi.fn(async (_word: string, _hint?: number | null): Promise<number | null> => 0) }));
vi.mock("@/lib/onchain/addresses", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/addresses")>()), isSuiteDeployed: () => chain.deployed }));
// "soon" answers within a moment or not at all (a crawler waits); the plain reads wait for the chain
vi.mock("@/lib/onchain/cardNumbers", () => ({ cardNumberSoon: chain.numberOf, cardNumberOf: async (word: string) => (chain.waited.push(`number:${word}`), chain.numberOf(word)) }));
vi.mock("@/lib/onchain/cardLevel", () => ({ cardLevelSoon: chain.levelOf, cardLevelOf: async (word: string, hint: number | null) => (chain.waited.push(`level:${word}`), chain.levelOf(word, hint)) }));
// whether the word is in its case: the server's answer (decisions.md #110), none by default
const casing = vi.hoisted(() => ({ caseSoon: vi.fn(async (_word: string): Promise<{ known: boolean; since: Date | null; day: string | null }> => ({ known: true, since: null, day: null })) }));
vi.mock("@/lib/shop/caseSoon", () => ({ NOT_CASED: { known: true, since: null, day: null }, CASE_VIDEO_WAIT_MS: 6000, caseSoon: casing.caseSoon }));

const { GET } = await import("@/app/s/[text]/card/route");
const { caseFit } = await import("@/lib/cardArt/caseArt");
const sharp = (await import("sharp")).default;

const get = (text: string, query = "") => GET(new Request(`https://lexigotchi.test/s/${text}/card${query}`), { params: Promise.resolve({ text }) });
/** A PNG's width and height, from its header. */
async function size(res: Response): Promise<[number, number]> {
  const b = Buffer.from(await res.arrayBuffer());
  expect(b.subarray(1, 4).toString("latin1")).toBe("PNG");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
const LONG = /max-age=86400, s-maxage=604800/;
const SHORT = /max-age=300, s-maxage=300/;

beforeEach(() => {
  chain.deployed = false;
  chain.numberOf.mockReset();
  chain.numberOf.mockResolvedValue(null);
  chain.levelOf.mockReset();
  chain.levelOf.mockResolvedValue(0);
  chain.waited = [];
  casing.caseSoon.mockReset();
  casing.caseSoon.mockResolvedValue({ known: true, since: null, day: null });
});
const CASED = { known: true, since: new Date("2026-12-02T15:00:00Z"), day: "20261202" };
const bytes = async (res: Response) => Buffer.from(await res.arrayBuffer());

describe("a word's share picture", () => {
  it("draws the NFT's square picture: the card on the table, 2048 by 2048 (decisions.md #73)", async () => {
    chain.deployed = true;
    const res = await get("JAZZY", "?square=1");
    expect(res.status).toBe(200);
    expect(await size(res)).toEqual([2048, 2048]);
    // It waits for the chain's number and stage, as the metadata did (Bugbot on #360): never the
    // quick read a crawler's card takes, since a marketplace keeps the first picture it is given.
    expect(chain.waited).toEqual(expect.arrayContaining(["number:JAZZY", "level:JAZZY"]));
  }, 30_000);

  it("draws only dictionary words and the house cards", async () => {
    expect((await get("zzzzz")).status).toBe(404);
    expect((await get("CR4NE")).status).toBe(404);
  });

  it("is X's shape by default, Farcaster's on request, and the card's own for its front alone", async () => {
    expect(await size(await get("CRAne"))).toEqual([1200, 630]);
    expect(await size(await get("CRAne", "?ratio=3x2&scene=trophy"))).toEqual([1200, 800]);
    expect(await size(await get("CRAne", "?face=1&scene=spring"))).toEqual([1200, 675]);
    // the front alone is never the tall table, whatever else the link says
    expect(await size(await get("CRAne", "?face=1&ratio=3x2&saved=1"))).toEqual([1200, 675]);
    // the front without its letters, for the share video's living ones: the same shape
    expect(await size(await get("CRAne", "?face=1&letters=0&scene=spring"))).toEqual([1200, 675]);
  }, 30_000);

  it("draws a link to a retired scene, and one with no scene at all", async () => {
    expect((await get("tease", "?scene=winter")).status).toBe(200);
    expect((await get("tease")).status).toBe(200);
  }, 30_000);

  it("asks the chain for the number, by the word alone: nothing in the link can number a card", async () => {
    chain.deployed = true;
    chain.numberOf.mockResolvedValue(20);
    await get("CRAne", "?number=1&no=0001&n=1");
    expect(chain.numberOf).toHaveBeenCalledTimes(1);
    expect(chain.numberOf).toHaveBeenCalledWith("CRANE");
  }, 30_000);

  it("gives a house card no rarity and no number: it never asks", async () => {
    chain.deployed = true;
    expect((await get("HEYOO", "?saved=1")).status).toBe(200);
    expect(chain.numberOf).not.toHaveBeenCalled();
  }, 30_000);

  it("keeps a finished picture for a week, and one still waiting for its number for minutes", async () => {
    // the practice game and a not-yet-deployed network have no numbers to wait for
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(LONG);
    chain.deployed = true;
    chain.numberOf.mockResolvedValue(20);
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(LONG);
    chain.numberOf.mockResolvedValue(null); // made a moment ago
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(SHORT);
    // a house card has no number to wait for
    expect((await get("HEYOO")).headers.get("cache-control")).toMatch(LONG);
  }, 60_000);

  it("asks the chain for the word's stage, by the word alone: nothing in the link can gild a card", async () => {
    chain.deployed = true;
    chain.numberOf.mockResolvedValue(20);
    const res = await get("CRAne", "?g=5&gild=5&level=5");
    expect(chain.levelOf).toHaveBeenCalledTimes(1);
    // the stage the address names goes along only as a reason to read the chain again (cardLevel)
    expect(chain.levelOf).toHaveBeenCalledWith("CRANE", 5);
    // what is drawn is the chain's stage (none here), so this address does not name it: kept for minutes
    expect(res.headers.get("cache-control")).toMatch(SHORT);
    // a house card has no stage, and before the game is deployed there is none to read
    chain.levelOf.mockClear();
    await get("HEYOO", "?g=5");
    chain.deployed = false;
    await get("CRAne", "?g=5");
    expect(chain.levelOf).not.toHaveBeenCalled();
  }, 60_000);

  it("the video's front waits for the chain as its back does, so the two faces of one video can't disagree; a crawler's picture doesn't wait", async () => {
    chain.deployed = true;
    chain.numberOf.mockResolvedValue(20);
    chain.levelOf.mockResolvedValue(3);
    await get("CRAne", "?face=1&g=3");
    expect(chain.waited).toEqual(["number:CRANE", "level:CRANE"]);
    chain.waited = [];
    await get("CRAne", "?g=3");
    await get("CRAne", "?ratio=3x2&saved=1");
    expect(chain.waited).toEqual([]);
  }, 60_000);

  it("keeps a gilded picture for a week only at the address that names its stage", async () => {
    chain.deployed = true;
    chain.numberOf.mockResolvedValue(20);
    chain.levelOf.mockResolvedValue(4);
    expect((await get("CRAne", "?g=4")).headers.get("cache-control")).toMatch(LONG);
    // an old link to a word that has since ascended, and an address that names another stage
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(SHORT);
    expect((await get("CRAne", "?g=5")).headers.get("cache-control")).toMatch(SHORT);
    // a word that is not ascended, at an address that says it is
    chain.levelOf.mockResolvedValue(0);
    expect((await get("CRAne", "?g=3")).headers.get("cache-control")).toMatch(SHORT);
    // the stage could not be read in time: drawn without gilding, and asked again soon
    chain.levelOf.mockResolvedValue(null);
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(SHORT);
  }, 60_000);
});

describe("a word in its Collector's case (decisions.md #110)", () => {
  /** The colour at a point of a picture. */
  async function at(png: Buffer, x: number, y: number): Promise<[number, number, number]> {
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    const i = (y * info.width + x) * info.channels;
    return [data[i], data[i + 1], data[i + 2]];
  }

  it("is drawn in its case only when the server says it is in one, never because a link says so", async () => {
    const bare = await bytes(await get("CRAne", "?scene=stage"));
    // an address that names a case, for a word the server says is in none: the bare card
    expect((await bytes(await get("CRAne", "?scene=stage&k=20261202"))).equals(bare)).toBe(true);
    expect(casing.caseSoon).toHaveBeenCalledWith("CRANE");
    // the server says it is in its case
    casing.caseSoon.mockResolvedValue(CASED);
    const cased = await bytes(await get("CRAne", "?scene=stage&k=20261202"));
    expect(cased.equals(bare)).toBe(false);
    // the middle of the sticker is the sticker's paper, where the bare picture has the card's own art
    const { x, y, g } = caseFit(1200, 630);
    const [r, gr, b] = await at(cased, x + g.label.x + Math.round(g.label.w / 2), y + g.label.y + Math.round(g.label.h / 2));
    expect([r, gr, b].map((c, i) => Math.abs(c - [0xfc, 0xf7, 0xea][i]) <= 3)).toEqual([true, true, true]);
    // a read that failed draws the bare card
    casing.caseSoon.mockResolvedValue({ known: false, since: null, day: null });
    expect((await bytes(await get("CRAne", "?scene=stage&k=20261202"))).equals(bare)).toBe(true);
  }, 120_000);

  it("is drawn in its case on a link's picture and a saved one, in X's and Farcaster's shapes", async () => {
    casing.caseSoon.mockResolvedValue(CASED);
    expect(await size(await get("CRAne", "?k=20261202"))).toEqual([1200, 630]);
    expect(await size(await get("CRAne", "?ratio=3x2&k=20261202"))).toEqual([1200, 800]);
    expect(await size(await get("CRAne", "?saved=1&ground=light&k=20261202"))).toEqual([1920, 1080]);
    expect(await size(await get("CRAne", "?saved=1&ratio=3x2&k=20261202"))).toEqual([1920, 1280]);
  }, 60_000);

  it("never on the NFT's square or the video's front: they never ask, and are drawn as they always were", async () => {
    chain.deployed = true;
    chain.numberOf.mockResolvedValue(20);
    const before = await Promise.all(["?square=1", "?face=1", "?face=1&letters=0"].map(async (q) => bytes(await get("JAZZY", q))));
    casing.caseSoon.mockResolvedValue(CASED);
    const after = await Promise.all(["?square=1&k=20261202", "?face=1&k=20261202", "?face=1&letters=0&k=20261202"].map(async (q) => get("JAZZY", q)));
    expect(casing.caseSoon).not.toHaveBeenCalled();
    for (let i = 0; i < after.length; i++) {
      // a `k` they never carry is not theirs to compare: kept for a week as before
      expect(after[i].headers.get("cache-control")).toMatch(LONG);
      expect((await bytes(after[i])).equals(before[i])).toBe(true);
    }
    // a house card has no case either
    await get("HEYOO", "?saved=1");
    expect(casing.caseSoon).not.toHaveBeenCalled();
  }, 120_000);

  it("is kept for a week only at the address that names the day it went in its case", async () => {
    casing.caseSoon.mockResolvedValue(CASED);
    expect((await get("CRAne", "?k=20261202")).headers.get("cache-control")).toMatch(LONG);
    // a link from before it went in, and one naming another day
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(SHORT);
    expect((await get("CRAne", "?k=20261130")).headers.get("cache-control")).toMatch(SHORT);
    // out of its case again: a link from while it was in one is asked for again soon
    casing.caseSoon.mockResolvedValue({ known: true, since: null, day: null });
    expect((await get("CRAne", "?k=20261202")).headers.get("cache-control")).toMatch(SHORT);
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(LONG);
    // the case couldn't be read in time: drawn bare, and asked for again soon
    casing.caseSoon.mockResolvedValue({ known: false, since: null, day: null });
    expect((await get("CRAne")).headers.get("cache-control")).toMatch(SHORT);
  }, 60_000);
});

