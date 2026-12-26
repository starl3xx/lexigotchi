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
  showcaseWords: [null, null, null] as [string | null, string | null, string | null],
  shareCard: null as Record<string, unknown> | null,
  ownedWords: ["PUDGY", "EDIFY"] as string[],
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
  saveShowcaseWords: async (_acct: string, _wallets: string[], slots: [string | null, string | null, string | null]) => {
    mocks.showcaseWords = slots;
    return slots;
  },
  saveShareCardConfig: async (_acct: string, _wallets: string[], config: Record<string, unknown>) => {
    mocks.shareCard = config;
    return config;
  },
  upsertWordmarkUnlocks: async () => {},
}));
vi.mock("@/lib/wordmarksServer", () => ({
  invalidateCollectorCache: () => {},
  loadPlayerCollector: async (acct: string) => ({
    ok: true,
    live: true,
    account: acct,
    pinnedWordmark: null,
    socials: {},
    stats: { words: mocks.ownedWords.length, dictionaryPct: 0.05, rank: 1, awake: 1, staked: 1, wins: 0, jackpotWins: 0, bountyWins: 0, streak: 1 },
    topWords: [],
    ownedCatalog: mocks.ownedWords.map((word) => ({ word, tier: "Rare", prestigeLevel: 0, cased: false })),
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
  mocks.showcaseWords = [null, null, null];
  mocks.ownedWords = ["PUDGY", "EDIFY"];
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

  it("fails closed with 401 when Neynar lookup returns null instead of trusting stale link rows", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = null;
    mocks.dbFallbackRows = [{ fid: 1234 }];

    const req = new Request("https://lexigotchi.fun/api/profile/wordmarks", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: ACCOUNT, showTelegram: true }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(401);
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

  it("saves curated 3-slot Showcase words when owned and rejects unowned words with 409", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = { linkedWallets: [ACCOUNT] };

    const okRes = await PATCH(
      new Request("https://lexigotchi.fun/api/profile/wordmarks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: ACCOUNT, showcaseWords: ["pudgy", null, "edify"] }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { ok: boolean; prefs: { showcaseWords: (string | null)[] } };
    expect(okBody.prefs.showcaseWords).toEqual(["PUDGY", null, "EDIFY"]);

    const badRes = await PATCH(
      new Request("https://lexigotchi.fun/api/profile/wordmarks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: ACCOUNT, showcaseWords: ["CRANE", null, null] }),
      }),
    );
    expect(badRes.status).toBe(409);
  });

  it("saves Share Card Studio prefs when featured Wordmarks are unlocked and rejects locked ones with 409", async () => {
    mocks.authedFid = 1234;
    mocks.neynarProfile = { linkedWallets: [ACCOUNT] };

    const okRes = await PATCH(
      new Request("https://lexigotchi.fun/api/profile/wordmarks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address: ACCOUNT,
          shareCard: {
            layout: "folio",
            finish: "night",
            ratio: "3:2",
            featuredWordmarks: ["lexi-og"],
            showAz: true,
          },
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as {
      ok: boolean;
      prefs: { shareCard?: { layout: string; finish: string; featuredWordmarks: string[] } };
    };
    expect(okBody.prefs.shareCard?.layout).toBe("folio");
    expect(okBody.prefs.shareCard?.finish).toBe("night");
    expect(okBody.prefs.shareCard?.featuredWordmarks).toEqual(["lexi-og"]);

    const lockedRes = await PATCH(
      new Request("https://lexigotchi.fun/api/profile/wordmarks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address: ACCOUNT,
          shareCard: {
            layout: "showcase",
            finish: "daylight",
            ratio: "1.91:1",
            featuredWordmarks: ["mythicmaxxer"],
          },
        }),
      }),
    );
    expect(lockedRes.status).toBe(409);
  });
});
