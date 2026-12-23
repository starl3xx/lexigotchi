"use client";
/**
 * WebRemindersHost — calm, one-time post-action reminders prompt for open-web players (mirroring
 * AddAppHost for Farcaster).
 *
 * Rules to stay helpful and never annoying:
 *   1. Open web only (`viewer.environment === "web"`); Farcaster already has AddAppHost.
 *   2. Real chain only, and NEVER on page load: waits until the player has opened at least one
 *      envelope in this session (`mintCount >= 1`) and dismissed the reveal sheet (`sheet === null`).
 *   3. Waits a brief beat after the sheet closes, so chaining directly into a second freebie or
 *      opening Spell cancels it cleanly without interruption.
 *   4. Skips permanently (and marks prompted) if any reminder channel is already on, or once shown.
 */
import { useEffect } from "react";
import { useGame } from "./state";
import { useReminderStatus } from "./useReminderStatus";

export const REMINDERS_NUDGE_KEY = "lexigotchi:reminders-nudge:v1";

function wasPrompted(): boolean {
  try {
    return localStorage.getItem(REMINDERS_NUDGE_KEY) === "1";
  } catch {
    return false;
  }
}

function markPrompted() {
  try {
    localStorage.setItem(REMINDERS_NUDGE_KEY, "1");
  } catch {
    /* storage unavailable */
  }
}

const SETTLE_MS = 650;

export function WebRemindersHost() {
  const { state, openSheet } = useGame();
  const { waiting, hasAnyChannel, canOfferAny, viewer } = useReminderStatus();
  const { chainBacked, status, mintCount, sheet } = state;

  useEffect(() => {
    if (viewer.environment !== "web") return;
    if (!chainBacked || status !== "ready") return;
    if (wasPrompted()) return;
    if (waiting) return;
    if (hasAnyChannel) {
      markPrompted();
      return;
    }
    if (!canOfferAny) return;
    if (mintCount < 1) return;
    if (sheet !== null) return;

    const id = window.setTimeout(() => {
      if (wasPrompted()) return;
      markPrompted();
      openSheet({ kind: "remindersNudge" });
    }, SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [viewer.environment, chainBacked, status, waiting, hasAnyChannel, canOfferAny, mintCount, sheet, openSheet]);

  return null;
}
