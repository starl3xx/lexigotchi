/**
 * Pure cost calculation and copy for waking sleepy/asleep words across all Wake surfaces
 * (Mailbox, Today stage, Collection/Bag, Jackpot/Bounty RunningWords, and WordSheet).
 *
 * House copy rules (docs/messaging.md, .claude/rules/game.md): never say "snack", "feed", "fed",
 * or "wake" as a noun ("a free wake"). Say "Free today", "1st free today", or the exact $WORD cost.
 */
import type { OwnedWord } from "./state";

export type WakeFreeState = "available" | "used" | "unverified" | "unknown";

/**
 * Determine whether today's first-word-free rule applies to `targets` for the connected player.
 * - Practice mode knows `freeSnackUsed` synchronously.
 * - Onchain, `serverState` comes from `GET /api/care/free-snack` (mirroring POST's exact auth,
 *   identity, onchain, and Redis rules).
 * - A caretaker waking another staker's word (`!target.mine`) spends the STAKER's profile's free
 *   allowance, not the connected wallet's, so we return `"unknown"` whenever the word that would
 *   claim the free voucher (the first target for a batch, or any target for independent buttons)
 *   is not `mine`.
 */
export function resolveWakeFreeState(input: {
  chainBacked: boolean;
  freeSnackUsed: boolean;
  serverState?: WakeFreeState;
  targets: readonly Pick<OwnedWord, "mine">[];
  /** True when the UI shows independent per-word Wake buttons (so any target could be tapped first). */
  anyFirst?: boolean;
}): WakeFreeState {
  if (!input.chainBacked) return input.freeSnackUsed ? "used" : "available";
  const caretakerFirst = input.anyFirst
    ? input.targets.some((t) => !t.mine)
    : input.targets.length > 0 && !input.targets[0].mine;
  if (caretakerFirst) return "unknown";
  if (input.serverState) return input.serverState;
  return input.freeSnackUsed ? "used" : "unknown";
}

export interface WakeCostSummary {
  /** Number of words paid in $WORD (at most `count`, or `count - 1` when free today is available). */
  paidCount: number;
  /** Exact (or upper-bound when `freeState === "unknown"`) $WORD amount spent. */
  total: number;
  /** True only when waking all `count` words is guaranteed free ($0 / 0 $WORD). */
  isFree: boolean;
  /** Full compact line for Mailbox, Today, RunningWords, and WordSheet. */
  text: string;
  /** Tighter label for compact toolbar layouts (Bag). */
  shortText: string;
}

export function wakeCostSummary(input: {
  count: number;
  snackPrice: number;
  freeState: WakeFreeState;
  formatAmount: (word: number) => string;
}): WakeCostSummary {
  const { count, snackPrice, freeState, formatAmount } = input;
  if (count <= 0) {
    return { paidCount: 0, total: 0, isFree: false, text: "", shortText: "" };
  }
  if (freeState === "available") {
    if (count === 1) {
      return { paidCount: 0, total: 0, isFree: true, text: "Free today", shortText: "Free today" };
    }
    const paidCount = count - 1;
    const total = paidCount * snackPrice;
    const amt = formatAmount(total);
    return {
      paidCount,
      total,
      isFree: false,
      text: `${amt} · 1st free today`,
      shortText: `${amt} (1st free)`,
    };
  }
  const total = count * snackPrice;
  const amt = formatAmount(total);
  if (freeState === "unknown") {
    return {
      paidCount: count,
      total,
      isFree: false,
      text: `Up to ${amt}`,
      shortText: `Up to ${amt}`,
    };
  }
  return {
    paidCount: count,
    total,
    isFree: false,
    text: amt,
    shortText: amt,
  };
}

/**
 * Single compact line when TodayStage shows BOTH "Wake WORD" and "Wake all N" side by side.
 */
export function todayBothWakeCostLine(input: {
  allCount: number;
  snackPrice: number;
  freeState: WakeFreeState;
  formatAmount: (word: number) => string;
}): string {
  const { allCount, snackPrice, freeState, formatAmount } = input;
  if (freeState === "available") {
    return `1st free today · all ${allCount}: ${formatAmount((allCount - 1) * snackPrice)}`;
  }
  if (freeState === "unknown") {
    return `Up to ${formatAmount(snackPrice)} each · all ${allCount}: up to ${formatAmount(allCount * snackPrice)}`;
  }
  return `${formatAmount(snackPrice)} each · all ${allCount}: ${formatAmount(allCount * snackPrice)}`;
}

/**
 * Single compact line for RunningWords when showing multiple independent "Wake WORD" buttons.
 */
export function eachWakeCostLine(input: {
  snackPrice: number;
  freeState: WakeFreeState;
  formatAmount: (word: number) => string;
}): string {
  const { snackPrice, freeState, formatAmount } = input;
  const one = formatAmount(snackPrice);
  if (freeState === "available") return `1st free today, then ${one} each`;
  if (freeState === "unknown") return `Up to ${one} each`;
  return `${one} each`;
}
