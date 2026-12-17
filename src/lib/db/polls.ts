/**
 * Server-side Postgres store & profile verification for in-app Player Polls (migration 0029).
 *
 * - Gracefully handles pre-migration deployments (`isMissingTable` → `tableReady: false`, empty list).
 * - One vote per canonical verified profile (Farcaster, X > 90 days, or Coinbase Verified).
 * - Linked wallets collapse to one canonical vote both at write time (under a per-poll-account
 *   advisory lock) and at read time (via `loadLinkMap`).
 */
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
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
import { accountWalletsStrict, linkMapFrom, loadLinkMap, loadLinkMapStrict } from "./walletLinks";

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

/**
 * Deterministically resolve a Farcaster FID to a single canonical poll account and the full set of
 * wallets associated with that FID (both `wallet_links` rows for this FID and Neynar verified
 * addresses, plus any wallets linked to those accounts).
 *
 * Guarantees that both `GET /api/polls` (`myVote`) and `POST /api/polls/[id]/vote` map a Farcaster
 * user to the exact same canonical account even across multiple unlinked wallets, preventing
 * duplicate votes per FID and ensuring `myVote` always reflects the vote just cast.
 */
async function resolveFarcasterCanonical(
  fid: number,
): Promise<{ account: string; wallets: string[] } | null> {
  if (!fid || fid <= 0) return null;

  const linkRows = isCampaignConfigured()
    ? await getDb()
        .select({ address: walletLinks.address, account: walletLinks.account })
        .from(walletLinks)
        .where(eq(walletLinks.fid, fid))
        .orderBy(asc(walletLinks.linkedAt), asc(walletLinks.account))
        .catch((err) => {
          if (isMissingTable(err)) return [];
          throw err;
        })
    : [];

  const fc = await lookupProfile(fid);
  const rawWallets = new Set<string>();
  for (const r of linkRows) {
    rawWallets.add(r.address.toLowerCase());
    rawWallets.add(r.account.toLowerCase());
  }
  for (const w of fc?.linkedWallets ?? []) {
    rawWallets.add(w.toLowerCase());
  }
  if (rawWallets.size === 0) return null;

  const linkMap = isCampaignConfigured()
    ? await loadLinkMapStrict().catch((err) => {
        if (isMissingTable(err)) return linkMapFrom([]);
        throw err;
      })
    : linkMapFrom([]);

  // Prefer the earliest `wallet_links` account for this FID; otherwise sort canonical accounts
  // lexicographically so the anchor is 100% deterministic regardless of wallet order.
  const canonicalAccounts = new Set<string>();
  const allWallets = new Set<string>();
  for (const w of rawWallets) {
    const acct = linkMap.accountOf(w);
    canonicalAccounts.add(acct);
    allWallets.add(w);
    allWallets.add(acct);
    for (const linked of linkMap.walletsOf(acct)) allWallets.add(linked);
  }

  const preferred = linkRows[0]?.account ? linkMap.accountOf(linkRows[0].account) : null;
  const account = preferred ?? [...canonicalAccounts].sort()[0];
  if (!account) return null;
  return { account, wallets: [...allWallets] };
}

/** Resolve the viewer's canonical account for read-only `myVote` lookup (never throws). */
export async function resolvePollViewerAccount(opts: {
  sessionWallet?: string | null;
  authedFid?: number | null;
}): Promise<string | null> {
  if (opts.sessionWallet) {
    try {
      const { account, wallets } = await accountWalletsStrict(opts.sessionWallet);
      const walletSet = [...new Set([account, opts.sessionWallet.toLowerCase(), ...wallets.map((w) => w.toLowerCase())])];
      if (isCampaignConfigured()) {
        const fidRow = await getDb()
          .select({ fid: walletLinks.fid })
          .from(walletLinks)
          .where(and(inArray(walletLinks.address, walletSet), isNotNull(walletLinks.fid)))
          .orderBy(asc(walletLinks.linkedAt))
          .limit(1)
          .catch((err) => {
            if (isMissingTable(err)) return [];
            throw err;
          });
        if (fidRow[0]?.fid) {
          const fcCanon = await resolveFarcasterCanonical(fidRow[0].fid);
          return fcCanon?.account ?? null;
        }
      }
      if (opts.authedFid && opts.authedFid > 0) {
        const fcCanon = await resolveFarcasterCanonical(opts.authedFid);
        if (fcCanon && walletSet.some((w) => fcCanon.wallets.includes(w))) {
          return fcCanon.account;
        }
      }
      return account;
    } catch {
      return null;
    }
  }
  if (opts.authedFid && opts.authedFid > 0) {
    try {
      const fcCanon = await resolveFarcasterCanonical(opts.authedFid);
      return fcCanon?.account ?? null;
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
 *
 * Infrastructure failures (DB or Coinbase attestation RPC errors) return `"unavailable"` (503)
 * rather than falsely refusing verified players with `"verification_required"`.
 */
export async function verifyPollVoter(opts: {
  sessionWallet?: string | null;
  authedFid?: number | null;
  wallet?: string | null;
}): Promise<PollVoterCheck> {
  const sessionWallet = opts.sessionWallet?.toLowerCase() ?? null;
  const authedFid = opts.authedFid && opts.authedFid > 0 ? opts.authedFid : null;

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
      try {
        const linkRows = await getDb()
          .select({ fid: walletLinks.fid })
          .from(walletLinks)
          .where(and(inArray(walletLinks.address, walletSet), isNotNull(walletLinks.fid)))
          .orderBy(asc(walletLinks.linkedAt))
          .limit(1);
        if (linkRows[0]?.fid) {
          const fcCanon = await resolveFarcasterCanonical(linkRows[0].fid);
          if (!fcCanon) return { ok: false, reason: "unavailable" };
          const mergedWallets = [...new Set([...walletSet, ...fcCanon.wallets])];
          return { ok: true, account: fcCanon.account, wallets: mergedWallets, verifiedVia: "farcaster" };
        }
      } catch (err) {
        if (!isMissingTable(err)) return { ok: false, reason: "unavailable" };
      }
    }

    // 1b. Quick Auth FID cryptographically owning any wallet in the profile
    if (authedFid) {
      try {
        if (await fidOwnsAnyWallet(authedFid, walletSet)) {
          const fcCanon = await resolveFarcasterCanonical(authedFid);
          if (!fcCanon) return { ok: false, reason: "unavailable" };
          const mergedWallets = [...new Set([...walletSet, ...fcCanon.wallets])];
          return { ok: true, account: fcCanon.account, wallets: mergedWallets, verifiedVia: "farcaster" };
        }
      } catch {
        return { ok: false, reason: "unavailable" };
      }
    }

    // 1c. Linked X account older than 90 days
    if (isCampaignConfigured()) {
      try {
        const profileRows = await getDb()
          .select({ xUserId: profiles.xUserId, xCreatedAt: profiles.xCreatedAt })
          .from(profiles)
          .where(inArray(profiles.address, walletSet));
        if (profileRows.some((p) => p.xUserId && xOldEnough(p.xCreatedAt))) {
          return { ok: true, account, wallets: walletSet, verifiedVia: "x" };
        }
      } catch (err) {
        if (!isMissingTable(err)) return { ok: false, reason: "unavailable" };
      }
    }

    // 1d. Coinbase Verified on any wallet in the profile (propagate RPC failure as `unavailable`, never false 403)
    try {
      const cbMap = await coinbaseVerifiedMany(walletSet);
      if (walletSet.some((w) => cbMap.get(w))) {
        return { ok: true, account, wallets: walletSet, verifiedVia: "coinbase" };
      }
    } catch {
      return { ok: false, reason: "unavailable" };
    }

    return { ok: false, reason: "verification_required" };
  }

  // Path 2: Farcaster Quick Auth without a SIWE session (1-tap voting inside Farcaster Mini App).
  if (authedFid) {
    try {
      const fcCanon = await resolveFarcasterCanonical(authedFid);
      if (!fcCanon) return { ok: false, reason: "sign_in_required" };
      return { ok: true, account: fcCanon.account, wallets: fcCanon.wallets, verifiedVia: "farcaster" };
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
