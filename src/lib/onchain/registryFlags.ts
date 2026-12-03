/**
 * Does each registry flag tell the truth about the contracts it describes?
 *
 * The flags in `config/deployments*.json` (`wordsGate`, `claimTiers`, `rollRounds`,
 * `wordRollRounds`, `feeCaps`, `repegDayCaps`) are written by hand in the PR that records a redeploy,
 * and the app trusts them without asking the chain (`addresses.ts`: a failed read can't tell
 * "absent" from an RPC hiccup). A wrong flag fails quietly in one of two ways:
 *
 * - true on a contract without the function: every call the flag turns on reverts (a round of
 *   rolls, a claim, a first-day voucher, every paid action under `feeCaps`);
 * - false on a contract with it: the game keeps the older path (for `wordRollRounds`, a plain
 *   wallet sends one transaction per letter), or, for `claimTiers` and `feeCaps`, sends a call the
 *   contract doesn't have.
 *
 * So each flag names the functions it promises, and `checkRegistryFlags` compares them with the
 * selectors in the deployed code (`scripts/registry-flag-check.ts` reads the code). Pure, so it is
 * tested without a chain.
 *
 * The fee caps (decisions.md #116) gave every paid call a new last argument, so a flag about a paid
 * call promises one form on a suite with the caps and the older form on one without: `promises`
 * and `promisesBeforeCaps`, picked by the registry's own `feeCaps`. A wrong `feeCaps` fails on its
 * own line.
 */
import { hexToBytes, toFunctionSelector, type Hex } from "viem";

/** The contracts a flag can describe (the registry's keys for them). */
export const FLAG_CONTRACTS = ["letters", "words", "rolls", "staking", "prestige"] as const;
export type FlagContract = (typeof FLAG_CONTRACTS)[number];

/** One function a flag promises: the contract it is on, and its signature. */
export interface Promised {
  contract: FlagContract;
  signature: string;
}

const on = (contract: FlagContract, ...signatures: string[]): Promised[] => signatures.map((signature) => ({ contract, signature }));

export interface FlagCheck {
  /** The registry's key. */
  flag: "wordsGate" | "claimTiers" | "rollRounds" | "wordRollRounds" | "feeCaps" | "repegDayCaps";
  /**
   * Every function the app calls or reads because the flag is true, on the current contracts (a
   * suite with the fee caps). All present when true; none when false.
   */
  promises: readonly Promised[];
  /** The same promise on a suite from before the fee caps (`feeCaps` false). Absent: `promises`. */
  promisesBeforeCaps?: readonly Promised[];
  /** What goes wrong when the flag is true and a function is missing. */
  ifMissing: string;
  /** What goes wrong when the flag is false and the functions are there. */
  ifUnclaimed: string;
}

/**
 * One entry per boolean flag in the registry (`tests/registry-flags.test.ts` holds the list to the
 * committed registries, each signature to the generated ABI, and each older one to the hand-kept
 * `UNCAPPED_ABI`). `answerPool` is not here: it names data, not code, and the keeper's onchain
 * check catches a wrong pool.
 */
export const FLAG_CHECKS: readonly FlagCheck[] = Object.freeze([
  {
    flag: "wordsGate",
    promises: on("words", "gatedUntil(uint256)", "setGate(uint256[],uint64)"),
    ifMissing: "the proof and voucher routes read gatedUntil, and a release plans setGate: both revert",
    ifUnclaimed: "a set's first day goes ungated: the routes never ask for a voucher, and a release plans no setGate",
  },
  {
    flag: "claimTiers",
    promises: on("words", "claim(string,uint8,bytes32,uint8,bytes32[],uint256)", "claimFee(uint8)"),
    promisesBeforeCaps: on("words", "claim(string,uint8,bytes32,uint8,bytes32[])", "claimFee(uint8)"),
    ifMissing: "the game sends the claim that names a tier and a salt, and every claim reverts",
    ifUnclaimed: "the game sends the older three-argument claim, which this Words doesn't have: every claim reverts",
  },
  {
    flag: "rollRounds",
    promises: on("rolls", "commitLooseRolls(uint8[],uint256)"),
    promisesBeforeCaps: on("rolls", "commitLooseRolls(uint8[])"),
    ifMissing: "the game offers a round of loose letters, and every round reverts",
    ifUnclaimed: "the game never offers a round of loose letters",
  },
  {
    flag: "wordRollRounds",
    promises: on("rolls", "commitWordRolls(uint256,uint8[],uint256)"),
    promisesBeforeCaps: on("rolls", "commitWordRolls(uint256,uint8[])"),
    ifMissing: "several letters in one word are sent as one commitWordRolls, and every such roll reverts",
    ifUnclaimed: "several letters in one word are sent as separate commitWordRoll calls: a plain wallet confirms one transaction per letter",
  },
  {
    flag: "feeCaps",
    promises: [
      ...on("letters", "commitPack(uint256)"),
      ...on("words", "claim(string,uint8,bytes32,uint8,bytes32[],uint256)"),
      ...on("rolls", "commitLooseRoll(uint8,uint256)", "commitWordRoll(uint256,uint8,uint256)"),
      ...on("staking", "feed(uint256,uint256)", "feedMany(uint256[],uint256)", "feedWithSnack(uint256[],address,address,uint256,bytes,uint256)"),
      ...on("prestige", "commitPrestige(uint256,uint256)"),
    ],
    ifMissing: "the game names the most it may charge on every paid call, and every pack, claim, roll, wake, and ascension reverts",
    ifUnclaimed: "the game sends the older paid calls, which this suite doesn't have: every pack, claim, roll, wake, and ascension reverts",
  },
  {
    flag: "repegDayCaps",
    promises: FLAG_CONTRACTS.flatMap((c) => on(c, "repegDay(bytes32)")),
    ifMissing: "the price keeper reads repegDay to stay inside the daily band, and every repeg run fails",
    ifUnclaimed: "the price keeper plans by its own rolling day, and a move the contract's band refuses reverts the run",
  },
]);

/** What a flag promises on this registry: the capped forms, or the older ones where `feeCaps` is false. */
export function promisesOf(check: FlagCheck, registry: Pick<RegistryFlags, "feeCaps">): readonly Promised[] {
  return registry.feeCaps === true ? check.promises : (check.promisesBeforeCaps ?? check.promises);
}

/**
 * The 4-byte values the code pushes with PUSH1 to PUSH4, as 8 hex digits. Solidity's dispatcher
 * compares the call's selector against each function's selector pushed this way (a selector that
 * starts with zero bytes may be pushed shorter, so shorter pushes are padded). Walking the opcodes
 * skips every push's data, so 4 bytes inside a longer constant (an immutable address, a hash) never
 * count as a selector.
 */
export function pushedSelectors(code: Hex): Set<string> {
  const bytes = hexToBytes(code);
  const out = new Set<string>();
  for (let i = 0; i < bytes.length; i++) {
    const op = bytes[i];
    if (op < 0x60 || op > 0x7f) continue; // not PUSH1..PUSH32 (PUSH0 has no data)
    const n = op - 0x5f;
    if (n <= 4) {
      let v = "";
      for (let k = 1; k <= n && i + k < bytes.length; k++) v += bytes[i + k].toString(16).padStart(2, "0");
      out.add(v.padStart(8, "0"));
    }
    i += n;
  }
  return out;
}

/** True when the deployed code dispatches `signature` (e.g. "commitWordRolls(uint256,uint8[])"). */
export function hasFunction(code: Hex, signature: string, pushed: Set<string> = pushedSelectors(code)): boolean {
  return pushed.has(toFunctionSelector(signature).slice(2).toLowerCase());
}

export type FlagVerdict =
  | { flag: FlagCheck["flag"]; ok: true; claimed: boolean; note: string }
  | { flag: FlagCheck["flag"]; ok: false; claimed: boolean; problem: string };

/** The parts of a registry this reads: the flags and the contracts' addresses. */
export interface RegistryFlags {
  wordsGate?: boolean;
  claimTiers?: boolean;
  rollRounds?: boolean;
  wordRollRounds?: boolean;
  feeCaps?: boolean;
  repegDayCaps?: boolean;
  contracts: Partial<Record<FlagContract, string | null>>;
}

const named = (list: readonly Promised[]) => list.map((p) => `${p.contract}.${p.signature}`).join(", ");

/**
 * Compares every flag with the code at its contracts' addresses. `codeOf` is the deployed code by
 * contract ("0x" when the address has none; `null` when the registry names no address). A flag that
 * is false where the registry names no contract is consistent (nothing is deployed yet); a flag that
 * is true there is not.
 */
export function checkRegistryFlags(registry: RegistryFlags, codeOf: Partial<Record<FlagContract, Hex | null>>): FlagVerdict[] {
  const pushed = new Map<FlagContract, Set<string>>();
  return FLAG_CHECKS.map((c): FlagVerdict => {
    const claimed = registry[c.flag] === true;
    const list = promisesOf(c, registry);
    const contracts = [...new Set(list.map((p) => p.contract))];
    const absent = contracts.filter((k) => !registry.contracts[k] || (codeOf[k] ?? null) === null);
    if (absent.length) {
      return claimed
        ? { flag: c.flag, ok: false, claimed, problem: `${c.flag} is true, but the registry names no ${absent.join(", ")} contract` }
        : { flag: c.flag, ok: true, claimed, note: `no ${absent.join(", ")} contract yet, and ${c.flag} is false` };
    }
    const empty = contracts.find((k) => codeOf[k] === "0x");
    if (empty) return { flag: c.flag, ok: false, claimed, problem: `the registry's ${empty} (${registry.contracts[empty]}) has no code on this chain` };
    const has = (p: Promised) => {
      if (!pushed.has(p.contract)) pushed.set(p.contract, pushedSelectors(codeOf[p.contract] as Hex));
      return hasFunction(codeOf[p.contract] as Hex, p.signature, pushed.get(p.contract));
    };
    const present = list.filter(has);
    const missing = list.filter((p) => !present.includes(p));
    if (claimed && missing.length) {
      return { flag: c.flag, ok: false, claimed, problem: `${c.flag} is true, but the code has no ${named(missing)}: ${c.ifMissing}` };
    }
    if (!claimed && present.length) {
      return { flag: c.flag, ok: false, claimed, problem: `${c.flag} is false, but the code has ${named(present)}: ${c.ifUnclaimed}` };
    }
    return {
      flag: c.flag,
      ok: true,
      claimed,
      note: claimed ? `${c.flag} is true, and the code has ${named(list)}` : `${c.flag} is false, and the code has none of ${named(list)}`,
    };
  });
}
