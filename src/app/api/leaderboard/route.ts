import { NextResponse } from "next/server";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { worldNow } from "@/lib/worldSnapshot";
import { playerFaces } from "@/lib/profile/faces";
import { profilesEnabled } from "@/lib/profile/session";
import { searchProfileAddressesByUsername } from "@/lib/db/profiles";
import type { PublicFace } from "@/lib/profile/rules";
import {
  DEFAULT_LEADERBOARD_PAGE_SIZE,
  MAX_LEADERBOARD_PAGE_SIZE,
  parseBoardKey,
  parseBoardScope,
  parseMeWallets,
  parsePositiveInt,
  parseSearchQuery,
  sliceLeaderboardPage,
  type LeaderboardPageResponse,
} from "@/lib/leaderboardPage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/** Cap per-snapshot extra face cache size so arbitrary deep paging never grows unboundedly. */
const MAX_EXTRA_FACES = 1_000;

/**
 * GET /api/leaderboard — paginated, searchable slice of the shared world's full leaderboards
 * (lib/worldSnapshot `worldNow`). Zero extra chain scans: reads the same 60-second snapshot as
 * `/api/world`, and resolves public faces (Farcaster / X) on demand only for addresses not already
 * cached in that snapshot.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const board = parseBoardKey(searchParams.get("board"));
  if (!board) return NextResponse.json({ ok: false, error: "invalid_board" }, { status: 400 });
  const scope = parseBoardScope(searchParams.get("scope"));
  if (!scope) return NextResponse.json({ ok: false, error: "invalid_scope" }, { status: 400 });

  const page = parsePositiveInt(searchParams.get("page"), 1, 1, 10_000);
  const limit = parsePositiveInt(searchParams.get("limit"), DEFAULT_LEADERBOARD_PAGE_SIZE, 1, MAX_LEADERBOARD_PAGE_SIZE);
  const meWallets = parseMeWallets(searchParams.get("me"));
  const q = parseSearchQuery(searchParams.get("q"));

  if (!isSuiteDeployed()) {
    return NextResponse.json({ ok: true, live: false } satisfies LeaderboardPageResponse);
  }

  const personalized = meWallets.length > 0 || q.length > 0;
  const headers = {
    "cache-control": personalized ? "private, max-age=30" : "public, s-maxage=60, stale-while-revalidate=300",
  };

  try {
    const world = await worldNow();
    if (scope === "month" && !world.allMonthlyBoards) {
      return NextResponse.json(
        {
          ok: true,
          live: true,
          at: world.body.at,
          board,
          scope,
          monthLabel: world.body.monthLabel,
          monthlyUnavailable: true,
          page: 1,
          limit,
          total: 0,
          boardTotal: 0,
          totalPages: 1,
          rows: [],
          me: null,
          profiles: {},
        } satisfies LeaderboardPageResponse,
        { headers },
      );
    }

    const fullRows = scope === "month" ? world.allMonthlyBoards![board] : world.allBoards[board];

    // Combine faces already resolved in this world snapshot with any extra pages cached during its TTL.
    const knownProfiles: Record<string, PublicFace | null | undefined> = { ...(world.body.profiles ?? {}) };
    for (const [addr, face] of world.extraFaces.entries()) {
      if (face) knownProfiles[addr] = face;
    }

    // When searching by name, also query Postgres profiles for X usernames outside the cached faces.
    let extraMatchedAccounts: Set<string> | undefined;
    const nameNeedle = q.replace(/^@+/, "");
    if (nameNeedle.length > 0 && profilesEnabled()) {
      const dbAddrs = await searchProfileAddressesByUsername(nameNeedle, 100).catch(() => []);
      if (dbAddrs.length > 0) {
        extraMatchedAccounts = new Set<string>();
        for (const addr of dbAddrs) {
          extraMatchedAccounts.add(addr);
          extraMatchedAccounts.add(world.accountOf(addr).toLowerCase());
        }
      }
    }

    const sliced = sliceLeaderboardPage(fullRows, {
      page,
      limit,
      meWallets,
      q,
      profiles: knownProfiles,
      extraMatchedAccounts,
      accountOf: world.accountOf,
    });

    // Resolve faces only for addresses on this page (+ `me`) that weren't already looked up for this snapshot.
    const needed = new Set<string>();
    for (const r of sliced.rows) needed.add(r.address.toLowerCase());
    if (sliced.me) needed.add(sliced.me.row.address.toLowerCase());

    const missing: string[] = [];
    for (const addr of needed) {
      if (!world.lookedUpFaces.has(addr) && !world.extraFaces.has(addr)) missing.push(addr);
    }

    if (missing.length > 0) {
      try {
        const { profiles: fetched } = await playerFaces(missing);
        for (const addr of missing) {
          const face = fetched[addr] ?? null;
          if (world.extraFaces.size < MAX_EXTRA_FACES) world.extraFaces.set(addr, face);
          if (face) knownProfiles[addr] = face;
        }
      } catch {
        // Do not negative-cache on transient lookup failures so the next request can retry.
      }
    }

    const profiles: Record<string, PublicFace> = {};
    for (const addr of needed) {
      const face = knownProfiles[addr];
      if (face) profiles[addr] = face;
    }

    return NextResponse.json(
      {
        ok: true,
        live: true,
        at: world.body.at,
        board,
        scope,
        monthLabel: world.body.monthLabel,
        page: sliced.page,
        limit: sliced.limit,
        total: sliced.total,
        boardTotal: sliced.boardTotal,
        totalPages: sliced.totalPages,
        rows: sliced.rows,
        me: sliced.me,
        profiles,
      } satisfies LeaderboardPageResponse,
      { headers },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "leaderboard_unavailable" }, { status: 503 });
  }
}
