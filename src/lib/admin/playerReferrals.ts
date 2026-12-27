/**
 * Pure referral attribution & activity rollup for the `/admin` → Players tab.
 *
 * Combines:
 * - verified referrals (`referral:by:<account>`, recorded after SIWE or Farcaster Quick Auth —
 *   these count toward the Town Crier Wordmark), and
 * - unverified connect sightings (`referral:seen:<account>`, recorded when a wallet connects via
 *   `/api/players/seen` without signing into a profile),
 * joined against the already-grouped `PlayerGroup` rows so operators can immediately see which
 * `?ref=` links have been used and what every referred person actually did in the game.
 *
 * Pure: no database or chain imports, so tests can pin precedence, deduplication, self-referral
 * exclusion, team-wallet handling, and activity stages.
 */
import type { PlayerGroup } from "./playerRows";

export interface VerifiedReferralInput {
  referrer: string;
  invitee: string;
  via: string;
  claimedAt: string;
}

export interface SeenReferralInput {
  referrer: string;
  invitee: string;
  via: string;
  seenAt: string;
}

export type ReferralStatus = "verified" | "seen";
export type ReferralStage = "staked" | "word" | "rolled" | "letters" | "connected" | "none";

export interface ReferralInviteRow {
  invitee: string;
  inviteeName: string | null;
  inviteePfpUrl: string | null;
  inviteeOperator: boolean;
  referrer: string;
  referrerName: string | null;
  referrerPfpUrl: string | null;
  referrerOperator: boolean;
  /** The exact `?ref=` slug used in the link. */
  via: string;
  /** `verified` = signed-in claim (counts for Town Crier); `seen` = unverified connect sighting. */
  status: ReferralStatus;
  /** When the referral was claimed or first seen (ISO). */
  at: string;
  /** Highest game milestone reached by this invitee. */
  stage: ReferralStage;
  /** True when the invitee did at least one onchain action or holds letters/words. */
  active: boolean;
  packs: number;
  dailies: number;
  waiting: number;
  claims: number;
  rolls: number;
  rollWins: number;
  stakes: number;
  feeds: number;
  listings: number;
  holds: { letters: number; upper: number; words: number; staked: number };
  lastSeen: string | null;
}

export interface ReferralLinkSummary {
  /** Stable key combining canonical referrer and `?ref=` slug. */
  key: string;
  referrer: string;
  referrerName: string | null;
  referrerPfpUrl: string | null;
  referrerOperator: boolean;
  via: string;
  total: number;
  verified: number;
  seenOnly: number;
  active: number;
  gotLetters: number;
  claimedWord: number;
  staked: number;
  lastAt: string;
}

export interface ReferralTotals {
  linksUsed: number;
  total: number;
  verified: number;
  seenOnly: number;
  active: number;
  gotLetters: number;
  claimedWord: number;
  staked: number;
}

export interface ReferralsPayload {
  /** False when the database read for verified or seen referrals failed (show "?" / banner). */
  known: boolean;
  rows: ReferralInviteRow[];
}

export interface BuildReferralsInput {
  players: readonly PlayerGroup[];
  verified: readonly VerifiedReferralInput[] | null;
  sightings: readonly SeenReferralInput[] | null;
  accountOf: (address: string) => string;
  faces: Readonly<Record<string, { username: string; pfpUrl: string | null; source?: string }>>;
  operators: ReadonlySet<string>;
  /** On Base mainnet, ignore referral rows older than opening. Null on testnet. */
  since: number | null;
}

const lower = (a: string) => a.toLowerCase();

function stageOf(p: PlayerGroup | undefined): { stage: ReferralStage; active: boolean } {
  if (!p) return { stage: "none", active: false };
  const gotLetters = p.packs + p.dailies > 0 || p.holds.letters > 0;
  const rolled = p.rolls > 0;
  const word = p.claims > 0 || p.holds.words > 0;
  const staked = p.stakes > 0 || p.holds.staked > 0;
  const active = gotLetters || rolled || word || staked || p.feeds > 0 || p.listings > 0;
  if (staked) return { stage: "staked", active: true };
  if (word) return { stage: "word", active: true };
  if (rolled) return { stage: "rolled", active: true };
  if (gotLetters || p.feeds > 0 || p.listings > 0) return { stage: "letters", active: true };
  if (p.sighting !== null || p.firstSeen !== null) return { stage: "connected", active: false };
  return { stage: "none", active: false };
}

function isOperatorAccount(account: string, operators: ReadonlySet<string>, accountOf: (a: string) => string): boolean {
  const acct = lower(account);
  for (const op of operators) {
    const low = lower(op);
    if (low === acct || lower(accountOf(low)) === acct) return true;
  }
  return false;
}

function afterOpening(iso: string, since: number | null): boolean {
  if (since === null) return true;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms >= since;
}

/**
 * Deduplicate verified and unverified referrals per canonical invitee account (verified always wins,
 * earliest timestamp wins ties within the same tier, self-referrals after wallet linking are
 * dropped) and join each invitee against their live `PlayerGroup` activity.
 */
export function buildReferrals(input: BuildReferralsInput): ReferralsPayload {
  const known = input.verified !== null && input.sightings !== null;
  const byAccount = new Map<string, PlayerGroup>(input.players.map((p) => [lower(p.address), p]));
  const canonical = (a: string) => lower(input.accountOf(lower(a)));

  type Candidate = {
    invitee: string;
    referrer: string;
    via: string;
    status: ReferralStatus;
    at: string;
  };
  const chosen = new Map<string, Candidate>();

  const consider = (cand: Candidate) => {
    if (!cand.invitee || !cand.referrer || cand.invitee === cand.referrer) return;
    if (!afterOpening(cand.at, input.since)) return;
    const prev = chosen.get(cand.invitee);
    if (!prev) {
      chosen.set(cand.invitee, cand);
      return;
    }
    // Verified always beats connect-only sighting.
    if (prev.status === "seen" && cand.status === "verified") {
      chosen.set(cand.invitee, cand);
      return;
    }
    if (prev.status === cand.status && cand.at.localeCompare(prev.at) < 0) {
      chosen.set(cand.invitee, cand);
    }
  };

  for (const r of input.verified ?? []) {
    consider({
      invitee: canonical(r.invitee),
      referrer: canonical(r.referrer),
      via: r.via,
      status: "verified",
      at: r.claimedAt,
    });
  }
  for (const s of input.sightings ?? []) {
    consider({
      invitee: canonical(s.invitee),
      referrer: canonical(s.referrer),
      via: s.via,
      status: "seen",
      at: s.seenAt,
    });
  }

  const rows: ReferralInviteRow[] = [];
  for (const c of chosen.values()) {
    const invPlayer = byAccount.get(c.invitee);
    const refPlayer = byAccount.get(c.referrer);
    const invFace = input.faces[c.invitee];
    const refFace = input.faces[c.referrer];
    const { stage, active } = stageOf(invPlayer);
    rows.push({
      invitee: c.invitee,
      inviteeName: invPlayer?.name ?? invFace?.username ?? null,
      inviteePfpUrl: invPlayer?.pfpUrl ?? invFace?.pfpUrl ?? null,
      inviteeOperator: invPlayer?.operator ?? isOperatorAccount(c.invitee, input.operators, input.accountOf),
      referrer: c.referrer,
      referrerName: refPlayer?.name ?? refFace?.username ?? null,
      referrerPfpUrl: refPlayer?.pfpUrl ?? refFace?.pfpUrl ?? null,
      referrerOperator: refPlayer?.operator ?? isOperatorAccount(c.referrer, input.operators, input.accountOf),
      via: c.via,
      status: c.status,
      at: c.at,
      stage,
      active,
      packs: invPlayer?.packs ?? 0,
      dailies: invPlayer?.dailies ?? 0,
      waiting: invPlayer?.waiting ?? 0,
      claims: invPlayer?.claims ?? 0,
      rolls: invPlayer?.rolls ?? 0,
      rollWins: invPlayer?.rollWins ?? 0,
      stakes: invPlayer?.stakes ?? 0,
      feeds: invPlayer?.feeds ?? 0,
      listings: invPlayer?.listings ?? 0,
      holds: invPlayer?.holds ?? { letters: 0, upper: 0, words: 0, staked: 0 },
      lastSeen: invPlayer?.lastSeen ?? null,
    });
  }

  rows.sort((a, b) => b.at.localeCompare(a.at) || a.invitee.localeCompare(b.invitee));
  return { known, rows };
}

/**
 * Group referral invitees by `(referrer, via)` link slug so operators can see every link that was
 * used and how well each link converted into real players.
 */
export function summarizeReferralLinks(rows: readonly ReferralInviteRow[]): {
  links: ReferralLinkSummary[];
  totals: ReferralTotals;
} {
  const byLink = new Map<string, ReferralLinkSummary>();
  let verified = 0;
  let seenOnly = 0;
  let active = 0;
  let gotLetters = 0;
  let claimedWord = 0;
  let staked = 0;

  for (const r of rows) {
    if (r.status === "verified") verified += 1;
    else seenOnly += 1;
    const hasLetters = r.packs + r.dailies > 0 || r.holds.letters > 0 || r.claims > 0 || r.holds.words > 0;
    const hasWord = r.claims > 0 || r.holds.words > 0;
    const hasStake = r.stakes > 0 || r.holds.staked > 0;
    if (r.active) active += 1;
    if (hasLetters) gotLetters += 1;
    if (hasWord) claimedWord += 1;
    if (hasStake) staked += 1;

    const key = `${r.referrer}:${r.via.toLowerCase()}`;
    const cur = byLink.get(key) ?? {
      key,
      referrer: r.referrer,
      referrerName: r.referrerName,
      referrerPfpUrl: r.referrerPfpUrl,
      referrerOperator: r.referrerOperator,
      via: r.via,
      total: 0,
      verified: 0,
      seenOnly: 0,
      active: 0,
      gotLetters: 0,
      claimedWord: 0,
      staked: 0,
      lastAt: r.at,
    };
    cur.total += 1;
    if (r.status === "verified") cur.verified += 1;
    else cur.seenOnly += 1;
    if (r.active) cur.active += 1;
    if (hasLetters) cur.gotLetters += 1;
    if (hasWord) cur.claimedWord += 1;
    if (hasStake) cur.staked += 1;
    if (r.at.localeCompare(cur.lastAt) > 0) cur.lastAt = r.at;
    byLink.set(key, cur);
  }

  const links = [...byLink.values()].sort(
    (a, b) => b.total - a.total || b.active - a.active || b.lastAt.localeCompare(a.lastAt) || a.key.localeCompare(b.key),
  );

  return {
    links,
    totals: {
      linksUsed: links.length,
      total: rows.length,
      verified,
      seenOnly,
      active,
      gotLetters,
      claimedWord,
      staked,
    },
  };
}
