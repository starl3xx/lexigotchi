/**
 * Per-FID rate limiting for the campaign routes (Upstash sliding window). Applied AFTER Quick Auth,
 * so the key is the verified FID — the abuse vector is a valid-token holder hammering an endpoint
 * (esp. `verify-cast`, which calls out to Neynar). Anonymous floods never reach here (they 401 at
 * auth, before any Neynar call).
 *
 * FAILS OPEN: if Upstash isn't configured or errors, requests are allowed — infra trouble must never
 * lock real players out of the campaign.
 */
import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";
import { getRedis } from "./redis";

export type RateKind =
  | "verify-cast"
  | "record-add"
  | "onboarded"
  | "status"
  | "auth-nonce"
  | "auth-verify"
  | "verify-status"
  | "oracle"
  | "push"
  | "profile"
  | "seen"
  | "scenes"
  | "scenes-read"
  | "cases"
  | "cases-read"
  | "wishes"
  | "wishes-read"
  | "free-snack"
  | "free-snack-ip"
  | "usdc-faucet-ip"
  | "gas-drip-ip"
  | "wardrobe-read"
  | "shop-record"
  | "market-read"
  | "market-list"
  | "telegram"
  | "telegram-inline"
  | "telegram-report"
  | "proof"
  | "word"
  | "set-voucher"
  | "set-voucher-ip"
  | "inbox-read"
  | "beta-status"
  | "beta-action"
  | "polls-read"
  | "polls-vote"
  | "market-demand"
  | "table-milestone"
  | "bounty-themes"
  | "onramp"
  | "waitlist"
  | "waitlist-email"
  | "referral";

// Limits are generous: the splash retries verify-cast a few times per share, and players re-tap.
// `verify-cast` is the Neynar-bound one, so it gets a wider window; the rest just deter abuse.
function makeLimiter(kind: RateKind, redis: Redis): Ratelimit {
  switch (kind) {
    case "verify-cast":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(15, "5 m"), prefix: "rl:campaign:verify-cast" });
    case "record-add":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "rl:campaign:record-add" });
    case "onboarded":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "rl:campaign:onboarded" });
    case "status":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:campaign:status" });
    // The Market's reads, keyed by IP. An open Market polls four boards (about 12 reads a minute),
    // and a purchase or a cancel re-reads them three times over ten seconds; several players may
    // share an address. Each board is kept in memory for seconds, so a read is cheap. Its own limit,
    // so a busy Market never uses up the campaign routes' "status" budget, nor they its.
    case "market-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(150, "1 m"), prefix: "rl:market:read" });
    // Listing a word or letters, keyed by IP: each is a signature check and chain reads.
    case "market-list":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "1 m"), prefix: "rl:market:list" });
    // Web sign-in, keyed by IP — there is no FID to key on until AFTER auth succeeds. Tighter than
    // the campaign routes because this is the one surface an unauthenticated visitor can reach, and
    // it previously did not exist at all: "you must be inside a Farcaster host" was doing this job.
    case "auth-nonce":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "5 m"), prefix: "rl:auth:nonce" });
    case "auth-verify":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "5 m"), prefix: "rl:auth:verify" });
    // Attestation lookups, keyed by IP — pre-auth like the sign-in routes, but each hit costs two
    // reads against the mainnet RPC, so it gets the same tight posture.
    case "verify-status":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "5 m"), prefix: "rl:verify:status" });
    // Price reads are CDN-cached upstream of this; the limit only matters to a cache-busting abuser.
    // Browser push subscribe/unsubscribe, keyed by IP (no account to key on). A real browser makes
    // one call per wallet switch or toggle; this only bounds someone filling the table.
    case "push":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "10 m"), prefix: "rl:push" });
    // Profile challenges, sessions, and edits, keyed by IP: each is a wallet popup or a DB write.
    case "profile":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "10 m"), prefix: "rl:profile" });
    case "oracle":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:oracle" });
    // Wallet sightings, keyed by IP. A real browser sends one per wallet per day; this only bounds
    // someone padding the operator's count with made-up addresses.
    case "seen":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "10 m"), prefix: "rl:seen" });
    // Scene saves, keyed by the profile account: a pick is one tap, and a sign-in uploads a batch.
    case "scenes":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "10 m"), prefix: "rl:scenes" });
    // Scene reads, keyed by IP: one per bag load, cached a minute by the client.
    case "scenes-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:scenes:read" });
    // Putting a word in a case or taking it out, keyed by the profile account: one tap each.
    case "cases":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "10 m"), prefix: "rl:cases" });
    // Case reads, keyed by IP: one per page load, cached by the client.
    case "cases-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:cases:read" });
    // A wish on or off, keyed by the profile account: one tap each, and a queue sent on sign-in.
    case "wishes":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "10 m"), prefix: "rl:wishes" });
    // Wishlist reads, keyed by the profile account: one per page load, cached by the client.
    case "wishes-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:wishes:read" });
    // Free-snack vouchers, keyed by the calling wallet: one per feed tap, and a voucher is useless to
    // anyone but that wallet, so this only bounds signing load.
    case "free-snack":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:free-snack" });
    // The same route keyed by IP: the wallet is the request's own word, so a fresh one per request
    // would skip the limit above (Bugbot on #182). A player feeds a few times a day; this is roomy
    // for a shared network.
    case "free-snack-ip":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "10 m"), prefix: "rl:free-snack:ip" });
    // Test USDC vouchers (Base Sepolia), keyed by IP: the contract allows one tap a profile a day, so
    // this only bounds signing load.
    case "usdc-faucet-ip":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "10 m"), prefix: "rl:usdc-faucet:ip" });
    // Test ETH for gas (Base Sepolia), keyed by IP. Only bounds load: the weekly hold per Farcaster
    // account (lib/onchain/gasDripHold) is what limits drips, and it fails closed.
    case "gas-drip-ip":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "10 m"), prefix: "rl:gas-drip:ip" });
    // Wardrobe reads, keyed by IP: one per Shop open, and each may read the chain's new events.
    // The mailbox's notes (decisions.md #77, part 3), by IP: the game asks every few minutes.
    case "inbox-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:inbox:read" });
    case "wardrobe-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:wardrobe:read" });
    // Purchase records, keyed by IP: a buyer's app asks a few times while the transaction lands.
    // Commands to the Telegram bot, keyed by the Telegram user: each answer is a few chain reads and
    // a message in the group, so this bounds one person flooding either.
    case "telegram":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "rl:telegram" });
    // Inline queries (`@lexigotchi_bot <query>`) fire as the user types, so they get their own
    // wider per-user bucket and never spend the slash-command budget above.
    case "telegram-inline":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:telegram:inline" });
    // Reports filed with the bot's /bug, keyed by the Telegram user: each is a row for the team to
    // read, so this bounds one person filling the list.
    case "telegram-report":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(6, "10 m"), prefix: "rl:telegram:report" });
    case "shop-record":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:shop:record" });
    // Claim proofs, keyed by IP: one a claim, and a player claims a few words in a sitting. Each
    // answer also says whether a word is held back in a reserved set, so this is what keeps the
    // whole held-back list slow to gather (it can't be secret: the dictionary is public).
    case "proof":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "10 m"), prefix: "rl:proof" });
    // One word looked up (/api/dictionary/word), keyed by IP: each word view asks once for its rank,
    // and a typed word the game doesn't offer asks whether it is a word. Like a proof, each answer
    // says whether a word is held back, so it is limited; its own limit, wider than a claim's,
    // because a player opens many words in a sitting and must never use up their claims.
    case "word":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(200, "10 m"), prefix: "rl:word" });
    // First-day vouchers (the gate on a newly released set), by wallet and by IP: each is chain
    // reads, a profile check, and a signature. A player asks once a claim.
    case "set-voucher":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "10 m"), prefix: "rl:set-voucher" });
    case "set-voucher-ip":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "10 m"), prefix: "rl:set-voucher:ip" });
    case "beta-status":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rl:beta:status" });
    case "beta-action":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "5 m"), prefix: "rl:beta:action" });
    case "polls-read":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:polls:read" });
    case "polls-vote":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "10 m"), prefix: "rl:polls:vote" });
    case "market-demand":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:market:demand" });
    case "table-milestone":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:table:milestone" });
    case "bounty-themes":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: "rl:bounty:themes" });
    // Coinbase Onramp session minting, keyed by IP: a player taps once to fund their wallet.
    case "onramp":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "10 m"), prefix: "rl:onramp" });
    // Pre-wallet collab drop waitlist signups, keyed by IP and by email hash (prevents inbox spam).
    case "waitlist":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "10 m"), prefix: "rl:waitlist:ip" });
    case "waitlist-email":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(3, "10 m"), prefix: "rl:waitlist:email" });
    // Authenticated referral attribution claims, keyed by IP.
    case "referral":
      return new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, "10 m"), prefix: "rl:referral" });
  }
}

const cache = new Map<RateKind, Ratelimit>();

/**
 * True if the request is allowed. Fails open when Upstash is unconfigured/unreachable.
 *
 * `key` is a FID for authenticated routes and an IP for the pre-auth sign-in routes — anything
 * stable enough to bucket on. NOTE the fail-open: if Upstash is unset in production this limiter is
 * decorative, which matters more now that unauthenticated traffic can reach /api/auth/*.
 */
export async function allow(kind: RateKind, key: number | string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return true;
  let limiter = cache.get(kind);
  if (!limiter) {
    limiter = makeLimiter(kind, redis);
    cache.set(kind, limiter);
  }
  try {
    const { success } = await limiter.limit(String(key));
    return success;
  } catch (err) {
    console.error("[ratelimit] error (failing open):", err);
    return true;
  }
}
