/**
 * The settings of the bot's Market sale posts in the beta group (lib/telegramSales.ts), which the
 * operator changes in the console's Broadcast tab (`/api/admin/telegram/sales`). Stored in
 * `app_values` under `telegram.sales.settings`.
 *
 * Pure and client-safe: the console's card imports these VALUES (the bounds, the defaults), so this
 * file must never import a server module (the rule in .claude/rules/admin.md: a db import here
 * would put the Postgres driver in the browser bundle, which fails the build).
 */

export interface SaleAlertSettings {
  /** Post word sales. */
  words: boolean;
  /** The least a transaction's words are worth to be posted, in whole US dollars (0: every word sale). */
  wordMinUsd: number;
  /** Post letter sales. */
  letters: boolean;
  /** The least a transaction's letters are worth to be posted, in whole US dollars (0: every letter sale). */
  letterMinUsd: number;
  /** The most sale posts in any 24 hours. */
  perDay: number;
}

/**
 * What the bot does before anyone has changed anything (starl3xx, 2026-12-17: "there should
 * probably be a cap on letter sales (like only sales over a certain USD amount) so it's not
 * spammy"; his picks: every word sale, letters from $5). A word is one of a kind, so each sale is
 * news; letters sell by the handful at cents each, so only a sale worth $5 or more is (about 25
 * letters at a pack's cost, or one good grail).
 */
export const SALE_ALERT_DEFAULTS: SaleAlertSettings = { words: true, wordMinUsd: 0, letters: true, letterMinUsd: 5, perDay: 12 };

/**
 * The whole numbers each setting may take. A floor of 0 posts every sale of that kind; a day holds
 * at most four dozen posts, so the group can't turn into the Market's feed.
 */
export const SALE_ALERT_LIMITS = {
  wordMinUsd: { min: 0, max: 100_000 },
  letterMinUsd: { min: 0, max: 100_000 },
  perDay: { min: 1, max: 48 },
} as const;

type NumberKey = keyof typeof SALE_ALERT_LIMITS;
const NUMBER_KEYS = Object.keys(SALE_ALERT_LIMITS) as NumberKey[];

const LABELS: Record<NumberKey, string> = {
  wordMinUsd: "The word floor",
  letterMinUsd: "The letter floor",
  perDay: "Posts a day",
};

function wholeIn(v: unknown, key: NumberKey): number | null {
  const { min, max } = SALE_ALERT_LIMITS[key];
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/**
 * The settings from what is stored: each field that is missing or out of bounds takes its default.
 * Never throws; a stored value is never trusted as it is.
 */
export function saleAlertSettingsOf(stored: unknown): SaleAlertSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const out: SaleAlertSettings = { ...SALE_ALERT_DEFAULTS };
  if (typeof s.words === "boolean") out.words = s.words;
  if (typeof s.letters === "boolean") out.letters = s.letters;
  for (const key of NUMBER_KEYS) out[key] = wholeIn(s[key], key) ?? SALE_ALERT_DEFAULTS[key];
  return out;
}

/** The console's input checked whole: every field present and in bounds, or the first reason it isn't. */
export function checkSaleAlertSettings(input: unknown): { ok: true; settings: SaleAlertSettings } | { ok: false; why: string } {
  const s = (input && typeof input === "object" ? input : null) as Record<string, unknown> | null;
  if (!s) return { ok: false, why: "Send the settings." };
  if (typeof s.words !== "boolean") return { ok: false, why: "Say whether word sales are posted." };
  if (typeof s.letters !== "boolean") return { ok: false, why: "Say whether letter sales are posted." };
  const out: SaleAlertSettings = { ...SALE_ALERT_DEFAULTS, words: s.words, letters: s.letters };
  for (const key of NUMBER_KEYS) {
    const v = wholeIn(s[key], key);
    const { min, max } = SALE_ALERT_LIMITS[key];
    if (v === null) return { ok: false, why: `${LABELS[key]} must be a whole number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.` };
    out[key] = v;
  }
  return { ok: true, settings: out };
}
