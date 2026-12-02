"use client";
/**
 * The jackpot's past days for the Jackpot page: each day's word, and who held it or how much
 * rolled over. The chain game reads them from the shared world (/api/world `draws`, lib/world
 * `scanDraws`: the jackpot's own events); the practice game makes up three, as its Market makes up
 * a stall (market/practiceMarket.ts), since it has no chain to read. Its words are words the game
 * offers (decisions.md #111): the day that rolled over three days back takes `pastPick`'s, so the
 * practice list waits, "reading", until the words on offer are known.
 *
 * `days` is null while it isn't known (the world is loading, its read failed, or the draws read
 * failed inside it): never an empty list, which is the chain saying there has been no reveal yet.
 */
import type { WorldDraw } from "@/lib/world";
import type { PublicFace } from "@/lib/profile/rules";
import { useGame } from "./state";
import { useWorld } from "./useWorld";
import { useSets } from "./useSets";
import { pastPick } from "./market/practiceMarket";

const DAY_MS = 86_400_000;

/** Today, as the jackpot counts days: the UTC day number (the contract's block.timestamp / 1 days). */
export const utcDay = (nowMs: number) => Math.floor(nowMs / DAY_MS);

/** A made-up winner for the practice game's list: an address nobody holds, shown short. */
export const PRACTICE_WINNER = "0x5e1f0c0ffee0b1a5e1f0c0ffee0b1a5e1f0c0ff";

/**
 * The practice game's past days, before its own today: two that rolled over around one that was
 * won, so the list shows both. The practice pot (state.tsx) is what MOTEL left plus a day's fees.
 */
export function practicePast(today: number, third: string): WorldDraw[] {
  return [
    { day: today - 1, word: "MOTEL", rolled: 12_000_000 },
    { day: today - 2, word: "GRAPE", winner: PRACTICE_WINNER, amount: 9_400_000 },
    { day: today - 3, word: third, rolled: 6_500_000 },
  ];
}

export function usePastWords(): { days: WorldDraw[] | null; failed: boolean; profiles: Record<string, PublicFace> } {
  const { state } = useGame();
  const world = useWorld();
  const { offeredWords } = useSets();
  if (!state.chainBacked) {
    const third = offeredWords ? pastPick(offeredWords) : null;
    return { days: third ? practicePast(utcDay(Date.now()), third) : null, failed: false, profiles: {} };
  }
  const data = world.data;
  const days = data?.live ? (data.draws ?? null) : null;
  // the world couldn't be read, or it was and its read of the days failed inside it
  const failed = days === null && (world.isError || (!!data?.live && data.draws === undefined));
  return { days, failed, profiles: data?.profiles ?? {} };
}

/** How a past day is named: "Today’s word", "Yesterday’s word", or its date ("Nov 27", in UTC, the jackpot's clock). */
export function dayName(day: number, today: number): string {
  if (day === today) return "Today’s word";
  if (day === today - 1) return "Yesterday’s word";
  return dayDate(day);
}

/** A day's date, short, in UTC: "Nov 27". */
export function dayDate(day: number): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(day * DAY_MS));
}
