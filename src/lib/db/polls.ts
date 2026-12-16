/**
 * Server-side Postgres store & profile verification for in-app Player Polls (migration 0029).
 *
 * - Gracefully handles pre-migration deployments (`isMissingTable` → `tableReady: false`, empty list).
 * - One vote per canonical verified profile (Farcaster, X > 90 days, or Coinbase Verified).
 * - Linked wallets collapse to one canonical vote both at write time (under a per-poll-account
 *   advisory lock) and at read time (via `loadLinkMap`).
 */
import { and, desc, eq, gt, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { lookupProfile } from "@/lib/neynar";
import { coinbaseVerifiedMany } from "@/lib/onchain/verifications";
import { xOldEnough } from "@/lib/profile/rules";
import {
  POLL_CLOSED_WINDOW_MS,
  countCanonicalVotes,
  isPollKind,
  isPollOpen,
  isPollVisible,
  tallyPoll,
  type PollKind,
  type PollRecord,
  type PollVerifyVia,
  type PublicPoll,
  type ValidatedPollInput,
} from "@/lib/polls";
import { fidOwnsAnyWallet } from "./betaCampaign";
import { getDb, isCampaignConfigured } from "./client";
import { isMissingTable } from "./profiles";
import { playerPolls, playerPollVotes, profiles, walletLinks, type PlayerPollRow } from "./schema";
import { accountWalletsStrict, loadLinkMap } from "./walletLinks";

function rowToPollRecord(r: PlayerPollRow): PollRecord {
  const kind: PollKind = isPollKind(r.kind) ? r.kind : "game";
  return {
    id: r.id,
    title: r.title,
    kind,
    options: Array.isArray(r.options) ? r.options : [],
    closesAt: r.closesAt.toISOString(),
    closedAt: r.closedAt ? r.closedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

export interface AdminPollView extends PublicPoll {
  createdBy: string | null;
}

/** Resolve the viewer's canonical account for read-only `myVote` lookup (never throws). */
export async function resolvePollViewerAccount(opts: {
  sessionWallet?: string | null;
  authedFid?: number | null;
}): Promise<string | null> {
  if (opts.sessionWallet) {
    try {
      const { account } = await accountWalletsStrict(opts.sessionWallet);
      return account;
    } catch {
      return opts.sessionWallet.toLowerCase();
    }
  }
  if (opts.authedFid && opts.authedFid > 0) {
    try {
      if (isCampaignConfigured()) {
        const rows = await getDb()
          .select({ account: walletLinks.account })
          .from(walletLinks)
          .where(eq(walletLinks.fid, opts.authedFid))
          .limit(1);
        if (rows[0]?.account) return rows[0].account.toLowerCase();
      }
      const fc = await lookupProfile(opts.authedFid).catch(() => null);
      const first = fc?.linkedWallets[0]?.toLowerCase();
      if (first) {
        const { account } = await accountWalletsStrict(first).catch(() => ({ account: first }));
        return account;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export type PollVoterCheck =
  | { ok: true; account: string; wallets: string[]; verifiedVia: PollVerifyVia }
  | { ok: false; reason: "sign_in_required" | "verification_required" | "unavailable" };

/**
 * Verify that the caller controls a canonical profile AND holds at least one verified identity:
 * Farcaster (linked FID or Quick Auth owning one of the profile's wallets), X (> 90 days old),
 * or Coinbase Verified.
 */
export async function verifyPollVoter(opts: {
  sessionWallet?: string | null;
  authedFid?: number | null;
  wallet?: string | null;
}): Promise<PollVoterCheck> {
  const sessionWallet = opts.sessionWallet?.toLowerCase() ?? null;
  const authedFid = opts.authedFid && opts.authedFid > 0 ? opts.authedFid : null;
  const requestedWallet = opts.wallet && /^0x[0-9a-fA-F]{40}$/.test(opts.wallet) ? opts.wallet.toLowerCase() : null;

  // Path 1: Authenticated wallet session (SIWE) — works on web and inside Farcaster.
  if (sessionWallet) {
    let account: string;
    let wallets: string[];
    try {
      ({ account, wallets } = await accountWalletsStrict(sessionWallet));
    } catch {
      return { ok: false, reason: "unavailable" };
    }
    const walletSet = [...new Set([account, sessionWallet, ...wallets.map((w) => w.toLowerCase())])];

    // 1a. Linked Farcaster FID on any wallet in the profile
    if (isCampaignConfigured()) {
      const linkRows = await getDb()
        .select({ fid: walletLinks.fid })
        .from(walletLinks)
        .where(and(inArray(walletLinks.address, walletSet), isNotNull(walletLinks.fid)))
        .limit(1)
        .catch(() => []);
      if (linkRows[0]?.fid) {
        return { ok: true, account, wallets: walletSet, verifiedVia: "farcaster" };
      }
    }

    // 1b. Quick Auth FID cryptographically owning any wallet in the profile
    if (authedFid && (await fidOwnsAnyWallet(authedFid, walletSet))) {
      return { ok: true, account, wallets: walletSet, verifiedVia: "farcaster" };
    }

    // 1c. Linked X account older than 90 days
    if (isCampaignConfigured()) {
      const profileRows = await getDb()
        .select({ xUserId: profiles.xUserId, xCreatedAt: profiles.xCreatedAt })
        .from(profiles)
        .where(inArray(profiles.address, walletSet))
        .catch(() => []);
      if (profileRows.some((p) => p.xUserId && xOldEnough(p.xCreatedAt))) {
        return { ok: true, account, wallets: walletSet, verifiedVia: "x" };
      }
    }

    // 1d. Coinbase Verified on any wallet in the profile
    const cbMap = await coinbaseVerifiedMany(walletSet).catch(() => new Map<string, boolean>());
    if (walletSet.some((w) => cbMap.get(w))) {
      return { ok: true, account, wallets: walletSet, verifiedVia: "coinbase" };
    }

    return { ok: false, reason: "verification_required" };
  }

  // Path 2: Farcaster Quick Auth without a SIWE session (1-tap voting inside Farcaster Mini App).
  if (authedFid) {
    const candidates = new Set<string>();
    if (isCampaignConfigured()) {
      const linkRows = await getDb()
        .select({ address: walletLinks.address, account: walletLinks.account })
        .from(walletLinks)
        .where(eq(walletLinks.fid, authedFid))
        .catch(() => []);
      for (const r of linkRows) {
        candidates.add(r.address.toLowerCase());
        candidates.add(r.account.toLowerCase());
      }
    }
    const fc = await lookupProfile(authedFid).catch(() => null);
    for (const w of fc?.linkedWallets ?? []) candidates.add(w.toLowerCase());

    const anchor =
      requestedWallet && candidates.has(requestedWallet)
        ? requestedWallet
        : [...candidates][0] ?? null;

    if (!anchor) return { ok: false, reason: "sign_in_required" };
    try {
      const { account, wallets } = await accountWalletsStrict(anchor);
      const walletSet = [...new Set([account, anchor, ...wallets.map((w) => w.toLowerCase())])];
      return { ok: true, account, wallets: walletSet, verifiedVia: "farcaster" };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }

  return { ok: false, reason: "sign_in_required" };
}

/** Build public tallies for a list of poll rows, deduplicating linked wallets into 1 vote per profile. */
async function attachTallies(
  rows: readonly PlayerPollRow[],
  viewerAccount: string | null,
  nowMs: number,
): Promise<AdminPollView[]> {
  if (rows.length === 0) return [];
  const pollIds = rows.map((r) => r.id);
  const [voteRows, linkMap] = await Promise.all([
    getDb()
      .select({
        pollId: playerPollVotes.pollId,
        account: playerPollVotes.account,
        optionIdx: playerPollVotes.optionIdx,
        votedAt: playerPollVotes.votedAt,
      })
      .from(playerPollVotes)
      .where(inArray(playerPollVotes.pollId, pollIds)),
    loadLinkMap(),
  ]);

  const votesByPoll = new Map<number, typeof voteRows>();
  for (const v of voteRows) {
    const list = votesByPoll.get(v.pollId);
    if (list) list.push(v);
    else votesByPoll.set(v.pollId, [v]);
  }
  const canonViewer = viewerAccount ? linkMap.accountOf(viewerAccount) : null;

  return rows.map((r) => {
    const rec = rowToPollRecord(r);
    const { counts, byAccount } = countCanonicalVotes(votesByPoll.get(r.id) ?? [], rec.options.length, linkMap.accountOf);
    const myVote = canonViewer ? (byAccount.get(canonViewer) ?? null) : null;
    return {
      ...tallyPoll(rec, counts, myVote, nowMs),
      createdBy: r.createdBy ?? null,
    };
  });
}

/** Visible polls for players (open polls + closed polls within 48 hours). */
export async function listVisiblePolls(
  chainId: number,
  viewerAccount: string | null,
  nowMs: number = Date.now(),
): Promise<{ tableReady: boolean; polls: PublicPoll[] }> {
  if (!isCampaignConfigured()) return { tableReady: false, polls: [] };
  const cutoff = new Date(nowMs - POLL_CLOSED_WINDOW_MS);
  try {
    const rows = await getDb()
      .select()
      .from(playerPolls)
      .where(and(eq(playerPolls.chainId, chainId), gt(playerPolls.closesAt, cutoff)))
      .orderBy(desc(playerPolls.createdAt))
      .limit(25);

    const visibleRows = rows.filter((r) => isPollVisible(rowToPollRecord(r), nowMs));
    if (visibleRows.length === 0) return { tableReady: true, polls: [] };

    const withTallies = await attachTallies(visibleRows, viewerAccount, nowMs);
    // Show open polls first, then recently closed ones (newest first within each group).
    withTallies.sort((a, b) => Number(b.open) - Number(a.open) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return {
      tableReady: true,
      polls: withTallies.map(({ createdBy: _omit, ...pub }) => pub),
    };
  } catch (err) {
    if (isMissingTable(err)) return { tableReady: false, polls: [] };
    throw err;
  }
}

/** Recent polls for the operator console (open and closed). */
export async function listAdminPolls(
  chainId: number,
  nowMs: number = Date.now(),
): Promise<{ tableReady: boolean; polls: AdminPollView[] }> {
  if (!isCampaignConfigured()) return { tableReady: false, polls: [] };
  try {
    const rows = await getDb()
      .select()
      .from(playerPolls)
      .where(eq(playerPolls.chainId, chainId))
      .orderBy(desc(playerPolls.createdAt))
      .limit(30);
    const polls = await attachTallies(rows, null, nowMs);
    return { tableReady: true, polls };
  } catch (err) {
    if (isMissingTable(err)) return { tableReady: false, polls: [] };
    throw err;
  }
}

/** Create a new poll (operator only). */
export async function createPoll(
  chainId: number,
  input: ValidatedPollInput,
  createdBy: string | null,
): Promise<{ ok: true; poll: AdminPollView } | { ok: false; error: string }> {
  if (!isCampaignConfigured()) return { ok: false, error: "Database is not configured." };
  try {
    const inserted = await getDb()
      .insert(playerPolls)
      .values({
        chainId,
        title: input.title,
        kind: input.kind,
        options: input.options,
        closesAt: input.closesAt,
        createdBy,
      })
      .returning();
    const row = inserted[0];
    if (!row) return { ok: false, error: "Could not create poll." };
    const [view] = await attachTallies([row], null, Date.now());
    return { ok: true, poll: view };
  } catch (err) {
    if (isMissingTable(err)) {
      return { ok: false, error: "The polls table isn’t there yet: migration 0029 is owed." };
    }
    throw err;
  }
}

/** Close an open poll early (operator only). */
export async function closePoll(
  chainId: number,
  pollId: number,
): Promise<{ ok: true; poll: AdminPollView } | { ok: false; error: string }> {
  if (!isCampaignConfigured()) return { ok: false, error: "Database is not configured." };
  try {
    const updated = await getDb()
      .update(playerPolls)
      .set({ closedAt: new Date() })
      .where(and(eq(playerPolls.id, pollId), eq(playerPolls.chainId, chainId), isNull(playerPolls.closedAt)))
      .returning();
    const row =
      updated[0] ??
      (
        await getDb()
          .select()
          .from(playerPolls)
          .where(and(eq(playerPolls.id, pollId), eq(playerPolls.chainId, chainId)))
          .limit(1)
      )[0];
    if (!row) return { ok: false, error: "Poll not found." };
    const [view] = await attachTallies([row], null, Date.now());
    return { ok: true, poll: view };
  } catch (err) {
    if (isMissingTable(err)) {
      return { ok: false, error: "The polls table isn’t there yet: migration 0029 is owed." };
    }
    throw err;
  }
}

/** Cast or update a verified profile's vote on an open poll. */
export async function castPollVote(opts: {
  chainId: number;
  pollId: number;
  account: string;
  wallets: readonly string[];
  optionIdx: number;
  verifiedVia: PollVerifyVia;
  nowMs?: number;
}): Promise<
  | { ok: true; poll: PublicPoll }
  | { ok: false; error: "not_found" | "poll_closed" | "bad_option" | "no_table" }
> {
  if (!isCampaignConfigured()) return { ok: false, error: "no_table" };
  const nowMs = opts.nowMs ?? Date.now();
  const canon = opts.account.toLowerCase();
  const walletSet = [...new Set([canon, ...opts.wallets.map((w) => w.toLowerCase())])];

  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`lexigotchi:poll:${opts.pollId}:${canon}`}))`);
      const rows = await tx
        .select()
        .from(playerPolls)
        .where(and(eq(playerPolls.id, opts.pollId), eq(playerPolls.chainId, opts.chainId)))
        .limit(1);
      const pollRow = rows[0];
      if (!pollRow) return { ok: false as const, error: "not_found" as const };
      const rec = rowToPollRecord(pollRow);
      if (!isPollOpen(rec, nowMs)) return { ok: false as const, error: "poll_closed" as const };
      if (!Number.isInteger(opts.optionIdx) || opts.optionIdx < 0 || opts.optionIdx >= rec.options.length) {
        return { ok: false as const, error: "bad_option" as const };
      }

      // Collapse any older vote made under a secondary wallet before it linked into this profile.
      if (walletSet.length > 1) {
        await tx
          .delete(playerPollVotes)
          .where(
            and(
              eq(playerPollVotes.pollId, opts.pollId),
              inArray(playerPollVotes.account, walletSet),
              ne(playerPollVotes.account, canon),
            ),
          );
      }

      await tx
        .insert(playerPollVotes)
        .values({
          pollId: opts.pollId,
          account: canon,
          optionIdx: opts.optionIdx,
          verifiedVia: opts.verifiedVia,
          votedAt: new Date(nowMs),
        })
        .onConflictDoUpdate({
          target: [playerPollVotes.pollId, playerPollVotes.account],
          set: {
            optionIdx: opts.optionIdx,
            verifiedVia: opts.verifiedVia,
            votedAt: new Date(nowMs),
          },
        });

      return { ok: true as const, pollRow };
    });

    if (!result.ok) return result;
    const [view] = await attachTallies([result.pollRow], canon, nowMs);
    const { createdBy: _omit, ...pub } = view;
    return { ok: true, poll: pub };
  } catch (err) {
    if (isMissingTable(err)) return { ok: false, error: "no_table" };
    throw err;
  }
}
