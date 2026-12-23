import { NextResponse } from "next/server";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { worldNow } from "@/lib/worldSnapshot";
import { playerFaces } from "@/lib/profile/faces";
import { getPinnedWordmarksBatch } from "@/lib/db/wordmarks";
import { NETWORK } from "@/lib/onchain/network";
import type { PublicFace } from "@/lib/profile/rules";
import type { PinnedWordmarkSummary } from "@/lib/wordmarks";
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
/** Match Neynar's bulk-by-address batch size so warmup chunks run cleanly in parallel. */
const FACE_BATCH_SIZE = 350;
/** Cap per-request search warmup to 3 parallel batches (1,050 ranked accounts) within a tight budget. */
const MAX_SEARCH_WARMUP_ADDRESSES = FACE_BATCH_SIZE * 3;
const SEARCH_WARMUP_TIMEOUT_MS = 4_000;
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

    const resolveMissingFaces = async (
      addresses: Iterable<string>,
      opts: { maxAddresses?: number; timeoutMs?: number } = {},
    ): Promise<{ complete: boolean }> => {
      const missing: string[] = [];
      const seen = new Set<string>();
      let truncated = false;
      for (const raw of addresses) {
        const addr = raw.toLowerCase();
        if (seen.has(addr)) continue;
        seen.add(addr);
        if (!world.lookedUpFaces.has(addr) && !world.extraFaces.has(addr)) {
          if (opts.maxAddresses !== undefined && missing.length >= opts.maxAddresses) {
            truncated = true;
            break;
          }
          missing.push(addr);
        }
      }
      if (missing.length === 0) return { complete: !truncated };

      const chunks: string[][] = [];
      for (let i = 0; i < missing.length; i += FACE_BATCH_SIZE) {
        chunks.push(missing.slice(i, i + FACE_BATCH_SIZE));
      }

      let allChunksComplete = true;
      const work = Promise.all(
        chunks.map(async (chunk) => {
          try {
            const { profiles: fetched, resolved } = await playerFaces(chunk);
            const authoritative = resolved ?? new Set<string>();
            for (const addr of chunk) {
              const face = fetched[addr] ?? null;
              if (face) knownProfiles[addr] = face;
              // Cache into `extraFaces` only for addresses whose merged face is authoritative
              // (profile DB + required Farcaster chunks succeeded), so partial outages never lock
              // in a non-preferred name or false miss while still retaining every completed chunk.
              if (authoritative.has(addr)) {
                if (world.extraFaces.size < MAX_EXTRA_FACES) world.extraFaces.set(addr, face);
              } else {
                allChunksComplete = false;
              }
            }
          } catch {
            allChunksComplete = false;
            // Do not negative-cache on transient lookup failures so the next request can retry.
          }
        }),
      ).then(() => true);

      let finishedInTime = true;
      if (opts.timeoutMs !== undefined) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        finishedInTime = await Promise.race([
          work,
          new Promise<boolean>((resolve) => {
            timer = setTimeout(() => resolve(false), opts.timeoutMs);
          }),
        ]).finally(() => clearTimeout(timer));
      } else {
        await work;
      }

      return { complete: !truncated && finishedInTime && allChunksComplete };
    };

    // For handle searches (anything other than a full 42-char 0x wallet address), warm faces in
    // parallel batches up to a strict count & time budget so handle search stays fast and never
    // risks exceeding `maxDuration`. When warmup is incomplete, mark the response so the UI never
    // misrepresents a partial handle search as a complete miss.
    const nameNeedle = q.replace(/^@+/, "");
    let searchIncomplete = false;
    if (nameNeedle.length > 0 && !FULL_ETH_ADDRESS_RE.test(q)) {
      const warmup = await resolveMissingFaces(
        fullRows.map((r) => r.address),
        { maxAddresses: MAX_SEARCH_WARMUP_ADDRESSES, timeoutMs: SEARCH_WARMUP_TIMEOUT_MS },
      );
      searchIncomplete = !warmup.complete;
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

    // Resolve faces + pinned Wordmarks for any remaining addresses on the returned page (+ `me`).
    const needed = new Set<string>();
    for (const r of sliced.rows) needed.add(r.address.toLowerCase());
    if (sliced.me) needed.add(sliced.me.row.address.toLowerCase());
    const neededAccounts = [...new Set([...needed].map((a) => world.accountOf(a).toLowerCase()))];
    const [, pinnedByAccount] = await Promise.all([
      resolveMissingFaces(needed, { timeoutMs: SEARCH_WARMUP_TIMEOUT_MS }),
      getPinnedWordmarksBatch(NETWORK.id, neededAccounts).catch(() => ({} as Record<string, PinnedWordmarkSummary>)),
    ]);

    const profiles: Record<string, PublicFace> = {};
    const pinnedWordmarks: Record<string, PinnedWordmarkSummary> = {};
    for (const addr of needed) {
      const face = knownProfiles[addr] ?? linkedOwnerFallbacks[addr];
      if (face) profiles[addr] = face;
      const acct = world.accountOf(addr).toLowerCase();
      const pin = pinnedByAccount[acct] ?? world.body.pinnedWordmarks?.[acct];
      if (pin) pinnedWordmarks[addr] = pin;
    }

    const responseHeaders = searchIncomplete ? { "cache-control": "no-store" } : headers;
    return NextResponse.json(
      {
        ok: true,
        live: true,
        at: world.body.at,
        board,
        scope,
        q,
        monthLabel: world.body.monthLabel,
        ...(searchIncomplete ? { searchIncomplete: true } : {}),
        page: sliced.page,
        limit: sliced.limit,
        total: sliced.total,
        boardTotal: sliced.boardTotal,
        totalPages: sliced.totalPages,
        rows: sliced.rows,
        me: sliced.me,
        profiles,
        pinnedWordmarks,
      } satisfies LeaderboardPageResponse,
      { headers: responseHeaders },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "leaderboard_unavailable" }, { status: 503 });
  }
}
