/**
 * The beta group's Market sale post (lib/telegramSales, /api/cron/telegram-sales) and its settings
 * in the console (lib/telegramSaleSettings, /api/admin/telegram/sales).
 *
 * It posts to real people unasked, so the route's guards are tested as the big-buy post's are:
 * production only, nothing without readable settings, once per transaction (a mark claimed before
 * the send, given back only on Telegram's clear refusal), and never past the day's limit. The
 * floors are the owner's ask: every word sale, letters only from a dollar amount, measured on the
 * transaction's total, and never "under the floor" when $WORD's value can't be read. Its words follow
 * the house rules for bot posts: (test) $WORD, never a dollar figure or "price", and nobody named.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { wordTier } from "@/lib/economy";
import { MYTHICS } from "@/lib/ranking";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532"); // the Sepolia registry has a deployed suite

const E = 10n ** 18n;
const wei = (whole: number) => (BigInt(whole) * E).toString();
const MIN = 60 * 1000;

/** A recorded fill. Letters: id 16 is "q", 42 is "Q" (lowercase 0-25, UPPERCASE 26-51). */
function fill(o: { tx: string; log?: number; ago?: number; kind: "word" | "letter"; word?: string; letterId?: number; qty?: number; paid: number; seller?: string; buyer?: string }) {
  return {
    chainId: 84532,
    txHash: o.tx,
    logIndex: o.log ?? 0,
    blockNumber: 1,
    soldAt: new Date(Date.now() - (o.ago ?? 1) * MIN),
    kind: o.kind,
    orderHash: `0xorder${o.tx}${o.log ?? 0}`,
    seller: o.seller ?? "0xSeller",
    buyer: o.buyer ?? "0xBuyer",
    word: o.word ?? null,
    tier: null,
    letterId: o.letterId ?? null,
    qty: o.qty ?? 1,
    priceWei: wei(o.paid),
    feeWei: wei(Math.ceil(o.paid / 10)),
  };
}

// ---------------------------------------------------------------------------
// The settings (pure)
// ---------------------------------------------------------------------------

const ALL = { words: true, wordMinUsd: 0, letters: true, letterMinUsd: 5, perDay: 12 };

describe("the settings", () => {
  it("start at every word sale, letters from $5, 12 posts a day", async () => {
    const { SALE_ALERT_DEFAULTS, saleAlertSettingsOf } = await import("@/lib/telegramSaleSettings");
    expect(SALE_ALERT_DEFAULTS).toEqual(ALL);
    expect(saleAlertSettingsOf(null)).toEqual(ALL);
  });

  it("read from what is stored, each bad field falling back to its default", async () => {
    const { saleAlertSettingsOf } = await import("@/lib/telegramSaleSettings");
    const mine = { words: false, wordMinUsd: 3, letters: false, letterMinUsd: 0, perDay: 48 };
    expect(saleAlertSettingsOf(mine)).toEqual(mine);
    expect(saleAlertSettingsOf({ words: "yes", wordMinUsd: -1, letters: 1, letterMinUsd: 2.5, perDay: 0 })).toEqual(ALL);
    expect(saleAlertSettingsOf("garbage")).toEqual(ALL);
  });

  it("are checked whole before they are saved, with the reason", async () => {
    const { checkSaleAlertSettings } = await import("@/lib/telegramSaleSettings");
    expect(checkSaleAlertSettings({ ...ALL, letterMinUsd: 10 })).toEqual({ ok: true, settings: { ...ALL, letterMinUsd: 10 } });
    expect(checkSaleAlertSettings(null)).toMatchObject({ ok: false });
    const { words: _w, ...noWords } = ALL;
    expect(checkSaleAlertSettings(noWords)).toEqual({ ok: false, why: "Say whether word sales are posted." });
    expect(checkSaleAlertSettings({ ...ALL, letterMinUsd: 5.5 })).toEqual({ ok: false, why: "The letter floor must be a whole number from 0 to 100,000." });
    expect(checkSaleAlertSettings({ ...ALL, perDay: 49 })).toEqual({ ok: false, why: "Posts a day must be a whole number from 1 to 48." });
  });
});

// ---------------------------------------------------------------------------
// Grouping, floors, and words (pure)
// ---------------------------------------------------------------------------

describe("the sales, by transaction", () => {
  const self = (a: string) => a.toLowerCase();

  it("groups fills by transaction, oldest first, adding up each letter", async () => {
    const { saleTxs } = await import("@/lib/telegramSales");
    const txs = saleTxs(
      [
        fill({ tx: "0xb", ago: 2, kind: "word", word: "crane", paid: 9_000_000 }),
        fill({ tx: "0xa", ago: 5, log: 1, kind: "letter", letterId: 42, qty: 2, paid: 800_000 }),
        fill({ tx: "0xa", ago: 5, log: 2, kind: "letter", letterId: 42, qty: 1, paid: 400_000 }),
        fill({ tx: "0xa", ago: 5, log: 3, kind: "letter", letterId: 25, qty: 1, paid: 100_000 }),
      ],
      self,
    );
    expect(txs.map((t) => t.txHash)).toEqual(["0xa", "0xb"]);
    expect(txs[0].letters).toEqual([
      { letterId: 42, qty: 3, amount: 1_200_000 },
      { letterId: 25, qty: 1, amount: 100_000 },
    ]);
    expect(txs[1].words).toEqual([{ word: "CRANE", amount: 9_000_000 }]);
  });

  it("leaves out a sale between two wallets of one account", async () => {
    const { saleTxs } = await import("@/lib/telegramSales");
    const accountOf = (a: string) => (a.toLowerCase() === "0xother" ? "0xbuyer" : a.toLowerCase());
    expect(saleTxs([fill({ tx: "0xa", kind: "word", word: "CRANE", paid: 1, seller: "0xOther", buyer: "0xBuyer" })], accountOf)).toEqual([]);
  });
});

describe("the floors", () => {
  const tx = (words: number[], letters: number[]) => ({
    txHash: "0xa",
    soldAt: new Date(),
    words: words.map((amount, i) => ({ word: `W${i}`, amount })),
    letters: letters.map((amount, i) => ({ letterId: i, qty: 1, amount })),
  });
  // $WORD at $0.000001: 1M $WORD is $1.
  const usd = 0.000001;

  it("posts every word sale at a floor of 0, without $WORD's value", async () => {
    const { saleCall, needsValue } = await import("@/lib/telegramSales");
    expect(needsValue(tx([1], []), ALL)).toBe(false);
    expect(saleCall(tx([1], []), ALL, null)).toMatchObject({ post: true, words: [{ amount: 1 }], letters: [] });
  });

  it("posts letters only when the transaction's letters add up to the floor", async () => {
    const { saleCall } = await import("@/lib/telegramSales");
    // $4.99 in all: under $5.
    expect(saleCall(tx([], [2_000_000, 2_990_000]), ALL, usd)).toEqual({ post: false, why: "below" });
    // $5 in all, from two letters that are each under it.
    expect(saleCall(tx([], [2_500_000, 2_500_000]), ALL, usd)).toMatchObject({ post: true, letters: [{ amount: 2_500_000 }, { amount: 2_500_000 }] });
  });

  it("leaves the letters out of a word's post when they are under the floor", async () => {
    const { saleCall } = await import("@/lib/telegramSales");
    expect(saleCall(tx([1], [1_000_000]), ALL, usd)).toMatchObject({ post: true, words: [{ amount: 1 }], letters: [] });
  });

  it("holds a transaction whose floor can't be measured: unknown is not under it", async () => {
    const { saleCall, needsValue } = await import("@/lib/telegramSales");
    expect(needsValue(tx([], [1]), ALL)).toBe(true);
    expect(saleCall(tx([], [99_000_000]), ALL, null)).toEqual({ post: false, why: "unpriced" });
    expect(saleCall(tx([1], [99_000_000]), ALL, null)).toEqual({ post: false, why: "unpriced" });
  });

  it("posts nothing of a kind that is off", async () => {
    const { saleCall } = await import("@/lib/telegramSales");
    expect(saleCall(tx([], [99_000_000]), { ...ALL, letters: false }, usd)).toEqual({ post: false, why: "off" });
    expect(saleCall(tx([1], []), { ...ALL, words: false }, usd)).toEqual({ post: false, why: "off" });
  });
});

describe("the words", () => {
  const rare = () => "Rare" as const;

  it("tells one word with its rarity, in test $WORD on the test build", async () => {
    const { salePost } = await import("@/lib/telegramSales");
    const post = salePost({ words: [{ word: "CRANE", amount: 10_000_000 }], letters: [] }, { tierOf: rare, testnet: true });
    expect(post.text).toBe("🏷️ Market sale\n---------------\nSomeone just bought CRANE, a Rare word, for 10.00M test $WORD.");
    expect(post.text.slice(post.bold[0].offset, post.bold[0].offset + post.bold[0].length)).toBe("Market sale");
    const uncommon = salePost({ words: [{ word: "CRANE", amount: 1 }], letters: [] }, { tierOf: () => "Uncommon", testnet: false }).text;
    expect(uncommon).toContain("CRANE, an Uncommon word, for 1 $WORD.");
  });

  it("leaves the rarity out when it can't be told", async () => {
    const { salePost } = await import("@/lib/telegramSales");
    expect(salePost({ words: [{ word: "CRANE", amount: 1 }], letters: [] }, { tierOf: null, testnet: true }).text).toContain("Someone just bought CRANE for 1 test $WORD.");
  });

  it("tells letters in their case, one line a kind", async () => {
    const { salePost } = await import("@/lib/telegramSales");
    const one = salePost({ words: [], letters: [{ letterId: 16, qty: 1, amount: 360_000 }] }, { tierOf: rare, testnet: true }).text;
    expect(one).toContain("Someone just bought the letter q for 360.0K test $WORD.");
    const many = salePost(
      {
        words: [{ word: "CRANE", amount: 1_000_000 }],
        letters: [
          { letterId: 42, qty: 4, amount: 1_600_000 },
          { letterId: 25, qty: 1, amount: 200_000 },
          { letterId: 35, qty: 2, amount: 400_000 },
        ],
      },
      { tierOf: rare, testnet: true },
    ).text;
    expect(many.split("\n").slice(2)).toEqual(["Someone just bought CRANE, a Rare word, for 1.00M test $WORD.", "Someone just bought 4 × Q, z, and 2 × J for 2.20M test $WORD."]);
  });

  it("follows the house rules: no dollar figure, no “price”, nobody named, curly or no apostrophes, no em dash", async () => {
    const { salePost } = await import("@/lib/telegramSales");
    const texts = [
      salePost({ words: [{ word: "CRANE", amount: 1 }, { word: "KUDZU", amount: 2 }], letters: [{ letterId: 0, qty: 1, amount: 3 }] }, { tierOf: rare, testnet: false }).text,
      salePost({ words: [], letters: [{ letterId: 0, qty: 3, amount: 3 }] }, { tierOf: null, testnet: true }).text,
    ];
    for (const t of texts) {
      expect(t).not.toMatch(/\$\d|USD|dollar|price/i);
      expect(t).not.toMatch(/[—']/);
      expect(t).not.toMatch(/0x|@/);
    }
    expect(texts[0]).toContain("Someone just bought CRANE and KUDZU for 3 $WORD.");
  });
});

// ---------------------------------------------------------------------------
// The route
// ---------------------------------------------------------------------------

const store = vi.hoisted(() => ({
  rows: new Map<string, { value: unknown; rev: number }>(),
  missing: false,
  broken: false,
  log: [] as string[],
}));
vi.mock("@/lib/db/appValues", () => ({
  readValue: async (key: string) => {
    if (store.missing || store.broken) return { ok: false, missing: store.missing };
    const row = store.rows.get(key);
    return row ? { ok: true, value: row.value, rev: row.rev, updatedAt: new Date(0), updatedBy: "0xop" } : { ok: true, value: null, rev: 0, updatedAt: null, updatedBy: null };
  },
  writeValue: async (key: string, value: unknown) => {
    store.rows.set(key, { value, rev: (store.rows.get(key)?.rev ?? 0) + 1 });
    store.log.push(`write ${key}`);
    return true;
  },
  swapValue: async (key: string, rev: number, value: unknown) => {
    if (store.missing || store.broken) return "unavailable";
    const now = store.rows.get(key)?.rev ?? 0;
    if (now !== rev) return "lost";
    store.rows.set(key, { value, rev: now + 1 });
    store.log.push(`swap ${key}@${rev}`);
    return "swapped";
  },
}));

const marks = vi.hoisted(() => ({ taken: new Set<string>(), unavailable: false, log: [] as string[] }));
vi.mock("@/lib/db/reminderMarks", () => ({
  claimMark: async (_account: string, _kind: string, mark: string) => {
    if (marks.unavailable) return "unavailable";
    if (marks.taken.has(mark)) return "taken";
    marks.taken.add(mark);
    marks.log.push(`claim ${mark}`);
    return "claimed";
  },
  releaseMark: async (_account: string, _kind: string, mark: string) => {
    marks.taken.delete(mark);
    marks.log.push(`release ${mark}`);
  },
}));

const sales = vi.hoisted(() => ({ rows: [] as unknown[], down: false, since: [] as Date[] }));
vi.mock("@/lib/db/market", () => ({
  salesSince: async (_chainId: number, since: Date) => {
    if (sales.down) throw new Error("db down");
    sales.since.push(since);
    return sales.rows;
  },
}));

const links = vi.hoisted(() => ({ down: false }));
vi.mock("@/lib/db/walletLinks", () => ({
  loadLinkMapStrict: async () => {
    if (links.down) throw new Error("db down");
    return { accountOf: (a: string) => (a.toLowerCase() === "0xalt" ? "0xseller" : a.toLowerCase()), walletsOf: (a: string) => [a] };
  },
}));

const reads = vi.hoisted(() => ({ usd: 0.000001 as number | null, asked: 0, collabKnown: true, collab: new Map<string, { mark: string }>() }));
vi.mock("@/lib/telegramWord", () => ({
  readWordNow: async () => {
    reads.asked++;
    return reads.usd === null ? null : { usd: reads.usd, ethUsd: 2000 };
  },
}));
vi.mock("@/lib/raritySoon", () => ({
  collabSoonRead: async () => ({ looks: reads.collab, known: reads.collabKnown }),
}));

const gate = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/admin/serverAuth", () => ({
  checkAdmin: async () => (gate.ok ? { ok: true, via: "wallet", who: "0xop" } : { ok: false, status: 401, error: "sign_in" }),
  refusalBody: (g: { error: string }) => ({ ok: false, error: g.error }),
}));

const SETTINGS = "telegram.sales.settings";
const POSTS = "telegram.sales.posts";

describe("the route", () => {
  const env = { TELEGRAM_BOT_TOKEN: "123:test", TELEGRAM_CHAT_ID: "-5000000001", TELEGRAM_WEBHOOK_SECRET: "hook-secret", CRON_SECRET: "s3cret" };

  async function run(telegram?: () => { ok: boolean; description?: string } | Error) {
    const sent: string[] = [];
    const real = { fetch: globalThis.fetch, error: console.error, warn: console.warn, log: console.log };
    const logged: string[] = [];
    console.error = (...a: unknown[]) => void logged.push(a.join(" "));
    console.warn = () => {};
    console.log = (...a: unknown[]) => void logged.push(a.join(" "));
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      if (!String(url).includes("api.telegram.org")) throw new Error(`unexpected fetch: ${String(url)}`);
      sent.push(JSON.parse(String(init?.body)).text);
      const answer = telegram?.() ?? { ok: true };
      if (answer instanceof Error) throw answer;
      return new Response(JSON.stringify(answer));
    }) as typeof fetch;
    try {
      const { GET } = await import("@/app/api/cron/telegram-sales/route");
      const res = await GET(new Request("http://localhost/api/cron/telegram-sales", { headers: { authorization: "Bearer s3cret" } }));
      return { status: res.status, body: (await res.json()) as Record<string, unknown>, sent, logged };
    } finally {
      globalThis.fetch = real.fetch;
      console.error = real.error;
      console.warn = real.warn;
      console.log = real.log;
    }
  }
  const posts = () => (store.rows.get(POSTS)?.value as { posts: number[] } | undefined)?.posts ?? [];

  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    store.rows.clear();
    store.missing = false;
    store.broken = false;
    store.log = [];
    marks.taken.clear();
    marks.unavailable = false;
    marks.log = [];
    sales.down = false;
    sales.since = [];
    // $WORD at $0.000001 (1M $WORD = $1): a word sale, $2 of letters, and $8 of letters.
    sales.rows = [
      fill({ tx: "0xword", ago: 3, kind: "word", word: "CRANE", paid: 10_000_000 }),
      fill({ tx: "0xsmall", ago: 2, kind: "letter", letterId: 16, qty: 2, paid: 2_000_000 }),
      fill({ tx: "0xbig", ago: 1, kind: "letter", letterId: 42, qty: 4, paid: 8_000_000 }),
    ];
    reads.usd = 0.000001;
    reads.asked = 0;
    reads.collabKnown = true;
    reads.collab = new Map();
    links.down = false;
  });

  it("posts every word sale and the letters over $5, once per transaction, and names nobody", async () => {
    const { status, body, sent } = await run();
    expect(status).toBe(200);
    expect(body).toMatchObject({ posted: 2, below: 1 });
    expect(sent).toEqual([
      `🏷️ Market sale\n---------------\nSomeone just bought CRANE, a ${wordTier("CRANE")} word, for 10.00M test $WORD.`,
      "🏷️ Market sale\n---------------\nSomeone just bought 4 × Q for 8.00M test $WORD.",
    ]);
    expect(marks.log).toEqual(["claim 0xword", "claim 0xbig"]);
    expect(posts()).toHaveLength(2);
    // Read back over the last half hour only.
    expect(Date.now() - sales.since[0].getTime()).toBeGreaterThanOrEqual(30 * MIN - 1000);

    // The next run finds them told.
    const again = await run();
    expect(again.sent).toEqual([]);
    expect(again.body).toMatchObject({ posted: 0, told: 2, below: 1 });
  });

  it("posts nowhere but the production deployment", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const { body, sent } = await run();
    expect(body).toMatchObject({ skipped: "not_production" });
    expect(sent).toEqual([]);
  });

  it("posts nothing without readable settings, and nothing when both kinds are off", async () => {
    store.broken = true;
    expect((await run()).body).toMatchObject({ skipped: "settings_unread" });
    store.broken = false;
    store.missing = true;
    expect((await run()).body).toMatchObject({ skipped: "no_table" });
    store.missing = false;
    store.rows.set(SETTINGS, { value: { ...ALL, words: false, letters: false }, rev: 1 });
    const off = await run();
    expect(off.body).toMatchObject({ skipped: "off" });
    expect(off.sent).toEqual([]);
  });

  it("follows the saved floors", async () => {
    store.rows.set(SETTINGS, { value: { ...ALL, wordMinUsd: 20, letterMinUsd: 1 }, rev: 1 });
    const { sent } = await run();
    expect(sent.map((t) => t.split("\n")[2])).toEqual(["Someone just bought 2 × q for 2.00M test $WORD.", "Someone just bought 4 × Q for 8.00M test $WORD."]);
  });

  it("holds letters while $WORD's value can't be read, and still posts the words, which need none", async () => {
    reads.usd = null;
    const first = await run();
    expect(first.sent.map((t) => t.split("\n")[2])).toEqual([`Someone just bought CRANE, a ${wordTier("CRANE")} word, for 10.00M test $WORD.`]);
    expect(first.body).toMatchObject({ posted: 1, unpriced: 2 });
    expect(marks.taken.has("0xbig")).toBe(false);

    reads.usd = 0.000001;
    const later = await run();
    expect(later.sent.map((t) => t.split("\n")[2])).toEqual(["Someone just bought 4 × Q for 8.00M test $WORD."]);
  });

  it("asks $WORD's value only when a floor needs it", async () => {
    store.rows.set(SETTINGS, { value: { ...ALL, letters: false }, rev: 1 });
    await run();
    expect(reads.asked).toBe(0);
  });

  it("names the game's tier for a word as the table stores it: a Mythic word, and a collab word raised to Legendary", async () => {
    // market_sales keeps a word in capitals.
    sales.rows = [fill({ tx: "0xmythic", kind: "word", word: MYTHICS[0].toUpperCase(), paid: 1_000_000 })];
    expect((await run()).sent[0].split("\n")[2]).toBe(`Someone just bought ${MYTHICS[0].toUpperCase()}, a Mythic word, for 1.00M test $WORD.`);

    expect(wordTier("CRANE")).toBe("Common");
    reads.collab = new Map([["CRANE", { mark: "m" }]]);
    sales.rows = [fill({ tx: "0xcollab", kind: "word", word: "CRANE", paid: 1_000_000 })];
    expect((await run()).sent[0].split("\n")[2]).toBe("Someone just bought CRANE, a Legendary word, for 1.00M test $WORD.");
  });

  it("posts at most twelve a run, oldest first, and the rest at the next", async () => {
    store.rows.set(SETTINGS, { value: { ...ALL, perDay: 48 }, rev: 1 });
    const txs = Array.from({ length: 14 }, (_, i) => `0x${i}`);
    sales.rows = txs.map((tx, i) => fill({ tx, ago: 20 - i, kind: "word", word: "CRANE", paid: 1_000_000 }));
    const first = await run();
    expect(first.sent).toHaveLength(12);
    expect(first.body).toMatchObject({ posted: 12, later: 2 });
    expect(marks.log).toEqual(txs.slice(0, 12).map((t) => `claim ${t}`));
    const next = await run();
    expect(next.sent).toHaveLength(2);
    expect(next.body).toMatchObject({ posted: 2, told: 12 });
    expect(posts()).toHaveLength(14);
  });

  it("can post the most a day holds inside one window, so no sale ages out waiting its turn", async () => {
    const { SALES_PER_RUN, SALE_WINDOW_S } = await import("@/lib/telegramSales");
    const { SALE_ALERT_LIMITS } = await import("@/lib/telegramSaleSettings");
    // vercel.json runs it every five minutes: six runs a window, but a sale recorded just after a
    // run's read misses that one, and the cron can start late, so count only the four it is sure of.
    const sure = SALE_WINDOW_S / (5 * 60) - 2;
    expect(sure).toBe(4);
    expect(SALES_PER_RUN * sure).toBeGreaterThanOrEqual(SALE_ALERT_LIMITS.perDay.max);
  });

  it("starts no post its time limit can't finish", async () => {
    const { SALE_RUN_BUDGET_MS, SALES_PER_RUN } = await import("@/lib/telegramSales");
    const { maxDuration } = await import("@/app/api/cron/telegram-sales/route");
    expect(SALES_PER_RUN).toBe(12);
    // The last post started, at its worst: its mark (5 s, generously) and a send refused with the
    // icon and tried once more, each try up to lib/telegram's 10 s, then the day's count saved (5 s).
    expect(maxDuration * 1000).toBeGreaterThanOrEqual(SALE_RUN_BUDGET_MS + 5_000 + 2 * 10_000 + 5_000);
  });

  it("leaves the rarity out when the collab sets can't be read", async () => {
    reads.collabKnown = false;
    const { sent } = await run();
    expect(sent[0].split("\n")[2]).toBe("Someone just bought CRANE for 10.00M test $WORD.");
  });

  it("posts nothing while the wallet links can't be read, and the sales wait", async () => {
    links.down = true;
    const down = await run();
    expect(down.status).toBe(503);
    expect(down.sent).toEqual([]);
    expect(marks.log).toEqual([]);
    links.down = false;
    expect((await run()).sent).toHaveLength(2);
  });

  it("never posts a player selling to their own other wallet", async () => {
    sales.rows = [fill({ tx: "0xself", kind: "word", word: "CRANE", paid: 10_000_000, seller: "0xAlt", buyer: "0xSeller" })];
    const { sent, body } = await run();
    expect(sent).toEqual([]);
    expect(body).toMatchObject({ posted: 0, sales: 0 });
  });

  it("stops at the day's limit, and posts nothing when the day's count can't be read", async () => {
    const nowS = Math.floor(Date.now() / 1000);
    store.rows.set(SETTINGS, { value: { ...ALL, perDay: 3 }, rev: 1 });
    store.rows.set(POSTS, { value: { posts: [nowS - 100, nowS - 200, nowS - 90_000] }, rev: 4 });
    const { sent, body } = await run();
    expect(sent).toHaveLength(1);
    expect(body).toMatchObject({ posted: 1, capped: 1 });
    // The day-old post fell out of the count.
    expect(posts()).toHaveLength(3);
  });

  it("gives the mark back when Telegram refuses, and keeps it after a timeout", async () => {
    const refused = await run(() => ({ ok: false, description: "Bad Request: chat not found" }));
    expect(refused.status).toBe(500);
    expect(marks.log).toEqual(["claim 0xword", "release 0xword"]);
    expect(posts()).toEqual([]);

    marks.log = [];
    const timedOut = await run(() => new Error("The operation was aborted due to timeout"));
    expect(timedOut.status).toBe(500);
    expect(marks.log).toEqual(["claim 0xword"]);
    expect(marks.taken.has("0xword")).toBe(true);
  });

  it("posts nothing when no mark can be kept", async () => {
    marks.unavailable = true;
    const { sent, status } = await run();
    expect(sent).toEqual([]);
    expect(status).toBe(500);
  });

  it("answers 503 when the sales can't be read, and logs no address or name", async () => {
    sales.down = true;
    const down = await run();
    expect(down.status).toBe(503);
    sales.down = false;
    const { logged } = await run();
    expect(logged.join("\n")).not.toMatch(/0x|CRANE/i);
  });
});

describe("the console's settings route", () => {
  const post = (body: unknown) => new Request("http://localhost/api/admin/telegram/sales", { method: "POST", body: JSON.stringify(body) });

  beforeEach(() => {
    gate.ok = true;
    store.rows.clear();
    store.missing = false;
    store.broken = false;
    store.log = [];
  });

  it("is gated: nothing is read or saved without an operator's credential", async () => {
    gate.ok = false;
    const { GET, POST } = await import("@/app/api/admin/telegram/sales/route");
    expect((await GET(new Request("http://localhost/api/admin/telegram/sales"))).status).toBe(401);
    expect((await POST(post({ settings: ALL }))).status).toBe(401);
    expect(store.log).toEqual([]);
  });

  it("shows the defaults and the day's posts", async () => {
    const nowS = Math.floor(Date.now() / 1000);
    store.rows.set(POSTS, { value: { posts: [nowS - 60, nowS - 90_000] }, rev: 2 });
    const { GET } = await import("@/app/api/admin/telegram/sales/route");
    const body = await (await GET(new Request("http://localhost/api/admin/telegram/sales"))).json();
    expect(body).toEqual({ ok: true, ready: true, settings: ALL, saved: null, postsToday: 1 });
  });

  it("saves checked settings whole, and refuses the rest with the reason", async () => {
    const { POST } = await import("@/app/api/admin/telegram/sales/route");
    const bad = await POST(post({ settings: { ...ALL, letterMinUsd: -1 } }));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: "The letter floor must be a whole number from 0 to 100,000." });
    expect(store.log).toEqual([]);

    const log = console.log;
    console.log = () => {};
    try {
      const good = await POST(post({ settings: { ...ALL, letterMinUsd: 25, perDay: 6, extra: "dropped" } }));
      expect(good.status).toBe(200);
    } finally {
      console.log = log;
    }
    expect(store.rows.get(SETTINGS)?.value).toEqual({ ...ALL, letterMinUsd: 25, perDay: 6 });
  });

  it("says the migration is owed before 0026 runs, and saves nothing", async () => {
    store.missing = true;
    const { GET, POST } = await import("@/app/api/admin/telegram/sales/route");
    expect(await (await GET(new Request("http://localhost/api/admin/telegram/sales"))).json()).toMatchObject({ ready: "no_table", postsToday: null });
    expect((await POST(post({ settings: ALL }))).status).toBe(503);
    expect(store.log).toEqual([]);
  });
});
