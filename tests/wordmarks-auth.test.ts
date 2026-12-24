import { beforeEach, describe, expect, it, vi } from "vitest";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const LINKED = "0x2222222222222222222222222222222222222222";
const STRANGER = "0x3333333333333333333333333333333333333333";

const mocks = vi.hoisted(() => ({
  profilesEnabled: true,
  sessionWallet: null as string | null,
  authedFid: null as number | null,
  allow: true,
  accountWalletsError: false,
  neynarProfile: null as { linkedWallets: string[] } | null,
  dbFallbackRows: [] as { fid: number }[],
  prefs: {
    pinnedWordmark: null as string | null,
    showX: true,
    showFarcaster: true,
    showTelegram: false,
  },
  unlockedIds: new Set<string>(["lexi-og"]),
}));

vi.mock("@/lib/profile/session", () => ({
  profilesEnabled: () => mocks.profilesEnabled,
  sessionAddress: () => mocks.sessionWallet,
}));
vi.mock("@/lib/auth/quickAuth", () => ({
  getAuthedFid: async () => mocks.authedFid,
}));
vi.mock("@/lib/auth/clientIp", () => ({ clientIp: () => "127.0.0.1" }));
vi.mock("@/lib/ratelimit", () => ({ allow: async () => mocks.allow }));
vi.mock("@/lib/db/client", () => ({
  isCampaignConfigured: () => true,
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => mocks.dbFallbackRows,
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/db/profiles", () => ({ isMissingTable: () => false }));
vi.mock("@/lib/db/walletLinks", () => ({
  accountWalletsStrict: async (addr: string) => {
    if (mocks.accountWalletsError) throw new Error("db down");
    const lower = addr.toLowerCase();
    if (lower === ACCOUNT || lower === LINKED) {
      return { account: ACCOUNT, wallets: [ACCOUNT, LINKED] };
    }
    return { account: lower, wallets: [lower] };
  },
}));
vi.mock("@/lib/neynar", () => ({
  lookupProfile: async () => mocks.neynarProfile,
}));
vi.mock("@/lib/db/wordmarks", () => ({
  getPlayerCardPrefs: async () => ({ ...mocks.prefs }),
  updatePlayerCardPrefs: async (_acct: string, patch: Record<string, unknown>) => {
    Object.assign(mocks.prefs, patch);
    return { ...mocks.prefs };
  },
  upsertWordmarkUnlocks: async () => {},
}));
vi.mock("@/lib/wordmarksServer", () => ({
  loadPlayerCollector: async (acct: string) => ({
    ok: true,
    live: true,
    account: acct,
    pinnedWordmark: null,
    socials: {},
    stats: { words: 1, dictionaryPct: 0.02, rank: 1, awake: 1, staked: 1, wins: 0, streak: 1 },
    topWords: [],
    wordmarks: [
      { id: "lexi-og", unlocked: mocks.unlockedIds.has("lexi-og"), tier: mocks.unlockedIds.has("lexi-og") ? 1 : 0 },
    ],
  }),
}));

import { GET, PATCH } from "@/app/api/profile/wordmarks/route";

beforeEach(() => {
  mocks.profilesEnabled = true;
  mocks.sessionWallet = null;
  mocks.authedFid = null;
  mocks.allow = true;
  mocks.accountWalletsError = false;
  mocks.neynarProfile = null;
  mocks.dbFallbackRows = [];
  mocks.prefs = { pinnedWordmark: null, showX: true, showFarcaster: true, showTelegram: false };
  mocks.unlockedIds = new Set(["lexi-og"]);
});

describe("/api/profile/wordmarks Farcaster Quick Auth & wallet session auth", () => {
  it("allows pinning via Farcaster Quick Auth without a wallet session when FID owns the wallet", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = { linkedWallets: [LINKED] };

    const req = new Request("https://lexigotchi.fun/api/profile/wordmarks", {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: "Bearer test-jwt" },
      body: JSON.stringify({ address: ACCOUNT, pinnedWordmark: "lexi-og" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; prefs: { pinnedWordmark: string | null } };
    expect(body.ok).toBe(true);
    expect(body.prefs.pinnedWordmark).toBe("lexi-og");
  });

  it("allows reading prefs via GET with Farcaster Quick Auth and ?address=", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = { linkedWallets: [ACCOUNT] };
    mocks.prefs.showTelegram = true;

    const res = await GET(new Request(`https://lexigotchi.fun/api/profile/wordmarks?address=${LINKED}`));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; prefs: { showTelegram: boolean } };
    expect(body.ok).toBe(true);
    expect(body.prefs.showTelegram).toBe(true);
  });

  it("rejects Quick Auth when Neynar reports the FID does not own any wallet in the account, even if wallet_links has a stale fid row", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = { linkedWallets: [STRANGER] };
    mocks.dbFallbackRows = [{ fid: 1234 }];

    const req = new Request("https://lexigotchi.fun/api/profile/wordmarks", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: ACCOUNT, pinnedWordmark: "lexi-og" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(401);
  });

  it("falls back to wallet_links.fid when Neynar is unavailable", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = null;
    mocks.dbFallbackRows = [{ fid: 1234 }];

    const req = new Request("https://lexigotchi.fun/api/profile/wordmarks", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: ACCOUNT, showTelegram: true }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; prefs: { showTelegram: boolean } };
    expect(body.prefs.showTelegram).toBe(true);
  });

  it("fails closed with 503 when strict wallet-link resolution errors instead of splitting prefs", async () => {
    mocks.sessionWallet = LINKED;
    mocks.accountWalletsError = true;

    const req = new Request("https://lexigotchi.fun/api/profile/wordmarks", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pinnedWordmark: "lexi-og" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(503);
  });
});
