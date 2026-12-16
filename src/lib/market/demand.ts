/**
 * Pure anonymous letter demand aggregation (`GET /api/market/demand`).
 *
 * Combines:
 * 1. Public `swap_orders` wants (`wantId % 26`), and
 * 2. Anonymous letter-only demand from unclaimed words in `word_wishes`.
 *
 * Privacy guarantee:
 * - Never exposes words, wishlists, or player addresses.
 * - Counts each distinct canonical profile at most once per letter (even across multiple wishes or
 *   linked wallets).
 * - Any letter wanted by fewer than `DEMAND_MIN_PROFILES` (2) distinct profiles is returned as `0`,
 *   preventing inference about a single player's private wishlist.
 */

export const DEMAND_MIN_PROFILES = 2;

export interface SwapWantRow {
  maker: string;
  wantId: number;
}

export interface WishDemandRow {
  profile: string;
  word: string;
}

export function aggregateLetterDemand(opts: {
  swapRows: readonly SwapWantRow[];
  wishRows: readonly WishDemandRow[];
  /** Claimed words (UPPERCASE) already owned onchain — skipped because loose letters cannot spell them. */
  takenWords?: ReadonlySet<string>;
  /** Maps any wallet address to its canonical profile account (lowercase). */
  accountOf?: (address: string) => string;
}): number[] {
  const accountOf = opts.accountOf ?? ((a: string) => a.toLowerCase());
  const taken = opts.takenWords ?? new Set<string>();
  const profilesByLetter = Array.from({ length: 26 }, () => new Set<string>());

  for (const row of opts.swapRows) {
    if (!Number.isInteger(row.wantId) || row.wantId < 0 || row.wantId > 51) continue;
    const idx = row.wantId % 26;
    profilesByLetter[idx].add(accountOf(row.maker));
  }

  for (const row of opts.wishRows) {
    const word = row.word.trim().toUpperCase();
    if (word.length !== 5 || taken.has(word)) continue;
    const acct = accountOf(row.profile);
    for (let i = 0; i < word.length; i++) {
      const code = word.charCodeAt(i) - 65;
      if (code >= 0 && code < 26) {
        profilesByLetter[code].add(acct);
      }
    }
  }

  return profilesByLetter.map((set) => (set.size >= DEMAND_MIN_PROFILES ? set.size : 0));
}

/** Subtle UI label when enough players are looking for a letter, or null below threshold. */
export function demandLabel(count: number | undefined): string | null {
  if (!count || !Number.isFinite(count) || count < DEMAND_MIN_PROFILES) return null;
  return `${Math.floor(count)} looking`;
}
