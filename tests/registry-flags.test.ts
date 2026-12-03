/**
 * The registry flag check (src/lib/onchain/registryFlags.ts; `npm run registry:check`). The script
 * reads real code from a chain; this holds the pure parts: the selector reader, the verdicts, and
 * the list of flags itself, so a new flag or a renamed function can't slip past the check.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { toFunctionSelector, toFunctionSignature, type AbiFunction, type Hex } from "viem";
import { FLAG_CHECKS, checkRegistryFlags, hasFunction, pushedSelectors } from "@/lib/onchain/registryFlags";
import { rollsAbi, wordsAbi } from "@/lib/onchain/abis";

const sel = (signature: string) => toFunctionSelector(signature).slice(2);
/** A dispatcher's comparison: PUSH4 <selector>, EQ. */
const dispatch = (...signatures: string[]) => signatures.map((s) => `63${sel(s)}14`).join("");
const code = (...signatures: string[]): Hex => `0x6080604052${dispatch(...signatures)}00`;

const ROLLS_NEW = code("commitLooseRolls(uint8[])", "commitWordRolls(uint256,uint8[])");
const ROLLS_SEPOLIA = code("commitLooseRolls(uint8[])");
const WORDS_NEW = code("gatedUntil(uint256)", "setGate(uint256[],uint64)", "claim(string,uint8,bytes32,uint8,bytes32[])", "claimFee(uint8)");
const ADDR = { words: "0x0000000000000000000000000000000000000001", rolls: "0x0000000000000000000000000000000000000002" };
const ALL_TRUE = { wordsGate: true, claimTiers: true, rollRounds: true, wordRollRounds: true, contracts: ADDR };

describe("reading selectors out of deployed code", () => {
  it("finds a selector the dispatcher pushes", () => {
    expect(hasFunction(ROLLS_NEW, "commitWordRolls(uint256,uint8[])")).toBe(true);
    expect(hasFunction(ROLLS_SEPOLIA, "commitWordRolls(uint256,uint8[])")).toBe(false);
  });

  it("never counts 4 bytes inside a longer constant (an immutable, a hash)", () => {
    // PUSH32 whose data holds the selector: the walk skips push data.
    const hidden: Hex = `0x7f${sel("commitWordRolls(uint256,uint8[])")}${"00".repeat(28)}00`;
    expect(hasFunction(hidden, "commitWordRolls(uint256,uint8[])")).toBe(false);
  });

  it("pads a shorter push, for a selector that starts with zero bytes", () => {
    // PUSH3 0xabcdef stands for the selector 0x00abcdef.
    expect(pushedSelectors("0x62abcdef14").has("00abcdef")).toBe(true);
  });
});

describe("each flag against the code", () => {
  it("passes a registry that matches its contracts", () => {
    expect(checkRegistryFlags(ALL_TRUE, { words: WORDS_NEW, rolls: ROLLS_NEW }).every((v) => v.ok)).toBe(true);
    // Base Sepolia's suite of 2026-12-02: no commitWordRolls, and the flag says so.
    expect(checkRegistryFlags({ ...ALL_TRUE, wordRollRounds: false }, { words: WORDS_NEW, rolls: ROLLS_SEPOLIA }).every((v) => v.ok)).toBe(true);
  });

  it("fails a flag that is true on a contract without its function", () => {
    const out = checkRegistryFlags(ALL_TRUE, { words: WORDS_NEW, rolls: ROLLS_SEPOLIA });
    const bad = out.filter((v) => !v.ok);
    expect(bad.map((v) => v.flag)).toEqual(["wordRollRounds"]);
    expect(!bad[0].ok && bad[0].problem).toMatch(/commitWordRolls\(uint256,uint8\[\]\).*reverts/);
  });

  it("fails a flag that is false on a contract with its function", () => {
    const out = checkRegistryFlags({ ...ALL_TRUE, wordRollRounds: false }, { words: WORDS_NEW, rolls: ROLLS_NEW });
    const bad = out.filter((v) => !v.ok);
    expect(bad.map((v) => v.flag)).toEqual(["wordRollRounds"]);
    expect(!bad[0].ok && bad[0].problem).toMatch(/one transaction per letter/);
  });

  it("fails a flag whose functions are only partly there", () => {
    const words = code("gatedUntil(uint256)", "claim(string,uint8,bytes32,uint8,bytes32[])", "claimFee(uint8)"); // no setGate
    const bad = checkRegistryFlags(ALL_TRUE, { words, rolls: ROLLS_NEW }).filter((v) => !v.ok);
    expect(bad.map((v) => v.flag)).toEqual(["wordsGate"]);
  });

  it("fails an address with no code, and a true flag with no address", () => {
    expect(checkRegistryFlags(ALL_TRUE, { words: WORDS_NEW, rolls: "0x" }).filter((v) => !v.ok).map((v) => v.flag)).toEqual(["rollRounds", "wordRollRounds"]);
    const noRolls = { ...ALL_TRUE, contracts: { words: ADDR.words, rolls: null } };
    expect(checkRegistryFlags(noRolls, { words: WORDS_NEW, rolls: null }).filter((v) => !v.ok).map((v) => v.flag)).toEqual(["rollRounds", "wordRollRounds"]);
  });

  it("passes a network with nothing deployed and every flag false (mainnet before its deploy)", () => {
    const empty = { contracts: { words: null, rolls: null } };
    expect(checkRegistryFlags(empty, { words: null, rolls: null }).every((v) => v.ok)).toBe(true);
  });
});

describe("the list of flags", () => {
  const signaturesOf = (abi: readonly unknown[]) =>
    new Set((abi as AbiFunction[]).filter((x) => x.type === "function").map((f) => toFunctionSignature(f)));
  const ABI = { words: signaturesOf(wordsAbi), rolls: signaturesOf(rollsAbi) };

  it("names only functions the current contracts have (a rename fails here, not on the day)", () => {
    const unknown = FLAG_CHECKS.flatMap((c) => c.signatures.filter((s) => !ABI[c.contract].has(s)).map((s) => `${c.contract}.${s} (${c.flag})`));
    expect(unknown, "Update FLAG_CHECKS to the function's new signature.").toEqual([]);
  });

  it("covers every boolean flag in the committed registries", () => {
    const flags = new Set<string>();
    for (const f of ["config/deployments.json", "config/deployments.base-sepolia.json"]) {
      const json = JSON.parse(readFileSync(resolve(process.cwd(), f), "utf8")) as Record<string, unknown>;
      for (const [k, v] of Object.entries(json)) if (typeof v === "boolean") flags.add(k);
    }
    const covered = new Set(FLAG_CHECKS.map((c) => c.flag));
    expect([...flags].filter((k) => !covered.has(k as never)), "Add the new flag to FLAG_CHECKS with the functions it promises.").toEqual([]);
  });
});
