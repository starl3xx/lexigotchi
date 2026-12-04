/**
 * Weekend Letterpress opening reminders (Mailbox, Farcaster, Web Push, Email, Telegram DM, and
 * Telegram beta group post). Pure announcement decision so cron logic is thoroughly unit-tested.
 */
import type { LetterpressStatus } from "@/lib/letterpress";
import { TELL_WINDOW_MS } from "./sets";
import { letterpressOpen, type Notification } from "./templates";
import { goUrl } from "@/lib/gameLinks";

export interface LetterpressOpenEvent {
  windowId: number;
  mark: string;
  note: Notification;
  telegram: {
    text: string;
    bold: { offset: number; length: number }[];
    links: { offset: number; length: number; url: string }[];
  };
}

/** Are Letterpress reminders muted by env? */
export function letterpressRemindersOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LETTERPRESS_REMINDERS !== "off";
}

/**
 * Returns the opening announcement if the Letterpress is deployed, unpaused, currently open, has
 * remaining Grails, and opened within `TELL_WINDOW_MS` (6h). Otherwise null.
 */
export function letterpressOpenEvent(status: LetterpressStatus, nowMs: number): LetterpressOpenEvent | null {
  if (!status.deployed || status.paused || !status.window.open || status.window.windowId <= 0) return null;
  if (status.remainingPool <= 0) return null;
  const openedMs = status.window.opensAt * 1000;
  if (openedMs > nowMs || nowMs - openedMs > TELL_WINDOW_MS) return null;

  const hoursOpen = Math.max(1, Math.round((status.window.closesAt - status.window.opensAt) / 3600));
  const note = letterpressOpen({
    windowId: status.window.windowId,
    maxPerProfile: status.maxPerProfile,
    hoursOpen,
  });
  const presses = status.maxPerProfile === 1 ? "1 press" : `up to ${status.maxPerProfile} presses`;
  const url = goUrl("letterpress");
  const head = "🖨️ Weekend Letterpress is open";
  const body = `Open for ${hoursOpen} hours. Burn 5 loose lowercase letters for a guaranteed Grail (${presses} per profile, ${status.remainingPool.toLocaleString("en-US")} left in the reserve).`;
  const cta = "Open Letterpress";
  const text = `${head}\n\n${body}\n\n${cta}`;
  const titleOffset = "🖨️ ".length;
  const ctaOffset = text.length - cta.length;

  return {
    windowId: status.window.windowId,
    mark: `open:${status.window.windowId}`,
    note,
    telegram: {
      text,
      bold: [{ offset: titleOffset, length: head.length - titleOffset }],
      links: [{ offset: ctaOffset, length: cta.length, url }],
    },
  };
}
