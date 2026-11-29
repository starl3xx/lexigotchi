/**
 * The settings of the bot's $WORD posts in the beta group (lib/telegramWord.ts), which the operator
 * changes in the console's Broadcast tab (`/api/admin/telegram/word`). Stored in `app_values` under
 * `telegram.word.settings`.
 *
 * Pure and client-safe: the console's card imports these VALUES (the bounds, the defaults), so this
 * file must never import a server module (the rule in .claude/rules/admin.md: a db import here
 * would put the Postgres driver in the browser bundle, which fails the build).
 */

export interface WordAlertSettings {
  /** Post when $WORD moves. */
  moves: boolean;
  /** How far $WORD must move from where it was at the last post, in whole percent. */
  movePct: number;
  /** How long the move must have held before it is posted, in minutes (0: one reading is enough). */
  holdMinutes: number;
  /** The most $WORD move posts in any 24 hours. */
  perDay: number;
  /** Post when someone buys a lot of $WORD at once. */
  bigBuys: boolean;
  /** The least a buy is worth to be posted, in whole US dollars (the console's figure; the post gives $WORD and ETH). */
  bigBuyUsd: number;
  /** The most big-buy posts in any 24 hours. */
  buysPerDay: number;
}

/**
 * What the bot does before anyone has changed anything (starl3xx, 2026-11-26: "+10%, -10%, huge
 * buy"). A big buy starts at $250: in the 8 days before 2026-11-29 there were 20 buys, the largest
 * 0.49 ETH (about $811) and the rest far smaller, so about one post that week.
 */
export const WORD_ALERT_DEFAULTS: WordAlertSettings = { moves: true, movePct: 10, holdMinutes: 10, perDay: 3, bigBuys: true, bigBuyUsd: 250, buysPerDay: 5 };

/**
 * The whole numbers each setting may take. The move has a floor: the pool is about $20K deep, so
 * a few percent is a few hundred dollars of buying, and $WORD would post on noise. The hold is at
 * most an hour, and a day holds at most a dozen move posts. A big buy is at least $25 (below that
 * every trade is one) and at most two dozen posts a day.
 */
export const WORD_ALERT_LIMITS = {
  movePct: { min: 3, max: 50 },
  holdMinutes: { min: 0, max: 60 },
  perDay: { min: 1, max: 12 },
  bigBuyUsd: { min: 25, max: 100_000 },
  buysPerDay: { min: 1, max: 24 },
} as const;

type NumberKey = keyof typeof WORD_ALERT_LIMITS;
const NUMBER_KEYS = Object.keys(WORD_ALERT_LIMITS) as NumberKey[];

const LABELS: Record<NumberKey, string> = {
  movePct: "The move",
  holdMinutes: "The hold",
  perDay: "Posts a day",
  bigBuyUsd: "A big buy",
  buysPerDay: "Big-buy posts a day",
};

function wholeIn(v: unknown, key: NumberKey): number | null {
  const { min, max } = WORD_ALERT_LIMITS[key];
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/**
 * The settings from what is stored: each field that is missing or out of bounds takes its default.
 * Never throws; a stored value is never trusted as it is.
 */
export function wordAlertSettingsOf(stored: unknown): WordAlertSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const out: WordAlertSettings = { ...WORD_ALERT_DEFAULTS };
  if (typeof s.moves === "boolean") out.moves = s.moves;
  if (typeof s.bigBuys === "boolean") out.bigBuys = s.bigBuys;
  for (const key of NUMBER_KEYS) out[key] = wholeIn(s[key], key) ?? WORD_ALERT_DEFAULTS[key];
  return out;
}

/** The console's input checked whole: every field present and in bounds, or the first reason it isn't. */
export function checkWordAlertSettings(input: unknown): { ok: true; settings: WordAlertSettings } | { ok: false; why: string } {
  const s = (input && typeof input === "object" ? input : null) as Record<string, unknown> | null;
  if (!s) return { ok: false, why: "Send the settings." };
  if (typeof s.moves !== "boolean") return { ok: false, why: "Say whether $WORD moves are posted." };
  if (typeof s.bigBuys !== "boolean") return { ok: false, why: "Say whether big buys are posted." };
  const out: WordAlertSettings = { ...WORD_ALERT_DEFAULTS, moves: s.moves, bigBuys: s.bigBuys };
  for (const key of NUMBER_KEYS) {
    const v = wholeIn(s[key], key);
    const { min, max } = WORD_ALERT_LIMITS[key];
    if (v === null) return { ok: false, why: `${LABELS[key]} must be a whole number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.` };
    out[key] = v;
  }
  return { ok: true, settings: out };
}
