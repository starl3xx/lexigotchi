/**
 * The X post's video pictures (decisions.md #132): the card's front (`/s/<word>/card?face=1&x=1`)
 * and its back (`/s/<word>/back?x=1`) read every fact whole or answer 503, and the back names no
 * player. X keeps a post for good, so a failed read is never drawn as "none" there.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WordStory } from "@/lib/cardFacts";

const FINDER = "0x00000000000000000000000000000000000000c3";
const STORY: WordStory = { claims: [{ owner: FINDER, at: 1_794_000_000 }], transfers: [{ from: "0x0000000000000000000000000000000000000000", to: FINDER, at: 1_794_000_000 }] };

const chain = vi.hoisted(() => ({
  deployed: true,
  setsKnown: true,
  number: 40 as number | null | undefined,
  level: 1 as number | null,
  storyFails: false,
  faces: [] as string[][],
}));
vi.mock("@/lib/onchain/addresses", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/addresses")>()), isSuiteDeployed: () => chain.deployed }));
vi.mock("@/lib/onchain/cardNumbers", () => ({
  cardNumberRead: async () => chain.number,
  cardNumberOf: async () => chain.number ?? null,
  cardNumberSoon: async () => chain.number ?? null,
}));
vi.mock("@/lib/onchain/cardLevel", () => ({ cardLevelOf: async () => chain.level, cardLevelSoon: async () => chain.level }));
vi.mock("@/lib/onchain/wordStory", () => ({ readWordStory: async () => (chain.storyFails ? Promise.reject(new Error("rpc")) : STORY) }));
vi.mock("@/lib/profile/faces", () => ({
  playerFaces: async (wallets: string[]) => (chain.faces.push(wallets), { accountFor: new Map(), profiles: { [FINDER]: { username: "starl3xx", pfpUrl: null } } }),
}));
vi.mock("@/lib/worldSnapshot", () => ({ worldSoon: async () => null }));
vi.mock("@/lib/onchain/reads", () => ({ readGameParams: async () => null }));
vi.mock("@/lib/db/walletLinks", () => ({ accountWallets: async (a: string) => ({ account: a, wallets: [] }) }));
vi.mock("@/lib/sets/pageHidden", () => ({ hiddenFromPages: async () => false }));
vi.mock("@/lib/sets/server", () => ({ loadSets: async () => ({ sets: [] }) }));
vi.mock("@/lib/shop/caseSoon", () => ({ NOT_CASED: { known: true, since: null, day: null }, CASE_VIDEO_WAIT_MS: 6000, caseSoon: async () => ({ known: true, since: null, day: null }) }));
vi.mock("@/lib/raritySoon", async (orig) => {
  const { NO_COLLAB } = await import("@/lib/rarity");
  return {
    ...(await orig<typeof import("@/lib/raritySoon")>()),
    collabSoonRead: async () => ({ looks: NO_COLLAB, known: chain.setsKnown }),
    collabSoon: async () => NO_COLLAB,
  };
});

const card = (await import("@/app/s/[text]/card/route")).GET;
const back = (await import("@/app/s/[text]/back/route")).GET;
const front = (query: string) => card(new Request(`https://lexigotchi.test/s/crane/card?face=1&v=1${query}`), { params: Promise.resolve({ text: "crane" }) });
const backOf = (query: string) => back(new Request(`https://lexigotchi.test/s/crane/back?v=1${query}`), { params: Promise.resolve({ text: "crane" }) });

/** A 200 whose bytes are a PNG: the picture streams, so it is only drawn when it is read. */
async function drawn(res: Response) {
  expect(res.status).toBe(200);
  expect([...new Uint8Array((await res.arrayBuffer()).slice(0, 4))]).toEqual([137, 80, 78, 71]);
}

beforeEach(() => {
  Object.assign(chain, { deployed: true, setsKnown: true, number: 40, level: 1, storyFails: false, faces: [] });
});

describe("the front, x=1", () => {
  it("draws when every fact is read, a word with no number yet included", async () => {
    await drawn(await front("&x=1"));
    chain.number = null;
    await drawn(await front("&x=1&letters=0"));
  }, 60_000);

  it("answers 503, kept by nobody, when the sets, the number, or the stage couldn't be read", async () => {
    for (const [what, set] of [
      ["the sets", () => (chain.setsKnown = false)],
      ["the number", () => (chain.number = undefined)],
      ["the stage", () => (chain.level = null)],
    ] as const) {
      Object.assign(chain, { setsKnown: true, number: 40, level: 1 });
      set();
      const res = await front("&x=1&letters=0");
      expect(res.status).toBe(503);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.text()).toContain(what);
    }
  }, 60_000);

  it("leaves the player's own video as it was: without x=1 a failed read still draws", async () => {
    chain.number = undefined;
    chain.setsKnown = false;
    await drawn(await front("&letters=0"));
  }, 60_000);
});

describe("the back, x=1", () => {
  it("names no player: the finder isn't even looked up", async () => {
    await drawn(await backOf("&x=1"));
    expect(chain.faces).toEqual([]);
    // the player's own back still says who found it
    await drawn(await backOf("&g=2"));
    expect(chain.faces).toEqual([[FINDER]]);
  }, 60_000);

  it("answers 503 when the sets, the number, the story, or the stage couldn't be read", async () => {
    for (const [what, set] of [
      ["the sets", () => (chain.setsKnown = false)],
      ["the number or the story", () => (chain.number = undefined)],
      ["the number or the story", () => (chain.storyFails = true)],
      ["the stage", () => (chain.level = null)],
    ] as const) {
      Object.assign(chain, { setsKnown: true, number: 40, level: 1, storyFails: false });
      set();
      const res = await backOf("&x=1&g=3");
      expect(res.status).toBe(503);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.text()).toContain(what);
    }
  }, 60_000);
});
