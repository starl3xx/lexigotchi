/**
 * The game's own posts on X (lib/xPosts, lib/typefully, /api/cron/x-posts; decisions.md #127). They
 * go to the public with nobody's tap, so the words follow the house rules, every post fits X, a
 * test network says so, nobody is named, a held word is never named, and the route keeps the
 * Telegram posts' guards: production only, once each, and a refusal gives the mark back.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { THEMES } from "@/lib/themes";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532"); // the Sepolia registry has a deployed suite

const recap = vi.hoisted(() => ({ next: null as unknown }));
vi.mock("@/lib/telegramRecap", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegramRecap")>()),
  readRecap: async () => recap.next,
}));

const marks = vi.hoisted(() => ({ claim: "claimed" as "claimed" | "taken" | "unavailable", has: false as boolean | null, taken: new Set<string>(), age: undefined as number | null | undefined, log: [] as string[] }));
vi.mock("@/lib/db/reminderMarks", () => ({
  claimMark: async (account: string, kind: string, mark: string) => {
    marks.log.push(`claim ${account} ${kind} ${mark}`);
    return marks.claim;
  },
  hasMark: async (account: string, kind: string, mark: string) => {
    marks.log.push(`has ${account} ${kind} ${mark}`);
    return marks.taken.has(`${kind} ${mark}`) ? true : marks.has;
  },
  markAgeSeconds: async (account: string, kind: string, mark: string) => {
    marks.log.push(`age ${account} ${kind} ${mark}`);
    return marks.age;
  },
  releaseMark: async (account: string, kind: string, mark: string) => void marks.log.push(`release ${account} ${kind} ${mark}`),
}));

const face = vi.hoisted(() => ({ next: null as string | null | undefined }));
const alerts = vi.hoisted(() => ({ claims: [] as { word: string; upper: boolean[]; owner: string; transactionHash: string; logIndex: number }[] }));
vi.mock("@/lib/telegramAlerts", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegramAlerts")>()),
  readAlertClaims: async () => alerts.claims,
  readOfferFacts: async () => ({ counts: { Common: 0, Uncommon: 0, Rare: 0, Legendary: 0, Mythic: 44 }, left: { Mythic: 37 }, held: new Set<string>() }),
  readFace: async () => face.next,
}));
vi.mock("@/lib/raritySoon", async (orig) => ({ ...(await orig<typeof import("@/lib/raritySoon")>()), collabSoon: async () => ({ has: () => false, get: () => undefined }) }));

const tf = vi.hoisted(() => ({ failed: [] as { id: number; kind: string; mark: string; text: string; mediaIds: string[]; again: boolean }[], published: [] as { text: string; media: readonly string[]; reply?: string | null }[], uploads: [] as string[], names: [] as string[], waits: [] as (number | undefined)[], fail: null as Error | null, failOnce: null as Error | null }));
vi.mock("@/lib/typefully", async (orig) => {
  const real = await orig<typeof import("@/lib/typefully")>();
  return {
    ...real,
    listFailedAutoPosts: async () => tf.failed,
    uploadMedia: async (_b: ArrayBuffer, name: string, _alt: string, _f?: unknown, waitMs?: number) => {
      tf.uploads.push(name);
      tf.waits.push(waitMs);
      return `media-${name}`;
    },
    publishPost: async (text: string, media: readonly string[] = [], _f?: unknown, _waitMs?: number, link?: { text: string | null; kind: string; mark: string } | null) => {
      const reply = link?.text ?? undefined;
      if (tf.fail) throw tf.fail;
      if (tf.failOnce) {
        const once = tf.failOnce;
        tf.failOnce = null;
        throw once;
      }
      tf.published.push({ text, media, ...(reply !== undefined ? { reply } : {}) });
      if (link) tf.names.push(`${link.kind} ${link.mark}`);
      return { id: 1, url: "https://x.com/lexigotchi/status/1" };
    },
  };
});

// The reveal's picture is drawn in the route (app/_og/revealPicture; tests/reveal-picture.test.tsx draws it for real).
const drawn = vi.hoisted(() => ({ texts: [] as { word: string | null; alt: string }[], fail: false, unread: false }));
vi.mock("@/app/_og/revealPicture", () => {
  class RevealFactsUnread extends Error {}
  return {
    RevealFactsUnread,
    readRevealCard: async () => {
      if (drawn.unread) throw new RevealFactsUnread("the card's number couldn't be read");
      return { tier: "Common", level: 2 };
    },
    drawRevealPicture: async (t: { word: string | null; alt: string }) => {
      if (drawn.unread) throw new RevealFactsUnread("the card's number couldn't be read");
      if (drawn.fail) throw new Error("no fonts");
      drawn.texts.push(t);
      return new Uint8Array([137, 80, 78, 71]).buffer;
    },
  };
});

// Milestone snapshot & picture drawing are tested in tests/x-milestones.test.ts.
vi.mock("@/lib/xMilestoneRead", () => ({ readMilestoneSnapshot: async () => null }));
vi.mock("@/app/_og/milestonePicture", () => ({
  drawMilestonePicture: async () => new Uint8Array([137, 80, 78, 71]).buffer,
}));

// The video's GitHub run (lib/videoRun; tests/video-run.test.ts reads GitHub's answers for real).
const gh = vi.hoisted(() => ({ started: [] as unknown[], startFail: null as Error | null, run: { state: "waiting", why: "no run yet" } as unknown }));
vi.mock("@/lib/videoRun", async (orig) => ({
  ...(await orig<typeof import("@/lib/videoRun")>()),
  startVideoRun: async (inputs: unknown) => {
    if (gh.startFail) throw gh.startFail;
    gh.started.push(inputs);
    return 99;
  },
  readVideoRun: async () => gh.run,
}));

const { revealXPost, mythicXPost, shareCardReply, xLength, X_MAX, TESTNET_LINE } = await import("@/lib/xPosts");

/** The house rules every post keeps (docs/messaging.md). */
function houseRules(text: string) {
  expect(text).not.toMatch(/—/); // no em dash
  expect(text).not.toMatch(/'/); // curly apostrophes only
  expect(text).not.toMatch(/\$\d|USD|price|pump|moon|invest/i); // no dollar figure, no price talk
  expect(text).not.toMatch(/\bdraw\b|lottery|ticket|\bfed\b|feed|hungry/i);
  expect(text).not.toMatch(/so close|almost|nearly|shares \d letters/i); // the closest word is the player's own
  expect(text).not.toMatch(/@/); // nobody is tagged or named
  expect(xLength(text)).toBeLessThanOrEqual(X_MAX);
}

describe("the posts' words", () => {
  const rolled = { word: "CRANE", winner: null };
  const won = { word: "CRANE", winner: { name: "ann", amount: 221_650_000 } };
  const held = { word: null, winner: null, held: true as const };

  it("names the day's word and what happened to the pot, staked and awake, with its card", () => {
    const p = revealXPost(rolled, 143_490_000, null, false);
    expect(p.text).toBe("Today’s word: CRANE.\nNobody held it staked and awake, so the jackpot rolls over. It’s now 143.49M $WORD.");
    expect(p.card).toMatchObject({ word: "CRANE", alt: expect.stringContaining("CRANE") });
  });

  it("never names the winner: a player held it", () => {
    const p = revealXPost(won, 5_000_000, null, false);
    expect(p.text).toBe("Today’s word: CRANE.\nA player held it, staked and awake, and won the jackpot: 221.65M $WORD. The next one starts at 5.00M $WORD.");
    expect(p.text).not.toContain("ann");
  });

  it("names no word and shows no card on a day whose word is held back in a set", () => {
    const p = revealXPost(held, 221_650_000, null, false);
    expect(p.text).toBe("Today’s word is part of an upcoming themed set, so nobody could hold it and the jackpot rolls over. It’s now 221.65M $WORD.");
    expect(p.card).toBeNull();
  });

  it("leaves an unread pot out, never as zero", () => {
    expect(revealXPost(rolled, null, null, false).text).toBe("Today’s word: CRANE.\nNobody held it staked and awake, so the jackpot rolls over.");
  });

  it("refuses a reveal whose word couldn't be read: the route waits for a later run", () => {
    expect(() => revealXPost({ word: null, winner: null }, 1, null, false)).toThrow();
  });

  it("says it's the beta on a test network, in the amounts and in a last line", () => {
    const p = revealXPost(rolled, 143_490_000, null, true);
    expect(p.text).toContain("143.49M test $WORD");
    expect(p.text.endsWith(`\n\n${TESTNET_LINE}`)).toBe(true);
    expect(TESTNET_LINE).toContain("Base Sepolia");
    expect(revealXPost(rolled, 1, null, false).text).not.toContain("Sepolia");
  });

  it("names a new bounty week's theme on its first day", () => {
    expect(revealXPost(rolled, 1_000_000, "Ends in Y", false).text).toContain("\n\nA new bounty week starts today. The theme: Ends in Y.");
  });

  it("fits X in every case, at the longest theme and the biggest amounts, dropping the theme first", () => {
    const longest = [...THEMES].sort((a, b) => b.name.length - a.name.length)[0].name;
    for (const draw of [rolled, won, held])
      for (const testnet of [false, true]) {
        const big = draw.winner ? { ...draw, winner: { ...draw.winner, amount: 999_999_999_999 } } : draw;
        const p = revealXPost(big, 999_999_999_999, longest, testnet);
        houseRules(p.text);
        if (testnet) expect(p.text).toContain(TESTNET_LINE); // the network's line is never the one dropped
      }
    // and over the limit, the theme is what goes
    const text = revealXPost({ word: "CRANE", winner: { name: "x", amount: 999_999_999_999 } }, 999_999_999_999, "x".repeat(120), true).text;
    expect(text).not.toContain("bounty");
    expect(text).toContain(TESTNET_LINE);
  });

  it("counts as X does: an emoji and an ellipsis count two, a curly apostrophe one", () => {
    expect(xLength("ab")).toBe(2);
    expect(xLength("’")).toBe(1);
    expect(xLength("…")).toBe(2);
    expect(xLength("🧪")).toBe(2);
  });

  it("says a Mythic word has an owner, never who, and how many are left", () => {
    const p = mythicXPost("OXBOW", "Mythic", 44, 37, false);
    expect(p.text).toBe("OXBOW has an owner. It’s one of the game’s 44 Mythic words, and 37 are left to claim.");
    expect(mythicXPost("OXBOW", "Mythic", 44, 1, false).text).toContain("and 1 is left to claim.");
    expect(mythicXPost("OXBOW", "Mythic", 44, 0, false).text).toContain("and it was the last one left to claim.");
    expect(mythicXPost("OXBOW", "Mythic", null, null, false).text).toBe("OXBOW has an owner. It’s a Mythic word.");
    for (const t of [p.text, mythicXPost("OXBOW", "Mythic", 44, 37, true).text]) houseRules(t);
  });

  it("builds a clean self-reply carrying the word's share card link, or /play on a held day", () => {
    const wordReply = shareCardReply("oxbow", "https://lexigotchi.fun/s/Oxbow?scene=stock");
    expect(wordReply).toBe("See OXBOW on Lexigotchi:\nhttps://lexigotchi.fun/s/Oxbow?scene=stock");
    houseRules(wordReply);

    const playReply = shareCardReply(null, "https://lexigotchi.fun/play");
    expect(playReply).toBe("Play Lexigotchi:\nhttps://lexigotchi.fun/play");
    houseRules(playReply);
  });
});

describe("the Typefully client", () => {
  type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
  /** A fake Typefully: `answers` are replied in order, and every call is kept. */
  function fake(answers: { status?: number; json?: unknown }[]) {
    const calls: Call[] = [];
    const f = (async (url: string, init: RequestInit = {}) => {
      calls.push({ url: String(url), method: init.method ?? "GET", headers: (init.headers ?? {}) as Record<string, string>, body: init.body });
      const a = answers.shift() ?? { status: 500 };
      return new Response(a.json === undefined ? null : JSON.stringify(a.json), { status: a.status ?? 200 });
    }) as unknown as typeof fetch;
    return { f, calls };
  }
  const real = () => vi.importActual<typeof import("@/lib/typefully")>("@/lib/typefully");

  beforeEach(() => vi.stubEnv("TYPEFULLY_API_KEY", "tf-test-key"));

  it("uploads a picture: an upload address, a bare PUT of the bytes with no headers, then waits until it's ready", async () => {
    const { uploadMedia } = await real();
    const { f, calls } = fake([{ status: 201, json: { media_id: "m1", upload_url: "https://s3.example/put?sig=1" } }, { status: 200 }, { json: { status: "processing" } }, { json: { status: "ready" } }]);
    const bytes = new Uint8Array([137, 80, 78, 71]).buffer;
    expect(await uploadMedia(bytes, "crane.png", "The card", f, 10_000)).toBe("m1");
    expect(calls.map((c) => `${c.method} ${c.url.replace("https://api.typefully.com/v2", "")}`)).toEqual([
      "POST /social-sets/372033/media/upload",
      "PUT https://s3.example/put?sig=1",
      "GET /social-sets/372033/media/m1",
      "GET /social-sets/372033/media/m1",
    ]);
    expect(calls[0].headers.Authorization).toBe("Bearer tf-test-key");
    expect(JSON.parse(String(calls[0].body))).toEqual({ file_name: "crane.png", alt_text: "The card" });
    // the signed address takes no header at all, not even the key (a Content-Type breaks its signature)
    expect(calls[1].headers).toEqual({});
    expect(calls[1].body).toBe(bytes);
  }, 15_000);

  it("throws when Typefully can't use the picture", async () => {
    const { uploadMedia } = await real();
    const { f } = fake([{ status: 201, json: { media_id: "m1", upload_url: "https://s3.example/put" } }, { status: 200 }, { json: { status: "failed", error_reason: "bad file" } }]);
    await expect(uploadMedia(new ArrayBuffer(1), "crane.png", "x", f)).rejects.toThrow("bad file");
  });

  it("publishes now, and asks after the post until Typefully's job is finished", async () => {
    const { publishPost } = await real();
    const { f, calls } = fake([{ status: 201, json: { id: 7, status: "draft", publish_state: "in_progress" } }, { json: { id: 7, status: "published", publish_state: "finished", x_published_url: "https://x.com/lexigotchi/status/9" } }]);
    expect(await publishPost("Today’s word: CRANE.", ["m1"], f, 10_000)).toEqual({ id: 7, url: "https://x.com/lexigotchi/status/9" });
    expect(JSON.parse(String(calls[0].body))).toEqual({ platforms: { x: { enabled: true, posts: [{ text: "Today’s word: CRANE.", media_ids: ["m1"] }] } }, publish_at: "now" });
    expect(calls[1].url).toBe("https://api.typefully.com/v2/social-sets/372033/drafts/7");
  }, 15_000);

  const LINK = { text: "See OXBOW on Lexigotchi:\nhttps://lexigotchi.fun/s/Oxbow?scene=stock", kind: "mythic", mark: "claim" };

  it("schedules a post and its link together, a little ahead: X's rules refuse a link sent now", async () => {
    const { publishPost, LINK_LEAD_MS } = await real();
    const { f, calls } = fake([{ status: 201, json: { id: 8, status: "scheduled", publish_state: null } }]);
    const before = Date.now();
    const sent = await publishPost("OXBOW has an owner.", ["m1"], f, 10_000, LINK);
    expect(calls).toHaveLength(1); // nobody waits for it
    const body = JSON.parse(String(calls[0].body));
    expect(sent).toEqual({ id: 8, url: null, scheduledFor: body.publish_at });
    const ahead = Date.parse(body.publish_at) - before;
    expect(ahead).toBeGreaterThanOrEqual(LINK_LEAD_MS);
    expect(ahead).toBeLessThan(LINK_LEAD_MS + 5_000);
    expect(body.draft_title).toBe("auto mythic claim");
    expect(body.platforms.x.posts).toEqual([{ text: "OXBOW has an owner.", media_ids: ["m1"] }, { text: LINK.text }]);
  });

  it("sends the post now without its link when the link is refused, and never after a post that may be scheduled", async () => {
    const { publishPost } = await real();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { f, calls } = fake([{ status: 403, json: { error: { code: "FORBIDDEN", message: "not allowed by X policy" } } }, { status: 201, json: { id: 9, status: "published", publish_state: "finished", x_published_url: "https://x.com/lexigotchi/status/10" } }]);
    expect(await publishPost("OXBOW has an owner.", ["m1"], f, 10_000, LINK)).toEqual({ id: 9, url: "https://x.com/lexigotchi/status/10" });
    expect(JSON.parse(String(calls[1].body))).toEqual({ platforms: { x: { enabled: true, posts: [{ text: "OXBOW has an owner.", media_ids: ["m1"] }] } }, publish_at: "now" });
    const maybe = fake([{ status: 502, json: {} }]);
    await expect(publishPost("x", [], maybe.f, 10_000, LINK)).rejects.toThrow("502");
    expect(maybe.calls).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("finds its own scheduled posts that failed, and nobody else's", async () => {
    const { listFailedAutoPosts } = await real();
    const now = Date.parse("2026-12-24T00:20:00Z");
    const row = { id: 5, status: "error", draft_title: "auto reveal 20811", scheduled_date: "2026-12-24T00:12:00Z", x_published_url: null };
    const { f, calls } = fake([
      { json: { results: [row, { ...row, id: 6, draft_title: "Launch post" }, { ...row, id: 7, scheduled_date: "2026-12-23T00:12:00Z" }, { ...row, id: 8, x_published_url: "https://x.com/lexigotchi/status/1" }] } },
      { json: { id: 5, status: "error", platforms: { x: { enabled: true, posts: [{ text: "Today’s word: CRANE.", media_ids: ["m1"] }, { text: "See CRANE" }] } } } },
    ]);
    expect(await listFailedAutoPosts(f, now)).toEqual([{ id: 5, kind: "reveal", mark: "20811", text: "Today’s word: CRANE.", mediaIds: ["m1"], again: false }]);
    expect(calls).toHaveLength(2);
  });

  it("titles the second try, and finds that one too if it fails after we stopped asking (Bugbot on #661)", async () => {
    const { publishPost, listFailedAutoPosts } = await real();
    const sent = fake([{ status: 201, json: { id: 9, status: "published", publish_state: "finished" } }]);
    await publishPost("Today’s word: CRANE.", ["m1"], sent.f, 10_000, { text: null, kind: "reveal", mark: "20811" });
    const body = JSON.parse(String(sent.calls[0].body));
    expect(body.publish_at).toBe("now");
    expect(body.platforms.x.posts).toHaveLength(1);
    const { f } = fake([
      { json: { results: [{ id: 9, status: "error", draft_title: body.draft_title, scheduled_date: null, created_at: "2026-12-24T00:18:00Z" }] } },
      { json: { id: 9, status: "error", platforms: body.platforms } },
    ]);
    expect(await listFailedAutoPosts(f, Date.parse("2026-12-24T00:25:00Z"))).toMatchObject([{ id: 9, kind: "reveal", mark: "20811", again: true }]);
  });

  it("tells a refusal, and a post X refused, from a post that may be out", async () => {
    const { publishPost, TypefullyRefused, TypefullyPostFailed } = await real();
    await expect(publishPost("x", [], fake([{ status: 422, json: { error: { code: "VALIDATION_ERROR", message: "too long" } } }]).f)).rejects.toBeInstanceOf(TypefullyRefused);
    await expect(publishPost("x", [], fake([{ status: 201, json: { id: 7, status: "error", publish_state: "finished" } }]).f)).rejects.toBeInstanceOf(TypefullyPostFailed);
    // a 5xx may have posted: not a refusal
    await expect(publishPost("x", [], fake([{ status: 502, json: {} }]).f)).rejects.not.toBeInstanceOf(TypefullyRefused);
  });

  it("never calls a failed ask a refusal once the post exists: it may be out (Bugbot on #586)", async () => {
    const { publishPost } = await real();
    for (const status of [404, 429, 503]) {
      const { f } = fake([{ status: 201, json: { id: 7, status: "draft", publish_state: "in_progress" } }, { status, json: { error: { code: "X", message: "no" } } }]);
      expect(await publishPost("x", [], f, 10_000)).toEqual({ id: 7, url: null });
    }
  }, 20_000);
});

describe("the route", () => {
  const env = { CRON_SECRET: "s3cret", TYPEFULLY_API_KEY: "tf-test-key" };
  const call = (auth: string | null = "Bearer s3cret") => new Request("http://localhost/api/cron/x-posts", { headers: auth ? { authorization: auth } : {} });
  const ready = (draw: object) => ({ ok: true, day: 20_792, facts: { draw, pot: 221_650_000, made: [], newTheme: null } });
  let cards: string[] = [];

  async function run(auth?: string | null) {
    const realFetch = globalThis.fetch;
    const quiet = [console.error, console.log, console.warn] as const;
    console.error = console.log = console.warn = () => {};
    globalThis.fetch = (async (url: string | URL) => {
      if (!String(url).includes("/s/")) throw new Error(`unexpected fetch: ${url}`);
      cards.push(String(url));
      return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } });
    }) as typeof fetch;
    try {
      const { GET } = await import("@/app/api/cron/x-posts/route");
      const res = await GET(call(auth));
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    } finally {
      globalThis.fetch = realFetch;
      [console.error, console.log, console.warn] = quiet;
    }
  }

  beforeEach(() => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("X_POSTS", "");
    vi.stubEnv("GITHUB_VIDEO_TOKEN", "");
    recap.next = ready({ word: "CRANE", winner: null });
    marks.claim = "claimed";
    marks.has = false;
    marks.taken = new Set();
    marks.age = undefined;
    marks.log = [];
    gh.started = [];
    gh.startFail = null;
    gh.run = { state: "waiting", why: "no run yet" };
    tf.waits = [];
    tf.failOnce = null;
    alerts.claims = [];
    face.next = null;
    tf.failed = [];
    tf.names = [];
    tf.published = [];
    tf.uploads = [];
    tf.fail = null;
    cards = [];
    drawn.texts = [];
    drawn.fail = false;
    drawn.unread = false;
  });

  it("posts today's reveal with its picture, the card beside its tag, once the day's mark is claimed", async () => {
    expect(await run()).toMatchObject({ status: 200, body: { ok: true, reveal: "posted", mythic: [] } });
    expect(marks.log).toContain("claim x:lexigotchi reveal 20792");
    expect(drawn.texts).toEqual([expect.objectContaining({ word: "CRANE", alt: "The Lexigotchi card for CRANE beside a tag: today’s word, Sat, Dec 5. Rolled over to 221.65M test $WORD." })]);
    expect(cards).toEqual([]); // drawn here: no picture fetched
    expect(tf.published).toEqual([{ text: expect.stringContaining("Today’s word: CRANE."), media: ["media-crane.png"], reply: expect.stringMatching(/^See CRANE on Lexigotchi:\nhttps?:\/\/.+\/s\/crane\?scene=stock$/) }]);
    expect(tf.published[0].text).toContain("test $WORD");
  });

  describe("a scheduled post that X turned down", () => {
    const failed = { id: 5, kind: "reveal", mark: "20792", text: "Today’s word: CRANE.", mediaIds: ["m1"], again: false };
    beforeEach(() => {
      tf.failed = [failed];
      marks.has = true; // today's posts are made
    });

    it("goes out again without its link, once", async () => {
      expect((await run()).status).toBe(200);
      expect(marks.log).toContain("claim x:lexigotchi resend 5");
      expect(tf.published).toEqual([{ text: failed.text, media: ["m1"] }]);
      marks.claim = "taken";
      tf.published = [];
      await run();
      expect(tf.published).toEqual([]);
    });

    it("tries again at the next run after a plain no, which made nothing (Bugbot on #661)", async () => {
      const { TypefullyRefused } = await vi.importActual<typeof import("@/lib/typefully")>("@/lib/typefully");
      tf.failOnce = new TypefullyRefused(429, "RATE_LIMITED", "slow down");
      await run();
      expect(marks.log).toContain("release x:lexigotchi resend 5");
      expect(marks.log).not.toContain("release x:lexigotchi reveal 20792");
      await run();
      expect(tf.published).toHaveLength(1);
    });

    it("gives today back to be posted with its picture when the second try failed too, and never a past day", async () => {
      const today = Math.floor(Date.now() / 86_400_000);
      tf.failed = [{ ...failed, id: 6, mark: String(today), again: true }];
      await run();
      expect(tf.published).toEqual([]);
      expect(marks.log).toContain(`claim x:lexigotchi reveal-video ${today}:picture`);
      expect(marks.log).toContain(`release x:lexigotchi reveal ${today}`);
      marks.log.length = 0;
      tf.failed = [{ ...failed, id: 7, mark: String(today - 1), again: true }];
      await run();
      expect(marks.log).not.toContain(`release x:lexigotchi reveal ${today - 1}`);
    });

    it("keeps the mark when the second try may be out", async () => {
      tf.failOnce = new Error("Typefully 502");
      await run();
      expect(marks.log.some((l) => l.startsWith("release"))).toBe(false);
    });
  });

  describe("the video (decisions.md #132)", () => {
    const video = (l: string) => l.includes("reveal-video");
    beforeEach(() => vi.stubEnv("GITHUB_VIDEO_TOKEN", "gh-test-token"));

    it("without a token, posts the picture as before and asks GitHub nothing", async () => {
      vi.stubEnv("GITHUB_VIDEO_TOKEN", "");
      expect((await run()).body).toMatchObject({ reveal: "posted" });
      expect(gh.started).toEqual([]);
      expect(marks.log.some(video)).toBe(false);
      expect(tf.published).toEqual([{ text: expect.any(String), media: ["media-crane.png"], reply: expect.stringContaining("/s/crane?scene=stock") }]);
    });

    it("starts the day's run with the facts read whole, and posts nothing yet", async () => {
      expect((await run()).body).toMatchObject({ ok: true, reveal: "video_pending" });
      expect(gh.started).toEqual([{ word: "crane", day: 20_792, tier: "Common", gild: 2 }]);
      expect(marks.log).toContain("claim x:lexigotchi reveal-video 20792");
      expect(marks.log).not.toContain("claim x:lexigotchi reveal 20792");
      expect(tf.published).toEqual([]);
      expect(drawn.texts).toEqual([]);
    });

    it("starts nothing when a fact on the card couldn't be read: it waits a run, claiming nothing", async () => {
      drawn.unread = true;
      expect((await run()).body).toMatchObject({ reveal: "facts_unread" });
      expect(gh.started).toEqual([]);
      expect(marks.log.some((l) => l.startsWith("claim"))).toBe(false);
    });

    it("waits while the run is under way, and only until the deadline", async () => {
      marks.age = 19 * 60;
      expect((await run()).body).toMatchObject({ reveal: "video_pending" });
      expect(tf.published).toEqual([]);
      marks.age = 21 * 60;
      expect((await run()).body).toMatchObject({ reveal: "posted" });
      expect(tf.published).toEqual([{ text: expect.any(String), media: ["media-crane.png"], reply: expect.stringContaining("/s/crane?scene=stock") }]);
      expect(gh.started).toEqual([]); // never started twice
    });

    it("posts the video in place of the picture once the run has it", async () => {
      marks.age = 180;
      gh.run = { state: "ready", bytes: new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]).buffer };
      expect((await run()).body).toMatchObject({ ok: true, reveal: "posted" });
      expect(tf.uploads).toEqual(["crane.mp4"]);
      expect(tf.waits).toEqual([90_000]);
      expect(tf.published).toEqual([{ text: expect.stringContaining("Today’s word: CRANE."), media: ["media-crane.mp4"], reply: expect.stringContaining("/s/crane?scene=stock") }]);
      expect(drawn.texts).toEqual([]); // no picture drawn
    });

    it("posts the picture at once when the run ended without a video, or GitHub wouldn't start it", async () => {
      marks.age = 120;
      gh.run = { state: "failed", why: 'the run ended "failure"' };
      expect((await run()).body).toMatchObject({ reveal: "posted" });
      expect(tf.published[0].media).toEqual(["media-crane.png"]);

      tf.published = [];
      marks.age = undefined;
      gh.startFail = new Error("GitHub 403: Resource not accessible");
      expect((await run()).body).toMatchObject({ reveal: "posted" });
      expect(marks.log).toContain("claim x:lexigotchi reveal-video 20792"); // kept: not tried again today
      // and a later run today goes straight to the picture, never waiting for a run that didn't start (Bugbot on #596)
      expect(marks.log).toContain("claim x:lexigotchi reveal-video 20792:picture");
      expect(tf.published[0].media).toEqual(["media-crane.png"]);
    });

    it("waits when another run started it a moment ago", async () => {
      marks.claim = "taken";
      expect((await run()).body).toMatchObject({ reveal: "video_pending" });
      expect(gh.started).toEqual([]);
    });

    it("never sends a held-back day's word to GitHub, where a run is public", async () => {
      recap.next = ready({ word: null, winner: null, held: true });
      expect((await run()).body).toMatchObject({ reveal: "posted" });
      expect(gh.started).toEqual([]);
      expect(marks.log.some(video)).toBe(false);
      expect(tf.uploads).toEqual(["reveal.png"]);
    });

    it("posts again with the picture when X turns the video down, and skips the video for the rest of the day", async () => {
      const { TypefullyPostFailed } = await vi.importActual<typeof import("@/lib/typefully")>("@/lib/typefully");
      marks.age = 180;
      gh.run = { state: "ready", bytes: new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]).buffer };
      tf.failOnce = new TypefullyPostFailed(7);
      expect((await run()).body).toMatchObject({ ok: true, reveal: "posted" });
      expect(marks.log).toContain("release x:lexigotchi reveal 20792");
      expect(marks.log).toContain("claim x:lexigotchi reveal-video 20792:picture");
      expect(tf.published).toEqual([{ text: expect.any(String), media: ["media-crane.png"], reply: expect.stringContaining("/s/crane?scene=stock") }]);

      // a later run that day (the picture's post refused too, say) goes straight to the picture
      tf.published = [];
      tf.uploads = [];
      marks.taken = new Set(["reveal-video 20792:picture"]);
      expect((await run()).body).toMatchObject({ reveal: "posted" });
      expect(tf.uploads).toEqual(["crane.png"]);
    });
  });

  it("waits a run when a fact on the card couldn't be read, claiming nothing and posting nothing (Bugbot on #594)", async () => {
    drawn.unread = true;
    expect((await run()).body).toMatchObject({ reveal: "facts_unread" });
    expect(marks.log.some((l) => l.startsWith("claim"))).toBe(false);
    expect(cards).toEqual([]);
    expect(tf.published).toEqual([]);
  });

  it("puts the word's saved picture up in its place when the tagged one can't be drawn", async () => {
    drawn.fail = true;
    expect((await run()).body).toMatchObject({ reveal: "posted" });
    expect(cards[0]).toMatch(/\/s\/crane\/card\?saved=1&v=\d+&scene=stock$/);
    expect(tf.published).toEqual([{ text: expect.stringContaining("Today’s word: CRANE."), media: ["media-crane.png"], reply: expect.stringMatching(/^See CRANE on Lexigotchi:\nhttps?:\/\/.+\/s\/crane\?scene=stock$/) }]);
  });

  it("refuses a caller without the cron secret", async () => {
    expect((await run("Bearer wrong")).status).toBe(401);
    expect(tf.published).toEqual([]);
  });

  it("never posts outside production, when muted, without the key, and reads nothing then", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await run()).body).toMatchObject({ skipped: "not_production" });
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("X_POSTS", "off");
    expect((await run()).body).toMatchObject({ skipped: "off" });
    vi.stubEnv("X_POSTS", "");
    vi.stubEnv("TYPEFULLY_API_KEY", "");
    expect((await run()).body).toMatchObject({ skipped: "typefully_not_configured" });
    expect(marks.log).toEqual([]);
    expect(tf.published).toEqual([]);
  });

  it("reads nothing once today's post is made, or when that can't be told", async () => {
    for (const has of [true, null]) {
      marks.has = has;
      recap.next = null; // would throw if read
      expect((await run()).body).toMatchObject({ reveal: "done" });
    }
    expect(tf.published).toEqual([]);
    expect(marks.log.some((l) => l.startsWith("claim"))).toBe(false);
  });

  it("waits for the reveal, and for its word, claiming nothing", async () => {
    recap.next = { ok: false, why: "draw_not_done" };
    expect((await run()).body).toMatchObject({ reveal: "draw_not_done" });
    recap.next = ready({ word: null, winner: null });
    expect((await run()).body).toMatchObject({ reveal: "word_unread" });
    expect(marks.log.some((l) => l.startsWith("claim"))).toBe(false);
    expect(tf.published).toEqual([]);
  });

  it("names no word on a day whose word is held back in a set: its card lies face down, and nothing names the word", async () => {
    recap.next = ready({ word: null, winner: null, held: true });
    expect((await run()).body).toMatchObject({ reveal: "posted" });
    expect(drawn.texts).toEqual([expect.objectContaining({ word: null, alt: expect.stringMatching(/^A Lexigotchi card lying face down/) })]);
    expect(cards).toEqual([]);
    expect(tf.uploads).toEqual(["reveal.png"]);
    expect(tf.published).toEqual([{ text: expect.stringContaining("upcoming themed set"), media: ["media-reveal.png"], reply: expect.stringMatching(/^Play Lexigotchi:\nhttps?:\/\/.+\/play$/) }]);
    // and with no picture drawn, there is no word's picture to fall back to
    drawn.fail = true;
    marks.log = [];
    tf.published = [];
    await run();
    expect(cards).toEqual([]);
    expect(tf.published).toEqual([{ text: expect.stringContaining("upcoming themed set"), media: [], reply: expect.stringMatching(/^Play Lexigotchi:\nhttps?:\/\/.+\/play$/) }]);
  });

  it("posts once: a taken mark posts nothing", async () => {
    marks.claim = "taken";
    expect((await run()).body).toMatchObject({ reveal: "taken" });
    expect(tf.published).toEqual([]);
  });

  it("gives the mark back when Typefully or X refuses the post, and keeps it when the post may be out", async () => {
    const { TypefullyRefused, TypefullyPostFailed } = await vi.importActual<typeof import("@/lib/typefully")>("@/lib/typefully");
    for (const fail of [new TypefullyRefused(422, "VALIDATION_ERROR", "no"), new TypefullyPostFailed(7)]) {
      marks.log = [];
      tf.fail = fail;
      expect(await run()).toMatchObject({ status: 500, body: { reveal: "refused" } });
      expect(marks.log).toContain("release x:lexigotchi reveal 20792");
    }
    marks.log = [];
    tf.fail = new Error("Typefully 502: bad gateway");
    await run();
    expect(marks.log.some((l) => l.startsWith("release"))).toBe(false);
  });

  it("posts a fresh Mythic claim once, never naming its maker, with its share card in a self-reply", async () => {
    marks.has = false;
    face.next = "space";
    alerts.claims = [{ word: "OXBOW", upper: [true, false, false, false, false], owner: "0x00000000000000000000000000000000000000aa", transactionHash: "0xabc", logIndex: 3 }];
    const r = await run();
    expect(r.body).toMatchObject({ mythic: ["OXBOW"] });
    const post = tf.published.find((p) => p.text.startsWith("OXBOW"));
    expect(post?.text).toContain("one of the game’s 44 Mythic words, and 37 are left to claim.");
    expect(post?.text).not.toMatch(/0x/);
    expect(tf.names).toEqual(["reveal 20792", "mythic claim"]); // no transaction: no player data goes to Typefully
    expect(post?.reply).toMatch(/^See OXBOW on Lexigotchi:\nhttps?:\/\/.+\/s\/Oxbow\?scene=space$/);
    expect(cards.some((c) => /\/s\/Oxbow\/card\?saved=1.*scene=space/.test(c))).toBe(true);
  });

  it("waits a run when the maker's face can't be read, claiming nothing, never posting the stock card in its place (Bugbot on #586)", async () => {
    face.next = undefined;
    alerts.claims = [{ word: "OXBOW", upper: [true, false, false, false, false], owner: "0x00000000000000000000000000000000000000aa", transactionHash: "0xabc", logIndex: 3 }];
    marks.has = false;
    recap.next = { ok: false, why: "draw_not_done" };
    expect((await run()).body).toMatchObject({ mythic: [] });
    expect(marks.log.some((l) => l.startsWith("claim"))).toBe(false);
    expect(tf.published).toEqual([]);
  });
});
