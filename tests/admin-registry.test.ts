// @vitest-environment jsdom
/**
 * The console's address registry (lib/admin/deployments), the wiring it is checked against
 * (lib/admin/wiring), and the defaults a form starts from (lib/admin/contracts). What is pinned:
 *   - the export IS the committed file when nothing changed: its flags, deploy block, comments, and
 *     Shop block survive (an export that dropped `wordsGate` or `claimTiers` turned the app's gated
 *     claim off on the next commit);
 *   - a browser keeps only the fields that differ, stamped with the committed suite, and a save made
 *     for another suite (or in the old whole-registry shape) is dropped, never merged over a redeploy;
 *   - every wiring check reads a view the contract has, and a failed read is "unknown", never "no";
 *   - no form starts a $WORD amount at a price fixed when the file loaded, and no form starts a
 *     dictionary root, an item update, or an item's sale switch at a value that does harm if sent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sepoliaFile from "../config/deployments.base-sepolia.json";
import mainnetFile from "../config/deployments.json";

// These tests are about a network with no contracts (tests/helpers/practiceRegistry).
vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));

type Registry = typeof import("@/lib/admin/deployments");

async function registry(chainId: "8453" | "84532"): Promise<Registry> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", chainId);
  return import("@/lib/admin/deployments");
}

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllEnvs());

describe("exportRegistry", () => {
  it("is the committed Sepolia file itself when nothing changed (flags, deploy block, Shop block)", async () => {
    const r = await registry("84532");
    expect(r.exportRegistry(r.BASE_DEPLOYMENTS)).toEqual(sepoliaFile);
  });

  it("is the committed mainnet file itself when nothing changed", async () => {
    const r = await registry("8453");
    expect(r.exportRegistry(r.BASE_DEPLOYMENTS)).toEqual(mainnetFile);
  });

  it("puts a Shop contract in the shop block, never in contracts", async () => {
    const r = await registry("84532");
    const addr = "0x00000000000000000000000000000000000000aa";
    const out = r.exportRegistry({ ...r.BASE_DEPLOYMENTS, contracts: { ...r.BASE_DEPLOYMENTS.contracts, itemFees: addr } }) as {
      contracts: Record<string, unknown>;
      shop: Record<string, unknown>;
    };
    expect(out.shop.itemFees).toBe(addr);
    expect("itemFees" in out.contracts).toBe(false);
  });
});

describe("saved overrides", () => {
  const other = "0x00000000000000000000000000000000000000bb";

  it("keep only the fields that differ, stamped with the committed suite", async () => {
    const r = await registry("84532");
    r.saveDeployments({ ...r.BASE_DEPLOYMENTS, roles: { ...r.BASE_DEPLOYMENTS.roles, keeper: other } });
    const raw = JSON.parse(window.localStorage.getItem("lexigotchi:deployments:84532")!);
    expect(raw).toEqual({ baseStamp: r.BASE_STAMP, roles: { keeper: other }, contracts: {} });
    expect(r.overrides(r.loadDeployments()).map((o) => o.field)).toEqual(["roles.keeper"]);
  });

  it("are removed when nothing differs", async () => {
    const r = await registry("84532");
    r.saveDeployments({ ...r.BASE_DEPLOYMENTS, roles: { ...r.BASE_DEPLOYMENTS.roles, keeper: other } });
    r.saveDeployments(r.BASE_DEPLOYMENTS);
    expect(window.localStorage.getItem("lexigotchi:deployments:84532")).toBeNull();
  });

  it("saved for another suite are dropped, never merged over the committed addresses", async () => {
    const r = await registry("84532");
    window.localStorage.setItem(
      "lexigotchi:deployments:84532",
      JSON.stringify({ baseStamp: "84532:1:0xold", contracts: { feeRouter: other } }),
    );
    expect(r.loadDeployments()).toEqual(r.BASE_DEPLOYMENTS);
    expect(window.localStorage.getItem("lexigotchi:deployments:84532")).toBeNull();
  });

  it("in the old whole-registry shape (no stamp) are dropped", async () => {
    const r = await registry("84532");
    window.localStorage.setItem(
      "lexigotchi:deployments:84532",
      JSON.stringify({ chainId: 84532, wordToken: other, roles: {}, contracts: { feeRouter: other } }),
    );
    expect(r.loadDeployments().contracts.feeRouter).toBe(r.BASE_DEPLOYMENTS.contracts.feeRouter);
    expect(r.overrides(r.loadDeployments())).toEqual([]);
  });

  it("change their stamp when the committed suite does", async () => {
    const r = await registry("84532");
    expect(r.BASE_STAMP).toBe(`84532:${sepoliaFile.deployBlock}:${sepoliaFile.contracts.feeRouter.toLowerCase()}`);
  });
});

describe("wiring checks", () => {
  it("each read a view the contract's ABI has, with the right number of arguments", async () => {
    const r = await registry("84532");
    const { wiringChecks } = await import("@/lib/admin/wiring");
    const { ABI_BY_KEY } = await import("@/lib/admin/abiByKey");
    for (const c of wiringChecks(r.BASE_DEPLOYMENTS)) {
      const abi = ABI_BY_KEY[c.contract] as readonly { type: string; name?: string; stateMutability?: string; inputs?: readonly unknown[] }[];
      const fn = abi.find((x) => x.type === "function" && x.name === c.fn && (x.inputs?.length ?? 0) === (c.args?.length ?? 0));
      expect(fn, `${c.contract}.${c.fn}`).toBeDefined();
      expect(["view", "pure"]).toContain(fn!.stateMutability);
    }
  });

  it("are all readable on the committed Sepolia registry", async () => {
    const r = await registry("84532");
    const { wiringChecks, checkReadable } = await import("@/lib/admin/wiring");
    const unreadable = wiringChecks(r.BASE_DEPLOYMENTS).filter((c) => !checkReadable(c, r.BASE_DEPLOYMENTS));
    expect(unreadable.map((c) => c.id)).toEqual([]);
  });

  it("skip every check on mainnet, where nothing is deployed yet", async () => {
    const r = await registry("8453");
    const { wiringChecks, checkReadable } = await import("@/lib/admin/wiring");
    expect(wiringChecks(r.BASE_DEPLOYMENTS).filter((c) => checkReadable(c, r.BASE_DEPLOYMENTS))).toEqual([]);
  });

  it("judge Letters' forger against the registry's Letterpress", async () => {
    const r = await registry("84532");
    const { wiringChecks, judge } = await import("@/lib/admin/wiring");
    const forger = wiringChecks(r.BASE_DEPLOYMENTS).find((c) => c.id === "letters:forger")!;
    expect(judge(forger, r.BASE_DEPLOYMENTS.contracts.letterpress).state).toBe("ok");
    expect(judge(forger, "0x0000000000000000000000000000000000000000").state).toBe("wrong");
  });

  it("judge a failed read unknown, never no", async () => {
    const { judge } = await import("@/lib/admin/wiring");
    expect(judge({ id: "x", group: "g", label: "l", contract: "letters", fn: "upgradersLocked", expect: { kind: "true" } }, undefined).state).toBe("unknown");
    expect(judge({ id: "x", group: "g", label: "l", contract: "letters", fn: "upgradersLocked", expect: { kind: "true" } }, false).state).toBe("wrong");
    const at = { kind: "address" as const, of: "0x00000000000000000000000000000000000000Aa", name: "Jackpot" };
    expect(judge({ id: "x", group: "g", label: "l", contract: "answerChain", fn: "keeper", expect: at }, "0x00000000000000000000000000000000000000aa").state).toBe("ok");
    expect(judge({ id: "x", group: "g", label: "l", contract: "answerChain", fn: "keeper", expect: { ...at, of: null } }, "0x01").state).toBe("unset");
  });
});

describe("form defaults", () => {
  it("never start a $WORD amount at a price fixed when the file loaded", async () => {
    const { CONTRACTS } = await import("@/lib/admin/contracts");
    const priced = /price|fee|cost/i;
    for (const c of CONTRACTS) {
      for (const a of [...c.ctor, ...c.fns.flatMap((f) => f.args)]) {
        if (a.type !== "uint256" || !priced.test(a.name) || a.name === "dailyPrice") continue;
        expect(a.default, `${c.name} ${a.name}`).toBeUndefined();
      }
    }
  });

  it("fill a priced field at the peg as it is now", async () => {
    const { CONTRACT_BY_KEY, argDefault } = await import("@/lib/admin/contracts");
    const { setLiveWordUsd } = await import("@/lib/params");
    const { usdToWordWei } = await import("@/lib/admin/format");
    const arg = CONTRACT_BY_KEY.rolls.fns.find((f) => f.fn === "setRollPrice")!.args[0];
    expect(arg.usd).toBeGreaterThan(0);
    setLiveWordUsd(0.0000005, Date.now());
    expect(argDefault(arg)).toBe(usdToWordWei(arg.usd!));
    const before = argDefault(arg);
    setLiveWordUsd(0.000001, Date.now());
    expect(BigInt(argDefault(arg))).toBeLessThan(BigInt(before));
  });

  it("leave the dictionary root, an item update, and a new item's sale switch safe", async () => {
    const { CONTRACT_BY_KEY } = await import("@/lib/admin/contracts");
    const root = CONTRACT_BY_KEY.words.fns.find((f) => f.fn === "setDictionaryRoot")!;
    expect(root.args[0].default).toBeUndefined();
    const update = CONTRACT_BY_KEY.shop.fns.find((f) => f.fn === "updateItem")!;
    expect(update.args.filter((a) => a.default !== undefined)).toEqual([]);
    const add = CONTRACT_BY_KEY.shop.fns.find((f) => f.fn === "addItem")!;
    expect(add.args.find((a) => a.name === "active")!.default).toBe("false");
    const carve = CONTRACT_BY_KEY.feeRouter.fns.find((f) => f.fn === "setBountyCarveBps")!;
    expect(carve.danger).toBe(true);
    expect(carve.args[0].default).not.toBe("0");
  });
});
