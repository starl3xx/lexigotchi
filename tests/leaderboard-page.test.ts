/**
 * Paginated leaderboard slicing (`src/lib/leaderboardPage.ts`) and `GET /api/leaderboard` route
 * (`src/app/api/leaderboard/route.ts`): 25/page pagination, "Your rank" lookup across linked
 * wallets, search preserving true board ranks (including off-page Farcaster/X handles and linked
 * owner faces), and on-demand face resolution without negative-caching transient errors.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseBoardKey,
  parseBoardScope,
  parseMeWallets,
  parsePositiveInt,
  parseSearchQuery,
  sliceLeaderboardPage,
} from "@/lib/leaderboardPage";
import type { BoardRow } from "@/lib/world";
import type { PublicFace } from "@/lib/profile/rules";

const addr = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;

const routeState = vi.hoisted(() => ({
  deployed: true,
  world: null as null | {
    body: {
      ok: true;
      live: true;
      at: number;
      monthLabel?: string;
      profiles?: Record<string, PublicFace>;
    };
    allBoards: Record<"words" | "letters" | "raised" | "wins", BoardRow[]>;
    allMonthlyBoards?: Record<"words" | "letters" | "raised" | "wins", BoardRow[]>;
    accountOf: (a: string) => string;
    lookedUpFaces: Set<string>;
    extraFaces: Map<string, PublicFace | null>;
  },
  faceCalls: [] as string[][],
  faceResults: {} as Record<string, PublicFace>,
  /** When set, overrides which addresses are marked authoritative (`resolved`); defaults to all when `facesComplete` is true. */
  facesResolved: null as null | Set<string>,
  facesComplete: true,
  facesThrow: false,
}));

vi.mock("@/lib/onchain/addresses", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/addresses")>()),
  isSuiteDeployed: () => routeState.deployed,
}));
vi.mock("@/lib/worldSnapshot", async (orig) => ({
  ...(await orig<typeof import("@/lib/worldSnapshot")>()),
  worldNow: async () => {
    if (!routeState.world) throw new Error("world unavailable");
    return routeState.world;
  },
}));
vi.mock("@/lib/profile/faces", () => ({
  playerFaces: async (wallets: Iterable<string>) => {
    const list = [...wallets].map((w) => w.toLowerCase());
    routeState.faceCalls.push(list);
    if (routeState.facesThrow) throw new Error("neynar timeout");
    const profiles: Record<string, PublicFace> = {};
    for (const w of list) {
      const f = routeState.faceResults[w];
      if (f) profiles[w] = f;
    }
    const resolved =
      routeState.facesResolved !== null
        ? new Set(list.filter((w) => routeState.facesResolved!.has(w)))
        : routeState.facesComplete
          ? new Set(list)
          : new Set<string>();
    return { accountFor: new Map(), profiles, resolved, complete: resolved.size === list.length };
  },
}));

describe("leaderboard query parsers", () => {
  it("validates board and scope, defaulting when omitted and rejecting garbage", () => {
    expect(parseBoardKey(null)).toBe("words");
    expect(parseBoardKey("raised")).toBe("raised");
    expect(parseBoardKey("invalid")).toBeNull();
    expect(parseBoardScope(null)).toBe("all");
    expect(parseBoardScope("month")).toBe("month");
    expect(parseBoardScope("week")).toBeNull();
  });

  it("clamps integers, normalizes search strings, and filters valid 0x me wallets", () => {
    expect(parsePositiveInt("3", 1, 1, 100)).toBe(3);
    expect(parsePositiveInt("0", 1, 1, 100)).toBe(1);
    expect(parsePositiveInt("999", 25, 1, 50)).toBe(50);
    expect(parsePositiveInt("nope", 25, 1, 50)).toBe(25);
    expect(parseSearchQuery("  @Alice\n ")).toBe("@Alice");
    const a1 = addr(1);
    const a2 = addr(2);
    expect(parseMeWallets(`${a1.toUpperCase()}, bad, ${a1}, ${a2}`)).toEqual([a1, a2]);
  });
});

describe("sliceLeaderboardPage", () => {
  const rows: BoardRow[] = Array.from({ length: 60 }, (_, i) => ({
    address: addr(i + 1),
    value: 100 - Math.floor(i / 2), // intentional pairs of ties
  }));

  it("paginates 25 per page, preserves true 1-based ranks, and clamps out-of-range pages", () => {
    const p1 = sliceLeaderboardPage(rows, { page: 1, limit: 25 });
    expect(p1.boardTotal).toBe(60);
    expect(p1.total).toBe(60);
    expect(p1.totalPages).toBe(3);
    expect(p1.rows).toHaveLength(25);
    expect(p1.rows[0].rank).toBe(1);
    expect(p1.rows[24].rank).toBe(25);

    const p2 = sliceLeaderboardPage(rows, { page: 2, limit: 25 });
    expect(p2.rows[0].rank).toBe(26);
    expect(p2.rows[24].rank).toBe(50);

    const p99 = sliceLeaderboardPage(rows, { page: 99, limit: 25 });
    expect(p99.page).toBe(3);
    expect(p99.rows).toHaveLength(10);
    expect(p99.rows[0].rank).toBe(51);
    expect(p99.rows[9].rank).toBe(60);
  });

  it("computes me rank, page, and behindNext — including via a secondary linked wallet", () => {
    const primary = addr(47);
    const secondary = addr(999);
    const accountOf = (a: string) => (a.toLowerCase() === secondary ? primary : a.toLowerCase());

    const res = sliceLeaderboardPage(rows, {
      page: 1,
      limit: 25,
      meWallets: [secondary],
      accountOf,
    });
    expect(res.me).toEqual({
      rank: 47,
      page: 2,
      row: { address: primary, value: rows[46].value, rank: 47 },
      behindNext: rows[45].value - rows[46].value,
    });

    // Rank 1 has behindNext === null; Rank 2 tied with Rank 1 has behindNext === 0
    expect(sliceLeaderboardPage(rows, { page: 1, limit: 25, meWallets: [addr(1)] }).me?.behindNext).toBeNull();
    expect(sliceLeaderboardPage(rows, { page: 1, limit: 25, meWallets: [addr(2)] }).me?.behindNext).toBe(0);
  });

  it("filters by username, @handle, or address while preserving true board ranks", () => {
    const profiles: Record<string, PublicFace> = {
      [addr(47)]: { username: "AliceWords", pfpUrl: null, source: "farcaster" },
    };
    const byName = sliceLeaderboardPage(rows, { page: 1, limit: 25, q: "@alice", profiles });
    expect(byName.total).toBe(1);
    expect(byName.boardTotal).toBe(60);
    expect(byName.rows[0].rank).toBe(47);

    // Bare "@" should not match every username
    const bareAt = sliceLeaderboardPage(rows, { page: 1, limit: 25, q: "@", profiles });
    expect(bareAt.total).toBe(0);
  });
});

describe("GET /api/leaderboard", () => {
  beforeEach(() => {
    const allWords: BoardRow[] = Array.from({ length: 140 }, (_, i) => ({
      address: addr(i + 1),
      value: 200 - i,
    }));
    const lookedUp = new Set(allWords.slice(0, 25).map((r) => r.address));
    const secondaryWallet = addr(9999);
    const profiles: Record<string, PublicFace> = {
      [addr(1)]: { username: "leader", pfpUrl: null, source: "farcaster" },
      // Secondary wallet owns a word, so world.body.profiles stored its face under secondaryWallet instead of account addr(40)
      [secondaryWallet]: { username: "linkedowner", pfpUrl: null, source: "farcaster" },
    };
    routeState.deployed = true;
    routeState.faceCalls = [];
    routeState.faceResults = {
      [addr(26)]: { username: "page2star", pfpUrl: null, source: "x" },
      [addr(47)]: { username: "midpack", pfpUrl: null, source: "farcaster" },
      [addr(135)]: { username: "farcasterdeep", pfpUrl: null, source: "farcaster" },
    };
    routeState.facesResolved = null;
    routeState.facesComplete = true;
    routeState.facesThrow = false;
    routeState.world = {
      body: { ok: true, live: true, at: 1_700_000_000_000, monthLabel: "December 2026", profiles },
      allBoards: { words: allWords, letters: [], raised: [], wins: [] },
      allMonthlyBoards: { words: allWords.slice(0, 5), letters: [], raised: [], wins: [] },
      accountOf: (a) => (a.toLowerCase() === secondaryWallet ? addr(40) : a.toLowerCase()),
      lookedUpFaces: lookedUp,
      extraFaces: new Map(),
    };
  });

  it("rejects invalid board or scope with 400", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    expect((await GET(new Request("http://localhost/api/leaderboard?board=bogus"))).status).toBe(400);
    expect((await GET(new Request("http://localhost/api/leaderboard?scope=year"))).status).toBe(400);
  });

  it("serves page 1 with public cache headers and zero extra playerFaces lookups", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    const res = await GET(new Request("http://localhost/api/leaderboard?board=words&scope=all&page=1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=60, stale-while-revalidate=300");
    const body = await res.json();
    expect(body.rows).toHaveLength(25);
    expect(body.boardTotal).toBe(140);
    expect(body.totalPages).toBe(6);
    expect(body.q).toBe("");
    expect(body.profiles[addr(1)]?.username).toBe("leader");
    expect(routeState.faceCalls).toEqual([]);
  });

  it("serves page 2 + me with private cache headers, resolves missing faces once, and caches them for the snapshot", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    const url = `http://localhost/api/leaderboard?board=words&page=2&me=${addr(47)}`;
    const res1 = await GET(new Request(url));
    expect(res1.status).toBe(200);
    expect(res1.headers.get("cache-control")).toBe("private, max-age=30");
    const body1 = await res1.json();
    expect(body1.rows[0].rank).toBe(26);
    expect(body1.me.rank).toBe(47);
    expect(body1.me.page).toBe(2);
    expect(body1.profiles[addr(26)]?.username).toBe("page2star");
    expect(body1.profiles[addr(47)]?.username).toBe("midpack");
    expect(routeState.faceCalls).toHaveLength(1);

    // Second request for page 2 hits extraFaces cache: zero extra lookups
    const res2 = await GET(new Request(url));
    expect(res2.status).toBe(200);
    expect(routeState.faceCalls).toHaveLength(1);
  });

  it("finds off-page Farcaster handles beyond rank 100 and linked-wallet owner faces, warming once per snapshot", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    const res1 = await GET(new Request("http://localhost/api/leaderboard?board=words&q=farcasterdeep"));
    expect(res1.status).toBe(200);
    const body1 = await res1.json();
    expect(body1.q).toBe("farcasterdeep");
    expect(body1.rows.map((r: { rank: number }) => r.rank)).toEqual([135]);
    expect(body1.profiles[addr(135)]?.username).toBe("farcasterdeep");
    expect(routeState.faceCalls).toHaveLength(1);

    // Subsequent search for a linked owner's face hits warm cache with zero extra lookups
    const res2 = await GET(new Request("http://localhost/api/leaderboard?board=words&q=linkedowner"));
    const body2 = await res2.json();
    expect(body2.q).toBe("linkedowner");
    expect(body2.rows.map((r: { rank: number }) => r.rank)).toEqual([40]);
    expect(body2.profiles[addr(40)]?.username).toBe("linkedowner");
    expect(routeState.faceCalls).toHaveLength(1);
  });

  it("does not negative-cache extraFaces when playerFaces fails transiently or returns partial results", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    routeState.facesThrow = true;
    const res1 = await GET(new Request("http://localhost/api/leaderboard?board=words&page=2"));
    expect(res1.status).toBe(200);
    expect(routeState.world!.extraFaces.size).toBe(0);

    // Partial outage (only addr(26) authoritative; addr(27) and addr(47) unresolved):
    // authoritative addresses are cached, while non-authoritative faces are served now without caching.
    routeState.facesThrow = false;
    routeState.facesComplete = false;
    routeState.facesResolved = new Set([addr(26)]);
    const res2 = await GET(new Request("http://localhost/api/leaderboard?board=words&page=2"));
    const body2 = await res2.json();
    expect(body2.profiles[addr(26)]?.username).toBe("page2star");
    expect(body2.profiles[addr(47)]?.username).toBe("midpack");
    expect(routeState.world!.extraFaces.get(addr(26))?.username).toBe("page2star");
    expect(routeState.world!.extraFaces.has(addr(27))).toBe(false);
    expect(routeState.world!.extraFaces.has(addr(47))).toBe(false);

    // Full recovery (all authoritative): remaining addresses are retried and cached (including confirmed misses)
    routeState.facesResolved = null;
    routeState.facesComplete = true;
    await GET(new Request("http://localhost/api/leaderboard?board=words&page=2"));
    expect(routeState.world!.extraFaces.get(addr(27))).toBeNull();
    expect(routeState.world!.extraFaces.get(addr(47))?.username).toBe("midpack");
  });

  it("marks handle search as searchIncomplete with no-store cache when face warmup is incomplete", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    routeState.facesComplete = false;
    const res = await GET(new Request("http://localhost/api/leaderboard?board=words&q=notfoundyet"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.searchIncomplete).toBe(true);
    expect(body.rows).toEqual([]);
  });

  it("signals monthlyUnavailable when monthly boards could not be loaded", async () => {
    const { GET } = await import("@/app/api/leaderboard/route");
    routeState.world!.allMonthlyBoards = undefined;
    const res = await GET(new Request("http://localhost/api/leaderboard?board=words&scope=month"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.monthlyUnavailable).toBe(true);
    expect(body.rows).toEqual([]);
  });
});
