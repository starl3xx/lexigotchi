/**
 * The letters' and the collections' metadata (decisions.md #73): what a marketplace reads about a
 * letter (`Letters.uri`, `{id}` as 64 hex digits) and about each collection (`contractURI()`,
 * ERC-7572). Every trait is a lasting one: a letter id never changes what it is.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LETTER_IDS, LETTER_LOOK, letterMetadata, letterPicturePath, parseLetterId } from "@/lib/letterMetadata";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const chain = vi.hoisted(() => ({ down: false, caps: new Map<number, number>() }));
vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  getPublicClient: () => ({
    readContract: async ({ functionName, args }: { functionName: string; args: [bigint] }) => {
      if (chain.down) throw new Error("rpc down");
      if (functionName !== "cap") throw new Error(`unexpected read ${functionName}`);
      return chain.caps.get(Number(args[0])) ?? 0;
    },
  }),
}));

const SITE = "https://game.example";
const hex = (n: number) => n.toString(16).padStart(64, "0");
const trait = (m: { attributes: { trait_type: string; value: unknown }[] }, name: string) => m.attributes.find((a) => a.trait_type === name)?.value;

describe("a letter's id", () => {
  it("reads ERC-1155's {id} (64 lowercase hex digits) and plain decimals, 0..51 only", () => {
    expect(parseLetterId(hex(0))).toBe(0);
    expect(parseLetterId(hex(51))).toBe(51);
    expect(parseLetterId(hex(52))).toBeNull();
    expect(parseLetterId("16")).toBe(16);
    expect(parseLetterId("52")).toBeNull();
    expect(parseLetterId(hex(42).toUpperCase())).toBeNull(); // the standard's hex is lowercase ("2A", not "2a")
    expect(parseLetterId("0x10")).toBeNull();
    expect(parseLetterId("")).toBeNull();
    expect(LETTER_IDS).toBe(52);
  });
});

describe("a letter's metadata", () => {
  it("names a lowercase q and an UPPERCASE Q, with lasting traits", () => {
    const q = letterMetadata(16, 690, SITE);
    expect(q.name).toBe("q");
    expect(q.image).toBe(`https://game.example/l/16/card?look=${LETTER_LOOK}`);
    expect(trait(q, "Letter")).toBe("Q");
    expect(trait(q, "Case")).toBe("lowercase");
    expect(trait(q, "Grail")).toBe("Yes");
    expect(trait(q, "Points")).toBe(10);
    expect(trait(q, "Supply cap")).toBe(690);
    expect(typeof trait(q, "In words")).toBe("number");
    expect(String(trait(q, "Mint odds"))).toMatch(/%$/);
    expect(q.description).toContain("grail");
    const Q = letterMetadata(42, 690, SITE);
    expect(Q.name).toBe("Q");
    expect(trait(Q, "Case")).toBe("UPPERCASE");
    expect(Q.image).toBe(`https://game.example/l/42/card?look=${LETTER_LOOK}`);
    // the picture's address names its OWN look, never the word cards': a card's look changing must
    // not move 52 pictures that did not change
    expect(letterPicturePath(42)).toBe(`/l/42/card?look=${LETTER_LOOK}`);
    expect(letterPicturePath(42, 9)).toBe("/l/42/card?look=9");
    // the letter's live page (lib/nftCard), by its id
    expect(q.animation_url).toBe("https://game.example/l/16");
    expect(Q.animation_url).toBe("https://game.example/l/42");
    const e = letterMetadata(4, 100, SITE);
    expect(trait(e, "Grail")).toBe("No");
    expect(e.description).not.toContain("grail");
  });
});

describe("GET /api/letter/{id}", () => {
  const get = async (id: string) => {
    const { GET } = await import("@/app/api/letter/[id]/route");
    const res = await GET(new Request(`http://localhost/api/letter/${id}`), { params: Promise.resolve({ id }) });
    return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control"), cors: res.headers.get("access-control-allow-origin") };
  };
  beforeEach(() => {
    vi.resetModules();
    chain.down = false;
    chain.caps = new Map([[16, 690]]);
  });

  it("answers the id a marketplace substitutes, with the cap the chain holds, open to any reader", async () => {
    const r = await get(hex(42)); // UPPERCASE Q: the cap is the letter's (id % 26)
    expect(r.status).toBe(200);
    expect(r.body.name).toBe("Q");
    expect(trait(r.body, "Supply cap")).toBe(690);
    expect(r.cors).toBe("*");
    expect(r.cache).toMatch(/s-maxage=3600/);
  });
  it("is a 404 for anything that isn't a letter, and a 503 (never a guessed cap) when the chain can't be read", async () => {
    expect((await get(hex(52))).status).toBe(404);
    expect((await get("abc")).status).toBe(404);
    chain.down = true;
    const r = await get(hex(16));
    expect(r.status).toBe(503);
    expect(r.cache).toBe("no-store");
  });
});

describe("a letter's picture (/l/{id}/card)", () => {
  it("is the letter's character on the game's paper, 3000 by 3000, and a 404 for anything else", async () => {
    const { GET } = await import("@/app/l/[id]/card/route");
    const res = await GET(new Request("http://localhost/l/42/card"), { params: Promise.resolve({ id: "42" }) });
    expect(res.status).toBe(200);
    const b = Buffer.from(await res.arrayBuffer());
    expect(b.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([3000, 3000]);
    expect(res.headers.get("cache-control")).toMatch(/s-maxage=604800/);
    expect((await GET(new Request("http://localhost/l/52/card"), { params: Promise.resolve({ id: "52" }) })).status).toBe(404);
  }, 30_000);
});

describe("GET /api/collection/{name} (ERC-7572)", () => {
  const get = async (name: string) => {
    const { GET } = await import("@/app/api/collection/[name]/route");
    const res = await GET(new Request(`http://localhost/api/collection/${name}`), { params: Promise.resolve({ name }) });
    return { status: res.status, body: await res.json() };
  };
  it("names each collection as its contract does, with a picture and the game's link", async () => {
    const w = await get("words");
    expect(w.status).toBe(200);
    expect(w.body).toMatchObject({ name: "Lexigotchi Words", symbol: "LEXIWORD" });
    const l = await get("letters");
    expect(l.body).toMatchObject({ name: "Lexigotchi Letters", symbol: "LEXILETTER" });
    // each names its own picture and banner (tests/collection-art.test.tsx holds the files)
    for (const [body, name] of [[w.body, "words"], [l.body, "letters"]] as const) {
      expect(body.image).toMatch(new RegExp(`/brand/collection/${name}-\\d+\\.png$`));
      expect(body.banner_image).toMatch(new RegExp(`/brand/collection/${name}-banner-\\d+\\.png$`));
      expect(body.external_link).toMatch(/^https:\/\//);
    }
    expect((await get("shop")).status).toBe(404);
  });
});
