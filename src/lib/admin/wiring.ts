/**
 * The suite's wiring, as reads the console can check against the registry (Access & Safety).
 *
 * Each check names one view on one contract and what it should answer: an address from the
 * registry, `true`, or nothing (`info`: shown as read, never judged). Pure: the tab reads them in one
 * multicall and `judge` turns each answer into ok / wrong / unknown. A check whose contract or
 * expected address the registry doesn't have is skipped, never failed, and a read that fails is
 * "unknown", never "no".
 */
import type { ContractKey, Deployments, RoleKey } from "./deployments";
import { PRICED_CONTRACTS } from "./contracts";

export type Expect = { kind: "address"; of: string | null; name: string } | { kind: "true" } | { kind: "false" } | { kind: "info" };

export interface WiringCheck {
  id: string;
  group: string;
  label: string;
  contract: ContractKey;
  fn: string;
  args?: readonly unknown[];
  expect: Expect;
  /** Why it matters, in one line. */
  note?: string;
}

const NAMES: Record<ContractKey, string> = {
  feeRouter: "FeeRouter",
  letters: "Letters",
  words: "Words",
  rolls: "Rolls",
  staking: "Staking",
  prestige: "Prestige",
  answerChain: "AnswerChain",
  jackpot: "Jackpot",
  yieldDistributor: "YieldDistributor",
  bounty: "Bounty",
  saleFees: "SaleFees",
  shop: "Shop",
  cosmetics: "Cosmetics",
  itemFees: "ItemFees",
  letterpress: "Letterpress",
};

const ROLE_NAMES: Record<RoleKey, string> = {
  owner: "the owner",
  treasury: "the treasury",
  signer: "the signer",
  keeper: "the keeper",
  priceKeeper: "the price keeper",
};

/** Every check for the registry `d` (the tab skips the ones whose contract isn't deployed). */
export function wiringChecks(d: Deployments): WiringCheck[] {
  const c = d.contracts;
  const at = (k: ContractKey): Expect => ({ kind: "address", of: c[k], name: NAMES[k] });
  const role = (k: RoleKey): Expect => ({ kind: "address", of: d.roles[k], name: ROLE_NAMES[k] });
  const out: WiringCheck[] = [];

  // --- fees: who may route into the FeeRouter, and who it pays -------------------------------------
  const collectors: ContractKey[] = ["letters", "words", "rolls", "staking", "prestige", "saleFees", "shop", "itemFees", "letterpress"];
  for (const k of collectors) {
    out.push({
      id: `collector:${k}`,
      group: "Fees",
      label: `FeeRouter collects from ${NAMES[k]}`,
      contract: "feeRouter",
      fn: "isCollector",
      args: [c[k]],
      expect: { kind: "true" },
      note: "a contract that isn't a collector reverts every payment it routes",
    });
  }
  out.push(
    { id: "payer:pool", group: "Fees", label: "Rewards Pool paid by YieldDistributor", contract: "feeRouter", fn: "poolPayer", expect: at("yieldDistributor") },
    { id: "payer:jackpot", group: "Fees", label: "Jackpot pot paid by Jackpot", contract: "feeRouter", fn: "jackpotPayer", expect: at("jackpot") },
    { id: "payer:bounty", group: "Fees", label: "Bounty pot paid by Bounty", contract: "feeRouter", fn: "bountyPayer", expect: at("bounty") },
    { id: "itemFees:router", group: "Fees", label: "ItemFees routes to this FeeRouter", contract: "itemFees", fn: "feeRouter", expect: at("feeRouter") },
  );

  // --- letters and words: who may raise them -------------------------------------------------------
  out.push(
    { id: "upgrader:rolls", group: "Raising", label: "Letters lets Rolls raise letters", contract: "letters", fn: "isUpgrader", args: [c.rolls], expect: { kind: "true" } },
    { id: "upgrader:words", group: "Raising", label: "Letters lets Words take letters", contract: "letters", fn: "isUpgrader", args: [c.words], expect: { kind: "true" } },
    { id: "upgraders:locked", group: "Raising", label: "Letters' upgraders locked", contract: "letters", fn: "upgradersLocked", expect: { kind: "true" }, note: "Deploy.s.sol locks them; nobody can add one after" },
    { id: "words:rolls", group: "Raising", label: "Words' Rolls", contract: "words", fn: "rolls", expect: at("rolls") },
    { id: "words:prestige", group: "Raising", label: "Words' Prestige", contract: "words", fn: "prestige", expect: at("prestige") },
    { id: "rolls:staking", group: "Raising", label: "Rolls' Staking", contract: "rolls", fn: "staking", expect: at("staking") },
    { id: "words:raisersLocked", group: "Raising", label: "Words' raisers locked", contract: "words", fn: "raisersLocked", expect: { kind: "info" }, note: "the owner locks them once Rolls and Prestige are final (decisions.md #95)" },
    { id: "rolls:stakingLocked", group: "Raising", label: "Rolls' Staking locked", contract: "rolls", fn: "stakingLocked", expect: { kind: "info" }, note: "the owner locks it once Staking is final (decisions.md #95)" },
    { id: "letters:forger", group: "Raising", label: "Letterpress (Letters' forger)", contract: "letters", fn: "forger", expect: { kind: "info" }, note: "0x0 until Letterpress launches; named once" },
  );

  // --- keys: each contract names the registry's role wallets ---------------------------------------
  for (const k of ["letters", "rolls", "staking", "prestige"] as const) {
    out.push({ id: `signer:${k}`, group: "Keys", label: `${NAMES[k]} signer`, contract: k, fn: "signer", expect: role("signer") });
  }
  out.push({ id: "signer:words", group: "Keys", label: "Words claim signer (first-day vouchers)", contract: "words", fn: "claimSigner", expect: role("signer") });
  for (const k of ["jackpot", "yieldDistributor", "bounty"] as const) {
    out.push({ id: `keeper:${k}`, group: "Keys", label: `${NAMES[k]} keeper`, contract: k, fn: "keeper", expect: role("keeper") });
  }
  out.push({ id: "keeper:answerChain", group: "Keys", label: "AnswerChain keeper is the Jackpot", contract: "answerChain", fn: "keeper", expect: at("jackpot") });
  for (const k of PRICED_CONTRACTS) {
    out.push({ id: `priceKeeper:${k}`, group: "Keys", label: `${NAMES[k]} price keeper`, contract: k, fn: "priceKeeper", expect: role("priceKeeper") });
  }

  // --- the Shop ------------------------------------------------------------------------------------
  out.push(
    { id: "shop:cosmetics", group: "Shop", label: "Shop mints on this Cosmetics", contract: "shop", fn: "cosmetics", expect: at("cosmetics") },
    { id: "cosmetics:minter", group: "Shop", label: "Cosmetics lets the Shop mint", contract: "cosmetics", fn: "isMinter", args: [c.shop], expect: { kind: "true" }, note: "without it every purchase reverts" },
    { id: "shop:paused", group: "Shop", label: "Shop paused", contract: "shop", fn: "paused", expect: { kind: "false" } },
    { id: "itemFees:paused", group: "Shop", label: "ItemFees paused", contract: "itemFees", fn: "paused", expect: { kind: "false" } },
    { id: "shop:revenue", group: "Shop", label: "Shop revenue wallet", contract: "shop", fn: "revenueWallet", expect: { kind: "info" } },
    { id: "letterpress:signer", group: "Keys", label: "Letterpress signer", contract: "letterpress", fn: "signer", expect: role("signer") },
    { id: "letterpress:paused", group: "Raising", label: "Letterpress paused", contract: "letterpress", fn: "paused", expect: { kind: "false" } },
  );
  return out;
}

/** Whether a check can be read: its contract is deployed and every address argument is known. */
export function checkReadable(check: WiringCheck, d: Deployments): boolean {
  if (!d.contracts[check.contract]) return false;
  return (check.args ?? []).every((a) => a !== null && a !== undefined);
}

export type Verdict =
  | { state: "ok"; shown: string }
  | { state: "wrong"; shown: string; want: string }
  | { state: "unknown"; shown: "?" }
  | { state: "info"; shown: string }
  /** The registry has no address to compare it with. */
  | { state: "unset"; shown: string };

const ZERO = "0x0000000000000000000000000000000000000000";

/** Judge one read: `value` is what the view answered, or `undefined` when the read failed. */
export function judge(check: WiringCheck, value: unknown): Verdict {
  if (value === undefined) return { state: "unknown", shown: "?" };
  const shown = typeof value === "string" ? (value.toLowerCase() === ZERO ? "0x0 (none)" : value) : String(value);
  const e = check.expect;
  if (e.kind === "info") return { state: "info", shown };
  if (e.kind === "true") return value === true ? { state: "ok", shown: "yes" } : { state: "wrong", shown: "no", want: "yes" };
  if (e.kind === "false") return value === false ? { state: "ok", shown: "no" } : { state: "wrong", shown: "yes", want: "no" };
  if (!e.of) return { state: "unset", shown };
  return typeof value === "string" && value.toLowerCase() === e.of.toLowerCase()
    ? { state: "ok", shown }
    : { state: "wrong", shown, want: `${e.name} (${e.of})` };
}
