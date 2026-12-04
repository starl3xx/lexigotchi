/**
 * POST /api/care/free-snack: one free snack per PROFILE per UTC day (Staking.feedWithSnack; starl3xx:
 * "only one wallet per profile should get a free anything"). Pinned: the voucher names the staker's
 * profile and verifies against the signer; a profile that used today's snack under ANY of its
 * wallets' keys is refused; the deadline never passes the day the voucher names; a database error
 * refuses rather than read the staker as a profile of its own.
 *
 * And only for a profile that proves one person, as the free daily letter does (decisions.md #119):
 * the real `resolveFreeIdentity` runs over mocked lookups (the Farcaster token, the profile session,
 * the X row, the Coinbase attestation), and one identity takes one snack a day however many profiles
 * it vouches for (a fake Redis holds it).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { recoverMessageAddress } from "viem";

const KEY = generatePrivateKey();
vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");
vi.stubEnv("SIGNER_PRIVATE_KEY", KEY);
vi.stubEnv("SIGNER_DRAW_SECRET", "test-secret-not-a-real-one");

const limited = new Set<string>();
vi.mock("@/lib/ratelimit", () => ({ allow: async (kind: string) => !limited.has(kind) }));

// Made-up wallets: P is the profile's account (its first wallet), S a second wallet that stakes,
// C a caretaker in a profile of its own.
const P = "0x1111111111111111111111111111111111111111";
const S = "0x2222222222222222222222222222222222222222";
const C = "0x3333333333333333333333333333333333333333";
const DAY = 20_400;
let now = DAY * 86_400 + 3_600;
let toggle = true;
let used: Record<string, number> = {};
let links: ((a: string) => Promise<{ account: string; wallets: string[] }>) | null = null;

vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  readChainTime: async () => now,
  getPublicClient: () => ({
    readContract: async ({ functionName, args }: { functionName: string; args?: readonly string[] }) =>
      functionName === "freeDailySnack" ? toggle : (used[String(args?.[0]).toLowerCase()] ?? 0),
  }),
}));
vi.mock("@/lib/db/walletLinks", () => ({
  accountWalletsStrict: async (a: string) => (links ? links(a) : { account: a.toLowerCase(), wallets: [a.toLowerCase()] }),
  accountWallets: async () => {
    throw new Error("the snack passes its own strict profile read");
  },
}));

// The identity's lookups. A request carries its Farcaster sign-in as `authorization: Bearer fid:<n>`
// and its profile session as `x-lexigotchi-session: <wallet>`, both read by these mocks only.
let verified = new Set<string>();
let coinbaseDown = false;
let coinbaseAsked = 0;
let fidVerifies = new Map<number, string[]>();
vi.mock("@/lib/auth/quickAuth", () => ({
  getAuthedFid: async (req: Request) => {
    const h = req.headers.get("authorization");
    return h?.startsWith("Bearer fid:") ? Number(h.slice(11)) : null;
  },
}));
vi.mock("@/lib/profile/session", () => ({
  profilesEnabled: () => false,
  sessionAddress: (req: Request) => req.headers.get("x-lexigotchi-session")?.toLowerCase() ?? null,
}));
vi.mock("@/lib/db/freeClaims", () => ({
  keyOwnedByProfile: async ({ fid, accountWallets }: { fid: number; accountWallets: readonly string[] }) =>
    (fidVerifies.get(fid) ?? []).some((w) => accountWallets.includes(w)),
}));
vi.mock("@/lib/onchain/verifications", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/verifications")>()),
  isCoinbaseVerified: async (w: string) => {
    coinbaseAsked++;
    if (coinbaseDown) throw new Error("mainnet RPC down");
    return verified.has(w.toLowerCase());
  },
}));

// A fake Upstash: SET NX with a value, GET, or none at all, or one that throws.
let store: Map<string, string> | null = new Map();
let redisThrows = false;
vi.mock("@/lib/redis", () => ({
  getRedis: () =>
    store && {
      set: async (k: string, v: string, o: { nx?: boolean }) => {
        if (redisThrows) throw new Error("redis timeout");
        if (o.nx && store!.has(k)) return null;
        store!.set(k, v);
        return "OK";
      },
      get: async (k: string) => {
        if (redisThrows) throw new Error("redis timeout");
        return store!.get(k) ?? null;
      },
    },
}));

const call = async (body: unknown, headers: Record<string, string> = {}) => {
  const { POST } = await import("@/app/api/care/free-snack/route");
  const res = await POST(new Request("http://localhost/api/care/free-snack", { method: "POST", body: JSON.stringify(body), headers }));
  return { status: res.status, body: await res.json() };
};

beforeEach(() => {
  limited.clear();
  now = DAY * 86_400 + 3_600;
  toggle = true;
  used = {};
  links = async () => ({ account: P, wallets: [P, S] });
  verified = new Set([P]);
  coinbaseDown = false;
  coinbaseAsked = 0;
  fidVerifies = new Map();
  store = new Map();
  redisThrows = false;
});

describe("/api/care/free-snack", () => {
  it("signs a voucher for the STAKER's profile, whoever feeds, that the signer recovers", async () => {
    const { status, body } = await call({ wallet: C, staker: S });
    expect(status).toBe(200);
    expect(body.voucher.staker.toLowerCase()).toBe(S);
    expect(body.voucher.profile.toLowerCase()).toBe(P);
    expect(body.voucher.deadline).toBe(String(now + 600));

    const { freeSnackDigest } = await import("@/lib/onchain/digests");
    const { addressOf } = await import("@/lib/onchain/addresses");
    const digest = freeSnackDigest({
      staking: addressOf("staking"),
      caller: C,
      staker: S,
      profile: P,
      today: DAY,
      deadline: BigInt(body.voucher.deadline),
    });
    const signer = await recoverMessageAddress({ message: { raw: digest }, signature: body.voucher.sig });
    expect(signer).toBe(privateKeyToAccount(KEY).address);
  });

  it("refuses once the profile used today's snack, before it asks who the player is", async () => {
    used[P] = DAY + 1;
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 409, body: { error: "used_today" } });
    expect(coinbaseAsked).toBe(0);
  });

  it("refuses when a wallet used it as a profile of its own earlier today, then joined", async () => {
    used[S] = DAY + 1;
    expect(await call({ wallet: P, staker: P })).toMatchObject({ status: 409, body: { error: "used_today" } });
  });

  it("yesterday's snack doesn't count", async () => {
    used[P] = DAY;
    expect((await call({ wallet: P, staker: P })).status).toBe(200);
  });

  it("never lets the deadline pass the day it names", async () => {
    now = (DAY + 1) * 86_400 - 60;
    const { body } = await call({ wallet: P, staker: P });
    expect(body.voucher.deadline).toBe(String((DAY + 1) * 86_400 - 1));
  });

  it("refuses on a database error instead of reading the staker as its own profile", async () => {
    links = async () => {
      throw new Error("connection reset");
    };
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 503, body: { error: "try_again" } });
  });

  it("limits by IP, not only by the wallet the request names (Bugbot on #182)", async () => {
    limited.add("free-snack-ip");
    expect(await call({ wallet: C, staker: P })).toMatchObject({ status: 429, body: { error: "rate_limited" } });
  });

  it("says so when the free snack is switched off, and checks its input", async () => {
    toggle = false;
    expect(await call({ wallet: P, staker: P })).toMatchObject({ status: 409, body: { error: "no_free_snack" } });
    expect((await call({ wallet: "nope", staker: P })).status).toBe(400);
    expect((await call({ wallet: P })).status).toBe(400);
  });
});

describe("/api/care/free-snack: one person (decisions.md #119)", () => {
  // Three wallets, each a profile of its own, and nothing verified unless a test says so.
  beforeEach(() => {
    links = async (a: string) => ({ account: a.toLowerCase(), wallets: [a.toLowerCase()] });
    verified = new Set();
  });

  it("refuses a profile with no linked account or Coinbase-verified wallet", async () => {
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 403, body: { error: "verification_required" } });
  });

  it("counts a Coinbase-verified wallet anywhere in the STAKER's profile, whoever wakes", async () => {
    links = async () => ({ account: P, wallets: [P, S] });
    verified = new Set([S]);
    expect((await call({ wallet: C, staker: P })).status).toBe(200);
  });

  it("says Coinbase couldn't be asked, never that the player isn't verified", async () => {
    coinbaseDown = true;
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 502, body: { error: "verification_unavailable" } });
  });

  it("counts a Farcaster account that verified one of the profile's wallets", async () => {
    fidVerifies.set(77, [S]);
    expect((await call({ wallet: S, staker: S }, { authorization: "Bearer fid:77" })).status).toBe(200);
  });

  it("doesn't count a caretaker's own Farcaster account for someone else's profile", async () => {
    fidVerifies.set(77, [C]);
    expect(await call({ wallet: C, staker: S }, { authorization: "Bearer fid:77", "x-lexigotchi-session": C })).toMatchObject({
      status: 403,
      body: { error: "farcaster_wallet_unverified" },
    });
  });

  it("gives one Farcaster account one snack a day, however many profiles it signs in to", async () => {
    // Two profiles of their own, each with its own session, under one Farcaster sign-in: the session
    // makes the account count for both, as it does for the free letters.
    const as = (w: string) => ({ authorization: "Bearer fid:77", "x-lexigotchi-session": w });
    expect((await call({ wallet: S, staker: S }, as(S))).status).toBe(200);
    expect((await call({ wallet: S, staker: S }, as(S))).status).toBe(200); // the same profile again: a re-issue
    expect(await call({ wallet: C, staker: C }, as(C))).toMatchObject({ status: 409, body: { error: "used_today" } });
    now += 86_400; // a new day
    expect((await call({ wallet: C, staker: C }, as(C))).status).toBe(200);
  });

  it("gives one Coinbase-verified wallet's identity to one profile a day", async () => {
    links = async (a: string) => ({ account: a.toLowerCase() === S ? P : a.toLowerCase(), wallets: a.toLowerCase() === S ? [P, S] : [a.toLowerCase()] });
    verified = new Set([S]);
    expect((await call({ wallet: S, staker: S })).status).toBe(200);
    // S leaves P's profile mid-day (a new read of the links) and asks as a profile of its own.
    links = async (a: string) => ({ account: a.toLowerCase(), wallets: [a.toLowerCase()] });
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 409, body: { error: "used_today" } });
  });

  it("refuses when the hold can't be read or written: unknown is not no", async () => {
    verified = new Set([S]);
    redisThrows = true;
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 503, body: { error: "try_again" } });
    redisThrows = false;
    store = null;
    expect(await call({ wallet: S, staker: S })).toMatchObject({ status: 503, body: { error: "try_again" } });
  });
});

describe("GET /api/care/free-snack (read-only status mirror)", () => {
  const status = async (wallet: string, headers: Record<string, string> = {}) => {
    const { GET } = await import("@/app/api/care/free-snack/route");
    const res = await GET(new Request(`http://localhost/api/care/free-snack?wallet=${wallet}`, { headers }));
    return { status: res.status, body: (await res.json()) as { ok: boolean; status?: string; error?: string } };
  };

  beforeEach(() => {
    links = async (a: string) => ({ account: a.toLowerCase(), wallets: [a.toLowerCase()] });
    verified = new Set();
  });

  it("mirrors POST: available (without mutating Redis), self-hold still available, cross-profile hold used", async () => {
    const as = (w: string) => ({ authorization: "Bearer fid:77", "x-lexigotchi-session": w });
    // Available and read-only (does not create a Redis hold), with canonical profile & chain day
    expect(await status(S, as(S))).toMatchObject({ status: 200, body: { ok: true, status: "available", profile: S, day: DAY } });
    expect(store?.size).toBe(0);

    // After S obtains a voucher (holding fid:77 for S), S is still available until spent onchain,
    // while another profile C under the same fid:77 sees "used".
    expect((await call({ wallet: S, staker: S }, as(S))).status).toBe(200);
    expect(await status(S, as(S))).toMatchObject({ status: 200, body: { ok: true, status: "available", profile: S, day: DAY } });
    expect(await status(C, as(C))).toMatchObject({ status: 200, body: { ok: true, status: "used", profile: C, day: DAY } });

    // Once spent onchain, S sees "used".
    used[S] = DAY + 1;
    expect(await status(S, as(S))).toMatchObject({ status: 200, body: { ok: true, status: "used", profile: S, day: DAY } });
  });

  it("returns the shared canonical profile across linked wallets", async () => {
    links = async () => ({ account: P, wallets: [P, S] });
    verified = new Set([S]);
    expect(await status(P)).toMatchObject({ status: 200, body: { ok: true, status: "available", profile: P, day: DAY } });
    expect(await status(S)).toMatchObject({ status: 200, body: { ok: true, status: "available", profile: P, day: DAY } });
  });

  it("reports unverified honestly and falls back to unknown on Coinbase or Redis errors", async () => {
    expect(await status(S)).toMatchObject({ status: 200, body: { ok: true, status: "unverified" } });

    coinbaseDown = true;
    expect(await status(S)).toMatchObject({ status: 200, body: { ok: true, status: "unknown" } });
    coinbaseDown = false;

    verified = new Set([S]);
    redisThrows = true;
    expect(await status(S)).toMatchObject({ status: 200, body: { ok: true, status: "unknown" } });
    redisThrows = false;
    store = null;
    expect(await status(S)).toMatchObject({ status: 200, body: { ok: true, status: "unknown" } });
  });
});
