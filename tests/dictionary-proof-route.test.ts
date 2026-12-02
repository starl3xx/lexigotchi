/**
 * /api/dictionary/proof after a re-vendor: the bundled dictionary moved but the deployed Words
 * contract still holds the old root until the owner sends setDictionaryRoot. A proof served then
 * would revert NotInDictionary inside the wallet, so the route must say so instead.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532"); // a network with a deployed suite

let chainRoot = "";
vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  getPublicClient: () => ({ readContract: async () => chainRoot }),
}));

const get = (w: string) => new Request(`http://localhost/api/dictionary/proof?word=${w}`);

beforeEach(() => vi.resetModules()); // the route caches the onchain root for a minute
afterEach(() => vi.doUnmock("@/lib/onchain/addresses"));

/** A Words from before the claim fee by rarity (word-only leaves), whatever the registry says now. */
const olderWords = () =>
  vi.doMock("@/lib/onchain/addresses", async (orig) => ({
    ...(await orig<typeof import("@/lib/onchain/addresses")>()),
    wordsHaveClaimTiers: () => false,
  }));

/** A made-up secret for the salted format's tests (decisions.md #108): never a real one. */
const TEST_SALT_SECRET = "test-only-dictionary-salt-secret-0123456789abcdef";

describe("GET /api/dictionary/proof", () => {
  it("serves the proof when the contract holds the bundled root", async () => {
    olderWords();
    const { dictionaryRoot } = await import("@/lib/onchain/dictionaryTree");
    chainRoot = dictionaryRoot();
    const { GET } = await import("@/app/api/dictionary/proof/route");
    const res = await GET(get("crane"));
    expect(res.status).toBe(200);
    expect((await res.json()).word).toBe("CRANE");
  });

  it("refuses plainly while the onchain root lags behind a re-vendor", async () => {
    olderWords();
    chainRoot = "0x" + "ab".repeat(32); // e.g. the 4,438-word root the August deploy holds
    const { GET } = await import("@/app/api/dictionary/proof/route");
    const res = await GET(get("ABUZZ")); // a round-36 word
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("dictionary_mismatch");
  });

  it("on a Words without the claim fee by rarity, sends no tier (the older claim names none)", async () => {
    olderWords();
    const { dictionaryRoot } = await import("@/lib/onchain/dictionaryTree");
    chainRoot = dictionaryRoot();
    const { GET } = await import("@/app/api/dictionary/proof/route");
    const body = await (await GET(get("crane"))).json();
    expect(body.ok).toBe(true);
    expect("tier" in body).toBe(false);
  });

  // decisions.md #60: on a Words with the ladder the leaf is (word, tier), and the answer carries
  // the tier the claim must name: the tree's own, so the fee shown and the fee taken agree.
  it("on a Words with the claim fee by rarity, serves the tier and the salt with a proof that verifies (decisions.md #60, #108)", async () => {
    vi.doMock("@/lib/onchain/addresses", async (orig) => ({
      ...(await orig<typeof import("@/lib/onchain/addresses")>()),
      wordsHaveClaimTiers: () => true,
    }));
    process.env.DICTIONARY_SALT_SECRET = TEST_SALT_SECRET;
    const { dictionaryRoot } = await import("@/lib/onchain/dictionaryTree");
    const { saltOptions, dictionarySalt } = await import("@/lib/onchain/dictionarySalt");
    const { wordTier, TIER_INDEX } = await import("@/lib/economy");
    const { StandardMerkleTree } = await import("@openzeppelin/merkle-tree");
    chainRoot = dictionaryRoot("salted", saltOptions());
    const { GET } = await import("@/app/api/dictionary/proof/route");
    const body = await (await GET(get("crane"))).json();
    expect(body.ok).toBe(true);
    expect(body.tierName).toBe(wordTier("CRANE"));
    expect(body.tier).toBe(TIER_INDEX[wordTier("CRANE")]);
    expect(body.salt).toBe(dictionarySalt("CRANE"));
    expect(StandardMerkleTree.verify(chainRoot, ["string", "uint8", "bytes32"], ["CRANE", body.tier, body.salt], body.proof)).toBe(true);
    // The unsalted (word, tier) root is a mismatch there, and so is the word-only one.
    for (const other of [dictionaryRoot("tiered"), dictionaryRoot("word")]) {
      vi.resetModules();
      chainRoot = other;
      const again = await (await import("@/app/api/dictionary/proof/route")).GET(get("crane"));
      expect((await again.json()).error).toBe("dictionary_mismatch");
    }
    // No secret on a salted network: "try again", never a proof from the wrong tree.
    vi.resetModules();
    delete process.env.DICTIONARY_SALT_SECRET;
    chainRoot = dictionaryRoot("word");
    const none = await (await import("@/app/api/dictionary/proof/route")).GET(get("crane"));
    expect((await none.json()).error).toBe("try_again");
    vi.doUnmock("@/lib/onchain/addresses");
    // Five whole-dictionary trees: about 2 s alone, past vitest's 5 s default in a loaded full run.
  }, 30_000);

  it("still 404s a word that isn't in the dictionary at all", async () => {
    const { GET } = await import("@/app/api/dictionary/proof/route");
    expect((await GET(get("qqqqq"))).status).toBe(404);
  });
});
