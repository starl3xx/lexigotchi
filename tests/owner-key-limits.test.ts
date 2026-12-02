/**
 * The owner key's limits (decisions.md #95; the owner, 2026-12-01: "we should make it so the owner key
 * can't set itself as those things", then "contracts only, set once" and "cap it").
 *
 * The contracts enforce them (`forge test` proves each); this holds the parts that live in two places
 * to each other:
 * - YieldDistributor's DAILY_CAP_BPS is the game's own daily rate (`params.ts`), and the keeper's
 *   daily pot never exceeds it.
 * - Bounty's PERIOD_DAYS is the game's bounty week, and the week the keeper settles is the only one
 *   the contract opens.
 * - The deploy names the payers once, and locks the upgraders after naming Rolls and Words.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { DEFAULT_PARAMS } from "@/lib/params";
import { bountyPeriodToSettle } from "@/lib/keeper/jobs";

const sol = (name: string) => readFileSync(`contracts/src/${name}.sol`, "utf8");
const constant = (src: string, name: string) => {
  const m = src.match(new RegExp(`${name}\\s*=\\s*([0-9_]+)\\s*;`));
  if (!m) throw new Error(`${name} not found`);
  return Number(m[1].replace(/_/g, ""));
};

describe("a day's earnings", () => {
  const capBps = constant(sol("YieldDistributor"), "DAILY_CAP_BPS");

  it("are capped at the game's own daily rate", () => {
    expect(capBps).toBe(Math.round(DEFAULT_PARAMS.staking.dailyDistributionRate * 10_000));
  });

  it("the keeper's pot always fits under the cap, for any pool", () => {
    // jobs.ts openStream: pot = bucket × rate, with the rate in millionths, rounded down.
    const rateMicros = BigInt(Math.round(DEFAULT_PARAMS.staking.dailyDistributionRate * 1e6));
    for (const bucket of [0n, 1n, 99n, 100n, 12_345_678_901_234_567_890n, 10n ** 30n + 7n]) {
      const pot = (bucket * rateMicros) / 1_000_000n;
      const cap = (bucket * BigInt(capBps)) / 10_000n;
      expect(pot <= cap, `bucket ${bucket}`).toBe(true);
    }
  });
});

describe("a bounty week", () => {
  const periodDays = constant(sol("Bounty"), "PERIOD_DAYS");

  it("is the game's bounty week", () => expect(periodDays).toBe(DEFAULT_PARAMS.bounty.periodDays));

  it("the keeper settles exactly the week the contract will open", () => {
    // Bounty._checkOpen: epochId must be (day / PERIOD_DAYS) - 1.
    for (let day = 0; day < 400; day++) {
      const period = bountyPeriodToSettle(day);
      if (period === null) continue;
      expect(period).toBe(Math.floor(day / periodDays) - 1);
    }
  });
});

describe("the deploy", () => {
  const deploy = readFileSync("contracts/script/Deploy.s.sol", "utf8");

  it("names the payers once", () => expect(deploy.match(/\.setPayers\(/g)?.length).toBe(1));

  it("locks the upgraders after naming Rolls and Words", () => {
    const lock = deploy.indexOf(".lockUpgraders()");
    expect(lock).toBeGreaterThan(deploy.indexOf(".setUpgrader(address(a.rolls), true)"));
    expect(lock).toBeGreaterThan(deploy.indexOf(".setUpgrader(address(a.words), true)"));
    expect(deploy.match(/\.setUpgrader\(/g)?.length).toBe(2);
  });

  it("names no forge (forging is off at launch)", () => expect(deploy).not.toMatch(/\.setForger\(/));

  // The owner, 2026-12-01: "add a lock, use it later". The deploy names Words' raisers and Rolls'
  // Staking once each and leaves them unlocked, so a Prestige can still be replaced while testing;
  // the owner locks them by hand (docs/next-redeploy.md section 7), and /terms says which.
  it("names Words' raisers and Rolls' Staking once, and leaves the locks to the owner", () => {
    expect(deploy.match(/\.setRolls\(/g)?.length).toBe(1);
    expect(deploy.match(/\.setPrestige\(/g)?.length).toBe(1);
    expect(deploy.match(/\.setStaking\(/g)?.length).toBe(1);
    const code = deploy.replace(/\/\/.*$/gm, ""); // its comment names the locks
    expect(code).not.toMatch(/\.lockRaisers\(\)|\.lockStaking\(\)/);
  });
});
