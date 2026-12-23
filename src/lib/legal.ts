/**
 * The facts the Terms of Service (/terms) and the Privacy Policy (/privacy) state, in one place.
 *
 * The owner's answers of 2026-12-01 (decisions.md #96): the game is operated by Starl3xx Labs LLC,
 * a Wyoming company, as walletlink.social and Pinglet are; requests go to help@lexigotchi.fun;
 * disputes go as walletlink's do; players are 18 or over.
 *
 * Two rules from walletlink's pages, which these follow. **Every period and figure is read from the
 * code that enforces it, never retyped**: a page imports the game's prices from `params.ts`, the
 * cleanup's periods from `db/cleanup.ts`, the session's from `profile/session.ts`. The few numbers
 * that live only in a contract are here, and `tests/legal-pages.test.ts` reads each one back out of
 * the Solidity source, so a contract change that moves one fails until the page says the same.
 * **Promise only what the code does**: the pages describe no check the game doesn't make (it screens
 * no age, place, or sanctions list, so those are the player's own promises), and no enforcement it
 * can't carry out.
 */

/** Who operates the game. */
export const LEGAL_ENTITY = "Starl3xx Labs LLC";
export const LEGAL_STATE = "Wyoming";

/** Where every request goes: privacy, deletion, a dispute, a report. It must receive mail. */
export const HELP_EMAIL = "help@lexigotchi.fun";

/** The minimum age, or the age of majority where the player lives, whichever is higher. */
export const MIN_AGE = 18;

/** Shown at the top of each page. Change it with any change to that page's meaning. */
export const TERMS_UPDATED = "22 December 2026";
export const PRIVACY_UPDATED = "22 December 2026";

/** How many days we take to answer a request about personal data. */
export const REQUEST_DAYS = 30;

/** Days to raise a dispute with us before going to court. */
export const DISPUTE_NOTICE_DAYS = 30;

/** Notice before the game is shut down for good. */
export const SHUTDOWN_NOTICE_DAYS = 30;

/** Notice, in the game's mailbox, before a change to the Terms that matters takes effect. */
export const TERMS_NOTICE_DAYS = 14;

/** The liability cap's floor, in US dollars (the larger of this and 12 months' fees). */
export const LIABILITY_FLOOR_USD = 100;

// ── Numbers that live in the contracts (tests/legal-pages.test.ts reads each from the source) ──

/** MerkleEpochs.claimWindow: how long an earnings day's unpaid share stays reserved for its word. */
export const CLAIM_WINDOW_DAYS = 90;

/** Shop.DEFAULT_REVENUE_BPS and MAX_REVENUE_BPS: Starl3xx Labs' share of a Shop sale, and its cap. */
export const SHOP_REVENUE_PCT = 80;
export const SHOP_REVENUE_MAX_PCT = 90;

/** YieldDistributor.DAILY_CAP_BPS: the most a day's earnings may take from the Rewards Pool, in percent. */
export const EARNINGS_DAILY_CAP_PCT = 1;

/** Bounty.PERIOD_DAYS: the bounty opens at most once in this many days (a week). */
export const BOUNTY_WEEK_DAYS = 7;

/** Shop.ROUTE_DELAY: a change to how the Shop swaps its pool share is announced this long ahead. */
export const SHOP_ROUTE_DELAY_DAYS = 2;

/** Words.setTierMultiplier's bounds: a tier's claim fee is 1× to 20× the base. */
export const CLAIM_MULTIPLE_MAX = 20;

/** Words.setGate: how far ahead a set's first-day gate may be set. */
export const SET_GATE_MAX_DAYS = 7;

/**
 * How long a rate-limit counter lives at most. The longest window in `lib/ratelimit.ts` is 10
 * minutes, and Upstash's sliding window keeps a key for twice its window and a second, so 21
 * minutes; the page says half an hour. The test holds the longest window to it.
 */
export const RATE_LIMIT_COUNTER_MINUTES = 30;
