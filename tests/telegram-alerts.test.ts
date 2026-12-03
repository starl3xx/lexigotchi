/**
 * The beta group's Mythic-word alert (lib/telegramAlerts, /api/cron/telegram-alerts): its words,
 * which claims earn one, and the route's guards. Like the daily recap it posts to real people
 * unasked: production only, once per claim, and never for a claim that is no longer fresh.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MYTHICS, wordsByTier } from "@/lib/ranking";
import { NO_COLLAB } from "@/lib/rarity";
import { WORDS } from "@/lib/dictionary";
import { tokenIdOf } from "@/lib/onchain/tokenId";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532"); // the Sepolia registry has a deployed suite

const MYTHIC = MYTHICS[0];
const COMMON = wordsByTier("Common")[0];

// A chain made of numbers: a block every 2 seconds, and the Claimed logs in `claims`.
const AT = 70_000_000n; // after the suite's deploy block
const T0 = 1_000_000;
const timeOf = (n: bigint) => T0 + Number(n - AT) * 2;
const chain = { latest: AT + 1_000n, claims: [] as { blockNumber: bigint; logIndex: number; transactionHash: string; args: { word: string; owner: string; upperMask: number } }[], down: false, owned: new Set<string>(), existsDown: false, slowLogsMs: 0 };
/** How far the run's clock has been moved on (`chain.slowLogsMs` moves it on each read of the logs). */
const clock = { offset: 0 };
vi.mock("@/lib/onchain/reads", async (orig) => ({
  ...(await orig<typeof import("@/lib/onchain/reads")>()),
  readChainTime: async () => {
    if (chain.down) throw new Error("rpc down");
    return timeOf(chain.latest);
  },
  getPublicClient: () => ({
    getBlock: async (q?: { blockNumber: bigint }) => {
      if (chain.down) throw new Error("rpc down");
      const number = q?.blockNumber ?? chain.latest;
      return { number, timestamp: BigInt(timeOf(number)) };
    },
    getLogs: async ({ fromBlock, toBlock }: { fromBlock: bigint; toBlock: bigint }) => {
      clock.offset += chain.slowLogsMs;
      return chain.claims.filter((l) => l.blockNumber >= fromBlock && l.blockNumber <= toBlock);
    },
    // Words.exists for each word asked (lib/sets/server claimedAmong): the words in `owned`
    multicall: async ({ contracts }: { contracts: { args: readonly [bigint] }[] }) => {
      if (chain.existsDown) throw new Error("rpc down");
      return contracts.map((c) => chain.owned.has(String(c.args[0])));
    },
  }),
}));

// The words on offer (decisions.md #111): a made-up held block, six of the Mythics that aren't
// `MYTHIC`, so the game offers 44 of the 50. `known` false: they can't be read.
const offer = vi.hoisted(() => ({ known: true }));
vi.mock("@/lib/raritySoon", async (orig) => ({
  ...(await orig<typeof import("@/lib/raritySoon")>()),
  offeredSoon: async () => (offer.known ? new Set(WORDS.filter((w) => !MYTHICS.slice(1, 7).includes(w))) : null),
}));

// Names come from the profile lookup; here every wallet is "ann".
vi.mock("@/lib/telegramCommands", async (orig) => ({ ...(await orig<typeof import("@/lib/telegramCommands")>()), nameOf: async () => "ann" }));

// The tag rule (lib/telegramTags, the leaderboard's own, tested there): what it says of the maker.
// `null`: the links couldn't be read.
const tags = vi.hoisted(() => ({ state: "unlinked" as "unlinked" | "off" | "away" | { id: number; user: { id: number; username?: string; first_name?: string } } | null }));
vi.mock("@/lib/telegramTags", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegramTags")>()),
  tagStates: async () => (tags.state === null ? { ok: false, why: "links", linked: 0 } : { ok: true, linked: tags.state === "unlinked" ? 0 : 1, each: [tags.state] }),
}));

// The maker's saved faces (lib/db/wordPicks), by the word in capitals. `null`: they can't be read.
const picks = vi.hoisted(() => ({ rows: [] as { word: string; scene: string }[] | null }));
vi.mock("@/lib/db/wordPicks", () => ({
  scenePicksFor: async (wallets: string[]) => {
    if (picks.rows === null) throw new Error("db down");
    return picks.rows.map((r) => ({ wallet: wallets[0], word: r.word, scene: r.scene, updatedAt: new Date(0) }));
  },
}));

const marks = vi.hoisted(() => ({ taken: new Set<string>(), unavailable: false, log: [] as string[] }));
vi.mock("@/lib/db/reminderMarks", () => ({
  hasMark: async (account: string, kind: string, mark: string) => (marks.unavailable ? null : marks.taken.has(`${account} ${kind} ${mark}`)),
  claimMark: async (account: string, kind: string, mark: string) => {
    const key = `${account} ${kind} ${mark}`;
    if (marks.unavailable) return "unavailable";
    if (marks.taken.has(key)) return "taken";
    marks.taken.add(key);
    marks.log.push(`claim ${mark}`);
    return "claimed";
  },
  releaseMark: async (account: string, kind: string, mark: string) => {
    marks.taken.delete(`${account} ${kind} ${mark}`);
    marks.log.push(`release ${mark}`);
  },
}));

/** A claim `minutesAgo` before the chain's latest block. */
const claim = (word: string, minutesAgo: number, tx: string, upperMask = 0) => ({
  blockNumber: chain.latest - BigInt(minutesAgo * 30),
  logIndex: 2,
  transactionHash: tx,
  args: { word, owner: "0xAbC0000000000000000000000000000000000001", upperMask },
});

describe("the alert's words", () => {
  it("name who made the word and how rare it is, under the update posts' own heading", async () => {
    const { alertPost } = await import("@/lib/telegramAlerts");
    const offered = { Common: 2076, Uncommon: 1206, Rare: 575, Legendary: 170, Mythic: 44 };
    const post = alertPost({ word: MYTHIC, upper: [false, false, false, false, false] }, "ann", NO_COLLAB, offered);
    expect(post.text).toBe(["💎 Mythic word", "----------------", `ann just made ${MYTHIC}, one of the game’s 44 Mythic words.`].join("\n"));
    expect(post.text.slice(post.bold[0].offset, post.bold[0].offset + post.bold[0].length)).toBe("Mythic word");
    expect(post.bold).toHaveLength(1);
  });

  it("say how many of its tier are left to claim, and when it was the last (the owner, 2026-12-02)", async () => {
    const { alertPost, leftLine } = await import("@/lib/telegramAlerts");
    const offered = { Common: 2076, Uncommon: 1206, Rare: 575, Legendary: 170, Mythic: 44 };
    expect(alertPost({ word: MYTHIC, upper: [] }, "ann", NO_COLLAB, offered, 37).text.split("\n")[2]).toBe(`ann just made ${MYTHIC}, one of the game’s 44 Mythic words. 37 are left to claim.`);
    expect(leftLine(1)).toBe("1 is left to claim.");
    expect(leftLine(0)).toBe("That was the last one left to claim.");
    expect(leftLine(1200)).toBe("1,200 are left to claim.");
    // the chain couldn't say, or the words on offer couldn't be read: no sentence
    expect(alertPost({ word: MYTHIC, upper: [] }, "ann", NO_COLLAB, offered, null).text).not.toMatch(/left/);
    expect(alertPost({ word: MYTHIC, upper: [] }, "ann", NO_COLLAB, null, 37).text).not.toMatch(/left|\d/);
  });

  it("count only the words on offer, and give no number when they can't be read (decisions.md #111)", async () => {
    const { alertPost } = await import("@/lib/telegramAlerts");
    const text = alertPost({ word: MYTHIC, upper: [] }, "ann", NO_COLLAB, null).text;
    expect(text.split("\n")[2]).toBe(`ann just made ${MYTHIC}, a Mythic word.`);
    expect(text).not.toMatch(/\d/); // never the whole dictionary's count
  });

  it("send the card in the case the word was made in, as the picture that travels alone", async () => {
    const { alertPost } = await import("@/lib/telegramAlerts");
    const url = new URL(alertPost({ word: MYTHIC, upper: [true, false, true, false, false] }, "ann", NO_COLLAB, null).photoUrl);
    const [a, b, c, d, e] = [...MYTHIC];
    expect(url.pathname).toBe(`/s/${a}${b.toLowerCase()}${c}${d.toLowerCase()}${e.toLowerCase()}/card`);
    expect(url.searchParams.get("saved")).toBe("1");
  });

  it("follow the house copy rules, and never write an “@” for a game name", async () => {
    const { alertPost } = await import("@/lib/telegramAlerts");
    const text = alertPost({ word: MYTHIC, upper: [] }, "0x12ab…cdef", NO_COLLAB, null).text;
    expect(text).not.toMatch(/—/);
    expect(text).not.toMatch(/[A-Za-z]'[A-Za-z]/);
    expect(text).not.toMatch(/@/);
  });

  it("link the word to its card on its face, and tag the maker at their name's place (decisions.md #116)", async () => {
    const { alertPost } = await import("@/lib/telegramAlerts");
    const { showcaseUrl, showcaseWordText } = await import("@/lib/showcase");
    const upper = [true, false, false, false, false];
    const shown = showcaseWordText(MYTHIC, upper);
    // a maker with no @username: their first name, as a text_mention; a name that holds the word itself
    const name = `${MYTHIC} fan`;
    const post = alertPost({ word: MYTHIC, upper }, { text: name, mention: 42 }, NO_COLLAB, null, null, "space");
    const at = (e: { offset: number; length: number }) => post.text.slice(e.offset, e.offset + e.length);
    expect(post.mentions).toEqual([{ type: "text_mention", offset: expect.any(Number), length: name.length, user: { id: 42 } }]);
    expect(at(post.mentions[0])).toBe(name);
    expect(post.links).toEqual([{ offset: expect.any(Number), length: MYTHIC.length, url: showcaseUrl(shown, "space") }]);
    expect(at(post.links[0])).toBe(MYTHIC);
    expect(post.links[0].offset).toBeGreaterThan(post.mentions[0].offset + name.length); // the word made, never the one in the name
    expect(post.link).toMatch(new RegExp(`/s/${shown}\\?scene=space$`));
    // the picture shows the same face
    expect(new URL(post.photoUrl).searchParams.get("scene")).toBe("space");
    // an @username is Telegram's own mention: written as it is, with no entity
    const named = alertPost({ word: MYTHIC, upper }, { text: "@ann_tg" }, NO_COLLAB, null);
    expect(named.text.split("\n")[2]).toBe(`@ann_tg just made ${MYTHIC}, a Mythic word.`);
    expect(named.mentions).toEqual([]);
    // the picks unread: the link and the picture name no face
    expect(named.link).not.toMatch(/scene=/);
    expect(named.photoUrl).not.toMatch(/scene=/);
    // no face picked: the link and the picture are on Stock (light), as the game's Share is ("yeah show stock light")
    const fresh = alertPost({ word: MYTHIC, upper }, "ann", NO_COLLAB, null, null, null);
    expect(fresh.link).toMatch(/\?scene=stock$/);
    expect(new URL(fresh.photoUrl).searchParams.get("scene")).toBe("stock");
  });

  it("read the maker's pick for the word: the face, null when none, undefined when unread", async () => {
    const { readFace } = await import("@/lib/telegramAlerts");
    picks.rows = [{ word: MYTHIC.toUpperCase(), scene: "space" }];
    expect(await readFace("0xa1", MYTHIC.toLowerCase())).toBe("space");
    picks.rows = [{ word: "OTHER", scene: "space" }];
    expect(await readFace("0xa1", MYTHIC)).toBeNull();
    // a retired face reads as the stock card, as in the game
    picks.rows = [{ word: MYTHIC, scene: "summer" }];
    expect(await readFace("0xa1", MYTHIC)).toBe("stock");
    picks.rows = null;
    expect(await readFace("0xa1", MYTHIC)).toBeUndefined();
    picks.rows = [];
  });

  it("tag the maker only where the rule allows, and say why not (for the log)", async () => {
    const { readMakerTag } = await import("@/lib/telegramAlerts");
    tags.state = { id: 7, user: { id: 7, username: "ann_tg" } };
    expect(await readMakerTag("0xa1")).toEqual({ tag: { text: "@ann_tg" }, why: "tagged" });
    tags.state = { id: 7, user: { id: 7, first_name: "Ann" } };
    expect(await readMakerTag("0xa1")).toEqual({ tag: { text: "Ann", mention: 7 }, why: "tagged" });
    for (const [state, why] of [["unlinked", "not linked"], ["off", "turned tags off"], ["away", "not in the group, or Telegram didn’t say"], [null, "the links couldn’t be read"]] as const) {
      tags.state = state;
      expect(await readMakerTag("0xa1")).toEqual({ tag: null, why });
    }
    tags.state = "unlinked";
  });
});

describe("which claims earn an alert", () => {
  beforeEach(() => {
    chain.down = false;
    chain.latest = AT + 1_000n;
  });

  it("only a Mythic word", async () => {
    const { isAlertWord, ALERT_TIERS } = await import("@/lib/telegramAlerts");
    expect(ALERT_TIERS).toEqual(["Mythic"]);
    for (const w of MYTHICS) expect(isAlertWord(w, NO_COLLAB)).toBe(true);
    for (const tier of ["Common", "Uncommon", "Rare", "Legendary"] as const) expect(isAlertWord(wordsByTier(tier)[0], NO_COLLAB)).toBe(false);
  });

  it("only a fresh one: half an hour old at most, oldest first, with the case it was made in", async () => {
    const { readAlertClaims, ALERT_WINDOW_S } = await import("@/lib/telegramAlerts");
    expect(ALERT_WINDOW_S).toBe(30 * 60);
    chain.claims = [
      claim(MYTHICS[1], 5, "0xnew", 0b00101), // letters 1 and 3 UPPERCASE
      claim(MYTHICS[2], 31, "0xold"), // made before the window: never announced late
      claim(COMMON, 3, "0xcommon"),
      claim(MYTHICS[0].toLowerCase(), 29, "0xfirst"),
    ];
    const fresh = await readAlertClaims(NO_COLLAB);
    expect(fresh.map((c) => c.word)).toEqual([MYTHICS[0], MYTHICS[1]]);
    expect(fresh[1]).toMatchObject({ owner: "0xabc0000000000000000000000000000000000001", upper: [true, false, true, false, false], transactionHash: "0xnew", logIndex: 2 });
  });

  it("marks each claim by its own event, so a word made again is announced again", async () => {
    const { alertMark } = await import("@/lib/telegramAlerts");
    expect(alertMark({ transactionHash: "0xabc", logIndex: 7 })).toBe("0xabc:7");
  });
});

describe("the alert's route", () => {
  const env = { TELEGRAM_BOT_TOKEN: "123:test", TELEGRAM_CHAT_ID: "-5000000001", TELEGRAM_WEBHOOK_SECRET: "hook-secret", CRON_SECRET: "s3cret" };
  const call = (auth: string | null = "Bearer s3cret") => new Request("http://localhost/api/cron/telegram-alerts", { headers: auth ? { authorization: auth } : {} });

  /** A form's text fields as it sends them (split on its own boundary: the heading's hyphens would end a looser match). */
  async function formAsSent(form: FormData): Promise<Record<string, string>> {
    const res = new Response(form);
    const boundary = `--${res.headers.get("content-type")!.split("boundary=")[1]}`;
    const out: Record<string, string> = {};
    for (const part of (await res.text()).split(boundary)) {
      const m = part.match(/^\r\nContent-Disposition: form-data; name="([^"]+)"\r\n\r\n/);
      if (m) out[m[1]] = part.slice(m[0].length, -2);
    }
    return out;
  }
  /** Each entity's type and the words it covers, as Telegram reads them. */
  const covered = (s: { text: string; entities: unknown }) =>
    ((s.entities ?? []) as { type: string; offset: number; length: number }[]).map((e) => [e.type, s.text.slice(e.offset, e.offset + e.length)]);

  /**
   * Run the route with the card server and Telegram replaced. `telegram` answers a Telegram call
   * (by method), `card` is whether the card can be drawn.
   */
  async function run(opts: { telegram?: (method: string, entities: { type: string }[] | undefined) => { ok: boolean; description?: string } | Error; card?: boolean | "slow"; auth?: string | null; late?: boolean } = {}) {
    const sent: { method: string; text: string; entities: unknown; photo: boolean }[] = [];
    /** What had been claimed each time a card was asked for. */
    const cards: string[][] = [];
    /** What the route warned of. */
    const warns: string[] = [];
    const real = { fetch: globalThis.fetch, error: console.error, warn: console.warn, now: Date.now };
    console.error = () => {};
    console.warn = (...args: unknown[]) => void warns.push(args.map(String).join(" "));
    // `late`: the run's clock jumps past its budget once a post has gone
    let posts = 0;
    Date.now = () => real.now() + clock.offset + (opts.late && posts > 0 ? 10 * 60_000 : 0);
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (!u.includes("api.telegram.org")) {
        if (!u.includes("/card")) throw new Error(`unexpected fetch: ${u}`);
        cards.push([...marks.log]);
        if (opts.card === "slow") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        return opts.card === false ? new Response("no", { status: 500 }) : new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } });
      }
      const method = u.split("/").pop()!;
      const form = init?.body instanceof FormData ? init.body : null;
      const json = form ? null : JSON.parse(String(init?.body));
      // a picture's caption as the form really sends it (its line breaks as "\r\n"), never the form's own fields
      const fields = form ? await formAsSent(form) : null;
      const entities = fields ? JSON.parse(fields.caption_entities ?? "null") : json.entities;
      sent.push({
        method,
        text: fields ? (fields.caption ?? "") : json.text,
        entities,
        photo: Boolean(form?.get("photo")),
      });
      const answer = opts.telegram?.(method, entities) ?? { ok: true };
      if (answer instanceof Error) throw answer;
      posts++;
      return new Response(JSON.stringify(answer));
    }) as typeof fetch;
    try {
      const { GET } = await import("@/app/api/cron/telegram-alerts/route");
      const res = await GET(call(opts.auth));
      return { status: res.status, body: (await res.json()) as Record<string, unknown>, sent, cards, warns };
    } finally {
      Date.now = real.now;
      globalThis.fetch = real.fetch;
      console.error = real.error;
      console.warn = real.warn;
    }
  }

  beforeEach(() => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("TELEGRAM_ALERTS", "");
    chain.down = false;
    chain.latest = AT + 1_000n;
    chain.claims = [claim(MYTHIC, 4, "0xa1")];
    marks.taken.clear();
    marks.unavailable = false;
    marks.log = [];
    offer.known = true;
    // claimed on the chain: the made word and two other Mythics on offer, so 41 of the 44 are left
    chain.owned = new Set([MYTHIC, MYTHICS[7], MYTHICS[8]].map((w) => String(tokenIdOf(w))));
    chain.existsDown = false;
    chain.slowLogsMs = 0;
    clock.offset = 0;
  });

  it("posts a fresh Mythic claim with its card, the heading in bold, and never again", async () => {
    const first = await run();
    expect(first).toMatchObject({ status: 200, body: { ok: true, posted: [MYTHIC] } });
    expect(first.sent).toEqual([
      {
        method: "sendPhoto",
        // a caption's line breaks go as "\r\n" (a form's), and its entities are counted on that
        text: `💎 Mythic word\r\n----------------\r\nann just made ${MYTHIC}, one of the game’s 44 Mythic words. 41 are left to claim.`,
        entities: [
          expect.objectContaining({ type: "custom_emoji", custom_emoji_id: expect.stringMatching(/^\d+$/) }), // the Mythic mark over 💎 (lib/telegramSigns)
          expect.objectContaining({ type: "bold" }),
          // the word links to its card on the face the game shows: the stock card, as no face was picked
          expect.objectContaining({ type: "text_link", url: expect.stringMatching(new RegExp(`/s/${MYTHIC.toLowerCase()}\\?scene=stock$`)) }),
        ],
        photo: true,
      },
    ]);
    // each on its own words, as Telegram reads them (the link sat on "e KUD" of "made KUDZU" when they weren't)
    expect(covered(first.sent[0])).toEqual([["custom_emoji", "💎"], ["bold", "Mythic word"], ["text_link", MYTHIC]]);
    expect(marks.log).toEqual(["claim 0xa1:2"]);
    // five minutes on, the claim is still fresh, and already told: not even its card is asked for
    expect(await run()).toMatchObject({ status: 200, body: { posted: [] }, sent: [], cards: [] });
  });

  it("gives each post what was left at its own moment when two Mythics were made in one run", async () => {
    chain.claims = [claim(MYTHIC, 6, "0xa1"), claim(MYTHICS[7], 3, "0xa2")];
    const r = await run();
    expect(r.sent.map((m: { text: string }) => m.text.split("\n")[2])).toEqual([
      `ann just made ${MYTHIC}, one of the game’s 44 Mythic words. 42 are left to claim.`,
      `ann just made ${MYTHICS[7]}, one of the game’s 44 Mythic words. 41 are left to claim.`,
    ]);
  });

  it("never counts a later word twice: one dissolved again is already left now (Bugbot on #542)", async () => {
    // the later Mythic was made and dissolved again before the run read the chain: 42 left now
    chain.claims = [claim(MYTHIC, 6, "0xa1"), claim(MYTHICS[7], 3, "0xa2")];
    chain.owned = new Set([MYTHIC, MYTHICS[8]].map((w) => String(tokenIdOf(w))));
    const r = await run();
    expect(r.sent.map((m: { text: string }) => m.text.split("\n")[2].replace(/^.*words\. /, ""))).toEqual(["42 are left to claim.", "42 are left to claim."]);
    const { leftAt } = await import("@/lib/telegramAlerts");
    const c = [{ word: MYTHIC }, { word: MYTHICS[7] }, { word: MYTHICS[7] }, { word: "CRANE" }];
    // a later word held now counts once however often it was claimed; another tier's never
    expect(leftAt(c, 0, NO_COLLAB, 40, new Set([MYTHIC, MYTHICS[7], "CRANE"]))).toBe(41);
    expect(leftAt(c, 0, NO_COLLAB, 40, new Set([MYTHIC]))).toBe(40);
  });

  it("leaves out what's left when the chain can't say, and every number when the words on offer can't be read", async () => {
    chain.existsDown = true;
    expect((await run()).sent[0].text.split("\n")[2]).toBe(`ann just made ${MYTHIC}, one of the game’s 44 Mythic words.`);
    marks.taken.clear();
    offer.known = false;
    expect((await run()).sent[0].text.split("\n")[2]).toBe(`ann just made ${MYTHIC}, a Mythic word.`);
  });

  it("claims the mark last: a run that dies while the card is drawn has claimed nothing", async () => {
    const r = await run();
    // when the card was asked for, nothing had been claimed yet
    expect(r.cards).toEqual([[]]);
    expect(marks.log).toEqual(["claim 0xa1:2"]);
  });

  it("posts nothing for other words, or with nothing fresh", async () => {
    chain.claims = [claim(COMMON, 4, "0xc1"), claim(MYTHIC, 45, "0xold")];
    expect(await run()).toMatchObject({ status: 200, body: { ok: true, posted: [] }, sent: [] });
    expect(marks.log).toEqual([]);
  });

  it("posts at most three a run, oldest first; the rest go at the next run", async () => {
    chain.claims = [5, 4, 3, 2, 1].map((minutes, i) => claim(MYTHICS[i], minutes, `0x${i}`));
    expect((await run()).body.posted).toEqual(MYTHICS.slice(0, 3));
    expect((await run()).body.posted).toEqual(MYTHICS.slice(3, 5));
    expect((await run()).body.posted).toEqual([]);
  });

  it("sends the words alone when the card can't be drawn, or Telegram refuses the picture", async () => {
    const noCard = await run({ card: false });
    expect(noCard.sent.map((s) => [s.method, s.photo])).toEqual([["sendMessage", false]]);
    // the log says why, by the word alone (WHIZZ, WOJAK, and ZIPPY went without a word of it)
    expect(noCard.warns).toContain(`[cron/telegram-alerts] ${MYTHIC}: no card (status 500)`);
    marks.taken.clear();
    const slow = await run({ card: "slow" });
    expect(slow.sent.map((s) => s.method)).toEqual(["sendMessage"]);
    expect(slow.warns).toContain(`[cron/telegram-alerts] ${MYTHIC}: no card (not drawn within 45 s)`);
    expect(noCard.sent[0].entities).toEqual([{ type: "custom_emoji", offset: 0, length: 2, custom_emoji_id: expect.stringMatching(/^\d+$/) }, { type: "bold", offset: 3, length: 11 }, expect.objectContaining({ type: "text_link" })]);
    // the words alone go as JSON, line breaks as they are: the same words covered
    expect(covered(noCard.sent[0])).toEqual([["custom_emoji", "💎"], ["bold", "Mythic word"], ["text_link", MYTHIC]]);
    marks.taken.clear();
    const refused = await run({ telegram: (m) => (m === "sendPhoto" ? { ok: false, description: "Bad Request: IMAGE_PROCESS_FAILED" } : { ok: true }) });
    // refused: the picture once more without its icon (lib/telegram can't tell why it was refused), then the words alone
    expect(refused.sent.map((s) => s.method)).toEqual(["sendPhoto", "sendPhoto", "sendMessage"]);
    expect(refused.body).toMatchObject({ ok: true, posted: [MYTHIC] });
  });

  it("tags the maker where the rule allows, on the face they picked, and logs which (never a name or an id)", async () => {
    tags.state = { id: 7, user: { id: 7, first_name: "Ann" } };
    picks.rows = [{ word: MYTHIC.toUpperCase(), scene: "space" }];
    const logs: string[] = [];
    const log = console.log;
    console.log = (...args: unknown[]) => void logs.push(args.map(String).join(" "));
    try {
      const r = await run();
      expect(r.sent).toHaveLength(1);
      expect(r.sent[0].text.split("\n")[2]).toBe(`Ann just made ${MYTHIC}, one of the game’s 44 Mythic words. 41 are left to claim.`);
      expect(covered(r.sent[0])).toEqual([["custom_emoji", "💎"], ["bold", "Mythic word"], ["text_mention", "Ann"], ["text_link", MYTHIC]]);
      expect(r.sent[0].entities).toContainEqual(expect.objectContaining({ type: "text_mention", user: { id: 7 } }));
      expect(r.sent[0].entities).toContainEqual(expect.objectContaining({ type: "text_link", url: expect.stringMatching(/\?scene=space$/) }));
      expect(r.cards).toHaveLength(1);
      expect(logs).toContain(`[cron/telegram-alerts] ${MYTHIC}: the maker tagged; the link and the picture on space`);
      marks.taken.clear();
      tags.state = "off";
      picks.rows = null;
      const plain = await run();
      expect(plain.sent[0].entities).not.toContainEqual(expect.objectContaining({ type: "text_mention" }));
      expect(plain.sent[0].text.split("\n")[2]).toMatch(/^ann just made/);
      expect(logs).toContain(`[cron/telegram-alerts] ${MYTHIC}: the maker by game name (turned tags off); no face (the picks couldn’t be read)`);
    } finally {
      console.log = log;
      tags.state = "unlinked";
      picks.rows = [];
    }
  });

  it("posts with the game name when Telegram refuses the tag, so a tag never costs the post", async () => {
    tags.state = { id: 7, user: { id: 7, first_name: "Ann" } };
    try {
      const mentioned = (entities: { type: string }[] | undefined) => (entities ?? []).some((e) => e.type === "text_mention");
      const r = await run({ telegram: (_m, entities) => (mentioned(entities) ? { ok: false, description: "Bad Request: USER_ID_INVALID" } : { ok: true }) });
      // the picture with the tag (with its icon, then without), the words with the tag (the same), then the picture with the game name
      expect(r.sent.map((m) => [m.method, mentioned(m.entities as { type: string }[])])).toEqual([
        ["sendPhoto", true],
        ["sendPhoto", true],
        ["sendMessage", true],
        ["sendMessage", true],
        ["sendPhoto", false],
      ]);
      expect(r.sent[4].text.split("\n")[2]).toMatch(/^ann just made/);
      expect(r.body).toMatchObject({ ok: true, posted: [MYTHIC] });
      expect(marks.log).toEqual(["claim 0xa1:2"]);
      expect(r.warns.some((w) => w.includes("refused with the tag, posting with the game name"))).toBe(true);
    } finally {
      tags.state = "unlinked";
    }
  });

  it("waits for a card as long as one takes to draw, and starts no alert its time limit can't finish", async () => {
    const { ALERT_CARD_WAIT_MS, ALERT_RUN_BUDGET_MS } = await import("@/lib/telegramAlerts");
    const { maxDuration } = await import("@/app/api/cron/telegram-alerts/route");
    // a claimed word's saved card took about 12.5 s on a warm server (2026-12-02): the old 15 s left 2.5 s
    expect(ALERT_CARD_WAIT_MS).toBeGreaterThanOrEqual(3 * 12_500);
    // the last alert started, at its worst: its reads (30 s, generously: the tag's are 20 at most), the
    // card, and eight sends of 10 s each (the photo with and without its icon, then the words with and
    // without it, and all four again with the game name when the tag is refused)
    expect(maxDuration * 1000).toBeGreaterThanOrEqual(ALERT_RUN_BUDGET_MS + 30_000 + ALERT_CARD_WAIT_MS + 8 * 10_000);
    // past the budget, the rest wait for the next run, still fresh
    chain.claims = [3, 2, 1].map((minutes, i) => claim(MYTHICS[i], minutes, `0x${i}`));
    const r = await run({ late: true });
    expect(r.body.posted).toEqual([MYTHICS[0]]);
    expect(r.warns).toContain("[cron/telegram-alerts] out of time this run; 2 claim(s) left for the next");
    expect((await run()).body.posted).toEqual(MYTHICS.slice(1, 3));
    // the clock starts with the run: chain reads slow enough to use the budget leave every claim for the next run
    marks.taken.clear();
    chain.slowLogsMs = 200_000;
    const slow = await run();
    expect(slow.body.posted).toEqual([]);
    expect(slow.warns).toContain("[cron/telegram-alerts] out of time this run; 3 claim(s) left for the next");
  });

  it("gives the mark back when Telegram clearly refuses, and keeps it when the post may have gone", async () => {
    const kicked = await run({ telegram: () => ({ ok: false, description: "Forbidden: bot was kicked from the supergroup chat" }) });
    expect(kicked).toMatchObject({ status: 500, body: { ok: false, posted: [] } });
    expect(marks.log).toEqual(["claim 0xa1:2", "release 0xa1:2"]);
    marks.log = [];
    // a timeout on the picture: it may be in the group, so no words after it, and no second try
    const slow = await run({ telegram: () => new Error("The operation was aborted due to timeout") });
    expect(slow.sent.map((s) => s.method)).toEqual(["sendPhoto"]);
    expect(slow.status).toBe(500);
    expect(marks.log).toEqual(["claim 0xa1:2"]);
    expect((await run()).sent).toEqual([]);
  });

  it("posts nothing without a mark to keep, outside production, when muted, or in the wrong hands", async () => {
    marks.unavailable = true;
    expect(await run()).toMatchObject({ status: 200, body: { posted: [] }, sent: [] });
    marks.unavailable = false;
    vi.stubEnv("NODE_ENV", "test");
    expect(await run()).toMatchObject({ body: { skipped: "not_production" }, sent: [] });
    vi.stubEnv("NODE_ENV", "production");
    // a Vercel preview build runs with NODE_ENV "production" too, and may hold the same secrets
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await run()).toMatchObject({ body: { skipped: "not_production" }, sent: [] });
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("TELEGRAM_ALERTS", "off");
    expect(await run()).toMatchObject({ body: { skipped: "off" }, sent: [] });
    vi.stubEnv("TELEGRAM_ALERTS", "");
    expect((await run({ auth: "Bearer wrong" })).status).toBe(401);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(await run()).toMatchObject({ body: { skipped: "telegram_not_configured" }, sent: [] });
    expect(marks.log).toEqual([]);
  });

  it("says so when the chain can't be read, and claims nothing", async () => {
    chain.down = true;
    expect(await run()).toMatchObject({ status: 503, body: { ok: false, error: "unread" }, sent: [] });
    expect(marks.log).toEqual([]);
  });
});
