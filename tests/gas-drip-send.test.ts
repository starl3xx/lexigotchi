/**
 * The test-ETH drip (decisions.md #134, #135): the send from the relayer key, the weekly hold per
 * Farcaster account or wallet, the Base history check, and what the game says. The chain and Redis are faked; the route is held in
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

/** Base mainnet, as `hasUsedBase` reads it: one wallet's sent count, balance, and code. */
const mainnetRpc = { sent: 0, balance: 0n, code: "0x", fail: false };
vi.mock("@/lib/onchain/transport", async (orig) => {
  const { custom, toHex } = await import("viem");
  return {
    ...(await orig<typeof import("@/lib/onchain/transport")>()),
    rpcTransport: () =>
      custom(
        {
          request: async ({ method }: { method: string }) => {
            if (mainnetRpc.fail) throw new Error("rpc down");
            if (method === "eth_getTransactionCount") return toHex(mainnetRpc.sent);
            if (method === "eth_getBalance") return toHex(mainnetRpc.balance);
            if (method === "eth_getCode") return mainnetRpc.code;
            if (method === "eth_chainId") return "0x2105";
            throw new Error(`unexpected ${method}`);
          },
        },
        { retryCount: 0 },
      ),
  };
});

const { relayGasDrip, GAS_DRIP_WEI, GAS_DRIP_RESERVE_WEI, GAS_DRIP_WALLET_FLOOR_WEI } = await import("@/lib/onchain/relayer");
const { hasUsedBase } = await import("@/lib/onchain/mainnet");
const { BUILDER_DATA_SUFFIX } = await import("@/lib/onchain/builderCode");
const { holdGasDrip, releaseGasDrip, dripHoldKey, GAS_DRIP_DAILY_CAP, GAS_DRIP_WALLET_DAILY_CAP, lockGasDrip, unlockGasDrip } = await import(
  "@/lib/onchain/gasDripHold"
);
const fid = (n: number) => ({ kind: "fid" as const, fid: n });
const wallet = (a: string) => ({ kind: "wallet" as const, wallet: a });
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
  Object.assign(mainnetRpc, { sent: 0, balance: 0n, code: "0x", fail: false });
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

  it("stops a wallet's drip at its higher floor, kept for Farcaster testers (decisions.md #135)", async () => {
    chain.relayerBalance = GAS_DRIP_WALLET_FLOOR_WEI + GAS_DRIP_WEI - 1n;
    expect(await relayGasDrip(TO, GAS_DRIP_WALLET_FLOOR_WEI)).toEqual({ kind: "unavailable", reason: "drip_empty" });
    expect((await relayGasDrip(TO)).kind).toBe("sent");
    // A floor below the reveals' reserve never lowers it.
    chain.relayerBalance = GAS_DRIP_RESERVE_WEI;
    expect(await relayGasDrip(TO, 0n)).toEqual({ kind: "unavailable", reason: "drip_empty" });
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

describe("the weekly hold per Farcaster account or wallet", () => {
  it("lets an account have one drip, until a drip that was never sent is given back", async () => {
    expect(await holdGasDrip(84532, fid(7))).toBe("ok");
    expect(await holdGasDrip(84532, fid(7))).toBe("taken");
    expect(await holdGasDrip(84532, fid(8))).toBe("ok");
    await releaseGasDrip(84532, fid(7));
    expect(store.has(dripHoldKey(84532, fid(7)))).toBe(false);
    expect(await holdGasDrip(84532, fid(7))).toBe("ok");
  });

  it("stops at the day's cap, holding nothing for the account it refused", async () => {
    for (let n = 1; n <= GAS_DRIP_DAILY_CAP; n++) expect(await holdGasDrip(84532, fid(n))).toBe("ok");
    expect(await holdGasDrip(84532, fid(999))).toBe("full");
    expect(store.has(dripHoldKey(84532, fid(999)))).toBe(false);
  });

  it("holds a wallet once a week whatever its case, apart from Farcaster accounts (decisions.md #135)", async () => {
    const a = "0x5555555555555555555555555555555555555555";
    expect(await holdGasDrip(84532, wallet(a))).toBe("ok");
    expect(await holdGasDrip(84532, wallet(a.toUpperCase().replace("0X", "0x")))).toBe("taken");
    expect(await holdGasDrip(84532, fid(5))).toBe("ok");
    await releaseGasDrip(84532, wallet(a));
    expect(await holdGasDrip(84532, wallet(a))).toBe("ok");
  });

  it("counts wallet drips on their own day's cap, so wallets can't use up Farcaster's (decisions.md #135)", async () => {
    const w = (n: number) => wallet(`0x${n.toString(16).padStart(40, "0")}`);
    for (let n = 1; n <= GAS_DRIP_WALLET_DAILY_CAP; n++) expect(await holdGasDrip(84532, w(n))).toBe("ok");
    expect(await holdGasDrip(84532, w(999))).toBe("full");
    expect(store.has(dripHoldKey(84532, w(999)))).toBe(false);
    expect(await holdGasDrip(84532, fid(1))).toBe("ok");
  });

  it("refuses when Redis is unset: unknown is not no", async () => {
    redisOn = false;
    expect(await holdGasDrip(84532, fid(7))).toBe("unavailable");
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

describe("hasUsedBase (decisions.md #135)", () => {
  it("counts a wallet that sent on Base mainnet, holds ETH there, or is a smart wallet deployed there", async () => {
    expect(await hasUsedBase(TO)).toBe(false);
    mainnetRpc.sent = 1;
    expect(await hasUsedBase(TO)).toBe(true);
    Object.assign(mainnetRpc, { sent: 0, balance: 1n });
    expect(await hasUsedBase(TO)).toBe(true);
    Object.assign(mainnetRpc, { balance: 0n, code: "0x6080" });
    expect(await hasUsedBase(TO)).toBe(true);
  });

  it("throws when Base can't be read: unknown is not no", async () => {
    mainnetRpc.fail = true;
    await expect(hasUsedBase(TO)).rejects.toThrow();
  });
});

describe("what the game says", () => {
  it("names each answer in the house style", () => {
    const answers = [
      { ok: true as const, status: "sent" },
      { ok: true as const, status: "pending" },
      ...["has_gas", "used", "wallet_used", "no_base_history", "wrong_wallet", "sign_in_required", "drip_cap", "drip_empty", "wallet_refuses", "unconfirmed", "farcaster_required", "not_signed_in", "rate_limited", "try_again"].map(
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
