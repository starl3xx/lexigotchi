/**
 * Every feature switch this deployment holds, as the operator console shows it: on or off, and the
 * settings still missing for each one that's off. Server-only (it reads the environment). Booleans
 * and setting NAMES only: never a value.
 *
 * It calls the features' own checks where they are safe to import (profilesEnabled, xEnabled,
 * emailEnabled, telegramConfigured, getRedis), so the console can't disagree with the app. Two are
 * restated instead, on purpose: `notify/send.ts` and `notify/webPush.ts` THROW at import when armed
 * without their keys (right for the senders, wrong for a status page that exists to show exactly
 * that). Their rules are three lines each; keep them in step with send.ts and webPushIsActive.
 */
import { profileSecret, profilesEnabled } from "@/lib/profile/session";
import { xEnabled } from "@/lib/profile/x";
import { emailEnabled } from "@/lib/notify/email";
import { telegramConfigured } from "@/lib/telegram";
import { telegramRemindersOn } from "@/lib/notify/telegram";
import { getRedis } from "@/lib/redis";
import { shopEnabled } from "@/lib/shop/config";
import { shopAddress } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { SALT_SECRET_ENV, SALT_SECRET_MIN } from "@/lib/onchain/dictionarySalt";
import { setRemindersOn } from "@/lib/notify/sets";
import vercel from "../../../vercel.json";

/** The scheduled jobs, from vercel.json itself: a list written here went stale at 3 of 9. */
const CRONS = (vercel as { crons?: { path: string; schedule: string }[] }).crons ?? [];

export interface Switch {
  key: string;
  label: string;
  on: boolean;
  /** One line: what it does, or what's left. */
  detail: string;
  /** Setting names still needed for it to be on. */
  missing: string[];
}

const set = (name: string) => Boolean(process.env[name]?.trim());
const is = (name: string, value: string) => process.env[name] === value;
const need = (pairs: [boolean, string][]) => pairs.filter(([ok]) => !ok).map(([, name]) => name);

export function farcasterNotifySwitch(): Switch {
  const isProd = process.env.NODE_ENV === "production";
  const missing = need([
    [isProd, "a production deployment"],
    [is("NOTIFICATIONS_ENABLED", "true"), "NOTIFICATIONS_ENABLED=true"],
    [set("NEYNAR_API_KEY"), "NEYNAR_API_KEY"],
  ]);
  return {
    key: "farcasterNotify",
    label: "Farcaster notifications",
    on: missing.length === 0,
    detail: "Hunger, daily-letter, jackpot, and sold-on-the-Market pushes to players who added the mini app (sent by Neynar).",
    missing,
  };
}

export function webPushSwitch(): Switch & { toggleShown: boolean } {
  const isProd = process.env.NODE_ENV === "production";
  const missing = need([
    [set("NEXT_PUBLIC_VAPID_PUBLIC_KEY"), "NEXT_PUBLIC_VAPID_PUBLIC_KEY"],
    [set("VAPID_PRIVATE_KEY"), "VAPID_PRIVATE_KEY"],
    [is("WEB_PUSH_ENABLED", "true"), "WEB_PUSH_ENABLED=true"],
    [isProd, "a production deployment"],
  ]);
  return {
    key: "webPush",
    label: "Browser push",
    on: missing.length === 0,
    toggleShown: set("NEXT_PUBLIC_VAPID_PUBLIC_KEY"),
    detail: "The same reminders for wallet-only web players Farcaster can’t reach, and one confirmation push when a browser opts in. The toggle shows once the public key is set.",
    missing,
  };
}

export function emailSwitch(): Switch {
  const missing = need([
    [profilesEnabled(), "profiles on (see Profiles)"],
    [is("EMAIL_ENABLED", "true"), "EMAIL_ENABLED=true"],
    [set("RESEND_API_KEY"), "RESEND_API_KEY"],
    [set("EMAIL_FROM"), "EMAIL_FROM"],
  ]);
  return {
    key: "email",
    label: "Email reminders",
    on: emailEnabled(),
    detail: "A confirmed email gets the reminders its player keeps on: hunger, the daily letter, a jackpot win, a sale, a bounty share, payday, a letter alert, or one email a week in place of the daily ones (Resend), with one-click unsubscribe.",
    missing,
  };
}

/** Reminders by Telegram message (lib/notify/telegram.ts): armed by the bot's token on the production deployment, unless muted. */
export function telegramRemindersSwitch(): Switch {
  const missing = need([
    [process.env.NODE_ENV === "production" && (process.env.VERCEL_ENV || "production") === "production", "the production deployment"],
    [set("TELEGRAM_BOT_TOKEN"), "TELEGRAM_BOT_TOKEN"],
    [!is("TELEGRAM_REMINDERS", "off"), "TELEGRAM_REMINDERS not set to off"],
  ]);
  return {
    key: "telegramReminders",
    label: "Telegram reminders",
    on: telegramRemindersOn(),
    detail: "A player who linked Telegram in their profile gets the reminders they keep on as a message from the bot. The profile offers the link once migration 0020 has run.",
    missing,
  };
}

export function featureSwitches(): Switch[] {
  const profilesMissing = need([
    [is("PROFILES_ENABLED", "true"), "PROFILES_ENABLED=true"],
    [profileSecret() !== null, "PROFILE_SESSION_SECRET (32+ characters)"],
    [set("DATABASE_URL"), "DATABASE_URL"],
  ]);
  return [
    {
      key: "profiles",
      label: "Profiles and wallet sessions",
      on: profilesEnabled(),
      detail:
        "Name and picture, linked wallets, and the wallet sign-in this console's gated tabs use (Players, System, Sets, Dictionary, Card Studio, Broadcast's mailbox and Telegram, Reports).",
      missing: profilesMissing,
    },
    {
      key: "x",
      label: "Link X",
      on: xEnabled(),
      detail: "A linked X account names the wallet and, at 90+ days old, unlocks the free letters (a pack of 5 plus 10 daily letters).",
      missing: need([
        [profilesEnabled(), "profiles on (see Profiles)"],
        [set("X_CLIENT_ID"), "X_CLIENT_ID"],
        [set("X_CLIENT_SECRET"), "X_CLIENT_SECRET"],
      ]),
    },
    emailSwitch(),
    farcasterNotifySwitch(),
    webPushSwitch(),
    telegramRemindersSwitch(),
    {
      key: "claims",
      label: "Claims (the dictionary's salted proofs)",
      on: (process.env[SALT_SECRET_ENV]?.length ?? 0) >= SALT_SECRET_MIN,
      detail: "Every claim's proof and every root the Sets tab builds are salted with it (decisions.md #108). Without it no word can be claimed.",
      missing: need([[(process.env[SALT_SECRET_ENV]?.length ?? 0) >= SALT_SECRET_MIN, `${SALT_SECRET_ENV} (${SALT_SECRET_MIN}+ characters)`]]),
    },
    {
      key: "outcomes",
      label: "Draws, rolls, and ascension",
      on: set("SIGNER_PRIVATE_KEY") && set("SIGNER_DRAW_SECRET"),
      detail: `The signer signs each outcome, drawn from the draw secret. Without either, no pack, roll, or ascension resolves. ${set("RELAYER_PRIVATE_KEY") ? "The relayer key sends each reveal." : "No RELAYER_PRIVATE_KEY: each player sends their own reveal (a second wallet prompt)."}`,
      missing: need([
        [set("SIGNER_PRIVATE_KEY"), "SIGNER_PRIVATE_KEY"],
        [set("SIGNER_DRAW_SECRET"), "SIGNER_DRAW_SECRET"],
      ]),
    },
    {
      key: "setReminders",
      label: "Set reminders",
      on: setRemindersOn(),
      detail: "The hourly sets cron tells players when a set's words unlock and when its first day ends, on every reminder channel they have on.",
      missing: need([[setRemindersOn(), "SET_REMINDERS not \"off\""]]),
    },
    {
      key: "neynar",
      label: "Farcaster data (Neynar)",
      on: set("NEYNAR_API_KEY"),
      detail: "Names and pictures by wallet, share-cast checks, and the notification sender.",
      missing: need([[set("NEYNAR_API_KEY"), "NEYNAR_API_KEY"]]),
    },
    {
      key: "telegram",
      label: "Telegram group bot",
      on: telegramConfigured(),
      detail: "@lexigotchi_bot welcomes new members, answers commands, files /bug reports, and posts the daily recap, Mythic-word alerts, $WORD moves and big buys, and Market sales. Release posts and polls come from the GitHub workflows’ own secrets.",
      missing: need([
        [set("TELEGRAM_BOT_TOKEN"), "TELEGRAM_BOT_TOKEN"],
        [set("TELEGRAM_CHAT_ID"), "TELEGRAM_CHAT_ID"],
        [set("TELEGRAM_WEBHOOK_SECRET"), "TELEGRAM_WEBHOOK_SECRET"],
      ]),
    },
    {
      key: "telegramRecap",
      label: "Telegram daily recap",
      on: telegramConfigured() && process.env.TELEGRAM_RECAP !== "off",
      detail: "The Telegram group's recap after each day's jackpot (production only).",
      missing: need([
        [telegramConfigured(), "the Telegram group bot (see above)"],
        [process.env.TELEGRAM_RECAP !== "off", 'TELEGRAM_RECAP not "off"'],
      ]),
    },
    {
      key: "telegramAlerts",
      label: "Telegram word alerts",
      on: telegramConfigured() && process.env.TELEGRAM_ALERTS !== "off",
      detail: "The Telegram group's alert when a rare word is claimed (production only).",
      missing: need([
        [telegramConfigured(), "the Telegram group bot (see above)"],
        [process.env.TELEGRAM_ALERTS !== "off", 'TELEGRAM_ALERTS not "off"'],
      ]),
    },
    {
      key: "rateLimits",
      label: "Rate limits (Upstash)",
      on: getRedis() !== null,
      detail: "Without it every limit fails open: sign-in, push, sightings, and campaign routes are unbounded.",
      missing: getRedis() ? [] : ["KV_REST_API_URL + KV_REST_API_TOKEN (or the UPSTASH_REDIS_REST_* or lexigotchi_KV_REST_API_* pair)"],
    },
    {
      key: "paymaster",
      label: "Gas sponsorship",
      on: is("NEXT_PUBLIC_PAYMASTER_ENABLED", "1") && set("PAYMASTER_URL"),
      detail: NETWORK.isTestnet
        ? "Sponsors gas for smart wallets that support it (never the swap)."
        : "Meant to be off on Base (the owner, 2026-12-22): players pay their own gas, for “Move here” too.",
      // Off on purpose needs nothing: a "Needs" list there would ask the operator to turn it on.
      missing: NETWORK.isTestnet
        ? need([
            [is("NEXT_PUBLIC_PAYMASTER_ENABLED", "1"), "NEXT_PUBLIC_PAYMASTER_ENABLED=1"],
            [set("PAYMASTER_URL"), "PAYMASTER_URL"],
          ])
        : [],
    },
    {
      key: "shop",
      label: "Shop",
      on: shopEnabled(),
      detail: "Cosmetics for USDC (decisions.md #22). It opens wherever this network's registry names a Shop, mainnet too (#139).",
      missing: need([
        [is("NEXT_PUBLIC_SHOP_ENABLED", "true"), "NEXT_PUBLIC_SHOP_ENABLED=true"],
        [!!shopAddress(), "the Shop in this network's registry"],
      ]),
    },
    {
      key: "cron",
      label: "Scheduled jobs",
      on: set("CRON_SECRET"),
      detail: `${CRONS.length} jobs in vercel.json: ${CRONS.map((c) => `${c.path.replace("/api/cron/", "")} (${c.schedule})`).join(", ")}. Production refuses them without the secret.`,
      missing: need([[set("CRON_SECRET"), "CRON_SECRET"]]),
    },
  ];
}
