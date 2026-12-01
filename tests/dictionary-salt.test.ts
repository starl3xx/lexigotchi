/**
 * Salted dictionary leaves (decisions.md #106; lib/onchain/dictionarySalt, lib/onchain/dictionaryTree's
 * "salted" format). The point: a claim's proof is public calldata, and with unsalted leaves its
 * neighbouring hashes are leaves anyone can compute from the public dictionary, which tells which
 * words the root leaves out. With salts, they match nothing an outsider can compute.
 *
 * The secret here is made up for the test; the held-back words are a made-up pick (every 7th word),
 * never a real set.
 */
import { describe, it, expect } from "vitest";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { WORDS } from "@/lib/dictionary";
import { TIER_INDEX, wordTier } from "@/lib/economy";
import { treeWithout } from "@/lib/onchain/dictionaryTree";
import { MissingSaltSecret, dictionarySalt, saltOptions } from "@/lib/onchain/dictionarySalt";

const SECRET = "test-only-dictionary-salt-secret-0123456789abcdef";
const held = WORDS.filter((_, i) => i % 7 === 3);
const claimable = WORDS.filter((_, i) => i % 7 !== 3);

describe("a word's salt", () => {
  it("is a bytes32, the same each time, and different per word, per secret, and per network", () => {
    const a = dictionarySalt("crane", SECRET, 84532);
    expect(a).toMatch(/^0x[0-9a-f]{64}$/);
    expect(dictionarySalt("CRANE", SECRET, 84532)).toBe(a);
    expect(dictionarySalt("SLATE", SECRET, 84532)).not.toBe(a);
    expect(dictionarySalt("CRANE", SECRET + "x", 84532)).not.toBe(a);
    expect(dictionarySalt("CRANE", SECRET, 8453)).not.toBe(a);
  });
  it("needs a secret that can't be guessed: none, or a short one, is refused", () => {
    expect(() => dictionarySalt("CRANE", undefined, 84532)).toThrow(MissingSaltSecret);
    expect(() => dictionarySalt("CRANE", "short", 84532)).toThrow(MissingSaltSecret);
    expect(() => saltOptions("short", 84532)).toThrow(MissingSaltSecret);
  });
  it("the cache key names no secret, and differs per secret", () => {
    const k = saltOptions(SECRET, 84532).saltKey;
    expect(k).not.toContain(SECRET.slice(0, 8));
    expect(saltOptions(SECRET + "x", 84532).saltKey).not.toBe(k);
  });
});

describe("the salted tree", () => {
  const opts = saltOptions(SECRET, 84532);
  const tree = treeWithout(held, { format: "salted", ...opts });

  it("needs the salts: the format can't be built without them", () => {
    expect(() => treeWithout(held, { format: "salted" })).toThrow(/salt/);
  });

  it("serves a proof with the word's tier and salt, and it verifies as Words checks it", () => {
    const p = tree.proofFor("crane")!;
    expect(p.salt).toBe(opts.salt("CRANE"));
    expect(p.tierIndex).toBe(TIER_INDEX[wordTier("CRANE")]);
    expect(StandardMerkleTree.verify(tree.root, ["string", "uint8", "bytes32"], ["CRANE", p.tierIndex!, p.salt!], p.proof)).toBe(true);
    expect(StandardMerkleTree.verify(tree.root, ["string", "uint8", "bytes32"], ["CRANE", p.tierIndex!, dictionarySalt("CRANE", SECRET + "x", 84532)], p.proof)).toBe(false);
  });

  it("holds no held word, and differs from the unsalted tree and from another secret's", () => {
    for (const w of held.slice(0, 20)) expect(tree.proofFor(w)).toBeNull();
    expect(tree.root).not.toBe(treeWithout(held, { format: "tiered" }).root);
    expect(tree.root).not.toBe(treeWithout(held, { format: "salted", ...saltOptions(SECRET + "x", 84532) }).root);
  });

  it("a proof's neighbouring hashes match no leaf an outsider can compute from the dictionary", () => {
    // Everything an outsider can build without the secret: every word's unsalted leaf, by its tier.
    const outsider = new Set(WORDS.map((w) => StandardMerkleTree.of([[w, TIER_INDEX[wordTier(w)]]], ["string", "uint8"]).root));
    // Unsalted, a claim's first sibling IS such a leaf: the leak this fixes.
    const plain = treeWithout(held, { format: "tiered" });
    const leaks = claimable.slice(0, 50).filter((w) => outsider.has(plain.proofFor(w)!.proof[0]));
    expect(leaks.length).toBeGreaterThan(0);
    // Salted, none of them is.
    for (const w of claimable.slice(0, 50)) {
      for (const h of tree.proofFor(w)!.proof) expect(outsider.has(h)).toBe(false);
    }
  });
});
