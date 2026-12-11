/**
 * Road to Opening Night (Base Mainnet, December 22, 2026) — shared pure config, checklist rules,
 * and copy for the testnet beta campaign.
 *
 * Anyone who completes all 7 checklist items on Base Sepolia before the snapshot cutoff
 * (December 21, 2026 at 23:59 UTC) receives the gift-only `Holidays 2026` card face
 * (`Cosmetics` token ID 1001, never sold in the Shop) on Base Mainnet on December 22.
 */
import { GIFT_COSMETIC_ID_START } from "./cosmeticMetadata";
import { NETWORK } from "./onchain/network";
import type { SceneId } from "./scenes";

export const MAINNET_LAUNCH_DATE = "2026-12-22";
export const MAINNET_LAUNCH_LABEL = "December 22";
export const MAINNET_LAUNCH_SHORT = "Dec 22";
export const BETA_SNAPSHOT_ISO = "2026-12-21T23:59:59Z";
export const BETA_SNAPSHOT_LABEL = "Dec 21 · 23:59 UTC";
export const BETA_SNAPSHOT_MS = Date.parse(BETA_SNAPSHOT_ISO);

/** Gift-only card face awarded on Base Mainnet to qualifying beta testers (Cosmetics token 1001). */
export const BETA_REWARD_SCENE: SceneId = "holidays2026";
export const BETA_REWARD_NAME = "Holidays 2026";
export const BETA_REWARD_TOKEN_ID = GIFT_COSMETIC_ID_START;

/** Active only on Base Sepolia testnet ahead of the Dec 21 snapshot cutoff. */
export function isBetaCampaignOpen(now = Date.now()): boolean {
  return NETWORK.isTestnet && now < BETA_SNAPSHOT_MS;
}

/** Whether the Dec 22 launch date announcement should show on public marketing pages. */
export function isPreLaunchCountdownOpen(now = Date.now()): boolean {
  return NETWORK.isTestnet && now < Date.parse("2026-12-22T23:59:59Z");
}

export type BetaStepId = "verify" | "pack" | "roll" | "word" | "room" | "share" | "reach";

export type BetaVerifyVia = "farcaster" | "x" | "coinbase";
export type BetaRoomVia = "market" | "shop" | "letterpress";
export type BetaShareVia = "farcaster" | "x";
export type BetaReachVia = "farcaster" | "telegram" | "email" | "push" | "telegram_group";

export interface BetaProgressRecord {
  verifiedAt: string | null;
  verifiedVia: BetaVerifyVia | null;
  openedPackAt: string | null;
  rolledLetterAt: string | null;
  spelledWordAt: string | null;
  wokeWordAt: string | null;
  triedRoomAt: string | null;
  triedRoomVia: BetaRoomVia | null;
  sharedAt: string | null;
  sharedVia: BetaShareVia | null;
  shareProof: string | null;
  reachAt: string | null;
  reachVia: BetaReachVia | null;
  completedAt: string | null;
}

export const EMPTY_BETA_PROGRESS: BetaProgressRecord = {
  verifiedAt: null,
  verifiedVia: null,
  openedPackAt: null,
  rolledLetterAt: null,
  spelledWordAt: null,
  wokeWordAt: null,
  triedRoomAt: null,
  triedRoomVia: null,
  sharedAt: null,
  sharedVia: null,
  shareProof: null,
  reachAt: null,
  reachVia: null,
  completedAt: null,
};

export interface BetaStepView {
  id: BetaStepId;
  n: number;
  title: string;
  sub: string;
  done: boolean;
  detail: string | null;
}

export interface BetaSummary {
  steps: BetaStepView[];
  doneCount: number;
  totalCount: number;
  complete: boolean;
}

const VERIFY_LABEL: Record<BetaVerifyVia, string> = {
  farcaster: "Verified via Farcaster",
  x: "Verified via X",
  coinbase: "Verified via Coinbase",
};

const ROOM_LABEL: Record<BetaRoomVia, string> = {
  market: "Tried the Market",
  shop: "Tried the Shop",
  letterpress: "Pressed in Weekend Letterpress",
};

const SHARE_LABEL: Record<BetaShareVia, string> = {
  farcaster: "Shared on Farcaster",
  x: "Shared on X",
};

const REACH_LABEL: Record<BetaReachVia, string> = {
  farcaster: "Mini app added",
  telegram: "Telegram bot linked",
  email: "Email reminders on",
  push: "Browser push on",
  telegram_group: "Joined Telegram group",
};

export function summarizeBetaProgress(p: BetaProgressRecord): BetaSummary {
  const verifyDone = Boolean(p.verifiedAt);
  const packDone = Boolean(p.openedPackAt);
  const rollDone = Boolean(p.rolledLetterAt);
  const wordDone = Boolean(p.spelledWordAt && p.wokeWordAt);
  const roomDone = Boolean(p.triedRoomAt);
  const shareDone = Boolean(p.sharedAt);
  const reachDone = Boolean(p.reachAt);

  const wordDetail = wordDone
    ? "Spelled and awake"
    : p.spelledWordAt && !p.wokeWordAt
      ? "Word spelled. Now stake and wake it."
      : null;

  const steps: BetaStepView[] = [
    {
      id: "verify",
      n: 1,
      title: "Verify your profile",
      sub: "Link Farcaster, an X account older than 90 days, or a Coinbase-verified wallet.",
      done: verifyDone,
      detail: verifyDone && p.verifiedVia ? VERIFY_LABEL[p.verifiedVia] : null,
    },
    {
      id: "pack",
      n: 2,
      title: "Open a pack",
      sub: "Rip your free starter pack or any 5-letter pack with test $WORD.",
      done: packDone,
      detail: packDone ? "Pack opened" : null,
    },
    {
      id: "roll",
      n: 3,
      title: "Roll a letter",
      sub: "Try raising a lowercase letter toward UPPERCASE (win or miss counts).",
      done: rollDone,
      detail: rollDone ? "Roll tried" : null,
    },
    {
      id: "word",
      n: 4,
      title: "Spell and wake a word",
      sub: "Claim any 5-letter word, then stake and wake it so it joins the jackpot.",
      done: wordDone,
      detail: wordDetail,
    },
    {
      id: "room",
      n: 5,
      title: "Try one more room",
      sub: "List or buy on the Market, try a Shop item with test USDC, or press a Grail on the weekend.",
      done: roomDone,
      detail: roomDone && p.triedRoomVia ? ROOM_LABEL[p.triedRoomVia] : null,
    },
    {
      id: "share",
      n: 6,
      title: "Share a card",
      sub: "Post one of your beta words or invite friends to try Lexigotchi before launch.",
      done: shareDone,
      detail: shareDone && p.sharedVia ? SHARE_LABEL[p.sharedVia] : null,
    },
    {
      id: "reach",
      n: 7,
      title: "Turn on reminders or join Telegram",
      sub: "So we can ring the bell when Base mainnet doors open on December 22.",
      done: reachDone,
      detail: reachDone && p.reachVia ? REACH_LABEL[p.reachVia] : null,
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  return {
    steps,
    doneCount,
    totalCount: steps.length,
    complete: doneCount === steps.length,
  };
}

/**
 * The checklist's first step for a player signed in with Farcaster on a wallet with no profile
 * session yet: one gasless wallet sign-in lets the checklist count the account for this profile,
 * as the free letters do (the owner, 2026-12-11).
 */
export function betaSignHint(username: string | null): string {
  const who = username ? ` as @${username}` : "";
  return `You’re signed in with Farcaster${who}. Sign in once with this wallet, and it counts for this profile. It’s free: no transaction.`;
}

/**
 * Step 1's line for a player signed in with Farcaster whose account hasn't verified a wallet in
 * this profile (lib/profile/farcasterVouch, `useFarcasterVouch` "no"). The checklist counts
 * Farcaster only then (`fidOwnsAnyWallet`), and the profile used to read "Linked" anyway (a
 * tester, 2026-12-11), so this says why the step isn't done and both ways to finish it. The
 * server's Farcaster read is cached for five minutes, hence the last sentence. `canLink`: wallets
 * can be linked into a profile (profiles switched on); without it, linking isn't offered.
 */
export function betaVerifyHint(username: string | null, canLink = true): string {
  const who = username ? ` as @${username}` : "";
  const fix = canLink
    ? "Verify this wallet in Farcaster (Settings, then Verified addresses), or link your Farcaster wallet under Wallets."
    : "Verify this wallet in Farcaster (Settings, then Verified addresses).";
  return `You’re signed in with Farcaster${who}, but it hasn’t verified a wallet in this profile, so it can’t count yet. ${fix} It can take a few minutes to show here.`;
}

/** Ready-to-post share text for Farcaster casts and X posts (follows Lexigotchi house copy rules). */
export function betaShareText(word?: string | null): string {
  const clean = word?.trim().toUpperCase();
  if (clean && /^[A-Z]{5}$/.test(clean)) {
    return `Testing @lexigotchi ahead of the ${MAINNET_LAUNCH_SHORT} Base mainnet launch. Just spelled ${clean} in the beta!`;
  }
  return `Testing @lexigotchi ahead of the ${MAINNET_LAUNCH_SHORT} Base mainnet launch. Collect letters, raise them to UPPERCASE, and own 5-letter words on Base.`;
}

/** Days remaining until Base mainnet Opening Night (floored at 0). */
export function daysUntilLaunch(now = Date.now()): number {
  const launchMs = Date.parse(`${MAINNET_LAUNCH_DATE}T00:00:00Z`);
  return Math.max(0, Math.ceil((launchMs - now) / 86_400_000));
}
