import { NextResponse } from "next/server";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { worldNow } from "@/lib/worldSnapshot";
import { playerFaces } from "@/lib/profile/faces";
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
const MAX_EXTRA_FACES = 2_000;
const FULL_ETH_ADDRESS_RE = /^0x[0-9a-f]{40}$/i;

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
          q,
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
    // Also index linked-wallet owner faces onto their canonical account as a fallback so searching by
    // a player's displayed handle still finds them even when only a secondary wallet owns a word.
    const knownProfiles: Record<string, PublicFace | null | undefined> = {};
    const linkedOwnerFallbacks: Record<string, PublicFace> = {};
    for (const [addr, face] of Object.entries(world.body.profiles ?? {})) {
      const lower = addr.toLowerCase();
      knownProfiles[lower] = face;
      const acct = world.accountOf(lower).toLowerCase();
      if (acct !== lower && !linkedOwnerFallbacks[acct]) linkedOwnerFallbacks[acct] = face;
    }
    for (const [addr, face] of world.extraFaces.entries()) {
      if (face) knownProfiles[addr] = face;
    }

    const resolveMissingFaces = async (addresses: Iterable<string>) => {
      const missing: string[] = [];
      for (const raw of addresses) {
        const addr = raw.toLowerCase();
        if (!world.lookedUpFaces.has(addr) && !world.extraFaces.has(addr)) missing.push(addr);
      }
      if (missing.length === 0) return;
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
    };

    // For handle searches (anything other than a full 42-char 0x wallet address), warm faces for all
    // ranked accounts on this board once per snapshot so both Farcaster and X handles beyond Top 25
    // are searchable without arbitrary DB caps.
    const nameNeedle = q.replace(/^@+/, "");
    if (nameNeedle.length > 0 && !FULL_ETH_ADDRESS_RE.test(q)) {
      await resolveMissingFaces(fullRows.map((r) => r.address));
    }

    // Apply linked-owner face fallbacks only for accounts that still lack a direct face.
    for (const [acct, face] of Object.entries(linkedOwnerFallbacks)) {
      if (!knownProfiles[acct]) knownProfiles[acct] = face;
    }

    const sliced = sliceLeaderboardPage(fullRows, {
      page,
      limit,
      meWallets,
      q,
      profiles: knownProfiles,
      accountOf: world.accountOf,
    });

    // Resolve faces for any remaining addresses on the returned page (+ `me`).
    const needed = new Set<string>();
    for (const r of sliced.rows) needed.add(r.address.toLowerCase());
    if (sliced.me) needed.add(sliced.me.row.address.toLowerCase());
    await resolveMissingFaces(needed);

    const profiles: Record<string, PublicFace> = {};
    for (const addr of needed) {
      const face = knownProfiles[addr] ?? linkedOwnerFallbacks[addr];
      if (face) profiles[addr] = face;
    }

    return NextResponse.json(
      {
        ok: true,
        live: true,
        at: world.body.at,
        board,
        scope,
        q,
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
