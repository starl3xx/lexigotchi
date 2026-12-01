/**
 * The game's public world, built once a minute and shared: who owns each claimed word, the
 * leaderboards, the faces of every wallet in either, today's yield, the jackpot's past days, and the cards'
 * numbers (lib/world). `/api/world` serves it, and the back picture of a word's card reads it for
 * the word's facts (app/s/[text]/back), so the two never scan the chain twice.
 *
 * The scan reads every event since deploy, so one result serves everyone for a minute on a warm
 * instance (and `/api/world` adds the edge's minute on top). Callers on a cold instance share one
 * scan. A stale world beats none: when a scan fails, the last good one is served, and a caller that
 * can't wait for a scan takes a kept one up to a quarter of an hour old (`worldSoon`).
 */
import { after } from "next/server";
import { loadLinkMap } from "@/lib/db/walletLinks";
import { loadSets } from "@/lib/sets/server";
import { sealDraws } from "@/lib/sets/sealed";
import {
  buildLeaderboards,
  buildMonthlyLeaderboards,
  readYieldPot,
  scanDraws,
  scanWorld,
  type BoardKey,
  type BoardRow,
  type WorldDraw,
} from "@/lib/world";
import { type PublicFace } from "@/lib/profile/rules";
import { playerFaces } from "@/lib/profile/faces";

export interface WorldResponse {
  ok: true;
  /** False until this network's suite is deployed: the practice game has no shared world. */
  live: boolean;
  at?: number;
  /** UPPERCASE word → its beneficial owner (lowercase address). */
  owners?: Record<string, string>;
  boards?: Record<BoardKey, BoardRow[]>;
  /** Current UTC calendar month's activity leaderboards. Absent when the monthly log scan failed. */
  monthlyBoards?: Record<BoardKey, BoardRow[]>;
  /** Human label for the current UTC calendar month, e.g. "December 2026". */
  monthLabel?: string;
  profiles?: Record<string, PublicFace>;
  /**
   * Today's yield: the pot (whole $WORD) and the total weight sharing it, for "earns about X a day"
   * (lib/wordCost.ts dailyEarnEstimate). Absent when either read failed.
   */
  yieldToday?: { pot: number; weight: number };
  /** Secret words revealed so far → their draw number (1 = the first; not a date). */
  drawn?: Record<string, number>;
  /**
   * The jackpot's latest days, newest first (lib/world `scanDraws`): each day's word and who held
   * it or what rolled over. Absent when the read failed, which is never "no days yet": an empty
   * list is the chain saying there has been no reveal.
   */
  draws?: WorldDraw[];
  /** Each live word's card number, by word: #1 is the first word anyone made (lib/cardFacts `madeOrder`). */
  numbers?: Record<string, number>;
}

/** The world as `/api/world` serves it, and what the server keeps beside it. */
export interface WorldNow {
  body: WorldResponse;
  /** Each word's own share of today's yield weight (0 for a word that earns nothing now): what
   *  "earns about X a day" takes out before it counts the word in (lib/cardFacts, earnsStaked). */
  weights: Record<string, number>;
  /** How many of each word's letters are UPPERCASE (0 to 5): the chain's, where a link's casing is only what the link says. */
  raised: Record<string, number>;
}

const TTL_MS = 60_000;
/** For a caller that would rather show a slightly old world than none (worldSoon): how old is still worth showing. */
export const STALE_OK_MS = 15 * 60_000;
let cached: (WorldNow & { at: number }) | null = null;
let inflight: Promise<WorldNow> | null = null;

async function build(): Promise<WorldNow> {
  // The pot and the past days are extras (the Market, the Jackpot page): a failed read leaves them
  // out, never the world.
  const [snap, links, pot, past, book] = await Promise.all([
    scanWorld(),
    loadLinkMap(),
    readYieldPot().catch(() => null),
    scanDraws().catch(() => undefined),
    loadSets().catch(() => null),
  ]);
  // A round whose word is held back shows no word until its set is released, and a held word is in
  // no list of drawn words (decisions.md #97). Sets that can't be read hide every rolled-over word.
  // A word somebody owns is public on the chain, so it is never sealed (lib/sets/sealed).
  const ownedNow = new Set(snap.words.map((w) => w.word.toUpperCase()));
  const { draws, drawn } = sealDraws(past?.draws, past?.drawn, book?.known ? book.sets : null, new Date(), (w) => ownedNow.has(w));
  // One row per player: linked wallets count toward their account (loadLinkMap never throws).
  const boards = buildLeaderboards(snap, 25, links.accountOf);
  const monthlyBoards = snap.monthly ? buildMonthlyLeaderboards(snap.monthly, 25, links.accountOf) : undefined;
  const owners: Record<string, string> = {};
  const numbers: Record<string, number> = {};
  for (const w of snap.words) {
    owners[w.word] = w.owner;
    if (w.number) numbers[w.word] = w.number;
  }
  const shown = new Set<string>(Object.values(owners));
  for (const rows of Object.values(boards)) for (const r of rows) shown.add(r.address);
  // the Jackpot page names each day's winner
  for (const d of draws ?? []) if (d.winner) shown.add(d.winner);
  if (monthlyBoards) {
    for (const rows of Object.values(monthlyBoards)) for (const r of rows) shown.add(r.address);
  }
  // Every wallet wears its account's face (lib/profile/faces.ts): the profile's X or chosen name,
  // and the first wallet's Farcaster face when the wallet has none of its own.
  const { profiles } = await playerFaces(shown);
  const yieldToday = pot === null ? undefined : { pot, weight: snap.yieldWeight };
  const raised = Object.fromEntries(snap.words.map((x) => [x.word, x.raised]));
  return {
    body: {
      ok: true,
      live: true,
      at: Date.now(),
      owners,
      boards,
      monthlyBoards,
      monthLabel: snap.monthLabel,
      profiles,
      yieldToday,
      drawn,
      draws,
      numbers,
    },
    weights: snap.weights,
    raised,
  };
}

/**
 * The world now: the kept one while it is under a minute old, else a new scan (callers that arrive
 * together share it). When a scan fails, the last good world; it throws only when there has never
 * been one. Call it only where the suite is deployed.
 */
export async function worldNow(): Promise<WorldNow> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached;
  try {
    inflight ??= build().finally(() => {
      inflight = null;
    });
    const world = await inflight;
    cached = { ...world, at: Date.now() };
    return cached;
  } catch (err) {
    console.error("[world] scan failed:", (err as Error).message?.slice(0, 200));
    if (cached) return cached;
    throw err;
  }
}

/**
 * The world, for a caller that must answer soon and would rather have a slightly old world than
 * none: a word's back picture, which leaves out every fact it couldn't read and can't be asked
 * again (lib/backPictureFacts).
 *
 * - **A kept world under a quarter of an hour old is given at once.** If it is over a minute old, a
 *   new scan is started for whoever asks next, and nobody waits for it. `worldNow` alone made this
 *   caller wait for that scan, which is built to take far longer than a picture can wait (the route
 *   allows it 30 s): the still-good world was thrown away and the picture drawn without its facts
 *   (Bugbot on #255).
 * - **With nothing kept (or only something older):** the new scan, for at most `ms`, then null.
 *   The scan carries on, so the next request finds it.
 *
 * Never throws. Call it only where the suite is deployed.
 */
export function worldSoon(ms: number): Promise<WorldNow | null> {
  const age = cached ? Date.now() - cached.at : Infinity;
  const scan = age < TTL_MS ? null : worldNow().catch(() => null);
  if (scan) {
    try {
      after(() => scan);
    } catch {
      // not inside a request (a test, a script): there is no instance to keep alive
    }
  }
  if (cached && age < STALE_OK_MS) return Promise.resolve(cached);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([scan!, late]).finally(() => clearTimeout(timer));
}

/** Tests only: forget the kept world. */
export function resetWorld() {
  cached = null;
  inflight = null;
}
