/**
 * Each reminder kind in a few words, for the operator console's chips (the Players tab's "Reminders
 * and accounts"). Its own file, with nothing but the kinds' type: the tab imports it into the
 * browser, and lib/admin/playerReach.ts, which builds the rows, reaches the senders' code.
 * Typed by every kind, so a new kind can't be missed.
 */
import type { ReminderKind } from "@/lib/notify/kinds";

export const KIND_SHORT: Record<ReminderKind, string> = {
  hunger: "word falling asleep",
  daily: "daily letter",
  jackpot: "jackpot win",
  sold: "sales",
  bounty: "bounty share",
  payday: "payday",
  deal: "letter deals",
  wish: "wishlist",
  sets: "new sets",
  letterpress: "weekend Letterpress",
  reveal: "today’s word",
};
