/**
 * The beta group's posts when $WORD moves and when someone makes a big buy (lib/telegramWord,
 * /api/cron/telegram-word), and their settings in the console (lib/telegramWordSettings, /api/admin/telegram/word).
 *
 * It posts to real people unasked, so the route's guards are tested as the Mythic alert's are:
 * production only, nothing without readable settings, once per move (the watch is swapped in
 * before the send), the old watch put back only on Telegram's clear refusal, and never past the
 * day's limit. Its words follow the house rules for bot posts: a percent, never a dollar figure.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// The settings (pure)
// ---------------------------------------------------------------------------

/** Every setting at its default. */
const ALL = { moves: true, movePct: 10, holdMinutes: 10, perDay: 3, bigBuys: true, bigBuyUsd: 250, buysPerDay: 5 };

describe("the settings", () => {
  it("start at +/-10%, held 10 minutes, 3 move posts a day; big buys from $250, 5 a day", async () => {
    const { WORD_ALERT_DEFAULTS, wordAlertSettingsOf } = await import("@/lib/telegramWordSettings");
    expect(WORD_ALERT_DEFAULTS).toEqual(ALL);
    expect(wordAlertSettingsOf(null)).toEqual(ALL);
  });

  it("read from what is stored, each bad field falling back to its default", async () => {
    const { wordAlertSettingsOf } = await import("@/lib/telegramWordSettings");
    const mine = { moves: false, movePct: 15, holdMinutes: 0, perDay: 12, bigBuys: false, bigBuyUsd: 1000, buysPerDay: 24 };
    expect(wordAlertSettingsOf(mine)).toEqual(mine);
    // Saved before big buys existed: they read as their defaults.
    expect(wordAlertSettingsOf({ moves: false, movePct: 15, holdMinutes: 0, perDay: 12 })).toEqual({ ...ALL, moves: false, movePct: 15, holdMinutes: 0, perDay: 12 });
    expect(wordAlertSettingsOf({ moves: "no", movePct: 2, holdMinutes: 7.5, perDay: 99, bigBuys: 1, bigBuyUsd: 10, buysPerDay: 0 })).toEqual(ALL);
    expect(wordAlertSettingsOf("garbage")).toEqual(ALL);
  });

  it("are checked whole before they are saved, with the reason", async () => {
    const { checkWordAlertSettings } = await import("@/lib/telegramWordSettings");
    expect(checkWordAlertSettings({ ...ALL, movePct: 12, holdMinutes: 5, perDay: 2 })).toEqual({ ok: true, settings: { ...ALL, movePct: 12, holdMinutes: 5, perDay: 2 } });
    expect(checkWordAlertSettings(null)).toMatchObject({ ok: false });
    const { moves: _m, ...noMoves } = ALL;
    expect(checkWordAlertSettings(noMoves)).toEqual({ ok: false, why: "Say whether $WORD moves are posted." });
    const { bigBuys: _b, ...noBuys } = ALL;
    expect(checkWordAlertSettings(noBuys)).toEqual({ ok: false, why: "Say whether big buys are posted." });
    // The floor: a few percent in a pool this thin is noise.
    expect(checkWordAlertSettings({ ...ALL, movePct: 2 })).toEqual({ ok: false, why: "The move must be a whole number from 3 to 50." });
    expect(checkWordAlertSettings({ ...ALL, holdMinutes: 2.5 })).toEqual({ ok: false, why: "The hold must be a whole number from 0 to 60." });
    expect(checkWordAlertSettings({ ...ALL, perDay: 0 })).toEqual({ ok: false, why: "Posts a day must be a whole number from 1 to 12." });
    expect(checkWordAlertSettings({ ...ALL, bigBuyUsd: 10 })).toEqual({ ok: false, why: "A big buy must be a whole number from 25 to 100,000." });
    expect(checkWordAlertSettings({ ...ALL, buysPerDay: 25 })).toEqual({ ok: false, why: "Big-buy posts a day must be a whole number from 1 to 24." });
    expect(checkWordAlertSettings({ ...ALL, movePct: "10" })).toMatchObject({ ok: false });
  });
});

// ---------------------------------------------------------------------------
// The rule and the words (pure)
// ---------------------------------------------------------------------------

const NOW = 1_800_000_000;
const watchAt = (usd: number, ago: number, extra: Partial<{ pack: number | null; posts: number[] }> = {}) => ({ usd, at: NOW - ago, pack: 3_853_841, posts: [], ...extra });

describe("the rule", () => {
  it("is due when $WORD is past the line from the watch, and was past it on the same side when the hold began", async () => {
    const { moveOf } = await import("@/lib/telegramWord");
    const w = watchAt(1, 3 * 86400);
    expect(moveOf(w, 1.12, { usd: 1.11, at: NOW - 600 }, 10)).toMatchObject({ due: true });
    expect(moveOf(w, 0.88, { usd: 0.89, at: NOW - 600 }, 10)).toMatchObject({ due: true });
    expect(moveOf(w, 1.1, { usd: 1.1, at: NOW - 600 }, 10).due).toBe(true); // exactly on the line
    expect(moveOf(w, 1.08, { usd: 1.12, at: NOW - 600 }, 10).due).toBe(false); // not past it now
  });

  it("is not due for a spike that didn't hold: someone who buys and sells straight back moves no post", async () => {
    const { moveOf } = await import("@/lib/telegramWord");
    const w = watchAt(1, 3 * 86400);
    expect(moveOf(w, 1.15, { usd: 1.01, at: NOW - 600 }, 10).due).toBe(false);
    // past the line both times, but on opposite sides
    expect(moveOf(w, 1.15, { usd: 0.85, at: NOW - 600 }, 10).due).toBe(false);
  });

  it("is not due while the hold reaches back before the last post", async () => {
    const { moveOf } = await import("@/lib/telegramWord");
    expect(moveOf(watchAt(1, 300), 1.15, { usd: 1.15, at: NOW - 600 }, 10).due).toBe(false);
  });

  it("takes one reading when the hold is 0", async () => {
    const { moveOf } = await import("@/lib/telegramWord");
    expect(moveOf(watchAt(1, 300), 1.15, null, 10)).toEqual({ change: expect.closeTo(0.15, 9), heldChange: null, due: true });
  });

  it("counts only the last 24 hours' posts toward the day's limit", async () => {
    const { postsInDay } = await import("@/lib/telegramWord");
    expect(postsInDay(watchAt(1, 60, { posts: [NOW - 90_000, NOW - 80_000, NOW - 60] }), NOW)).toEqual([NOW - 80_000, NOW - 60]);
  });

  it("reads a stored watch, and nothing usable as none", async () => {
    const { watchOf } = await import("@/lib/telegramWord");
    expect(watchOf({ usd: 2.6e-7, at: NOW, pack: 3_853_841, posts: [NOW, "x"] })).toEqual({ usd: 2.6e-7, at: NOW, pack: 3_853_841, posts: [NOW] });
    expect(watchOf({ usd: 2.6e-7, at: NOW, pack: null })).toEqual({ usd: 2.6e-7, at: NOW, pack: null, posts: [] });
    for (const bad of [null, "x", { usd: 0, at: NOW }, { usd: 1 }, { usd: Number.NaN, at: NOW }]) expect(watchOf(bad)).toBeNull();
  });
});

describe("the words", () => {
  it("name the true span since the last post", async () => {
    const { movedSpan } = await import("@/lib/telegramWord");
    expect(movedSpan(20)).toBe("in the last minute");
    expect(movedSpan(40 * 60)).toBe("in the last 40 minutes");
    expect(movedSpan(55 * 60)).toBe("in the last hour");
    expect(movedSpan(5 * 3600)).toBe("in the last 5 hours");
    expect(movedSpan(23 * 3600)).toBe("in the last day");
    expect(movedSpan(3 * 86400 + 200)).toBe("in the last 3 days");
    expect(movedSpan(16 * 86400)).toBe("in the last 2 weeks");
  });

  it("say the move and what it did to a pack in the game, under a bold heading", async () => {
    const { movePost, MOVE_HEADING } = await import("@/lib/telegramWord");
    const up = movePost({ change: 0.1299, since: 3 * 86400, packNow: 3_441_000, packThen: 3_853_841, testnet: true });
    expect(up.text).toBe("📈 $WORD moved\n-------------------\n$WORD is up 12% in the last 3 days. A pack in the game now costs 3.44M test $WORD (it was 3.85M).");
    expect(up.text.slice(up.bold[0].offset, up.bold[0].offset + up.bold[0].length)).toBe("$WORD moved");
    expect(MOVE_HEADING.rule).toBe(19); // measured in SF Pro, as the update posts' are
    const down = movePost({ change: -0.104, since: 5 * 3600, packNow: 4_300_000, packThen: 3_853_841, testnet: false });
    expect(down.text).toBe("📉 $WORD moved\n-------------------\n$WORD is down 10% in the last 5 hours. A pack in the game now costs 4.30M $WORD (it was 3.85M).");
  });

  it("leave the pack out when it didn't change or couldn't be read", async () => {
    const { movePost } = await import("@/lib/telegramWord");
    const tail = "$WORD is up 11% in the last day.";
    expect(movePost({ change: 0.11, since: 86400, packNow: 3_853_841, packThen: 3_853_841, testnet: true }).text.endsWith(tail)).toBe(true);
    expect(movePost({ change: 0.11, since: 86400, packNow: null, packThen: 3_853_841, testnet: true }).text.endsWith(tail)).toBe(true);
    expect(movePost({ change: 0.11, since: 86400, packNow: 3_441_000, packThen: null, testnet: true }).text.endsWith(tail)).toBe(true);
  });

  it("keep the house rules for bot posts: a percent, never a dollar figure or the word for one", async () => {
    const { movePost } = await import("@/lib/telegramWord");
    for (const change of [0.1, -0.25, 0.5]) {
      const { text } = movePost({ change, since: 7200, packNow: 3_000_000, packThen: 3_853_841, testnet: true });
      expect(text).not.toMatch(/\$\s?\d|USD|dollar|\bprices?\b|pump|moon|invest/i);
      expect(text).not.toMatch(/[—']/); // no em dash, no straight apostrophe
    }
  });
});

describe("big buys", () => {
  const sw = (tx: string, block: bigint, amount0: bigint, amount1: bigint, logIndex = 0) => ({ transactionHash: tx, blockNumber: block, logIndex, amount0, amount1 });
  const E = 10n ** 18n;

  it("are the transactions whose swaps of the pool, added up, took $WORD out for ETH", async () => {
    const { buysOf } = await import("@/lib/telegramWord");
    const buys = buysOf([
      sw("0xsell", 10n, -5n * E, E / 100n), // a sell: $WORD in, ETH out
      sw("0xbuy", 12n, 115n * 10n ** 24n, -(E / 50n), 3), // 115M $WORD for 0.02 ETH
      sw("0xbuy", 12n, 4_000n * E, 0n, 4), // a hook's small swap in the same purchase
      sw("0xround", 11n, 10n * E, -(E / 100n)), // a buy and a sell in one transaction
      sw("0xround", 11n, -10n * E, E / 100n),
      sw("0xfirst", 9n, 2n * 10n ** 24n, -(E / 1000n)),
    ]);
    expect(buys.map((b) => b.transactionHash)).toEqual(["0xfirst", "0xbuy"]);
    expect(buys[1]).toMatchObject({ blockNumber: 12n, eth: 0.02 });
    expect(buys[1].word).toBeCloseTo(115_004_000, 0);
  });

  it("write ETH to two figures, never in exponent form", async () => {
    const { fmtEth } = await import("@/lib/telegramWord");
    expect([0.0179, 0.0999, 0.25, 0.00123, 1.256, 12.34, 250.4].map(fmtEth)).toEqual(["0.018", "0.10", "0.25", "0.0012", "1.26", "12.3", "250"]);
  });

  it("are posted with what was bought and what was paid, naming nobody, under a bold heading", async () => {
    const { buyPost, BUY_HEADING } = await import("@/lib/telegramWord");
    const p = buyPost({ word: 115_009_594, eth: 0.0179 });
    expect(p.text).toBe("🐋 Big buy\n-----------\nSomeone just bought 115.01M $WORD for 0.018 ETH.");
    expect(p.text.slice(p.bold[0].offset, p.bold[0].offset + p.bold[0].length)).toBe("Big buy");
    expect(BUY_HEADING.rule).toBe(11); // measured in SF Pro
    expect(p.text).not.toMatch(/\$\s?\d|USD|dollar|\bprices?\b|0x[0-9a-f]/i);
  });

  it("read a stored cursor, and nothing usable as none", async () => {
    const { buysCursorOf } = await import("@/lib/telegramWord");
    expect(buysCursorOf({ block: "64000000", at: NOW, posts: [NOW, "x"] })).toEqual({ block: "64000000", at: NOW, posts: [NOW] });
    for (const bad of [null, { block: 64000000 }, { block: "-1" }, { block: "12a" }]) expect(buysCursorOf(bad)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The chain reads
// ---------------------------------------------------------------------------

describe("the block at a time", () => {
  /** A chain whose block n was made at `time(n)`. */
  const chainOf = (latest: bigint, time: (n: bigint) => number) => ({
    asked: 0,
    async getBlock(q?: { blockNumber: bigint }) {
      this.asked++;
      const number = q?.blockNumber ?? latest;
      return { number, timestamp: BigInt(Math.floor(time(number))) };
    },
  });

  it("lands within half a minute of the time asked, at any pace", async () => {
    const { blockAtTime, BLOCK_AT_TOLERANCE_S } = await import("@/lib/onchain/blockAt");
    for (const pace of [0.2, 2]) {
      const latest = 64_000_000n;
      const c = chainOf(latest, (n) => NOW - Number(latest - n) * pace);
      for (const back of [600, 86_400]) {
        c.asked = 0;
        const b = await blockAtTime(c, NOW - back);
        expect(Math.abs(b.timestamp - (NOW - back))).toBeLessThanOrEqual(BLOCK_AT_TOLERANCE_S);
        expect(c.asked).toBe(3); // the latest, the pace sample, and the one jump
      }
    }
  });

  it("corrects when the pace changed since the stretch it measured", async () => {
    const { blockAtTime, BLOCK_AT_TOLERANCE_S } = await import("@/lib/onchain/blockAt");
    // 2 s blocks until block 63,000,000, then 0.2 s ones: the last 10,000 blocks say 0.2 s.
    const latest = 64_000_000n;
    const cut = 63_000_000n;
    const tCut = NOW - Number(latest - cut) * 0.2;
    const c = chainOf(latest, (n) => (n >= cut ? NOW - Number(latest - n) * 0.2 : tCut - Number(cut - n) * 2));
    const t = tCut - 6 * 3600;
    const b = await blockAtTime(c, t);
    expect(Math.abs(b.timestamp - t)).toBeLessThanOrEqual(BLOCK_AT_TOLERANCE_S);
  });

  it("gives the latest block for a time not yet past", async () => {
    const { blockAtTime } = await import("@/lib/onchain/blockAt");
    const c = chainOf(100n, (n) => NOW - Number(100n - n) * 2);
    expect(await blockAtTime(c, NOW + 60)).toEqual({ number: 100n, timestamp: NOW });
  });
});

// The keeper's price read, asked about an earlier block: both reads at THAT block, and the feed's
// age measured from that block's time, never from now.
const mainnet = vi.hoisted(() => ({
  calls: [] as { functionName: string; blockNumber?: bigint }[],
  /** The pool's swap logs, and the widest stretch the RPC answers. */
  logs: [] as { transactionHash: string; blockNumber: bigint; logIndex: number; args: { id: string; amount0: bigint; amount1: bigint } }[],
  widest: 2_000n,
  asked: [] as { from: bigint; to: bigint; id?: string }[],
}));
vi.mock("@/lib/onchain/mainnet", () => ({
  getMainnetClient: () => ({
    getLogs: async (q: { fromBlock: bigint; toBlock: bigint; args?: { id?: string } }) => {
      mainnet.asked.push({ from: q.fromBlock, to: q.toBlock, id: q.args?.id });
      if (q.toBlock - q.fromBlock + 1n > mainnet.widest) throw new Error("query exceeds max block range 2000");
      return mainnet.logs.filter((l) => l.blockNumber >= q.fromBlock && l.blockNumber <= q.toBlock && (!q.args?.id || l.args.id === q.args.id));
    },
    readContract: async (q: { functionName: string; blockNumber?: bigint }) => {
      mainnet.calls.push({ functionName: q.functionName, ...("blockNumber" in q ? { blockNumber: q.blockNumber } : {}) });
      // sqrtPriceX96 for 1 WETH per WORD; ETH at $2,000, updated at 1,700,000,000.
      return q.functionName === "getSlot0" ? [2n ** 96n, 0, 0, 0] : [1n, 200_000_000_000n, 0n, 1_700_000_000n, 1n];
    },
  }),
}));

describe("the pool's swaps", () => {
  it("are read for the pool's id only, in stretches the RPC answers, however wide the window", async () => {
    // The real reader: the route's tests below replace it in this file's mock of the module.
    const { readPoolSwaps } = await vi.importActual<typeof import("@/lib/telegramWord")>("@/lib/telegramWord");
    const { WORD_WETH_POOL_ID } = await import("@/lib/oracle/onchainWordPrice");
    const log = (tx: string, block: bigint, id: string = WORD_WETH_POOL_ID) => ({ transactionHash: tx, blockNumber: block, logIndex: 0, args: { id, amount0: 5n, amount1: -1n } });
    mainnet.logs = [log("0xa", 10n), log("0xother", 20n, "0x" + "ab".repeat(32)), log("0xb", 8_999n)];
    mainnet.asked = [];
    const swaps = await readPoolSwaps(0n, 9_000n);
    expect(swaps.map((x) => x.transactionHash)).toEqual(["0xa", "0xb"]);
    expect(swaps[0]).toMatchObject({ blockNumber: 10n, amount0: 5n, amount1: -1n });
    // The first ask was the whole window and was refused; every ask carried the pool's id.
    expect(mainnet.asked[0]).toEqual({ from: 0n, to: 9_000n, id: WORD_WETH_POOL_ID });
    expect(mainnet.asked.every((a) => a.id === WORD_WETH_POOL_ID)).toBe(true);
    expect(mainnet.asked.at(-1)?.to).toBe(9_000n);
  });
});

describe("the price read at an earlier block", () => {
  beforeEach(() => {
    mainnet.calls = [];
  });

  it("reads the pool and the feed at that block, and leaves the keeper's own read as it was", async () => {
    const { readOnchainWordPrice } = await import("@/lib/oracle/onchainWordPrice");
    expect((await readOnchainWordPrice(1_700_000_100, 63_000_000n))?.priceUsd).toBe(2000);
    expect(mainnet.calls).toEqual([
      { functionName: "getSlot0", blockNumber: 63_000_000n },
      { functionName: "latestRoundData", blockNumber: 63_000_000n },
    ]);
    mainnet.calls = [];
    await readOnchainWordPrice(1_700_000_100);
    expect(mainnet.calls).toEqual([{ functionName: "getSlot0" }, { functionName: "latestRoundData" }]);
  });

  it("measures the feed's age from the block's time: a day-old block read with today's clock is a stopped feed", async () => {
    const { readOnchainWordPrice } = await import("@/lib/oracle/onchainWordPrice");
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(await readOnchainWordPrice(1_700_000_000 + 86_400, 63_000_000n)).toBeNull();
      expect(await readOnchainWordPrice(1_700_000_000 + 60, 63_000_000n)).not.toBeNull();
    } finally {
      console.warn = warn;
    }
  });
});

// ---------------------------------------------------------------------------
// The route
// ---------------------------------------------------------------------------

const store = vi.hoisted(() => ({
  rows: new Map<string, { value: unknown; rev: number }>(),
  missing: false,
  broken: false,
  /** Another run writes the watch between this run’s read and its swap. */
  race: false,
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
    if (store.race) return "lost";
    const now = store.rows.get(key)?.rev ?? 0;
    if (now !== rev) return "lost";
    store.rows.set(key, { value, rev: now + 1 });
    store.log.push(`swap ${key}@${rev}`);
    return "swapped";
  },
}));

const reads = vi.hoisted(() => ({ now: 1.12 as number | null, ago: { usd: 1.11, at: 0 } as { usd: number; at: number } | null, pack: 3_441_000 as number | null, agoAsked: [] as number[] }));
vi.mock("@/lib/telegramWord", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegramWord")>()),
  readWordNow: async () => (reads.now === null ? null : { usd: reads.now, ethUsd: 2000 }),
  readBuyWindow: async () => {
    if (pool.down) throw new Error("rpc down");
    return { latest: pool.latest, floor: pool.floor };
  },
  readPoolSwaps: async (from: bigint, to: bigint) => {
    if (pool.down) throw new Error("rpc down");
    pool.asked.push([from, to]);
    return pool.swaps.filter((x) => x.blockNumber >= from && x.blockNumber <= to);
  },
  readWordUsdAgo: async (_nowS: number, minutes: number) => {
    reads.agoAsked.push(minutes);
    return reads.ago;
  },
  readPackCost: async () => reads.pack,
  testnetGame: () => true,
}));

// The pool on Base mainnet: its latest block, the block half an hour back, and its swaps.
const pool = vi.hoisted(() => ({
  latest: 1_000n,
  floor: 100n,
  down: false,
  swaps: [] as { transactionHash: string; blockNumber: bigint; logIndex: number; amount0: bigint; amount1: bigint }[],
  asked: [] as [bigint, bigint][],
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

const gate = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/admin/serverAuth", () => ({
  checkAdmin: async () => (gate.ok ? { ok: true, via: "wallet", who: "0xop" } : { ok: false, status: 401, error: "sign_in" }),
  refusalBody: (g: { error: string }) => ({ ok: false, error: g.error }),
}));

const SETTINGS = "telegram.word.settings";
const WATCH = "telegram.word.watch";
const BUYS = "telegram.word.buys";

describe("the route: moves", () => {
  const env = { TELEGRAM_BOT_TOKEN: "123:test", TELEGRAM_CHAT_ID: "-5000000001", TELEGRAM_WEBHOOK_SECRET: "hook-secret", CRON_SECRET: "s3cret" };

  async function run(opts: { telegram?: () => { ok: boolean; description?: string } | Error; auth?: string | null } = {}) {
    const sent: { text: string; entities: unknown }[] = [];
    const real = { fetch: globalThis.fetch, error: console.error, warn: console.warn, log: console.log };
    console.error = () => {};
    console.warn = () => {};
    console.log = () => {};
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      if (!String(url).includes("api.telegram.org")) throw new Error(`unexpected fetch: ${String(url)}`);
      const json = JSON.parse(String(init?.body));
      sent.push({ text: json.text, entities: json.entities });
      const answer = opts.telegram?.() ?? { ok: true };
      if (answer instanceof Error) throw answer;
      return new Response(JSON.stringify(answer));
    }) as typeof fetch;
    try {
      const { GET } = await import("@/app/api/cron/telegram-word/route");
      const auth = opts.auth === undefined ? "Bearer s3cret" : opts.auth;
      const res = await GET(new Request("http://localhost/api/cron/telegram-word", { headers: auth ? { authorization: auth } : {} }));
      return { status: res.status, body: (await res.json()) as Record<string, unknown>, sent };
    } finally {
      globalThis.fetch = real.fetch;
      console.error = real.error;
      console.warn = real.warn;
      console.log = real.log;
    }
  }

  /** A watch the bot set `ago` seconds before the real clock. */
  const keep = (usd: number, ago: number, posts: number[] = []) => {
    const now = Math.floor(Date.now() / 1000);
    store.rows.set(WATCH, { value: { usd, at: now - ago, pack: 3_853_841, posts: posts.map((p) => now - p) }, rev: 4 });
  };

  beforeEach(() => {
    vi.unstubAllEnvs();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    store.rows.clear();
    store.rows.set(SETTINGS, { value: { ...ALL, bigBuys: false }, rev: 1 });
    store.missing = false;
    store.broken = false;
    store.race = false;
    store.log = [];
    reads.now = 1.12;
    reads.ago = { usd: 1.11, at: Math.floor(Date.now() / 1000) - 600 };
    reads.pack = 3_441_000;
    reads.agoAsked = [];
    keep(1, 3 * 86400);
  });

  it("posts a held move once, swapping in the new watch BEFORE the send", async () => {
    const first = await run();
    expect(first).toMatchObject({ status: 200, body: { ok: true, moves: { posted: true }, buys: { skipped: "off" } } });
    expect(first.sent).toEqual([
      {
        text: "📈 $WORD moved\n-------------------\n$WORD is up 12% in the last 3 days. A pack in the game now costs 3.44M test $WORD (it was 3.85M).",
        entities: [{ type: "bold", offset: 3, length: 11 }],
      },
    ]);
    expect(store.log).toEqual([`swap ${WATCH}@4`]);
    expect(reads.agoAsked).toEqual([10]);
    expect(store.rows.get(WATCH)?.value).toMatchObject({ usd: 1.12, pack: 3_441_000, posts: [expect.any(Number)] });
    // Five minutes on, measured from the new watch: nothing has moved since the post.
    const again = await run();
    expect(again.sent).toEqual([]);
    expect(again.body).toMatchObject({ moves: { posted: false, outcome: "quiet" } });
  });

  it("posts nothing for a move under the line, or one that didn't hold", async () => {
    reads.now = 1.08;
    expect((await run()).sent).toEqual([]);
    expect(reads.agoAsked).toEqual([10]); // taken on every run, quiet ones too: a refused read shows at once
    reads.now = 1.15;
    reads.ago = { usd: 1.0, at: Math.floor(Date.now() / 1000) - 600 };
    expect((await run()).sent).toEqual([]);
    expect(store.log).toEqual([]);
  });

  it("posts nothing past the day's limit, and keeps the watch so the move is posted tomorrow", async () => {
    keep(1, 3 * 86400, [3600, 7200, 10_800]);
    const r = await run();
    expect(r.sent).toEqual([]);
    expect(r.body).toMatchObject({ moves: { outcome: "capped" } });
    expect(store.log).toEqual([]);
  });

  it("posts nothing when another run swapped the watch first", async () => {
    store.race = true;
    const r = await run();
    expect(r.sent).toEqual([]);
    expect(r.body).toMatchObject({ moves: { posted: false, outcome: "lost" } });
  });

  it("puts the old watch back when Telegram clearly refuses, and keeps the new one after a timeout", async () => {
    const before = store.rows.get(WATCH)!.value;
    const refused = await run({ telegram: () => ({ ok: false, description: "Bad Request: chat not found" }) });
    expect(refused.status).toBe(500);
    expect(store.log).toEqual([`swap ${WATCH}@4`, `swap ${WATCH}@5`]);
    expect(store.rows.get(WATCH)?.value).toEqual(before);

    keep(1, 3 * 86400);
    store.log = [];
    const lost = await run({ telegram: () => new Error("The operation was aborted due to timeout") });
    expect(lost.status).toBe(500);
    expect(store.log).toEqual([`swap ${WATCH}@4`]);
    expect(store.rows.get(WATCH)?.value).toMatchObject({ usd: 1.12 });
  });

  it("only starts watching on its first run", async () => {
    store.rows.delete(WATCH);
    const r = await run();
    expect(r.sent).toEqual([]);
    expect(r.body).toMatchObject({ ok: true, moves: { started: true } });
    expect(store.log).toEqual([`swap ${WATCH}@0`]);
    expect(store.rows.get(WATCH)?.value).toMatchObject({ usd: 1.12, pack: 3_441_000, posts: [] });
  });

  it("posts nothing without readable settings, when they say off, or when $WORD can't be read", async () => {
    store.missing = true;
    expect(await run()).toMatchObject({ body: { skipped: "no_table" }, sent: [] });
    store.missing = false;
    store.broken = true;
    expect(await run()).toMatchObject({ body: { skipped: "settings_unread" }, sent: [] });
    store.broken = false;
    store.rows.set(SETTINGS, { value: { ...ALL, moves: false, bigBuys: false }, rev: 2 });
    expect(await run()).toMatchObject({ body: { skipped: "off" }, sent: [] });
    store.rows.set(SETTINGS, { value: { ...ALL, bigBuys: false }, rev: 3 });
    reads.now = null;
    expect(await run()).toMatchObject({ status: 503, sent: [] });
    reads.now = 1.12;
    reads.ago = null;
    expect(await run()).toMatchObject({ status: 503, sent: [] });
    expect(store.log).toEqual([]);
  });

  it("follows the saved settings: a 15% line, no hold", async () => {
    store.rows.set(SETTINGS, { value: { ...ALL, movePct: 15, holdMinutes: 0, bigBuys: false }, rev: 2 });
    expect((await run()).sent).toEqual([]); // 12% is under 15%
    reads.now = 1.16;
    const r = await run();
    expect(r.sent).toHaveLength(1);
    expect(reads.agoAsked).toEqual([]); // no hold: no earlier reading
  });

  it("runs only on the production deployment, and only for Vercel's cron", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await run()).toMatchObject({ body: { skipped: "not_production" }, sent: [] });
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await run({ auth: "Bearer nope" })).toMatchObject({ status: 401, sent: [] });
    expect(store.log).toEqual([]);
  });
});

describe("the route: big buys", () => {
  const env = { TELEGRAM_BOT_TOKEN: "123:test", TELEGRAM_CHAT_ID: "-5000000001", TELEGRAM_WEBHOOK_SECRET: "hook-secret", CRON_SECRET: "s3cret" };
  const E = 10n ** 18n;
  /** A buy of `word` whole $WORD for `milliEth` thousandths of an ETH (ETH is $2,000 here, so $250 is 125). */
  const buy = (tx: string, block: bigint, word: bigint, milliEth: bigint) => ({ transactionHash: tx, blockNumber: block, logIndex: 0, amount0: word * E, amount1: -(milliEth * E) / 1000n });

  async function run(telegram?: () => { ok: boolean; description?: string } | Error) {
    const sent: string[] = [];
    const real = { fetch: globalThis.fetch, error: console.error, warn: console.warn, log: console.log };
    console.error = () => {};
    console.warn = () => {};
    console.log = () => {};
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      if (!String(url).includes("api.telegram.org")) throw new Error(`unexpected fetch: ${String(url)}`);
      sent.push(JSON.parse(String(init?.body)).text);
      const answer = telegram?.() ?? { ok: true };
      if (answer instanceof Error) throw answer;
      return new Response(JSON.stringify(answer));
    }) as typeof fetch;
    try {
      const { GET } = await import("@/app/api/cron/telegram-word/route");
      const res = await GET(new Request("http://localhost/api/cron/telegram-word", { headers: { authorization: "Bearer s3cret" } }));
      return { status: res.status, body: (await res.json()) as { buys: Record<string, unknown>; moves: Record<string, unknown> }, sent };
    } finally {
      globalThis.fetch = real.fetch;
      console.error = real.error;
      console.warn = real.warn;
      console.log = real.log;
    }
  }
  const cursor = () => store.rows.get(BUYS)?.value as { block: string; posts: number[] } | undefined;

  beforeEach(() => {
    vi.unstubAllEnvs();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    store.rows.clear();
    store.rows.set(SETTINGS, { value: { ...ALL, moves: false }, rev: 1 });
    store.missing = false;
    store.broken = false;
    store.race = false;
    store.log = [];
    reads.now = 1;
    marks.taken.clear();
    marks.unavailable = false;
    marks.log = [];
    pool.latest = 1_000n;
    pool.floor = 100n;
    pool.down = false;
    pool.asked = [];
    pool.swaps = [buy("0xbig", 600n, 52_300_000n, 250n), buy("0xsmall", 700n, 1_000_000n, 20n)];
  });

  it("posts a buy worth at least the set amount once, naming nobody, and reads on from where it stopped", async () => {
    const first = await run();
    expect(first).toMatchObject({ status: 200, body: { buys: { posted: 1 }, moves: { skipped: "off" } } });
    expect(first.sent).toEqual(["🐋 Big buy\n-----------\nSomeone just bought 52.30M $WORD for 0.25 ETH."]);
    expect(marks.log).toEqual(["claim 0xbig"]);
    expect(pool.asked).toEqual([[100n, 1_000n]]); // a first read: the last half hour
    expect(cursor()).toMatchObject({ block: "1000", posts: [expect.any(Number)] });
    // The next run: nothing new since block 1,000.
    const again = await run();
    expect(again.sent).toEqual([]);
    pool.latest = 1_200n;
    pool.swaps.push(buy("0xnext", 1_100n, 60_000_000n, 300n));
    const third = await run();
    expect(third.sent).toHaveLength(1);
    expect(pool.asked.at(-1)).toEqual([1_001n, 1_200n]);
  });

  it("never reads further back than half an hour, so nothing is posted late", async () => {
    store.rows.set(BUYS, { value: { block: "40", at: 1, posts: [] }, rev: 2 });
    await run();
    expect(pool.asked).toEqual([[100n, 1_000n]]);
  });

  it("follows the set amount", async () => {
    store.rows.set(SETTINGS, { value: { ...ALL, moves: false, bigBuyUsd: 1000 }, rev: 2 });
    expect((await run()).sent).toEqual([]); // 0.25 ETH is $500
    expect(cursor()).toMatchObject({ block: "1000" });
  });

  it("gives the mark back when Telegram clearly refuses, and reads that buy again next time", async () => {
    const refused = await run(() => ({ ok: false, description: "Too Many Requests: retry after 5" }));
    expect(refused.status).toBe(500);
    expect(marks.log).toEqual(["claim 0xbig", "release 0xbig"]);
    expect(cursor()).toMatchObject({ block: "599" });
    const retry = await run();
    expect(retry.sent).toHaveLength(1);
    expect(pool.asked.at(-1)).toEqual([600n, 1_000n]);
  });

  it("keeps the mark after a timeout (the post may be in the group), and still posts a later buy of the same read", async () => {
    pool.swaps.push(buy("0xlater", 800n, 70_000_000n, 400n));
    const lost = await run(() => new Error("The operation was aborted due to timeout"));
    expect(lost.status).toBe(500);
    expect(lost.sent).toHaveLength(1); // the loop stopped at the first
    expect(marks.log).toEqual(["claim 0xbig"]);
    expect(cursor()).toMatchObject({ block: "599" });
    // The next run reads from that buy again: its mark is kept, so it isn't posted twice, and the later one is posted.
    const next = await run();
    expect(next.sent).toEqual(["🐋 Big buy\n-----------\nSomeone just bought 70.00M $WORD for 0.40 ETH."]);
    expect(marks.log).toEqual(["claim 0xbig", "claim 0xlater"]);
    expect(cursor()).toMatchObject({ block: "1000" });
  });

  it("posts nothing past the day's limit, nor without a mark to keep", async () => {
    const now = Math.floor(Date.now() / 1000);
    store.rows.set(BUYS, { value: { block: "99", at: now, posts: [now - 60, now - 120, now - 180, now - 240, now - 300] }, rev: 2 });
    const capped = await run();
    expect(capped.sent).toEqual([]);
    expect(capped.body.buys).toMatchObject({ posted: 0, capped: 1 });

    store.rows.delete(BUYS);
    marks.unavailable = true;
    const unmarked = await run();
    expect(unmarked.sent).toEqual([]);
    expect(cursor()).toMatchObject({ block: "599" });
  });

  it("says when the pool couldn't be read, and still runs the move post", async () => {
    store.rows.set(SETTINGS, { value: { ...ALL }, rev: 2 });
    pool.down = true;
    const r = await run();
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ buys: { error: "unread" }, moves: { started: true } });
    expect(r.sent).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The console's route
// ---------------------------------------------------------------------------

describe("the console's settings route", () => {
  const post = (body: unknown) => new Request("http://localhost/api/admin/telegram/word", { method: "POST", body: JSON.stringify(body) });

  beforeEach(() => {
    gate.ok = true;
    store.rows.clear();
    store.missing = false;
    store.broken = false;
    store.log = [];
    reads.now = 1.05;
  });

  it("is gated: nothing is read or saved without an operator's credential", async () => {
    gate.ok = false;
    const { GET, POST } = await import("@/app/api/admin/telegram/word/route");
    expect((await GET(new Request("http://localhost/api/admin/telegram/word"))).status).toBe(401);
    expect((await POST(post({ settings: { ...ALL, moves: false } }))).status).toBe(401);
    expect(store.log).toEqual([]);
  });

  it("shows the defaults and what the bot watches", async () => {
    store.rows.set(WATCH, { value: { usd: 1, at: Math.floor(Date.now() / 1000) - 60, pack: null, posts: [Math.floor(Date.now() / 1000) - 60] }, rev: 1 });
    const { GET } = await import("@/app/api/admin/telegram/word/route");
    const body = await (await GET(new Request("http://localhost/api/admin/telegram/word"))).json();
    expect(body).toMatchObject({ ok: true, ready: true, settings: ALL, saved: null, watch: { postsToday: 1 }, buys: null });
    expect(body.watch.change).toBeCloseTo(0.05, 9);
  });

  it("saves checked settings whole, and refuses the rest with the reason", async () => {
    const { POST } = await import("@/app/api/admin/telegram/word/route");
    const bad = await POST(post({ settings: { ...ALL, movePct: 1 } }));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: "The move must be a whole number from 3 to 50." });
    expect(store.log).toEqual([]);

    const log = console.log;
    console.log = () => {};
    try {
      const good = await POST(post({ settings: { ...ALL, moves: false, movePct: 20, holdMinutes: 0, perDay: 5, bigBuyUsd: 500, extra: "dropped" } }));
      expect(good.status).toBe(200);
    } finally {
      console.log = log;
    }
    expect(store.rows.get(SETTINGS)?.value).toEqual({ ...ALL, moves: false, movePct: 20, holdMinutes: 0, perDay: 5, bigBuyUsd: 500 });
  });

  it("says the migration is owed before 0026 runs, and saves nothing", async () => {
    store.missing = true;
    const { GET, POST } = await import("@/app/api/admin/telegram/word/route");
    expect(await (await GET(new Request("http://localhost/api/admin/telegram/word"))).json()).toMatchObject({ ready: "no_table" });
    expect((await POST(post({ settings: ALL }))).status).toBe(503);
    expect(store.log).toEqual([]);
  });
});
