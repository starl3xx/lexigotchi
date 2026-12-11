/**
 * POST /api/faucet/gas (decisions.md #134): who gets test ETH, and when the hold is given back.
 * The send and the hold are faked here; tests/gas-drip-send.test.ts holds them.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const WALLET = "0x4444444444444444444444444444444444444444";
const LOW = 20_000_000_000_000n;

const env = vi.hoisted(() => ({
  fid: 4242 as number | null,
  balance: 0n as bigint | Error,
  hold: "ok" as "ok" | "taken" | "full" | "unavailable",
  send: { kind: "sent", txHash: "0xabc" } as { kind: string; txHash?: string; reason?: string },
  relayer: true,
  holds: [] as number[],
  releases: [] as number[],
  sends: [] as string[],
  lock: { token: "t1" } as { token: string } | "busy" | "unavailable",
  locks: 0,
  unlocks: [] as string[],
}));

vi.mock("@/lib/auth/quickAuth", () => ({ getAuthedFid: async () => env.fid }));
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));
vi.mock("@/lib/onchain/reads", () => ({
  getPublicClient: () => ({
    getBalance: async () => {
      if (env.balance instanceof Error) throw env.balance;
      return env.balance;
    },
  }),
}));
vi.mock("@/lib/onchain/relayer", () => ({
  relayerConfigured: () => env.relayer,
  relayGasDrip: async (to: string) => {
    env.sends.push(to);
    return env.send;
  },
}));
vi.mock("@/lib/onchain/gasDripHold", () => ({
  holdGasDrip: async (_chain: number, fid: number) => {
    env.holds.push(fid);
    return env.hold;
  },
  releaseGasDrip: async (_chain: number, fid: number) => void env.releases.push(fid),
  lockGasDrip: async () => {
    env.locks++;
    return env.lock;
  },
  unlockGasDrip: async (_chain: number, token: string) => void env.unlocks.push(token),
}));

const { POST } = await import("@/app/api/faucet/gas/route");

const ask = (body: unknown = { wallet: WALLET }) =>
  POST(new Request("http://localhost/api/faucet/gas", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
const answer = async (r: Response) => ({ status: r.status, body: (await r.json()) as { ok: boolean; error?: string; status?: string; txHash?: string } });

beforeEach(() => {
  Object.assign(env, {
    fid: 4242,
    balance: 0n,
    hold: "ok",
    send: { kind: "sent", txHash: "0xabc" },
    relayer: true,
    holds: [],
    releases: [],
    sends: [],
    lock: { token: "t1" },
    locks: 0,
    unlocks: [],
  });
});

describe("POST /api/faucet/gas", () => {
  it("sends to a signed-in Farcaster account's wallet that is out of gas", async () => {
    const r = await answer(await ask());
    expect(r).toEqual({ status: 200, body: { ok: true, status: "sent", txHash: "0xabc" } });
    expect(env.holds).toEqual([4242]);
    expect(env.sends).toEqual([WALLET]);
    expect(env.releases).toEqual([]);
    expect(env.locks).toBe(1);
    expect(env.unlocks).toEqual(["t1"]);
  });

  it("sends one drip at a time: a busy lock gives the hold back and sends nothing (Bugbot on #605)", async () => {
    env.lock = "busy";
    expect(await answer(await ask())).toMatchObject({ status: 503, body: { error: "try_again" } });
    expect(env.releases).toEqual([4242]);
    expect(env.sends).toEqual([]);
  });

  it("keeps the hold and the lock when the drip may have gone out, and while it is pending (Bugbot on #605)", async () => {
    env.send = { kind: "unavailable", reason: "maybe_sent" };
    expect(await answer(await ask())).toMatchObject({ status: 503, body: { error: "unconfirmed" } });
    expect(env.releases).toEqual([]);
    expect(env.unlocks).toEqual([]);
    env.send = { kind: "pending", txHash: "0xfed" };
    expect(await answer(await ask())).toEqual({ status: 200, body: { ok: true, status: "pending", txHash: "0xfed" } });
    expect(env.releases).toEqual([]);
    expect(env.unlocks).toEqual([]);
  });

  it("needs a Farcaster sign-in", async () => {
    env.fid = null;
    expect(await answer(await ask())).toMatchObject({ status: 401, body: { error: "farcaster_required" } });
    expect(env.holds).toEqual([]);
  });

  it("refuses a wallet that has gas, or whose balance can't be read, before holding anything", async () => {
    env.balance = LOW;
    expect(await answer(await ask())).toMatchObject({ status: 409, body: { error: "has_gas" } });
    env.balance = new Error("rpc down");
    expect(await answer(await ask())).toMatchObject({ status: 503, body: { error: "try_again" } });
    expect(env.holds).toEqual([]);
    expect(env.sends).toEqual([]);
  });

  it("refuses an account that had one this week, a full day, and an unreadable hold, sending nothing", async () => {
    for (const [hold, status, error] of [
      ["taken", 409, "used"],
      ["full", 429, "drip_cap"],
      ["unavailable", 503, "try_again"],
    ] as const) {
      env.hold = hold;
      expect(await answer(await ask())).toMatchObject({ status, body: { error } });
    }
    expect(env.sends).toEqual([]);
  });

  it("gives the hold back when nothing was broadcast, and keeps it when a send reverted", async () => {
    env.send = { kind: "unavailable", reason: "drip_empty" };
    expect(await answer(await ask())).toMatchObject({ status: 503, body: { error: "drip_empty" } });
    expect(env.releases).toEqual([4242]);
    expect(env.unlocks).toEqual(["t1"]);
    env.releases = [];
    env.send = { kind: "reverted", txHash: "0xdef" };
    expect(await answer(await ask())).toMatchObject({ status: 503, body: { error: "wallet_refuses" } });
    expect(env.releases).toEqual([]);
  });

  it("refuses a bad wallet, and answers try_again without the relayer key", async () => {
    expect(await answer(await ask({ wallet: "nope" }))).toMatchObject({ status: 400, body: { error: "bad_wallet" } });
    env.relayer = false;
    expect(await answer(await ask())).toMatchObject({ status: 503, body: { error: "try_again" } });
  });

  it("is not there on mainnet", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "8453");
    try {
      const { POST: mainnetPost } = await import("@/app/api/faucet/gas/route");
      const r = await mainnetPost(new Request("http://localhost/api/faucet/gas", { method: "POST", body: JSON.stringify({ wallet: WALLET }) }));
      expect(r.status).toBe(404);
      expect(env.sends).toEqual([]);
    } finally {
      vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");
      vi.resetModules();
    }
  });
});
