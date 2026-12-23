"use client";
/**
 * Shared read of whether the connected player already has any reminder channel active (browser
 * push, Email reminders, Telegram DM, or Farcaster mini-app notifications) and which channels can
 * be offered. Used by both WebRemindersHost and TodayLetters so they never disagree or nudge a
 * player who already opted in.
 */
import { useQuery } from "@tanstack/react-query";
import { useAddMiniApp } from "./useAddMiniApp";
import { useProfile, usePublicProfile } from "./useProfile";
import { useViewer } from "./useViewer";
import { useWebPush } from "./useWebPush";

const SESSION_HEADER = "x-lexigotchi-session";

export function useReminderStatus() {
  const viewer = useViewer();
  const profile = useProfile();
  const pub = usePublicProfile();
  const push = useWebPush();
  const mini = useAddMiniApp();

  // Shares the exact query key with TelegramRow so linking Telegram immediately silences nudges.
  const telegramQueryEnabled = Boolean(profile.telegramEnabled && profile.address && profile.sessionToken);
  const telegramQ = useQuery({
    queryKey: ["telegramLink", profile.address, profile.sessionToken],
    enabled: telegramQueryEnabled,
    staleTime: 60_000,
    queryFn: async (): Promise<{ name: string } | null> => {
      const r = await fetch("/api/profile/telegram", { headers: { [SESSION_HEADER]: profile.sessionToken! } });
      const d = (await r.json().catch(() => null)) as { ok?: boolean; linked?: { name: string } | null } | null;
      if (!d?.ok) throw new Error("telegram link unavailable");
      return d.linked ?? null;
    },
  });

  const webPushOn = push.state === "on";
  const emailOn = Boolean(profile.profile?.email?.reminders);
  const telegramOn = Boolean(telegramQ.data);
  const farcasterOn = mini.inFarcaster && mini.added;
  const hasAnyChannel = webPushOn || emailOn || telegramOn || farcasterOn;

  const canBrowserPush = push.state === "off";
  const canEmailOrTelegram = profile.emailEnabled || profile.telegramEnabled;
  const canOfferAny = canBrowserPush || canEmailOrTelegram;

  const waiting =
    viewer.environment === "loading" ||
    Boolean(push.detecting) ||
    push.state === "working" ||
    (profile.enabled && profile.signedIn && !profile.ownLoaded && !profile.ownFailed) ||
    (telegramQueryEnabled && telegramQ.isLoading) ||
    !pub.configKnown;

  return {
    waiting,
    hasAnyChannel,
    canBrowserPush,
    canEmailOrTelegram,
    canOfferAny,
    push,
    profile,
    viewer,
  };
}
