/**
 * Does each registry flag tell the truth about the contract it describes?
 *
 * The flags in `config/deployments*.json` (`wordsGate`, `claimTiers`, `rollRounds`,
 * `wordRollRounds`) are written by hand in the PR that records a redeploy, and the app trusts them
 * without asking the chain (`addresses.ts`: a failed read can't tell "absent" from an RPC hiccup).
 * A wrong flag fails quietly in one of two ways:
 *
 * - true on a contract without the function: every call the flag turns on reverts (a round of
 *   rolls, a claim, a first-day voucher);
 * - false on a contract with it: the game keeps the older path (for `wordRollRounds`, a plain
 *   wallet sends one transaction per letter), or, for `claimTiers`, sends a claim the contract
 *   doesn't have.
 *
 * So each flag names the functions it promises, and `checkRegistryFlags` compares them with the
 * selectors in the deployed code (`scripts/registry-flag-check.ts` reads the code). Pure, so it is
 * tested without a chain.
 */
import { hexToBytes, toFunctionSelector, type Hex } from "viem";

export type FlagContract = "words" | "rolls";

export interface FlagCheck {
  /** The registry's key. */
  flag: "wordsGate" | "claimTiers" | "rollRounds" | "wordRollRounds";
  contract: FlagContract;
  /** Every function the app calls or reads because the flag is true. All present when true; none when false. */
  signatures: readonly string[];
  /** What goes wrong when the flag is true and a function is missing. */
  ifMissing: string;
  /** What goes wrong when the flag is false and the functions are there. */
  ifUnclaimed: string;
}

/**
 * One entry per boolean flag in the registry (`tests/registry-flags.test.ts` holds the list to the
 * committed registries, and each signature to the generated ABI). `answerPool` is not here: it
 * names data, not code, and the keeper's onchain check catches a wrong pool.
 */
export const FLAG_CHECKS: readonly FlagCheck[] = Object.freeze([
  {
    flag: "wordsGate",
    contract: "words",
    signatures: ["gatedUntil(uint256)", "setGate(uint256[],uint64)"],
    ifMissing: "the proof and voucher routes read gatedUntil, and a release plans setGate: both revert",
    ifUnclaimed: "a set's first day goes ungated: the routes never ask for a voucher, and a release plans no setGate",
  },
  {
    flag: "claimTiers",
    contract: "words",
    signatures: ["claim(string,uint8,bytes32,uint8,bytes32[])", "claimFee(uint8)"],
    ifMissing: "the game sends the claim that names a tier and a salt, and every claim reverts",
    ifUnclaimed: "the game sends the older three-argument claim, which this Words doesn't have: every claim reverts",
  },
  {
    flag: "rollRounds",
    contract: "rolls",
    signatures: ["commitLooseRolls(uint8[])"],
    ifMissing: "the game offers a round of loose letters, and every round reverts",
    ifUnclaimed: "the game never offers a round of loose letters",
  },
  {
    flag: "wordRollRounds",
    contract: "rolls",
    signatures: ["commitWordRolls(uint256,uint8[])"],
    ifMissing: "several letters in one word are sent as one commitWordRolls, and every such roll reverts",
    ifUnclaimed: "several letters in one word are sent as separate commitWordRoll calls: a plain wallet confirms one transaction per letter",
  },
]);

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

/** The parts of a registry this reads: the flags and the two contracts' addresses. */
export interface RegistryFlags {
  wordsGate?: boolean;
  claimTiers?: boolean;
  rollRounds?: boolean;
  wordRollRounds?: boolean;
  contracts: Partial<Record<FlagContract, string | null>>;
}

/**
 * Compares every flag with the code at its contract's address. `codeOf` is the deployed code by
 * contract ("0x" when the address has none; `null` when the registry names no address). A flag that
 * is false where the registry names no contract is consistent (nothing is deployed yet); a flag that
 * is true there is not.
 */
export function checkRegistryFlags(registry: RegistryFlags, codeOf: Partial<Record<FlagContract, Hex | null>>): FlagVerdict[] {
  const pushed = new Map<FlagContract, Set<string>>();
  return FLAG_CHECKS.map((c): FlagVerdict => {
    const claimed = registry[c.flag] === true;
    const address = registry.contracts[c.contract] ?? null;
    const code = codeOf[c.contract] ?? null;
    if (!address || code === null) {
      return claimed
        ? { flag: c.flag, ok: false, claimed, problem: `${c.flag} is true, but the registry names no ${c.contract} contract` }
        : { flag: c.flag, ok: true, claimed, note: `no ${c.contract} contract yet, and ${c.flag} is false` };
    }
    if (code === "0x") return { flag: c.flag, ok: false, claimed, problem: `the registry's ${c.contract} (${address}) has no code on this chain` };
    if (!pushed.has(c.contract)) pushed.set(c.contract, pushedSelectors(code));
    const present = c.signatures.filter((s) => hasFunction(code, s, pushed.get(c.contract)));
    const missing = c.signatures.filter((s) => !present.includes(s));
    if (claimed && missing.length) {
      return { flag: c.flag, ok: false, claimed, problem: `${c.flag} is true, but ${c.contract} has no ${missing.join(", ")}: ${c.ifMissing}` };
    }
    if (!claimed && present.length) {
      return { flag: c.flag, ok: false, claimed, problem: `${c.flag} is false, but ${c.contract} has ${present.join(", ")}: ${c.ifUnclaimed}` };
    }
    return {
      flag: c.flag,
      ok: true,
      claimed,
      note: claimed ? `${c.flag} is true, and ${c.contract} has ${c.signatures.join(", ")}` : `${c.flag} is false, and ${c.contract} has none of ${c.signatures.join(", ")}`,
    };
  });
}
