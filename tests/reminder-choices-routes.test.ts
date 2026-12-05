/**
 * Reminder choices at the edges: the profile route that reads and saves them, and the senders that
 * must obey them (the daily-letter cron here; a sale's seller in tests/notify-sold.test.ts).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { linkMapFrom } from "@/lib/db/walletLinks";
import { prefsBookFrom } from "@/lib/db/reminderPrefs";

const A = "0x00000000000000000000000000000000000000aa";
const A2 = "0x00000000000000000000000000000000000000a2"; // linked into A's account
const B = "0x00000000000000000000000000000000000000bb";

beforeEach(() => {
  vi.resetModules();
  vi.doMock("@/lib/ratelimit", () => ({ allow: async () => true }));
});
afterEach(() => {
  for (const m of [
    "@/lib/ratelimit", "@/lib/profile/session", "@/lib/profile/account", "@/lib/db/reminderPrefs", "@/lib/db/queries", "@/lib/db/webPush", "@/lib/db/profiles",
    "@/lib/db/walletLinks", "@/lib/onchain/dailyIdentity", "@/lib/notify/email", "@/lib/onchain/reads", "@/lib/onchain/addresses", "@/lib/db/freeClaims",
    "@/lib/onchain/freeLedger", "@/lib/neynar", "@/lib/notify/send", "@/lib/notify/webPush",
  ]) vi.doUnmock(m);
  vi.unstubAllEnvs();
});

describe("/api/profile/reminders", () => {
  function mockProfile(opts: { account?: string | null; stored?: Record<string, boolean>; missingTable?: boolean } = {}) {
    const stored = { ...(opts.stored ?? {}) };
    const kept = { cadence: "each" as "each" | "weekly" };
    vi.doMock("@/lib/profile/session", () => ({ profilesEnabled: () => true }));
    vi.doMock("@/lib/profile/account", () => ({ sessionAccountOf: async () => (opts.account === undefined ? A : opts.account) }));
    vi.doMock("@/lib/db/reminderPrefs", () => ({
      prefsOf: async () => ({ choices: opts.missingTable ? {} : stored, cadence: kept.cadence }),
      savePrefs: async (_account: string, changes: { kinds?: Record<string, boolean>; cadence?: "each" | "weekly" }) => {
        if (opts.missingTable) throw Object.assign(new Error("no table"), { code: "42P01" });
        Object.assign(stored, changes.kinds ?? {});
        if (changes.cadence) kept.cadence = changes.cadence;
        return { choices: stored, cadence: kept.cadence };
      },
    }));
    return stored;
  }
  const route = () => import("@/app/api/profile/reminders/route");
  const put = async (body: unknown) =>
    (await route()).PUT(new Request("https://lexigotchi.test/api/profile/reminders", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const get = async () => (await route()).GET(new Request("https://lexigotchi.test/api/profile/reminders"));

  it("needs the wallet’s session, to read and to change", async () => {
    mockProfile({ account: null });
    expect((await get()).status).toBe(401);
    expect((await put({ kinds: { daily: false } })).status).toBe(401);
  });

  it("answers every kind, on or off: the defaults for a player who changed nothing", async () => {
    mockProfile();
    expect(await (await get()).json()).toEqual({ ok: true, kinds: { hunger: true, daily: true, jackpot: true, sold: true, bounty: true, payday: false, deal: false, wish: true, sets: true, letterpress: true, reveal: false }, emailCadence: "each" });
  });

  it("changes the kinds named, and leaves the rest", async () => {
    const stored = mockProfile({ stored: { sold: false } });
    expect(await (await put({ kinds: { daily: false } })).json()).toEqual({ ok: true, kinds: { hunger: true, daily: false, jackpot: true, sold: false, bounty: true, payday: false, deal: false, wish: true, sets: true, letterpress: true, reveal: false }, emailCadence: "each" });
    expect(stored).toEqual({ sold: false, daily: false });
  });

  it("changes how often email comes, with or without a kind", async () => {
    mockProfile();
    expect((await (await put({ emailCadence: "weekly" })).json()).emailCadence).toBe("weekly");
    expect((await (await get()).json()).emailCadence).toBe("weekly");
    const both = await (await put({ kinds: { payday: true }, emailCadence: "each" })).json();
    expect(both).toMatchObject({ ok: true, emailCadence: "each" });
    expect(both.kinds.payday).toBe(true);
    for (const bad of ["monthly", true, 7]) expect((await put({ emailCadence: bad })).status).toBe(400);
  });

  it("refuses a body that names no kind it knows, or a value that isn’t yes or no", async () => {
    mockProfile();
    for (const bad of [{}, { kinds: {} }, { kinds: { someday: true } }, { kinds: { daily: "off" } }, { kinds: ["daily"] }, null]) {
      expect((await put(bad)).status).toBe(400);
    }
  });

  it("before the migration: reads the defaults, and says a choice can’t be kept yet", async () => {
    mockProfile({ missingTable: true });
    expect((await (await get()).json()).kinds.daily).toBe(true);
    const res = await put({ kinds: { daily: false } });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("not_configured");
  });
});

describe("the daily-letter reminder obeys the choices", () => {
  const sub = (address: string, endpoint: string) => ({ address, fid: null, endpoint, p256dh: "k", auth: "a" });
  let neynarUp = true;
  let extraSubs: ReturnType<typeof sub>[] = [];
  let telegramArmed = false;
  beforeEach(() => {
    neynarUp = true;
    extraSubs = [];
    telegramArmed = false;
  });
  function mockCron(prefs: ReturnType<typeof prefsBookFrom>) {
    const sent = { fids: [] as number[], browsers: [] as string[], emails: [] as string[], telegram: [] as { account: string; mark: string }[] };
    // Telegram: armed only in the tests that say so. A and B linked it.
    vi.doMock("@/lib/notify/telegram", () => ({
      telegramRemindersOn: () => telegramArmed,
      tellByTelegram: async (kind: string, notes: { account: string; mark: string }[]) => {
        if (kind !== "daily") throw new Error(`unexpected kind ${kind}`);
        sent.telegram.push(...notes.map((n) => ({ account: n.account, mark: n.mark })));
        return { sent: notes.length, skipped: 0, failed: 0, dropped: 0, gone: 0 };
      },
    }));
    // A2's row is a leftover: A2 linked Telegram on its own, then joined A's account.
    vi.doMock("@/lib/db/telegramLinks", () => ({ allTelegramLinks: async () => [{ account: A }, { account: B }, { account: A2 }] }));
    vi.stubEnv("CRON_SECRET", "s3cret");
    vi.doMock("@/lib/db/reminderPrefs", () => ({ loadPrefs: async () => prefs }));
    vi.doMock("@/lib/db/queries", () => ({ notifiableFids: async () => [77, 78] }));
    vi.doMock("@/lib/db/webPush", () => ({
      allWebPushSubscriptions: async () => [sub(A2, "https://push.example/a2"), sub(B, "https://push.example/b"), ...extraSubs],
    }));
    vi.doMock("@/lib/db/profiles", () => ({
      emailRecipients: async () => [
        { address: A, email: "a@example.test", emailDailyDay: null, emailHungerDay: null },
        { address: B, email: "b@example.test", emailDailyDay: null, emailHungerDay: null },
      ],
      markEmailSent: async () => {},
    }));
    vi.doMock("@/lib/db/walletLinks", () => ({ loadLinkMap: async () => linkMapFrom([{ address: A2, account: A }]) }));
    // each player has one key; every key last pulled yesterday, so everybody is due
    vi.doMock("@/lib/onchain/dailyIdentity", () => ({ relatedDailyKeysMany: async (xs: unknown[]) => xs.map((_, i) => [BigInt(1000 + i)]) }));
    vi.doMock("@/lib/onchain/addresses", () => ({ maybeAddressOf: () => "0x00000000000000000000000000000000000000f1" }));
    vi.doMock("@/lib/onchain/reads", () => ({
      readChainTime: async () => 500 * 86_400 + 60,
      getPublicClient: () => ({ multicall: async ({ contracts }: { contracts: unknown[] }) => contracts.map(() => 500n) }), // day 499, stored as day + 1
    }));
    vi.doMock("@/lib/db/freeClaims", () => ({ countingDailyGrants: async () => [] }));
    vi.doMock("@/lib/onchain/freeLedger", () => ({ freeGrantStop: async () => null }));
    // A's account is Farcaster id 77 (through its linked wallet); B's is 78
    vi.doMock("@/lib/neynar", () => ({
      fidsByAddressesDetailed: async (ws: string[]) => ({ fids: neynarUp ? new Map(ws.filter((w) => w === A2).map((w) => [w, [77]])) : new Map(), answered: neynarUp }),
    }));
    vi.doMock("@/lib/notify/send", () => ({ sendNotification: async (n: { targetFids: number[] }) => (sent.fids.push(...n.targetFids), { ok: true }) }));
    vi.doMock("@/lib/notify/webPush", () => ({ sendWebPush: async (to: { endpoint: string }[]) => (sent.browsers.push(...to.map((t) => t.endpoint)), { ok: true }) }));
    vi.doMock("@/lib/notify/email", () => ({
      emailEnabled: () => true,
      reminderEmail: (to: string, address: string) => ({ to, address, subject: "s", html: "h", text: "t" }),
      sendEmails: async (ms: { to: string }[]) => (sent.emails.push(...ms.map((m) => m.to)), { sent: ms.length, failed: 0 }),
    }));
    return sent;
  }
  const run = async () => (await import("@/app/api/cron/notify-daily/route")).GET(new Request("https://lexigotchi.test/api/cron/notify-daily", { headers: { authorization: "Bearer s3cret" } }));

  it("reminds everybody who is due when nobody has changed anything", async () => {
    const sent = mockCron(prefsBookFrom([]));
    expect((await run()).status).toBe(200);
    expect(sent.fids.sort()).toEqual([77, 78]);
    expect(sent.browsers.sort()).toEqual(["https://push.example/a2", "https://push.example/b"]);
    expect(sent.emails.sort()).toEqual(["a@example.test", "b@example.test"]);
  });

  it("reminds the profiles that linked Telegram too, once a day, and nobody there while that channel is dark", async () => {
    let sent = mockCron(prefsBookFrom([]));
    await run();
    expect(sent.telegram).toEqual([]);
    vi.resetModules();
    vi.doMock("@/lib/ratelimit", () => ({ allow: async () => true }));
    telegramArmed = true;
    sent = mockCron(prefsBookFrom([]));
    const body = await (await run()).json();
    // the chain day is the send-once mark, so a retried cron can't remind twice; and A2's leftover
    // row gets nothing of its own: that player is reminded once, through A's link
    expect(sent.telegram).toEqual([{ account: A, mark: "daily-500" }, { account: B, mark: "daily-500" }]);
    expect(body.telegram).toMatchObject({ targets: 2, result: { sent: 2 } });
    // the other channels are as they were
    expect(sent.emails.sort()).toEqual(["a@example.test", "b@example.test"]);
  });

  it("leaves a player who turned the daily letter off out of the Telegram reminders too", async () => {
    telegramArmed = true;
    const sent = mockCron(prefsBookFrom([{ account: A, kinds: { daily: false } }]));
    await run();
    expect(sent.telegram).toEqual([{ account: B, mark: "daily-500" }]);
  });

  it("leaves out a player who turned it off, on every channel, whichever wallet each channel knows", async () => {
    const sent = mockCron(prefsBookFrom([{ account: A, kinds: { daily: false } }]));
    await run();
    expect(sent.fids).toEqual([78]); // 77 is A's account, found through its linked wallet
    expect(sent.browsers).toEqual(["https://push.example/b"]); // the browser subscribed on A2
    expect(sent.emails).toEqual(["b@example.test"]);
  });

  it("sends no Farcaster reminder at all when it can’t look up who turned it off, and still reminds browsers and email", async () => {
    const sent = mockCron(prefsBookFrom([{ account: A, kinds: { daily: false } }]));
    neynarUp = false; // an empty answer would read as "nobody turned it off"
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await run();
    quiet.mockRestore();
    expect(sent.fids).toEqual([]);
    expect(sent.browsers).toEqual(["https://push.example/b"]);
    expect(sent.emails).toEqual(["b@example.test"]);
  });

  it("a blind Farcaster run doesn’t skip the browser of a player Farcaster would have reminded", async () => {
    const C = "0x00000000000000000000000000000000000000cc";
    extraSubs = [{ ...sub(C, "https://push.example/c"), fid: 78 as unknown as null }]; // a mini-app player's browser
    // every channel up: Farcaster reminds 78, so the browser is skipped
    let sent = mockCron(prefsBookFrom([{ account: A, kinds: { daily: false } }]));
    await run();
    expect(sent.fids).toEqual([78]);
    expect(sent.browsers).not.toContain("https://push.example/c");
    // Farcaster blind: it reminds nobody, so that browser is reminded
    vi.resetModules();
    vi.doMock("@/lib/ratelimit", () => ({ allow: async () => true }));
    sent = mockCron(prefsBookFrom([{ account: A, kinds: { daily: false } }]));
    neynarUp = false;
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await run();
    quiet.mockRestore();
    expect(sent.fids).toEqual([]);
    expect(sent.browsers).toContain("https://push.example/c");
  });

  it("asks Farcaster nothing when nobody turned it off", async () => {
    const sent = mockCron(prefsBookFrom([]));
    neynarUp = false; // would blind the run, if it were asked
    await run();
    expect(sent.fids.sort()).toEqual([77, 78]);
  });

  it("doesn’t email the daily letter to a player who takes the weekly digest, and still reminds their browser", async () => {
    const sent = mockCron(prefsBookFrom([{ account: A, kinds: {}, emailCadence: "weekly" }]));
    await run();
    expect(sent.emails).toEqual(["b@example.test"]);
    expect(sent.browsers.sort()).toEqual(["https://push.example/a2", "https://push.example/b"]);
    expect(sent.fids.sort()).toEqual([77, 78]);
  });

  it("reminds nobody when the choices can’t be read", async () => {
    const sent = mockCron(prefsBookFrom([], false));
    const body = await (await run()).json();
    expect(body.skipped).toBe("choices_unreadable");
    expect(sent.fids.length + sent.browsers.length + sent.emails.length).toBe(0);
  });
});
