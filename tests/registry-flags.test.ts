/**
 * The registry flag check (src/lib/onchain/registryFlags.ts; `npm run registry:check`). The script
 * reads real code from a chain; this holds the pure parts: the selector reader, the verdicts, and
 * the list of flags itself, so a new flag or a renamed function can't slip past the check.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { toFunctionSelector, toFunctionSignature, type AbiFunction, type Hex } from "viem";
import { FLAG_CHECKS, FLAG_CONTRACTS, checkRegistryFlags, hasFunction, promisesOf, pushedSelectors, type FlagContract } from "@/lib/onchain/registryFlags";
import { lettersAbi, prestigeAbi, rollsAbi, stakingAbi, wordsAbi } from "@/lib/onchain/abis";
import { UNCAPPED_ABI } from "@/lib/onchain/actions";

const sel = (signature: string) => toFunctionSelector(signature).slice(2);
/** A dispatcher's comparison: PUSH4 <selector>, EQ. */
const dispatch = (...signatures: string[]) => signatures.map((s) => `63${sel(s)}14`).join("");
const code = (...signatures: string[]): Hex => `0x6080604052${dispatch(...signatures)}00`;

const BAND = "repegDay(bytes32)";
// The suite mainnet will deploy: the fee caps and the daily band everywhere.
const LETTERS_NEW = code("commitPack(uint256)", BAND);
const WORDS_NEW = code("gatedUntil(uint256)", "setGate(uint256[],uint64)", "claim(string,uint8,bytes32,uint8,bytes32[],uint256)", "claimFee(uint8)", BAND);
const ROLLS_NEW = code("commitLooseRoll(uint8,uint256)", "commitWordRoll(uint256,uint8,uint256)", "commitLooseRolls(uint8[],uint256)", "commitWordRolls(uint256,uint8[],uint256)", BAND);
const STAKING_NEW = code("feed(uint256,uint256)", "feedMany(uint256[],uint256)", "feedWithSnack(uint256[],address,address,uint256,bytes,uint256)", BAND);
const PRESTIGE_NEW = code("commitPrestige(uint256,uint256)", BAND);
const NEW = { letters: LETTERS_NEW, words: WORDS_NEW, rolls: ROLLS_NEW, staking: STAKING_NEW, prestige: PRESTIGE_NEW };
// Base Sepolia's suite of 2026-12-02: no caps, no band, and no commitWordRolls.
const SEPOLIA = {
  letters: code("commitPack()"),
  words: code("gatedUntil(uint256)", "setGate(uint256[],uint64)", "claim(string,uint8,bytes32,uint8,bytes32[])", "claimFee(uint8)"),
  rolls: code("commitLooseRoll(uint8)", "commitWordRoll(uint256,uint8)", "commitLooseRolls(uint8[])"),
  staking: code("feed(uint256)", "feedMany(uint256[])", "feedWithSnack(uint256[],address,address,uint256,bytes)"),
  prestige: code("commitPrestige(uint256)"),
};
const ADDR = Object.fromEntries(FLAG_CONTRACTS.map((c, i) => [c, `0x${String(i + 1).padStart(40, "0")}`])) as Record<FlagContract, string>;
const ALL_TRUE = { wordsGate: true, claimTiers: true, rollRounds: true, wordRollRounds: true, feeCaps: true, repegDayCaps: true, contracts: ADDR };
const SEPOLIA_FLAGS = { ...ALL_TRUE, wordRollRounds: false, feeCaps: false, repegDayCaps: false };
const failing = (out: ReturnType<typeof checkRegistryFlags>) => out.filter((v) => !v.ok).map((v) => v.flag);

describe("reading selectors out of deployed code", () => {
  it("finds a selector the dispatcher pushes", () => {
    expect(hasFunction(ROLLS_NEW, "commitWordRolls(uint256,uint8[],uint256)")).toBe(true);
    expect(hasFunction(SEPOLIA.rolls, "commitWordRolls(uint256,uint8[],uint256)")).toBe(false);
  });

  it("never counts 4 bytes inside a longer constant (an immutable, a hash)", () => {
    // PUSH32 whose data holds the selector: the walk skips push data.
    const hidden: Hex = `0x7f${sel("commitWordRolls(uint256,uint8[],uint256)")}${"00".repeat(28)}00`;
    expect(hasFunction(hidden, "commitWordRolls(uint256,uint8[],uint256)")).toBe(false);
  });

  it("pads a shorter push, for a selector that starts with zero bytes", () => {
    // PUSH3 0xabcdef stands for the selector 0x00abcdef.
    expect(pushedSelectors("0x62abcdef14").has("00abcdef")).toBe(true);
  });
});

describe("each flag against the code", () => {
  it("passes a registry that matches its contracts: mainnet's new suite, and Base Sepolia's", () => {
    expect(failing(checkRegistryFlags(ALL_TRUE, NEW))).toEqual([]);
    expect(failing(checkRegistryFlags(SEPOLIA_FLAGS, SEPOLIA))).toEqual([]);
  });

  it("checks a paid flag's older form where feeCaps is false, and its capped form where it is true", () => {
    const sepoliaRounds = checkRegistryFlags(SEPOLIA_FLAGS, SEPOLIA).find((v) => v.flag === "rollRounds")!;
    expect(sepoliaRounds.ok && sepoliaRounds.note).toMatch(/rolls\.commitLooseRolls\(uint8\[\]\)$/);
    const newRounds = checkRegistryFlags(ALL_TRUE, NEW).find((v) => v.flag === "rollRounds")!;
    expect(newRounds.ok && newRounds.note).toMatch(/rolls\.commitLooseRolls\(uint8\[\],uint256\)$/);
  });

  it("fails feeCaps both ways: true on the older suite, false on the new one", () => {
    const trueOnOld = checkRegistryFlags({ ...SEPOLIA_FLAGS, feeCaps: true }, SEPOLIA);
    expect(failing(trueOnOld)).toContain("feeCaps");
    const bad = trueOnOld.find((v) => v.flag === "feeCaps")!;
    expect(!bad.ok && bad.problem).toMatch(/letters\.commitPack\(uint256\).*every pack, claim, roll, wake, and ascension reverts/);
    const falseOnNew = checkRegistryFlags({ ...ALL_TRUE, feeCaps: false }, NEW).find((v) => v.flag === "feeCaps")!;
    expect(!falseOnNew.ok && falseOnNew.problem).toMatch(/feeCaps is false, but the code has letters\.commitPack\(uint256\)/);
  });

  it("fails repegDayCaps on any one contract without the band", () => {
    const out = checkRegistryFlags(ALL_TRUE, { ...NEW, prestige: code("commitPrestige(uint256,uint256)") });
    expect(failing(out)).toEqual(["repegDayCaps"]);
    const bad = out.find((v) => v.flag === "repegDayCaps")!;
    expect(!bad.ok && bad.problem).toMatch(/no prestige\.repegDay\(bytes32\): the price keeper/);
  });

  it("fails a flag that is true on a contract without its function", () => {
    const out = checkRegistryFlags(ALL_TRUE, { ...NEW, rolls: code("commitLooseRoll(uint8,uint256)", "commitWordRoll(uint256,uint8,uint256)", "commitLooseRolls(uint8[],uint256)", BAND) });
    expect(failing(out)).toEqual(["wordRollRounds"]);
    const bad = out.find((v) => !v.ok)!;
    expect(!bad.ok && bad.problem).toMatch(/commitWordRolls\(uint256,uint8\[\],uint256\).*reverts/);
  });

  it("fails a flag that is false on a contract with its function", () => {
    const out = checkRegistryFlags({ ...ALL_TRUE, wordRollRounds: false }, NEW);
    expect(failing(out)).toEqual(["wordRollRounds"]);
    expect(out.find((v) => !v.ok)).toMatchObject({ problem: expect.stringMatching(/one transaction per letter/) });
  });

  it("fails a flag whose functions are only partly there", () => {
    const words = code("gatedUntil(uint256)", "claim(string,uint8,bytes32,uint8,bytes32[],uint256)", "claimFee(uint8)", BAND); // no setGate
    expect(failing(checkRegistryFlags(ALL_TRUE, { ...NEW, words }))).toEqual(["wordsGate"]);
  });

  it("fails an address with no code, and a true flag with no address", () => {
    expect(failing(checkRegistryFlags(ALL_TRUE, { ...NEW, rolls: "0x" }))).toEqual(["rollRounds", "wordRollRounds", "feeCaps", "repegDayCaps"]);
    const noRolls = { ...ALL_TRUE, contracts: { ...ADDR, rolls: null } };
    expect(failing(checkRegistryFlags(noRolls, { ...NEW, rolls: null }))).toEqual(["rollRounds", "wordRollRounds", "feeCaps", "repegDayCaps"]);
  });

  it("passes a network with nothing deployed and every flag false (mainnet before its deploy)", () => {
    const empty = { contracts: Object.fromEntries(FLAG_CONTRACTS.map((c) => [c, null])) };
    expect(checkRegistryFlags(empty, Object.fromEntries(FLAG_CONTRACTS.map((c) => [c, null]))).every((v) => v.ok)).toBe(true);
  });
});

describe("the list of flags", () => {
  const signaturesOf = (abi: readonly unknown[]) =>
    new Set((abi as AbiFunction[]).filter((x) => x.type === "function").map((f) => toFunctionSignature(f)));
  const ABI: Record<FlagContract, Set<string>> = {
    letters: signaturesOf(lettersAbi),
    words: signaturesOf(wordsAbi),
    rolls: signaturesOf(rollsAbi),
    staking: signaturesOf(stakingAbi),
    prestige: signaturesOf(prestigeAbi),
  };
  const BEFORE_CAPS: Record<FlagContract, Set<string>> = {
    letters: signaturesOf(UNCAPPED_ABI.letters),
    words: signaturesOf(UNCAPPED_ABI.words),
    rolls: signaturesOf(UNCAPPED_ABI.rolls),
    staking: signaturesOf(UNCAPPED_ABI.staking),
    prestige: signaturesOf(UNCAPPED_ABI.prestige),
  };

  it("names only functions the current contracts have (a rename fails here, not on the day)", () => {
    const unknown = FLAG_CHECKS.flatMap((c) => c.promises.filter((p) => !ABI[p.contract].has(p.signature)).map((p) => `${p.contract}.${p.signature} (${c.flag})`));
    expect(unknown, "Update FLAG_CHECKS to the function's new signature.").toEqual([]);
  });

  it("names, for a suite before the caps, only functions the current contracts or UNCAPPED_ABI have", () => {
    const unknown = FLAG_CHECKS.flatMap((c) =>
      promisesOf(c, { feeCaps: false })
        .filter((p) => !ABI[p.contract].has(p.signature) && !BEFORE_CAPS[p.contract].has(p.signature))
        .map((p) => `${p.contract}.${p.signature} (${c.flag})`),
    );
    expect(unknown).toEqual([]);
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
