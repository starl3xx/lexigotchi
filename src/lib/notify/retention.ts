/**
 * Retention email pass (sleepy-pet win-back + first-word activation nudge).
 *
 * Runs inside the daily keeper `notify` job for confirmed-email players who kept email reminders
 * on. Strictly respects each player's reminder preferences (`hunger` for asleep-word win-back,
 * `daily` for first-word activation) and rate-caps sends via `reminder_marks`:
 * - Sleepy-pet win-back: words asleep >= 7 days, at most once every 21 days per account.
 * - First-word activation: verified >= 3 days ago with zero words owned, at most once ever.
 */
import { nudgeFirstWord, winbackAsleep, type Notification } from "./templates";

const DAY = 86_400;
const lower = (a: string) => a.toLowerCase();

/** Staked word must be asleep at least this many days before a win-back email goes out. */
export const WINBACK_ASLEEP_DAYS = 7;
/** Minimum cooldown between asleep-word win-back emails per account (21 days). */
export const WINBACK_COOLDOWN_SECONDS = 21 * DAY;
/** Days after confirming email before a zero-word player gets the one-time activation nudge. */
export const ACTIVATION_DELAY_DAYS = 3;

export interface RetentionWord {
  word: string;
  owner: string;
  staked: boolean;
  secondsUnfed: number;
}

export interface RetentionRecipient {
  address: string;
  email: string;
  emailVerifiedAt: Date | null;
}

export interface RetentionDeps {
  recipients: () => Promise<RetentionRecipient[]>;
  walletsOf: (account: string) => string[];
  words: readonly RetentionWord[];
  /** Optional letter count across all linked wallets for zero-word activation candidates. */
  letterCountOf: (wallets: readonly string[]) => Promise<number>;
  /** Whether this account allows the given reminder kind (`hunger` or `daily`). */
  wants: (account: string, kind: "hunger" | "daily") => boolean;
  /** Atomic rate-capped mark for asleep-word win-back (`claimMarkEvery`). */
  claimWinback: (account: string) => Promise<"claimed" | "taken" | "unavailable">;
  releaseWinback: (account: string) => Promise<void>;
  /** Atomic send-once-ever mark for first-word activation (`claimMark`). */
  claimActivation: (account: string) => Promise<"claimed" | "taken" | "unavailable">;
  releaseActivation: (account: string) => Promise<void>;
  send: (to: string, account: string, note: Notification, facts: [string, string][], id: string) => Promise<boolean>;
}

/** Longest-asleep staked words for one player past the 7-day win-back threshold. */
export function asleepWordsForWinback(
  words: readonly RetentionWord[],
  wallets: readonly string[],
  minDays = WINBACK_ASLEEP_DAYS,
): { word: string; words: number; asleepDays: number } | null {
  const mine = new Set(wallets.map(lower));
  const asleep = words
    .filter((w) => w.staked && mine.has(lower(w.owner)) && w.secondsUnfed >= minDays * DAY)
    .sort((a, b) => b.secondsUnfed - a.secondsUnfed || a.word.localeCompare(b.word));
  if (asleep.length === 0) return null;
  return {
    word: asleep[0]!.word,
    words: asleep.length,
    asleepDays: Math.floor(asleep[0]!.secondsUnfed / DAY),
  };
}

export async function sendRetentionEmails(
  deps: RetentionDeps,
  day: number,
  nowMs: number,
  opts: { dry?: boolean; log?: (line: string) => void } = {},
): Promise<{ winbackSent: number; activationSent: number; skipped: number }> {
  const log = opts.log ?? (() => {});
  const out = { winbackSent: 0, activationSent: 0, skipped: 0 };
  const recips = await deps.recipients();
  if (recips.length === 0) return out;

  const ownerSet = new Set(deps.words.map((w) => lower(w.owner)));

  for (const r of recips) {
    const account = lower(r.address);
    const wallets = deps.walletsOf(account);
    try {
      // 1. Sleepy-pet win-back (staked word asleep >= 7 days)
      const asleep = asleepWordsForWinback(deps.words, wallets);
      if (asleep && deps.wants(account, "hunger")) {
        const msg = winbackAsleep(asleep, day);
        if (opts.dry) {
          log(`  [dry] win-back ${account.slice(0, 10)}: ${asleep.word} (${asleep.asleepDays}d asleep)`);
          continue;
        }
        if ((await deps.claimWinback(account)) !== "claimed") {
          out.skipped++;
          continue;
        }
        const ok = await deps
          .send(r.email, account, msg.note, msg.facts, `winback-${account}-${day}`)
          .catch(() => false);
        if (ok) out.winbackSent++;
        else await deps.releaseWinback(account);
        continue;
      }

      // 2. One-time first-word activation nudge (zero words owned, verified >= 3 days ago)
      const ownsAnyWord = wallets.some((w) => ownerSet.has(lower(w)));
      const verifiedMs = r.emailVerifiedAt?.getTime() ?? null;
      const oldEnough = verifiedMs !== null && nowMs - verifiedMs >= ACTIVATION_DELAY_DAYS * DAY * 1_000;
      if (!ownsAnyWord && oldEnough && deps.wants(account, "daily")) {
        if (opts.dry) {
          const letters = await deps.letterCountOf(wallets);
          log(`  [dry] activation ${account.slice(0, 10)}: ${letters} letter(s) waiting`);
          continue;
        }
        if ((await deps.claimActivation(account)) !== "claimed") {
          out.skipped++;
          continue;
        }
        let ok = false;
        try {
          const letters = await deps.letterCountOf(wallets);
          const msg = nudgeFirstWord({ letterCount: letters }, day);
          ok = await deps
            .send(r.email, account, msg.note, msg.facts, `activation-${account}-v1`)
            .catch(() => false);
          if (ok) out.activationSent++;
        } finally {
          if (!ok) await deps.releaseActivation(account);
        }
      }
    } catch (err) {
      log(`retention: one player failed: ${String((err as Error)?.message ?? err).slice(0, 120)}`);
    }
  }
  return out;
}
