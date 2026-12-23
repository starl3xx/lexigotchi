/**
 * Pagination, search, and "Your rank" lookup for the game's leaderboards. Pure, shared by
 * `/api/leaderboard` and `LeaderboardScreen` so types and paging rules stay in one place.
 */
import type { BoardKey, BoardScope } from "@/lib/boardInfo";
import type { BoardRow } from "@/lib/world";
import type { PublicFace } from "@/lib/profile/rules";
import type { PinnedWordmarkSummary } from "@/lib/wordmarks";

export const DEFAULT_LEADERBOARD_PAGE_SIZE = 25;
export const MAX_LEADERBOARD_PAGE_SIZE = 50;
export const MAX_ME_WALLETS = 10;
export const MAX_SEARCH_LENGTH = 64;

const VALID_BOARDS = new Set<BoardKey>(["words", "letters", "raised", "wins"]);
const VALID_SCOPES = new Set<BoardScope>(["all", "month"]);
const ETH_ADDRESS_RE = /^0x[0-9a-f]{40}$/i;

export interface RankedBoardRow extends BoardRow {
  /** 1-based rank on the full unfiltered board (preserved when searching). */
  rank: number;
}

export interface LeaderboardMe {
  /** 1-based rank on the full unfiltered board. */
  rank: number;
  /** 1-based page containing this player at the current page size. */
  page: number;
  row: RankedBoardRow;
  /**
   * Primary-value gap behind the player directly ahead (`#rank - 1`):
   * `null` when `#1`, `0` when tied on the primary count (separated by a tie-breaker).
   */
  behindNext: number | null;
}

export interface LeaderboardPageResponse {
  ok: true;
  live: boolean;
  at?: number;
  board?: BoardKey;
  scope?: BoardScope;
  /** The normalized search query that produced this response (empty string when unfiltered). */
  q?: string;
  monthLabel?: string;
  /** True when `scope === "month"` was requested but the monthly log scan was unavailable. */
  monthlyUnavailable?: boolean;
  /** True when a handle search could not resolve every ranked player's face in time (results may be partial). */
  searchIncomplete?: boolean;
  page?: number;
  limit?: number;
  /** Total rows matching the active search (`q`), or `boardTotal` when no search is active. */
  total?: number;
  /** Total ranked players on this board before any search filter. */
  boardTotal?: number;
  totalPages?: number;
  rows?: RankedBoardRow[];
  /** The requesting player's rank on this board (unfiltered), or null if unranked / no `me` given. */
  me?: LeaderboardMe | null;
  /** Public faces for addresses present in `rows` and `me`. */
  profiles?: Record<string, PublicFace>;
  /** Pinned Wordmarks (+ tier) for ranked accounts present in `rows` and `me`. */
  pinnedWordmarks?: Record<string, PinnedWordmarkSummary>;
}

export function parseBoardKey(raw: string | null | undefined): BoardKey | null {
  if (!raw) return "words";
  return VALID_BOARDS.has(raw as BoardKey) ? (raw as BoardKey) : null;
}

export function parseBoardScope(raw: string | null | undefined): BoardScope | null {
  if (!raw) return "all";
  return VALID_SCOPES.has(raw as BoardScope) ? (raw as BoardScope) : null;
}

export function parsePositiveInt(raw: string | null | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const t = Math.trunc(n);
  if (t < min) return min;
  if (t > max) return max;
  return t;
}

/** Parse comma-separated `me` query addresses: valid 0x addresses only, lowercase, deduped, capped. */
export function parseMeWallets(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const clean = part.trim().toLowerCase();
    if (!ETH_ADDRESS_RE.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_ME_WALLETS) break;
  }
  return out;
}

/** Normalize a leaderboard search query: strip control chars, trim, cap length. */
export function parseSearchQuery(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_SEARCH_LENGTH);
}

export interface SliceLeaderboardOptions {
  page: number;
  limit: number;
  meWallets?: readonly string[];
  q?: string;
  profiles?: Record<string, PublicFace | null | undefined>;
  accountOf?: (address: string) => string;
}

export interface SliceLeaderboardResult {
  page: number;
  limit: number;
  total: number;
  boardTotal: number;
  totalPages: number;
  rows: RankedBoardRow[];
  me: LeaderboardMe | null;
}

/**
 * Slice a full sorted leaderboard into a single page, while preserving true 1-based board ranks
 * during search and computing the requesting player's rank, page, and gap behind `#rank - 1`.
 */
export function sliceLeaderboardPage(
  fullRows: readonly BoardRow[],
  opts: SliceLeaderboardOptions,
): SliceLeaderboardResult {
  const limit = Math.min(MAX_LEADERBOARD_PAGE_SIZE, Math.max(1, Math.trunc(opts.limit) || DEFAULT_LEADERBOARD_PAGE_SIZE));
  const requestedPage = Math.max(1, Math.trunc(opts.page) || 1);
  const accountOf = opts.accountOf ?? ((a: string) => a.toLowerCase());

  const ranked: RankedBoardRow[] = fullRows.map((row, idx) => ({ ...row, rank: idx + 1 }));

  let me: LeaderboardMe | null = null;
  if (opts.meWallets && opts.meWallets.length > 0) {
    const meAccounts = new Set<string>();
    for (const w of opts.meWallets) {
      meAccounts.add(w.toLowerCase());
      meAccounts.add(accountOf(w).toLowerCase());
    }
    const idx = ranked.findIndex((r) => meAccounts.has(r.address.toLowerCase()));
    if (idx >= 0) {
      const row = ranked[idx];
      const rank = row.rank;
      const behindNext = idx === 0 ? null : Math.max(0, ranked[idx - 1].value - row.value);
      me = {
        rank,
        page: Math.ceil(rank / limit),
        row,
        behindNext,
      };
    }
  }

  const needle = (opts.q ?? "").trim().toLowerCase();
  let filtered = ranked;
  if (needle.length > 0) {
    const nameNeedle = needle.replace(/^@+/, "");
    const resolvedQueryAccount = ETH_ADDRESS_RE.test(needle) ? accountOf(needle).toLowerCase() : null;
    filtered = ranked.filter((r) => {
      const addr = r.address.toLowerCase();
      if (addr.includes(needle)) return true;
      if (resolvedQueryAccount !== null && addr === resolvedQueryAccount) return true;
      if (nameNeedle.length > 0) {
        const username = (opts.profiles?.[addr]?.username ?? opts.profiles?.[r.address]?.username ?? "")
          .replace(/^@+/, "")
          .toLowerCase();
        if (username && username.includes(nameNeedle)) return true;
      }
      return false;
    });
  }

  const boardTotal = ranked.length;
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * limit;
  const rows = filtered.slice(start, start + limit);

  return { page, limit, total, boardTotal, totalPages, rows, me };
}
