/**
 * Pure domain rules for in-app Player Polls (OSRS-style community votes).
 *
 * - Polls are scoped by network (`chainId`) and carry 2 to 4 distinct options.
 * - One vote per verified profile (Farcaster, X older than 90 days, or Coinbase Verified).
 * - Players can change their vote while a poll is open.
 * - Closed polls stay visible on Today for 48 hours with final tallies, then vanish automatically.
 */

export const POLL_KINDS = ["bounty", "set", "face", "game"] as const;
export type PollKind = (typeof POLL_KINDS)[number];

export const POLL_KIND_LABEL: Record<PollKind, string> = {
  bounty: "Bounty theme",
  set: "Word set",
  face: "Card face",
  game: "Table vote",
};

export type PollVerifyVia = "farcaster" | "x" | "coinbase";

export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 4;
export const POLL_TITLE_MIN = 4;
export const POLL_TITLE_MAX = 140;
export const POLL_OPTION_MAX = 80;
export const POLL_MIN_DURATION_MS = 5 * 60_000;
export const POLL_MAX_DURATION_MS = 30 * 24 * 60 * 60_000;
export const POLL_CLOSED_WINDOW_MS = 48 * 60 * 60_000;

export interface PollRecord {
  id: number;
  title: string;
  kind: PollKind;
  options: readonly string[];
  closesAt: string;
  closedAt: string | null;
  createdAt: string;
}

export interface PollOptionTally {
  index: number;
  label: string;
  votes: number;
  pct: number;
}

export interface PublicPoll {
  id: number;
  title: string;
  kind: PollKind;
  kindLabel: string;
  options: PollOptionTally[];
  totalVotes: number;
  open: boolean;
  closesAt: string;
  closedAt: string | null;
  createdAt: string;
  myVote: number | null;
  /** Option index(es) with the highest vote count once closed (empty while open or with 0 votes). */
  winnerIndices: number[];
}

export interface ValidatedPollInput {
  title: string;
  kind: PollKind;
  options: string[];
  closesAt: Date;
}

export function isPollKind(v: unknown): v is PollKind {
  return typeof v === "string" && (POLL_KINDS as readonly string[]).includes(v);
}

/** Validate operator input for creating a new poll. */
export function validatePollInput(
  raw: unknown,
  nowMs: number = Date.now(),
): { ok: true; value: ValidatedPollInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid poll payload." };
  const obj = raw as Record<string, unknown>;

  const title = typeof obj.title === "string" ? obj.title.trim().replace(/\s+/g, " ") : "";
  if (title.length < POLL_TITLE_MIN) return { ok: false, error: `Title must be at least ${POLL_TITLE_MIN} characters.` };
  if (title.length > POLL_TITLE_MAX) return { ok: false, error: `Title must be at most ${POLL_TITLE_MAX} characters.` };

  const kind: PollKind = isPollKind(obj.kind) ? obj.kind : "game";

  if (!Array.isArray(obj.options)) return { ok: false, error: "Provide 2 to 4 options." };
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const item of obj.options) {
    if (typeof item !== "string") continue;
    const label = item.trim().replace(/\s+/g, " ");
    if (!label) continue;
    if (label.length > POLL_OPTION_MAX) {
      return { ok: false, error: `Each option must be at most ${POLL_OPTION_MAX} characters.` };
    }
    const key = label.toLowerCase();
    if (seen.has(key)) return { ok: false, error: "Options must be distinct." };
    seen.add(key);
    cleaned.push(label);
  }
  if (cleaned.length < POLL_MIN_OPTIONS || cleaned.length > POLL_MAX_OPTIONS) {
    return { ok: false, error: `Provide ${POLL_MIN_OPTIONS} to ${POLL_MAX_OPTIONS} non-empty options.` };
  }

  let closesAtMs = Number.NaN;
  if (typeof obj.closesAt === "string" || typeof obj.closesAt === "number") {
    closesAtMs = new Date(obj.closesAt).getTime();
  } else if (typeof obj.durationHours === "number" && Number.isFinite(obj.durationHours)) {
    closesAtMs = nowMs + obj.durationHours * 3_600_000;
  }
  if (!Number.isFinite(closesAtMs)) return { ok: false, error: "Set a valid close time." };
  const delta = closesAtMs - nowMs;
  if (delta < POLL_MIN_DURATION_MS) return { ok: false, error: "Close time must be at least 5 minutes in the future." };
  if (delta > POLL_MAX_DURATION_MS) return { ok: false, error: "Polls can stay open for at most 30 days." };

  return {
    ok: true,
    value: {
      title,
      kind,
      options: cleaned,
      closesAt: new Date(closesAtMs),
    },
  };
}

/** Whether a poll is currently accepting votes. */
export function isPollOpen(poll: Pick<PollRecord, "closesAt" | "closedAt">, nowMs: number = Date.now()): boolean {
  if (poll.closedAt) return false;
  const closesMs = Date.parse(poll.closesAt);
  return Number.isFinite(closesMs) && closesMs > nowMs;
}

/** Timestamp (ms) when a closed poll actually ended, or null if still open. */
export function pollEndedAtMs(poll: Pick<PollRecord, "closesAt" | "closedAt">, nowMs: number = Date.now()): number | null {
  if (isPollOpen(poll, nowMs)) return null;
  const closedMs = poll.closedAt ? Date.parse(poll.closedAt) : Number.NaN;
  const scheduledMs = Date.parse(poll.closesAt);
  if (Number.isFinite(closedMs) && Number.isFinite(scheduledMs)) return Math.min(closedMs, scheduledMs);
  if (Number.isFinite(closedMs)) return closedMs;
  return Number.isFinite(scheduledMs) ? scheduledMs : null;
}

/** Open polls + closed polls within the 48-hour post-close results window. */
export function isPollVisible(poll: Pick<PollRecord, "closesAt" | "closedAt">, nowMs: number = Date.now()): boolean {
  if (isPollOpen(poll, nowMs)) return true;
  const ended = pollEndedAtMs(poll, nowMs);
  if (ended === null) return false;
  return nowMs - ended <= POLL_CLOSED_WINDOW_MS;
}

/** Build a public poll view with percentages and winner index(es) once closed. */
export function tallyPoll(
  poll: PollRecord,
  countsByOption: readonly number[],
  myVote: number | null,
  nowMs: number = Date.now(),
): PublicPoll {
  const open = isPollOpen(poll, nowMs);
  const safeCounts = poll.options.map((_, i) => {
    const n = countsByOption[i] ?? 0;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  });
  const totalVotes = safeCounts.reduce((sum, n) => sum + n, 0);
  const options: PollOptionTally[] = poll.options.map((label, index) => {
    const votes = safeCounts[index] ?? 0;
    const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
    return { index, label, votes, pct };
  });

  let winnerIndices: number[] = [];
  if (!open && totalVotes > 0) {
    const top = Math.max(...safeCounts);
    if (top > 0) {
      winnerIndices = safeCounts.reduce<number[]>((acc, n, i) => {
        if (n === top) acc.push(i);
        return acc;
      }, []);
    }
  }

  const validMyVote = myVote !== null && myVote >= 0 && myVote < poll.options.length ? myVote : null;
  return {
    id: poll.id,
    title: poll.title,
    kind: poll.kind,
    kindLabel: POLL_KIND_LABEL[poll.kind] ?? POLL_KIND_LABEL.game,
    options,
    totalVotes,
    open,
    closesAt: poll.closesAt,
    closedAt: poll.closedAt,
    createdAt: poll.createdAt,
    myVote: validMyVote,
    winnerIndices,
  };
}

/** Deduplicate vote rows by canonical profile (keeping each profile's latest vote) and count per option. */
export function countCanonicalVotes(
  votes: readonly { account: string; optionIdx: number; votedAt: Date | string }[],
  optionCount: number,
  accountOf: (address: string) => string = (a) => a.toLowerCase(),
): { counts: number[]; byAccount: Map<string, number> } {
  const latest = new Map<string, { optionIdx: number; at: number }>();
  for (const v of votes) {
    if (v.optionIdx < 0 || v.optionIdx >= optionCount) continue;
    const canon = accountOf(v.account);
    const at = typeof v.votedAt === "string" ? Date.parse(v.votedAt) : v.votedAt.getTime();
    const ts = Number.isFinite(at) ? at : 0;
    const prev = latest.get(canon);
    if (!prev || ts >= prev.at) {
      latest.set(canon, { optionIdx: v.optionIdx, at: ts });
    }
  }
  const counts = Array.from({ length: optionCount }, () => 0);
  const byAccount = new Map<string, number>();
  for (const [canon, { optionIdx }] of latest) {
    counts[optionIdx] = (counts[optionIdx] ?? 0) + 1;
    byAccount.set(canon, optionIdx);
  }
  return { counts, byAccount };
}

/** Compact countdown label for an open poll (e.g. "2d 4h left", "6h left", "<1h left"). */
export function formatPollTimeLeft(closesAt: string, nowMs: number = Date.now()): string {
  const diff = Date.parse(closesAt) - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return "Closed";
  const mins = Math.ceil(diff / 60_000);
  if (mins < 60) return `${mins}m left`;
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) return `${hours}h left`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h left` : `${days}d left`;
}
