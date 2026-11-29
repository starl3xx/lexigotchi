/**
 * ERC-1155 Shop Cosmetics: live `balanceOfBatch` wardrobe reader, token metadata (`/api/cosmetic/{id}`),
 * ERC-7572 collection metadata (`/api/collection/cosmetics`), and ABI surface.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cosmeticMetadata, GIFT_COSMETIC_ID_START, giftedCosmeticScenes, parseCosmeticId } from "@/lib/cosmeticMetadata";
import { cosmeticsAbi } from "@/lib/onchain/abis";
import type { ItemMeta } from "@/lib/shop/rules";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const state = vi.hoisted(() => ({
  shop: "0x00000000000000000000000000000000000000aa" as `0x${string}` | null,
  cosmetics: "0x00000000000000000000000000000000000000cc" as `0x${string}` | null,
  itemCount: 3,
  items: new Map<number, { maxSupply: number }>([[1, { maxSupply: 25 }], [2, { maxSupply: 0 }]]),
  totalSupplies: new Map<number, bigint>(),
  balances: new Map<string, bigint>(),
  rpcDown: false,
  dbDown: false,
  meta: new Map<number, ItemMeta>([
    [1, { name: "Outer Space", kind: "scene", art: "space" }],
    [2, { name: "Plastic Case", kind: "case", art: null }],
  ]),
  dbWardrobe: [{ itemId: 1, count: 1, firstAt: new Date(1_700_000_000_000) }],
}));

vi.mock("@/lib/onchain/addresses", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/addresses")>()),
  shopAddress: () => state.shop,
  cosmeticsAddress: () => state.cosmetics,
}));

vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  getPublicClient: () => ({
    readContract: async ({
      functionName,
      args,
    }: {
      functionName: string;
      args?: readonly unknown[];
    }) => {
      if (state.rpcDown) throw new Error("rpc down");
      if (functionName === "itemCount") return BigInt(state.itemCount);
      if (functionName === "item") {
        const id = Number(args?.[0]);
        return state.items.get(id) ?? { maxSupply: 0 };
      }
      if (functionName === "totalSupply") {
        const id = Number(args?.[0]);
        return state.totalSupplies.get(id) ?? 0n;
      }
      if (functionName === "balanceOfBatch") {
        const [accounts, ids] = args as [readonly string[], readonly bigint[]];
        return accounts.map((a, i) => state.balances.get(`${a.toLowerCase()}:${Number(ids[i])}`) ?? 0n);
      }
      throw new Error(`unexpected read ${functionName}`);
    },
  }),
}));

vi.mock("@/lib/db/shop", async (orig) => ({
  ...(await orig<typeof import("@/lib/db/shop")>()),
  itemMetadata: async () => {
    if (state.dbDown) throw new Error("db down");
    return state.meta;
  },
  wardrobeOf: async () => state.dbWardrobe,
}));

const hex = (n: number) => n.toString(16).padStart(64, "0");
const SITE = "https://lexigotchi.fun";
const trait = (m: { attributes: { trait_type: string; value: unknown }[] }, name: string) =>
  m.attributes.find((a) => a.trait_type === name)?.value;

beforeEach(() => {
  state.shop = "0x00000000000000000000000000000000000000aa";
  state.cosmetics = "0x00000000000000000000000000000000000000cc";
  state.itemCount = 3;
  state.items = new Map([[1, { maxSupply: 25 }], [2, { maxSupply: 0 }]]);
  state.totalSupplies = new Map();
  state.balances = new Map();
  state.rpcDown = false;
  state.dbDown = false;
  state.meta = new Map([
    [1, { name: "Outer Space", kind: "scene", art: "space" }],
    [2, { name: "Plastic Case", kind: "case", art: null }],
  ]);
});

describe("parseCosmeticId", () => {
  it("accepts ERC-1155 64-hex ids and positive decimals, and rejects zero or malformed strings", () => {
    expect(parseCosmeticId(hex(1))).toBe(1);
    expect(parseCosmeticId(hex(1001))).toBe(1001);
    expect(parseCosmeticId("2")).toBe(2);
    expect(parseCosmeticId(hex(0))).toBeNull();
    expect(parseCosmeticId("0")).toBeNull();
    expect(parseCosmeticId(hex(10).toUpperCase())).toBeNull();
    expect(parseCosmeticId("0x01")).toBeNull();
    expect(parseCosmeticId("")).toBeNull();
  });
});

describe("cosmeticMetadata", () => {
  it("builds limited-edition card face metadata pointing at the house card square preview", () => {
    const m = cosmeticMetadata(1, { name: "Outer Space", kind: "scene", art: "space" }, { kind: "shop", maxSupply: 25 }, SITE);
    expect(m.name).toBe("Outer Space");
    expect(m.image).toBe(`${SITE}/s/HEYOO/card?square=1&scene=space`);
    expect(trait(m, "Category")).toBe("Card face");
    expect(trait(m, "Edition")).toBe("Limited edition of 25");
    expect(trait(m, "Supply cap")).toBe(25);
    expect(trait(m, "Item ID")).toBe(1);
  });

  it("builds open-edition case metadata without a supply cap trait", () => {
    const m = cosmeticMetadata(2, { name: "Plastic Case", kind: "case", art: null }, { kind: "shop", maxSupply: 0 }, SITE);
    expect(m.image).toBe(`${SITE}/icon-512.png`);
    expect(trait(m, "Category")).toBe("Case");
    expect(trait(m, "Edition")).toBe("Open edition");
    expect(trait(m, "Supply cap")).toBeUndefined();
  });
});

describe("GET /api/cosmetic/{id} and /api/collection/cosmetics", () => {
  it("answers ERC-1155 hex ids with CORS and cache headers, 404 on unknown, 503 on outage", async () => {
    const { GET } = await import("@/app/api/cosmetic/[id]/route");
    const ok = await GET(new Request(`http://localhost/api/cosmetic/${hex(1)}`), {
      params: Promise.resolve({ id: hex(1) }),
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("access-control-allow-origin")).toBe("*");
    const body = await ok.json();
    expect(body.name).toBe("Outer Space");
    expect(trait(body, "Supply cap")).toBe(25);

    const missing = await GET(new Request(`http://localhost/api/cosmetic/${hex(99)}`), {
      params: Promise.resolve({ id: hex(99) }),
    });
    expect(missing.status).toBe(404);

    // A DB shop_items row whose id exceeds onchain Shop.itemCount() is 404, never mislabeled Gift edition.
    state.meta.set(9, { name: "Unlisted Face", kind: "scene", art: "space" });
    const unlisted = await GET(new Request(`http://localhost/api/cosmetic/${hex(9)}`), {
      params: Promise.resolve({ id: hex(9) }),
    });
    expect(unlisted.status).toBe(404);

    state.rpcDown = true;
    const down = await GET(new Request(`http://localhost/api/cosmetic/${hex(1)}`), {
      params: Promise.resolve({ id: hex(1) }),
    });
    expect(down.status).toBe(503);
    expect(down.headers.get("cache-control")).toBe("no-store");
  });

  it("serves ERC-7572 collection metadata for cosmetics", async () => {
    const { GET } = await import("@/app/api/collection/[name]/route");
    const res = await GET(new Request("http://localhost/api/collection/cosmetics"), {
      params: Promise.resolve({ name: "cosmetics" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ name: "Lexigotchi Cosmetics", symbol: "LEXICOSMETIC" });
    expect(body.image).toMatch(/\/icon-512\.png$/);
  });
});

describe("readWardrobe (live ERC-1155 balanceOfBatch)", () => {
  it("sums balances across linked wallets and omits zero balances", async () => {
    const { readWardrobe } = await import("@/lib/shop/onchainWardrobe");
    const w1 = "0x0000000000000000000000000000000000000001";
    const w2 = "0x0000000000000000000000000000000000000002";
    state.balances.set(`${w1}:1`, 1n);
    state.balances.set(`${w1}:2`, 1n);
    state.balances.set(`${w2}:2`, 2n);

    const owned = await readWardrobe([w1, w2]);
    expect(owned.map((o) => ({ itemId: o.itemId, count: o.count }))).toEqual([
      { itemId: 1, count: 1 },
      { itemId: 2, count: 3 },
    ]);
  });

  it("falls back to Postgres wardrobeOf when Cosmetics is not deployed yet", async () => {
    const { readWardrobe } = await import("@/lib/shop/onchainWardrobe");
    state.cosmetics = null;
    const owned = await readWardrobe(["0x0000000000000000000000000000000000000001"]);
    expect(owned).toEqual(state.dbWardrobe);
  });

  it("throws on RPC outage instead of returning an empty wardrobe", async () => {
    const { readWardrobe } = await import("@/lib/shop/onchainWardrobe");
    state.rpcDown = true;
    await expect(readWardrobe(["0x0000000000000000000000000000000000000001"])).rejects.toThrow("rpc down");
  });

  it("queries gift-only ERC-1155 ids (1001+), unlocks the gift face, and hides unminted gift metadata until minted", async () => {
    const { readWardrobe } = await import("@/lib/shop/onchainWardrobe");
    const { GET } = await import("@/app/api/cosmetic/[id]/route");
    const w1 = "0x0000000000000000000000000000000000000001";
    const giftId = GIFT_COSMETIC_ID_START;

    // Before mintGift runs, /api/cosmetic/1001 returns 404 so unminted gifts stay hidden.
    const hidden = await GET(new Request(`http://localhost/api/cosmetic/${hex(giftId)}`), {
      params: Promise.resolve({ id: hex(giftId) }),
    });
    expect(hidden.status).toBe(404);

    // Once minted via Cosmetics.mintGift, /api/cosmetic/1001 serves Gift edition metadata and
    // readWardrobe / giftedCosmeticScenes unlock the face from the wallet balance.
    state.totalSupplies.set(giftId, 50n);
    state.balances.set(`${w1}:${giftId}`, 1n);

    const live = await GET(new Request(`http://localhost/api/cosmetic/${hex(giftId)}`), {
      params: Promise.resolve({ id: hex(giftId) }),
    });
    expect(live.status).toBe(200);
    const body = await live.json();
    expect(trait(body, "Edition")).toBe("Gift edition");

    const owned = await readWardrobe([w1]);
    const ownedMap = new Map(owned.map((o) => [o.itemId, o.count]));
    expect(ownedMap.get(giftId)).toBe(1);
    expect(giftedCosmeticScenes(ownedMap).has("holidays2026")).toBe(true);

    // readGiftCosmeticScenes works even when Shop is null/hidden and throws on RPC outage.
    const { readGiftCosmeticScenes } = await import("@/lib/shop/onchainWardrobe");
    state.shop = null;
    expect((await readGiftCosmeticScenes([w1])).has("holidays2026")).toBe(true);
    state.rpcDown = true;
    await expect(readGiftCosmeticScenes([w1])).rejects.toThrow("rpc down");
  });
});

describe("Cosmetics ABI", () => {
  it("exposes ERC-1155, EIP-2981, ERC-7572, and minter hooks and takes no ETH", () => {
    type Entry = { type: string; name?: string; stateMutability?: string };
    const entries = cosmeticsAbi as readonly Entry[];
    const names = new Set(entries.filter((e) => e.type === "function").map((e) => e.name!));
    for (const fn of ["mint", "mintGift", "setMinter", "balanceOfBatch", "royaltyInfo", "contractURI", "refreshMetadata"]) {
      expect(names.has(fn)).toBe(true);
    }
    expect(entries.some((e) => e.stateMutability === "payable")).toBe(false);
  });
});
