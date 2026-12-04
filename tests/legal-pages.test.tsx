// @vitest-environment jsdom
/**
 * The Terms of Service (/terms) and the Privacy Policy (/privacy) (decisions.md #96).
 *
 * A legal page is a promise, so the parts a test can see are held to the code:
 * - **Every owner-only function in the contracts is named on /terms.** The owner chose "list them
 *   plainly", so a new `onlyOwner` power fails here until the Terms say what it lets the key do
 *   (`OWNER_POWERS` maps each one to the words that cover it).
 * - **The numbers that live in a contract** (`lib/legal.ts`) are read back out of the Solidity.
 * - **The policy's periods are the code's**: the cleanup's two days, the longest rate-limit window.
 * - **"No cookies" stays true**, and any analytics or error-tracking package the app adds must be
 *   named on /privacy.
 * - **The beta section shows only while the game spends no real $WORD.**
 * - **Both pages are linked** from the landing footer, the game's More screen, the connect panel,
 *   and the docs' footer.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const mode = vi.hoisted(() => {
  // jsdom has no matchMedia, and the lockup's motion settings ask it as the module loads.
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  return { real: false, chain: true };
});
vi.mock("@/lib/onchain/gameMode", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/gameMode")>()),
  isRealEconomy: () => mode.real,
  isChainBacked: () => mode.chain,
}));

import TermsPage, { metadata as termsMeta } from "@/app/terms/page";
import PrivacyPage, { metadata as privacyMeta } from "@/app/privacy/page";
import {
  BOUNTY_WEEK_DAYS,
  CLAIM_MULTIPLE_MAX,
  CLAIM_WINDOW_DAYS,
  EARNINGS_DAILY_CAP_PCT,
  HELP_EMAIL,
  LEGAL_ENTITY,
  RATE_LIMIT_COUNTER_MINUTES,
  SET_GATE_MAX_DAYS,
  SHOP_REVENUE_MAX_PCT,
  SHOP_REVENUE_PCT,
  SHOP_ROUTE_DELAY_DAYS,
} from "@/lib/legal";
import { CODE_ROW_MAX_HOURS } from "@/lib/db/cleanup";
import { DEFAULT_PARAMS, prestigeStageFeeUsd } from "@/lib/params";
import { HOLOGRAPHIC_LEVEL } from "@/lib/ascension";
import { usd } from "@/lib/howItWorks";

afterEach(() => {
  cleanup();
  mode.real = false;
  mode.chain = true;
});

/** A page's words, as a reader sees them: tags gone, spaces collapsed. */
function textOf(el: React.ReactElement): string {
  const { container } = render(el);
  return (container.textContent ?? "").replace(/\s+/g, " ");
}

const src = (p: string) => readFileSync(p, "utf8");
const SOL = "contracts/src";

// ── Every owner power is on /terms ─────────────────────────────────────────────────────────────

const PRICES = "change what every action costs";
const PRICE_KEEPER = "appoint a price keeper";
const PRICE_STEP = "set how far it may move them";
const SERVER_KEYS = "appoint the server keys";
const RAISERS = "appoint the contracts that may turn a lowercase letter into its UPPERCASE";
// Words' two raisers are NOT on that locked list: they can be re-pointed at any time (Bugbot on #482).
const WORD_RAISERS = "change the contract that raises the letters inside words, the one that ascends words";
// Their one-way locks (the owner, 2026-12-01: "add a lock, use it later"; the deploy calls neither).
const RAISER_LOCKS = "until it locks them, which it can do once and for good. It has not locked them yet.";
const PICTURES = "where the letters’ and words’ pictures and details are served from";
const ROYALTY = "the royalty the tokens ask other marketplaces for";
const KEEPER = "appoint any key as the keeper that reveals the daily word";
const SHOP = "add, change, pause, and stop Shop items and their fees";
const LETTERPRESS = "set the Letterpress’s schedule, press limits, fee multiple, and pause state, and open or extend a press window";
const SHOP_ROUTE = "announces a change to the route it swaps its share through";
// The slippage and sweep limits take effect at once, inside fixed bounds: never the delayed route.
const SHOP_SWAPS = "tune the Shop’s swaps within limits the contract fixes";

/** `Contract.function` (or `*.function` for any contract) to the words on /terms that cover it. */
const OWNER_POWERS: Record<string, string> = {
  "*.setPriceKeeper": PRICE_KEEPER,
  "*.setMaxMoveBps": PRICE_STEP,
  "*.setURI": PICTURES,
  "*.setBaseURI": PICTURES,
  "*.setContractURI": PICTURES,
  "*.refreshMetadata": PICTURES,
  "*.refreshAllMetadata": PICTURES,
  "*.setDefaultRoyalty": ROYALTY,
  "*.setKeeper": KEEPER,
  "*.setSigner": SERVER_KEYS,
  "AnswerChain.setHead": "start a new list of daily words",
  "Cosmetics.mintGift": "give card faces as gifts",
  "FeeRouter.seed": "add $WORD to the Rewards Pool or the bounty (never to the jackpot)",
  "FeeRouter.setSplit": "change how fees are split",
  "FeeRouter.setBountyCarveBps": "change the bounty’s share",
  "FeeRouter.setCollector": "change which contracts may pay fees in",
  "FeeRouter.setTreasury": "change the treasury’s address",
  "FeeRouter.setPayers": "name the contracts that pay out of the Rewards Pool, the jackpot, and the bounty, once",
  "ItemFees.setFee": SHOP,
  "ItemFees.setFeeRouter": SHOP,
  "ItemFees.setPeg": SHOP,
  "ItemFees.pause": SHOP,
  "ItemFees.unpause": SHOP,
  "Letterpress.setPriceMultipleBps": LETTERPRESS,
  "Letterpress.setSchedule": LETTERPRESS,
  "Letterpress.setLimits": LETTERPRESS,
  "Letterpress.setOverrideWindow": LETTERPRESS,
  "Letterpress.pause": LETTERPRESS,
  "Letterpress.unpause": LETTERPRESS,
  "Letters.setPrices": PRICES,
  "Letters.setFreePackOpen": "open or close the free pack",
  "Letters.setSwapRouter": "change how a payment in ETH is swapped",
  "Letters.setUpgrader": RAISERS,
  "Letters.setForger": "name a forge that turns five lowercase letters into one, once",
  "Letters.lockUpgraders": "Then that list is locked for good",
  "MerkleEpochs.recoverUnclaimed": "take back an earnings day’s unpaid shares",
  "MerkleEpochs.setClaimWindow": "shorten that wait for later days, even to no wait at all",
  "Prestige.setParams": "how many ascension stages there are and what they cost",
  "Rolls.setStaking": "the staking contract the rolls trust to say who holds a staked word",
  "Rolls.lockStaking": RAISER_LOCKS,
  "Rolls.setRollPrice": PRICES,
  "Shop.addItem": SHOP,
  "Shop.updateItem": SHOP,
  "Shop.setActive": SHOP,
  "Shop.pause": SHOP,
  "Shop.unpause": SHOP,
  "Shop.setRevenueWallet": "share of Shop sales",
  "Shop.setSplit": "share of Shop sales",
  "Shop.setMaxSlippageBps": SHOP_SWAPS,
  "Shop.setMaxSweepUsdc": SHOP_SWAPS,
  "Shop.proposeRoute": SHOP_ROUTE,
  "Shop.acceptRoute": SHOP_ROUTE,
  "Shop.cancelRoute": SHOP_ROUTE,
  "Staking.setCareParams": "change when a word gets sleepy and falls asleep, what waking costs",
  "Staking.setFreeDailySnack": "whether the first wake each day is free",
  "Words.setDictionaryRoot": "change which words can be claimed",
  "Words.setGate": "limit a set’s first day",
  "Words.setClaimSigner": SERVER_KEYS,
  "Words.setClaimPrice": PRICES,
  "Words.setTierMultiplier": "claim fee by its rarity",
  "Words.setRolls": WORD_RAISERS,
  "Words.setPrestige": WORD_RAISERS,
  "Words.lockRaisers": RAISER_LOCKS,
};

/** Every `onlyOwner` function in the contracts, as `Contract.function`. */
function ownerFunctions(): string[] {
  const out: string[] = [];
  for (const f of readdirSync(SOL).filter((f) => f.endsWith(".sol"))) {
    const s = src(join(SOL, f));
    for (const m of s.matchAll(/function\s+(\w+)\s*\(([^{;]*?)\{/gs)) if (/\bonlyOwner\b/.test(m[2])) out.push(`${f.replace(".sol", "")}.${m[1]}`);
  }
  return out;
}

describe("/terms names every power of the owner key", () => {
  const terms = textOf(<TermsPage />);
  const fns = ownerFunctions();

  it("finds the contracts' owner functions", () => expect(fns.length).toBeGreaterThan(60));

  it("covers each one, in words a player can read", () => {
    const missing = fns.filter((fn) => {
      const words = OWNER_POWERS[fn] ?? OWNER_POWERS[`*.${fn.split(".")[1]}`];
      return !words || !terms.includes(words);
    });
    expect(missing, "a new owner power: say on /terms what it lets the key do, and map it in OWNER_POWERS").toEqual([]);
  });

  it("says plainly what the key can't do since decisions.md #95, and what is left", () => {
    expect(terms).toContain("can never be the owner key itself, and they can never be changed after");
    // The roles' check is code.length > 0, which a wallet with an EIP-7702 delegation passes.
    expect(terms).not.toMatch(/never a wallet|must be a contract|must be contracts/);
    expect(terms).toContain("It can no longer name anyone to pay out of the Rewards Pool, the jackpot, or the bounty: those were named once, when the contracts were deployed.");
    expect(terms).toContain("In the third, it could decide who may roll a staked word’s letters");
    expect(terms).toContain("But it appoints the keeper and could appoint itself");
    expect(terms).toContain("and until it locks them it can change the contracts that raise and ascend words, so it could steer up to a day’s");
    expect(terms).not.toMatch(/cannot take what the Rewards Pool/);
    expect(terms).toContain("a faulty one could burn your letters");
    expect(terms).toContain(`at most ${EARNINGS_DAILY_CAP_PCT}% of the Rewards Pool`);
  });

  // The map proves a phrase is on the page, not that the phrase is true of the function. A
  // sentence that states a limit covers only the functions the limit binds (Bugbot on #482:
  // Words.setRolls, Words.setPrestige, and Rolls.setStaking were mapped onto Letters' lock).
  it("puts only Letters' upgraders under the deploy's lock, and Words' raisers under the owner's own", () => {
    const locked = Object.entries(OWNER_POWERS).filter(([, w]) => w === RAISERS || /locked for good/.test(w));
    expect(locked.map(([fn]) => fn).sort()).toEqual(["Letters.lockUpgraders", "Letters.setUpgrader"]);
    const words = src(`${SOL}/Words.sol`);
    expect(words, "Words' raisers lock (decisions.md #95)").toMatch(/function _checkRaiser[\s\S]*?raisersLocked[\s\S]*?code\.length/);
    for (const fn of ["setRolls", "setPrestige"]) expect(words).toMatch(new RegExp(`function ${fn}\\([^)]*\\)[^{]*\\{\\s*_checkRaiser\\(`));
    expect(src(`${SOL}/Rolls.sol`)).toMatch(/function setStaking[\s\S]*?stakingLocked[\s\S]*?code\.length/);
    // "It has not locked them yet" is true while the deploy calls neither lock; the owner's own
    // call changes /terms the same day (docs/next-redeploy.md section 7).
    const deploy = src("contracts/script/Deploy.s.sol").replace(/\/\/.*$/gm, "");
    expect(deploy).not.toMatch(/\.lockRaisers\(\)|\.lockStaking\(\)/);
    expect(terms).toContain("past the last stage, with no fee and no roll");
  });

  it("discloses who holds the jackpot's seed", () => {
    expect(terms).toContain(`comes from a secret seed that ${LEGAL_ENTITY} holds`);
    expect(terms).toContain("The people who run the game may also play.");
  });
});

// ── The contracts' numbers ─────────────────────────────────────────────────────────────────────

describe("the game's prices on /terms", () => {
  const terms = textOf(<TermsPage />);

  it("give ascension's first and last stage what the game charges for them", () => {
    // prestigeStageFeeUsd takes the word's CURRENT level: 0 for the first try (Bugbot on #482).
    expect(terms).toContain(`An ascension try: ${usd(prestigeStageFeeUsd(0))} for the first stage, up to ${usd(prestigeStageFeeUsd(HOLOGRAPHIC_LEVEL - 1))} for the last`);
    expect(terms).toContain("$0.50 for the first stage, up to $2.50 for the last");
  });

  it("write the royalty exactly, never rounded to a whole percent", () => {
    expect(DEFAULT_PARAMS.market.royaltyRate).toBe(0.025);
    expect(terms).toContain("ask other marketplaces for a 2.5% royalty");
  });
});

describe("the numbers that live in a contract", () => {
  it("are the Solidity's", () => {
    expect(src(`${SOL}/MerkleEpochs.sol`)).toMatch(new RegExp(`claimWindow = ${CLAIM_WINDOW_DAYS} days;`));
    expect(src(`${SOL}/Shop.sol`)).toMatch(new RegExp(`DEFAULT_REVENUE_BPS = ${SHOP_REVENUE_PCT / 10}_000;`));
    expect(src(`${SOL}/Shop.sol`)).toMatch(new RegExp(`MAX_REVENUE_BPS = ${SHOP_REVENUE_MAX_PCT / 10}_000;`));
    expect(src(`${SOL}/Shop.sol`)).toMatch(new RegExp(`ROUTE_DELAY = ${SHOP_ROUTE_DELAY_DAYS} days;`));
    expect(src(`${SOL}/Words.sol`)).toMatch(new RegExp(`MAX_TIER_MULTIPLIER = ${CLAIM_MULTIPLE_MAX} \\* MULTIPLIER_ONE;`));
    expect(src(`${SOL}/Words.sol`)).toMatch(new RegExp(`MAX_GATE = ${SET_GATE_MAX_DAYS} days;`));
    expect(src(`${SOL}/YieldDistributor.sol`)).toMatch(new RegExp(`DAILY_CAP_BPS = ${EARNINGS_DAILY_CAP_PCT * 100};`));
    expect(src(`${SOL}/Bounty.sol`)).toMatch(new RegExp(`PERIOD_DAYS = ${BOUNTY_WEEK_DAYS};`));
  });

  it("reach the page", () => {
    const terms = textOf(<TermsPage />);
    expect(terms).toContain(`after ${CLAIM_WINDOW_DAYS} days`);
    expect(terms).toContain(`${SHOP_REVENUE_PCT}% goes to ${LEGAL_ENTITY}`);
    expect(terms).toContain(`(up to ${SHOP_REVENUE_MAX_PCT}%)`);
  });
});

// ── The policy's periods and promises ──────────────────────────────────────────────────────────

describe("/privacy", () => {
  const privacy = textOf(<PrivacyPage />);

  it("names the cleanup's period", () => {
    expect(CODE_ROW_MAX_HOURS).toBe(48);
    expect(privacy).toContain("deleted within two days");
  });

  it("keeps a rate-limit counter no longer than it says", () => {
    const unit = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;
    const windows = [...src("src/lib/ratelimit.ts").matchAll(/slidingWindow\(\d+,\s*"(\d+)\s*([smhd])"\)/g)].map(
      ([, n, u]) => Number(n) * unit[u as keyof typeof unit],
    );
    expect(windows.length).toBeGreaterThan(5);
    // Upstash's sliding window keeps a key for twice its window and a second.
    expect(2 * Math.max(...windows) + 1_000).toBeLessThanOrEqual(RATE_LIMIT_COUNTER_MINUTES * 60_000);
    expect(privacy).toContain(`expires within ${RATE_LIMIT_COUNTER_MINUTES} minutes`);
  });

  it("says no cookies, and the app sets none", () => {
    expect(privacy).toContain("Lexigotchi sets no cookies, in the game or in the docs.");
    const files = (p: string): string[] =>
      statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : /\.tsx?$/.test(p) ? [p] : [];
    const setters = files("src").filter((f) => /document\.cookie|cookies\(\)|["']set-cookie["']/i.test(src(f)));
    expect(setters).toEqual([]);
  });

  it("names Neynar's analytics while the game turns them on", () => {
    if (/analyticsEnabled/.test(src("src/components/game/MiniAppHost.tsx"))) expect(privacy).toContain("Amplitude");
  });

  it("names any analytics or error-tracking package the app ships", () => {
    const deps = Object.keys((JSON.parse(src("package.json")) as { dependencies: Record<string, string> }).dependencies);
    const known: Record<string, string> = {
      "@vercel/analytics": "Vercel Analytics",
      "@vercel/speed-insights": "Speed Insights",
      "posthog-js": "PostHog",
      "@sentry/nextjs": "Sentry",
      "@amplitude/analytics-browser": "Amplitude",
      "mixpanel-browser": "Mixpanel",
      "@segment/analytics-next": "Segment",
      "react-ga4": "Google Analytics",
      "@next/third-parties": "Google",
    };
    const unnamed = deps.filter((d) => known[d] && !privacy.includes(known[d]));
    expect(unnamed).toEqual([]);
  });

  it("never shows the email, and says so", () => expect(privacy).toContain("Never your email address"));
});

// ── The beta ───────────────────────────────────────────────────────────────────────────────────

describe("the beta section", () => {
  it("shows while the game spends no real $WORD", () => {
    mode.real = false;
    expect(textOf(<TermsPage />)).toContain("Test $WORD has no value");
  });

  it("says a practice game is one, never a test network", () => {
    mode.real = false;
    mode.chain = false;
    const terms = textOf(<TermsPage />);
    expect(terms).toContain("running as a practice game");
    expect(terms).not.toContain("Test $WORD has no value");
  });

  it("goes away by itself on the real game", () => {
    mode.real = true;
    expect(textOf(<TermsPage />)).not.toContain("Test $WORD has no value");
  });
});

// ── Both pages, and where they are linked ──────────────────────────────────────────────────────

describe("the pages", () => {
  it("name the company and the help address, and link each other", () => {
    for (const el of [<TermsPage key="t" />, <PrivacyPage key="p" />]) {
      const { container } = render(el);
      expect(container.textContent).toContain(LEGAL_ENTITY);
      expect(container.querySelector(`a[href="mailto:${HELP_EMAIL}"]`)).not.toBeNull();
      expect(container.querySelector('a[href="/terms"]')).not.toBeNull();
      expect(container.querySelector('a[href="/privacy"]')).not.toBeNull();
      cleanup();
    }
  });

  it("preview as themselves, at their own address", () => {
    expect(termsMeta.alternates?.canonical).toBe("/terms");
    expect(privacyMeta.alternates?.canonical).toBe("/privacy");
    expect((termsMeta.openGraph as { url?: string }).url).toBe("/terms");
    expect((privacyMeta.openGraph as { url?: string }).url).toBe("/privacy");
  });

  it("are linked from the landing footer, More, the connect panel, and the docs", () => {
    const landing = src("src/components/landing/LandingPage.tsx");
    expect(landing).toContain('href="/terms"');
    expect(landing).toContain('href="/privacy"');
    for (const f of ["src/components/game/screens/MoreScreen.tsx", "src/components/game/ConnectPanel.tsx"]) {
      expect(src(f)).toContain("openUrl(TERMS_URL)");
      expect(src(f)).toContain("openUrl(PRIVACY_URL)");
    }
    const docs = src("docs-site/docs.json");
    expect(docs).toContain("https://lexigotchi.fun/terms");
    expect(docs).toContain("https://lexigotchi.fun/privacy");
  });
});
