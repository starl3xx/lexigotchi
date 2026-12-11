/**
 * The test-ETH drip (decisions.md #134): the send from the relayer key, the weekly hold per
 * Farcaster account, and what the game says. The chain and Redis are faked; the route is held in
 * tests/gas-drip-route.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { generatePrivateKey } from "viem/accounts";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const TO = "0x4444444444444444444444444444444444444444" as const;

type Send = { to: string; value: bigint; data?: string; gas?: bigint };
const sends: Send[] = [];
const chain = {
  relayerBalance: 49_000_000_000_000_000n as bigint | Error,
  estimate: 21_500n as bigint | Error,
  receipt: { status: "success" } as { status: string },
  /** Errors the next sends throw, in order. */
  sendErrors: [] as Error[],
  /** The relayer's sends: mined, and mined plus pending. */
  nonce: { latest: 10, pending: 10 },
};
const client = {
  account: { address: "0x00000000000000000000000000000000000000aa" },
  getBalance: async () => {
    if (chain.relayerBalance instanceof Error) throw chain.relayerBalance;
    return chain.relayerBalance;
  },
  getTransactionCount: async ({ blockTag }: { blockTag: "latest" | "pending" }) => chain.nonce[blockTag],
  estimateGas: async () => {
    if (chain.estimate instanceof Error) throw chain.estimate;
    return chain.estimate;
  },
  sendTransaction: async (req: Send) => {
    sends.push(req);
    const err = chain.sendErrors.shift();
    if (err) throw err;
    return `0x${"ab".repeat(32)}`;
  },
  waitForTransactionReceipt: async () => ({ ...chain.receipt, blockNumber: 1n, logs: [] }),
};
vi.mock("viem", async (orig) => ({
  ...(await orig<typeof import("viem")>()),
  createWalletClient: () => ({ extend: () => client }),
}));

/** A Redis with just what the hold uses: SET NX with expiry, INCR, DECR, EXPIRE, DEL. */
const store = new Map<string, number | string>();
let redisOn = true;
const redis = {
  set: async (k: string, v: number | string, o: { nx?: boolean }) => {
    if (o.nx && store.has(k)) return null;
    store.set(k, v);
    return "OK";
  },
  incr: async (k: string) => {
    store.set(k, Number(store.get(k) ?? 0) + 1);
    return Number(store.get(k));
  },
  decr: async (k: string) => {
    store.set(k, Number(store.get(k) ?? 0) - 1);
    return Number(store.get(k));
  },
  /** Only the drip lock's compare-and-delete script is used. */
  eval: async (_script: string, keys: string[], args: string[]) => (store.get(keys[0]) === args[0] ? Number(store.delete(keys[0])) : 0),
  expire: async () => 1,
  del: async (k: string) => Number(store.delete(k)),
};
vi.mock("@/lib/redis", () => ({ getRedis: () => (redisOn ? redis : null) }));

const { relayGasDrip, GAS_DRIP_WEI, GAS_DRIP_RESERVE_WEI } = await import("@/lib/onchain/relayer");
const { BUILDER_DATA_SUFFIX } = await import("@/lib/onchain/builderCode");
const { holdGasDrip, releaseGasDrip, dripFidKey, GAS_DRIP_DAILY_CAP, lockGasDrip, unlockGasDrip } = await import("@/lib/onchain/gasDripHold");
const { gasDripLine } = await import("@/lib/onchain/gasDrip");

beforeEach(() => {
  vi.stubEnv("RELAYER_PRIVATE_KEY", generatePrivateKey());
  sends.length = 0;
  chain.relayerBalance = 49_000_000_000_000_000n;
  chain.estimate = 21_500n;
  chain.receipt = { status: "success" };
  chain.sendErrors = [];
  chain.nonce = { latest: 10, pending: 10 };
  store.clear();
  redisOn = true;
});

describe("relayGasDrip", () => {
  it("sends the drip with the builder code as its calldata, and a gas limit", async () => {
    const r = await relayGasDrip(TO);
    expect(r.kind).toBe("sent");
    expect(sends).toHaveLength(1);
    expect(sends[0]).toMatchObject({ to: TO, value: GAS_DRIP_WEI, data: BUILDER_DATA_SUFFIX });
    expect(sends[0].gas).toBeGreaterThanOrEqual(21_500n);
  });

  it("never takes the relayer below the reserve that pays for reveals", async () => {
    chain.relayerBalance = GAS_DRIP_RESERVE_WEI + GAS_DRIP_WEI - 1n;
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "drip_empty" });
    chain.relayerBalance = new Error("rpc down");
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "send_failed" });
    expect(sends).toHaveLength(0);
  });

  it("counts the relayer's pending sends against the reserve (Bugbot on #605)", async () => {
    chain.relayerBalance = GAS_DRIP_RESERVE_WEI + 2n * GAS_DRIP_WEI;
    chain.nonce = { latest: 10, pending: 12 }; // two sends not yet mined
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "drip_empty" });
    chain.nonce = { latest: 10, pending: 11 };
    expect((await relayGasDrip(TO)).kind).toBe("sent");
  });

  it("never sends to a wallet whose estimate fails, or that would cost too much", async () => {
    chain.estimate = new Error("execution reverted");
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "wallet_refuses" });
    chain.estimate = 500_000n;
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "gas_ceiling" });
    expect(sends).toHaveLength(0);
  });

  it("says a send that reverted was broadcast", async () => {
    chain.receipt = { status: "reverted" };
    expect((await relayGasDrip(TO)).kind).toBe("reverted");
  });

  it("never sends twice when the first may have gone out (Bugbot on #605)", async () => {
    chain.sendErrors = [new Error("already known")];
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "maybe_sent" });
    expect(sends).toHaveLength(1);
    sends.length = 0;
    chain.sendErrors = [new Error("replacement transaction underpriced")];
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "maybe_sent" });
    expect(sends).toHaveLength(1);
  });

  it("retries only a nonce another send took, and says when it never got one", async () => {
    chain.sendErrors = [new Error("nonce too low")];
    expect((await relayGasDrip(TO)).kind).toBe("sent");
    expect(sends).toHaveLength(2);
    sends.length = 0;
    chain.sendErrors = [new Error("nonce too low"), new Error("nonce too low"), new Error("nonce too low")];
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "not_accepted" });
    expect(sends).toHaveLength(3);
    chain.sendErrors = [new Error("insufficient funds for gas * price + value")];
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "drip_empty" });
  });

  it("never sends without the relayer key", async () => {
    vi.stubEnv("RELAYER_PRIVATE_KEY", "");
    expect(await relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "no_relayer" });
  });

  it("never sends on mainnet, whatever the route does", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "8453");
    try {
      const mainnet = await import("@/lib/onchain/relayer");
      expect(await mainnet.relayGasDrip(TO)).toEqual({ kind: "unavailable", reason: "mainnet" });
      expect(sends).toHaveLength(0);
    } finally {
      vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");
      vi.resetModules();
    }
  });
});

describe("the weekly hold per Farcaster account", () => {
  it("lets an account have one drip, until a drip that was never sent is given back", async () => {
    expect(await holdGasDrip(84532, 7)).toBe("ok");
    expect(await holdGasDrip(84532, 7)).toBe("taken");
    expect(await holdGasDrip(84532, 8)).toBe("ok");
    await releaseGasDrip(84532, 7);
    expect(store.has(dripFidKey(84532, 7))).toBe(false);
    expect(await holdGasDrip(84532, 7)).toBe("ok");
  });

  it("stops at the day's cap, holding nothing for the account it refused", async () => {
    for (let fid = 1; fid <= GAS_DRIP_DAILY_CAP; fid++) expect(await holdGasDrip(84532, fid)).toBe("ok");
    expect(await holdGasDrip(84532, 999)).toBe("full");
    expect(store.has(dripFidKey(84532, 999))).toBe(false);
  });

  it("refuses when Redis is unset: unknown is not no", async () => {
    redisOn = false;
    expect(await holdGasDrip(84532, 7)).toBe("unavailable");
    expect(await lockGasDrip(84532)).toBe("unavailable");
  });

  it("lets one drip run at a time, and only the drip that took the lock frees it (Bugbot on #605)", async () => {
    const first = await lockGasDrip(84532);
    expect(first).toEqual({ token: expect.any(String) });
    expect(await lockGasDrip(84532)).toBe("busy");
    await unlockGasDrip(84532, "another request's token");
    expect(await lockGasDrip(84532)).toBe("busy");
    await unlockGasDrip(84532, (first as { token: string }).token);
    expect(await lockGasDrip(84532)).toEqual({ token: expect.any(String) });
  });
});

describe("what the game says", () => {
  it("names each answer in the house style", () => {
    const answers = [
      { ok: true as const, status: "sent" },
      { ok: true as const, status: "pending" },
      ...["has_gas", "used", "drip_cap", "drip_empty", "wallet_refuses", "unconfirmed", "farcaster_required", "not_signed_in", "rate_limited", "try_again"].map(
        (error) => ({ ok: false as const, error }),
      ),
    ];
    for (const a of answers) {
      const { text } = gasDripLine(a, "Base Sepolia");
      expect(text).not.toMatch(/[—']/);
      expect(text).not.toMatch(/\bprice\b|invest|lottery/i);
    }
    expect(gasDripLine({ ok: true, status: "sent" }, "Base Sepolia")).toEqual({
      text: "Sent a little Base Sepolia ETH for gas. Now get your test $WORD.",
      tone: "good",
    });
    expect(gasDripLine({ ok: false, error: "used" }, "Base Sepolia").text).toMatch(/this week/);
    expect(gasDripLine({ ok: false, error: "http_500" }, "Base Sepolia").tone).toBe("bad");
  });
});
