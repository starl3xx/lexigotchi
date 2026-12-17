/**
 * The bot's /leaderboard (lib/telegramLeaderboard, decisions.md #91): the game's own boards, top 10,
 * with a player who linked Telegram TAGGED in the beta group. What matters most: a tag only ever
 * goes to the beta group, only to a linked player who left tags on and is in the group now, and at
 * most once in ten minutes; and every read that fails leaves a player at their game name, never a tag.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TgMessage } from "@/lib/telegram";
import { mergeStored, tagOnIn, withTag, TELEGRAM_TAG_KEY } from "@/lib/notify/kinds";

const state = vi.hoisted(() => ({
  chain: true,
  world: null as null | { body: Record<string, unknown> },
  links: new Map<string, number>(),
  linksBroken: false,
  off: new Set<string>(),
  offBroken: false,
  redis: true,
  pinged: new Map<string, number>(),
  /** Telegram's members of the group, by id. */
  members: new Map<number, { id: number; username?: string; first_name?: string }>(),
  sent: [] as [string, Record<string, unknown>][],
  refuseMentions: false,
}));

vi.mock("@/lib/onchain/gameMode", async (orig) => ({ ...(await orig<typeof import("@/lib/onchain/gameMode")>()), isChainBacked: () => state.chain }));
vi.mock("@/lib/worldSnapshot", async (orig) => ({ ...(await orig<typeof import("@/lib/worldSnapshot")>()), worldSoon: async () => state.world }));
vi.mock("@/lib/db/telegramLinks", async (orig) => ({
  ...(await orig<typeof import("@/lib/db/telegramLinks")>()),
  telegramChats: async (accounts: readonly string[]) => {
    if (state.linksBroken) throw new Error("connection refused");
    return new Map(accounts.flatMap((a) => (state.links.has(a.toLowerCase()) ? [[a.toLowerCase(), state.links.get(a.toLowerCase())!] as const] : [])));
  },
}));
vi.mock("@/lib/db/reminderPrefs", async (orig) => ({
  ...(await orig<typeof import("@/lib/db/reminderPrefs")>()),
  telegramTagsOff: async (accounts: readonly string[]) => (state.offBroken ? null : new Set(accounts.filter((a) => state.off.has(a)))),
}));
vi.mock("@/lib/redis", () => ({
  getRedis: () =>
    state.redis
      ? {
          set: async (key: string, _v: unknown, opts: { nx?: boolean; ex?: number }) => {
            // the webhook's own "seen this update" mark is let through
            if (!key.startsWith("tg:board-tag:")) return "OK";
            expect(opts).toEqual({ nx: true, ex: 600 });
            if (state.pinged.has(key)) return null;
            state.pinged.set(key, 1);
            return "OK";
          },
        }
      : null,
}));
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));

const CHAT = "-5000000001";
const env = { TELEGRAM_BOT_TOKEN: "123:test", TELEGRAM_CHAT_ID: CHAT, TELEGRAM_WEBHOOK_SECRET: "hook-secret" };
const A = "0xaaa0000000000000000000000000000000000001";
const B = "0xbbb0000000000000000000000000000000000002";
const C = "0xccc0000000000000000000000000000000000003";
const D = "0xddd0000000000000000000000000000000000004";

function worldWith(rows: { address: string; value: number; amount?: number }[], more: Record<string, unknown> = {}) {
  const boards = { words: rows, letters: [], raised: [], wins: [] };
  return {
    body: {
      ok: true,
      live: true,
      boards,
      monthlyBoards: { words: [rows[0]], letters: [], raised: [], wins: [] },
      monthLabel: "November 2026",
      profiles: { [A]: { username: "wordsmith", pfpUrl: null }, [B]: { username: "@bea", pfpUrl: null } },
      ...more,
    },
  };
}

beforeEach(() => {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  Object.assign(state, { chain: true, linksBroken: false, offBroken: false, redis: true, refuseMentions: false });
  state.world = worldWith([
    { address: A, value: 42 },
    { address: B, value: 30 },
    { address: C, value: 1 },
  ]);
  state.links.clear();
  state.off.clear();
  state.pinged.clear();
  state.members.clear();
  state.sent.length = 0;
  // Telegram: getChatMember answers from `members`; a send is recorded (and may refuse tags).
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (!u.includes("api.telegram.org")) throw new Error(`unexpected fetch: ${u}`);
    if (u.includes("/getChatMember?")) {
      const id = Number(new URL(u).searchParams.get("user_id"));
      const user = state.members.get(id);
      if (!user) return new Response(JSON.stringify({ ok: false, description: "Bad Request: user not found" }), { status: 400 });
      return new Response(JSON.stringify({ ok: true, result: { status: "member", user } }));
    }
    const body = JSON.parse(String(init?.body));
    state.sent.push([u.split("/").pop()!, body]);
    const tagged = (body.entities ?? []).some((e: { type: string }) => e.type === "text_mention");
    if (state.refuseMentions && tagged) return new Response(JSON.stringify({ ok: false, description: "Bad Request: can't parse entities" }), { status: 400 });
    return new Response(JSON.stringify({ ok: true }));
  });
});

describe("which board a /leaderboard asks for", () => {
  it("reads the owner's examples, in any order and any case", async () => {
    const { parseBoardArgs } = await import("@/lib/telegramLeaderboard");
    expect(parseBoardArgs("words")).toEqual({ ok: true, board: "words", scope: "all" });
    expect(parseBoardArgs("letters")).toEqual({ ok: true, board: "letters", scope: "all" });
    expect(parseBoardArgs("all time letters")).toEqual({ ok: true, board: "letters", scope: "all" });
    expect(parseBoardArgs("month words")).toEqual({ ok: true, board: "words", scope: "month" });
    expect(parseBoardArgs("Words THIS month")).toEqual({ ok: true, board: "words", scope: "month" });
    expect(parseBoardArgs("all-time uppercase")).toEqual({ ok: true, board: "raised", scope: "all" });
    expect(parseBoardArgs("monthly jackpot")).toEqual({ ok: true, board: "wins", scope: "month" });
    expect(parseBoardArgs("caps")).toEqual({ ok: true, board: "raised", scope: "all" });
  });

  it("opens on words, all time, as the game's screen does", async () => {
    const { parseBoardArgs } = await import("@/lib/telegramLeaderboard");
    expect(parseBoardArgs("")).toEqual({ ok: true, board: "words", scope: "all" });
    expect(parseBoardArgs("month")).toEqual({ ok: true, board: "words", scope: "month" });
  });

  it("is not ok for a word it doesn't know, or two boards or two times at once", async () => {
    const { parseBoardArgs } = await import("@/lib/telegramLeaderboard");
    for (const args of ["pizza", "words please", "words letters", "month all time", "@someone", "today"]) expect(parseBoardArgs(args)).toEqual({ ok: false });
  });
});

describe("the answer's words", () => {
  it("says what the board counts, in the game's own words, with the heading in bold", async () => {
    const { boardText } = await import("@/lib/telegramLeaderboard");
    const all = boardText({ board: "words", scope: "all", rows: [{ name: { text: "wordsmith" }, value: 42 }, { name: { text: "0xccc0…0003" }, value: 1 }] });
    expect(all.text).toBe(
      [
        "🏆 Words, all time",
        "Words owned, staked or held.",
        "",
        "1. wordsmith: 42 words",
        "2. 0xccc0…0003: 1 word",
        "",
        "More: /leaderboard words, letters, uppercase, or wins, and add month for this month’s.",
      ].join("\n"),
    );
    expect(all.bold).toEqual([{ offset: 0, length: "🏆 Words, all time".length }]);
    expect(all.mentions).toEqual([]);
    const month = boardText({ board: "raised", scope: "month", monthLabel: "November 2026", rows: [{ name: { text: "ann" }, value: 1_250 }] });
    expect(month.text.split("\n").slice(0, 4)).toEqual([
      "🏆 UPPERCASE, this month",
      "Letters raised to UPPERCASE in November 2026. Resets on the 1st (UTC).",
      "",
      "1. ann: 1,250 letters",
    ]);
  });

  it("gives jackpot wins with what they paid, and says plainly when nobody is on a board", async () => {
    const { boardText } = await import("@/lib/telegramLeaderboard");
    expect(boardText({ board: "wins", scope: "all", rows: [{ name: { text: "ann" }, value: 2, amount: 1_500_000 }] }).text).toContain("1. ann: 2 wins (1.50M $WORD)");
    expect(boardText({ board: "letters", scope: "all", rows: [] }).text).toContain("Nobody’s on this board yet. You could be first.");
    expect(boardText({ board: "letters", scope: "month", rows: [] }).text).toContain("Nobody’s on this month’s board yet. You could be first.");
  });

  it("puts each tag exactly on its name, counted as Telegram counts (UTF-16)", async () => {
    const { boardText } = await import("@/lib/telegramLeaderboard");
    const r = boardText({
      board: "words",
      scope: "all",
      rows: [
        { name: { text: "@ann" }, value: 3 },
        { name: { text: "Zoë 🌸", mention: 77 }, value: 2 },
        { name: { text: "Bo", mention: 88 }, value: 1 },
      ],
    });
    expect(r.mentions.map((m) => [r.text.slice(m.offset, m.offset + m.length), m.user.id, m.type])).toEqual([
      ["Zoë 🌸", 77, "text_mention"],
      ["Bo", 88, "text_mention"],
    ]);
  });

  it("follows the house copy rules: curly apostrophes, no em dash", async () => {
    const { boardText, BOARD_USAGE } = await import("@/lib/telegramLeaderboard");
    for (const board of ["words", "letters", "raised", "wins"] as const) {
      for (const scope of ["all", "month"] as const) {
        const { text } = boardText({ board, scope, monthLabel: "November 2026", rows: [] });
        expect(text).not.toMatch(/[—']/);
      }
    }
    expect(BOARD_USAGE).not.toMatch(/[—']/);
  });

  it("names a player by their game name, never with an @, else their short address", async () => {
    const { gameName } = await import("@/lib/telegramLeaderboard");
    expect(gameName(A, { username: "wordsmith" })).toBe("wordsmith");
    expect(gameName(A, { username: "@@bea" })).toBe("bea");
    expect(gameName(A, { username: "a\u0000b\nc" })).toBe("abc");
    expect(gameName(A, null)).toBe("0xaaa0…0001");
    expect(gameName(A, { username: "" })).toBe("0xaaa0…0001");
  });
});

describe("who is tagged", () => {
  const ask = async (args: string, inGroup: boolean) => (await import("@/lib/telegramLeaderboard")).answerLeaderboard(args, { inGroup });

  it("in a private chat, nobody: every player by their game name, and the links are never read", async () => {
    state.links.set(A, 101);
    state.members.set(101, { id: 101, username: "ann" });
    state.linksBroken = true; // would throw if read
    const r = await ask("words", false);
    expect(r.mentions).toBeUndefined();
    expect(r.text).toContain("1. wordsmith: 42 words\n2. bea: 30 words\n3. 0xccc0…0003: 1 word");
    expect(state.pinged.size).toBe(0);
  });

  it("in the group, a linked player in the group: by @username (Telegram's own mention), or by first name with a tag", async () => {
    state.links.set(A, 101);
    state.links.set(B, 202);
    state.members.set(101, { id: 101, username: "ann", first_name: "Ann" });
    state.members.set(202, { id: 202, first_name: "Bea" });
    const r = await ask("words", true);
    expect(r.text).toContain("1. @ann: 42 words\n2. Bea: 30 words\n3. 0xccc0…0003: 1 word");
    expect(r.mentions).toHaveLength(1);
    const [m] = r.mentions!;
    expect([r.text.slice(m.offset, m.offset + m.length), m.user.id]).toEqual(["Bea", 202]);
  });

  it("pings a person at most once in ten minutes: in between, their Telegram name with no @ and no tag", async () => {
    state.links.set(A, 101);
    state.links.set(B, 202);
    state.members.set(101, { id: 101, username: "ann" });
    state.members.set(202, { id: 202, first_name: "Bea" });
    await ask("words", true);
    const again = await ask("month words", true);
    expect(again.text).toContain("1. ann: 42 words");
    expect(again.text).not.toContain("@");
    expect(again.mentions).toBeUndefined();
    const third = await ask("letters all time", true);
    expect(third.mentions).toBeUndefined();
  });

  it("never pings without Redis", async () => {
    state.redis = false;
    state.links.set(A, 101);
    state.members.set(101, { id: 101, username: "ann" });
    const r = await ask("words", true);
    expect(r.text).toContain("1. ann: 42 words");
    expect(r.text).not.toContain("@");
  });

  it("leaves a player at their game name when they turned tags off, or aren't in the group", async () => {
    state.links.set(A, 101);
    state.links.set(B, 202);
    state.off.add(A);
    state.members.set(101, { id: 101, username: "ann" });
    // 202 linked Telegram but never joined the group: Telegram says no such member
    const r = await ask("words", true);
    expect(r.text).toContain("1. wordsmith: 42 words\n2. bea: 30 words");
    expect(r.mentions).toBeUndefined();
    expect(state.pinged.size).toBe(0);
  });

  it("never writes an @ from a first name: '@someone' as a first name would ping someone else", async () => {
    state.links.set(B, 202);
    state.members.set(202, { id: 202, first_name: "@admin" });
    const tagged = await ask("words", true);
    expect(tagged.text).toContain("2. admin: 30 words");
    expect(tagged.mentions?.map((m) => m.user.id)).toEqual([202]);
    const quiet = await ask("words", true);
    expect(quiet.text).toContain("2. admin: 30 words");
    expect(quiet.text).not.toContain("@");
  });

  it("logs counts of what it did in the group, never a name, an address, or an id", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    state.links.set(A, 101);
    state.links.set(B, 202);
    state.links.set(C, 303);
    state.off.add(C);
    state.members.set(101, { id: 101, username: "ann" });
    // 202 linked but isn't in the group
    await ask("words", true);
    const line = log.mock.calls.map((c) => String(c[0])).find((l) => l.startsWith("[telegram] /leaderboard"));
    expect(line).toBe(
      "[telegram] /leaderboard in the group: 3 rows, 3 linked: 1 tagged, 0 named without a ping (pinged in the last 10 minutes), 1 turned tags off, 1 not in the group or unread",
    );
    expect(line).not.toMatch(/ann|101|202|0x/);
    log.mockRestore();
  });

  it("tags nobody when the links, or the choices, couldn't be read: unknown is never yes", async () => {
    state.links.set(A, 101);
    state.members.set(101, { id: 101, username: "ann" });
    state.linksBroken = true;
    expect((await ask("words", true)).text).toContain("1. wordsmith: 42 words");
    state.linksBroken = false;
    state.offBroken = true;
    expect((await ask("words", true)).text).toContain("1. wordsmith: 42 words");
    expect(state.pinged.size).toBe(0);
  });
});

describe("what the answer says when it can't give a board", () => {
  const ask = async (args: string) => (await import("@/lib/telegramLeaderboard")).answerLeaderboard(args, { inGroup: true });

  it("lists the boards for a word it doesn't know, and never repeats what was typed", async () => {
    const r = await ask("<b>pizza</b>");
    expect(r.text).toBe("I keep four boards: words, letters, uppercase, and wins, for all time or this month. Like this: /leaderboard month letters");
  });

  it("tells an unread world, an unread month, and an empty board apart", async () => {
    state.world = null;
    expect((await ask("words")).text).toBe("I can’t read the leaderboard right now. Try again in a minute.");
    state.world = worldWith([{ address: A, value: 1 }], { monthlyBoards: undefined });
    expect((await ask("month words")).text).toBe("I can’t read this month’s board right now. Try again in a minute.");
    expect((await ask("words")).text).toContain("1. wordsmith: 1 word");
    expect((await ask("letters")).text).toContain("Nobody’s on this board yet.");
  });

  it("waits for the onchain game", async () => {
    state.chain = false;
    expect((await ask("words")).text).toBe("The leaderboard opens when the game is onchain. This is practice mode.");
  });

  it("shows ten rows at most and a compact total count footer when more than ten players are ranked", async () => {
    state.world = worldWith(
      Array.from({ length: 25 }, (_, i) => ({ address: `0x${String(i).padStart(40, "0")}`, value: 100 - i })),
      { boardTotals: { words: 128, letters: 0, raised: 0, wins: 0 } },
    );
    const { text } = await ask("words");
    expect(text).toContain("\n10. ");
    expect(text).not.toContain("\n11. ");
    expect(text).toContain("\n\nTop 10 of 128 players.\n\nMore: /leaderboard");
  });

  it("omits the total count footer when every ranked player fits in the shown rows", async () => {
    const { boardText } = await import("@/lib/telegramLeaderboard");
    const r = boardText({
      board: "words",
      scope: "all",
      rows: [{ name: { text: "wordsmith" }, value: 42 }],
      total: 1,
    });
    expect(r.text).not.toContain("Top 1 of");
    const withMore = boardText({
      board: "words",
      scope: "all",
      rows: Array.from({ length: 10 }, (_, i) => ({ name: { text: `p${i + 1}` }, value: 20 - i })),
      total: 128,
    });
    expect(withMore.text).toContain("\n\nTop 10 of 128 players.\n\nMore:");
    expect(withMore.text).not.toMatch(/[—']/);
  });
});

describe("the webhook sends a leaderboard", () => {
  const typed = (text: string, chat: TgMessage["chat"] = { id: Number(CHAT), type: "supergroup" }): TgMessage => ({
    message_id: 77,
    from: { id: 5, first_name: "Cy" },
    chat,
    text,
    entities: [{ type: "bot_command", offset: 0, length: text.split(/\s/)[0].length }],
  });
  const post = (message: TgMessage, updateId: number) =>
    new Request("http://localhost/api/telegram/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "hook-secret" },
      body: JSON.stringify({ update_id: updateId, message }),
    });

  it("with its heading in bold and its tags, as a reply, in the beta group", async () => {
    state.links.set(B, 202);
    state.members.set(202, { id: 202, first_name: "Bea" });
    const { POST } = await import("@/app/api/telegram/webhook/route");
    expect((await POST(post(typed("/leaderboard words"), 1))).status).toBe(200);
    await vi.waitFor(() => expect(state.sent.length).toBe(1));
    const [method, body] = state.sent[0];
    expect(method).toBe("sendMessage");
    expect(body.reply_parameters).toEqual({ message_id: 77, allow_sending_without_reply: true });
    expect(body.entities).toEqual([
      { type: "custom_emoji", offset: 0, length: 2, custom_emoji_id: expect.stringMatching(/^\d+$/) }, // the podium over 🏆 (lib/telegramSigns)
      { type: "bold", offset: 0, length: "🏆 Words, all time".length },
      expect.objectContaining({ type: "text_mention", user: { id: 202 } }),
    ]);
  });

  it("in a private chat, with no tags at all", async () => {
    state.links.set(B, 202);
    state.members.set(202, { id: 202, first_name: "Bea" });
    const { POST } = await import("@/app/api/telegram/webhook/route");
    await POST(post(typed("/leaderboard", { id: 5, type: "private" }), 2));
    await vi.waitFor(() => expect(state.sent.length).toBe(1));
    expect(state.sent[0][1].entities).toEqual([{ type: "custom_emoji", offset: 0, length: 2, custom_emoji_id: expect.stringMatching(/^\d+$/) }, { type: "bold", offset: 0, length: "🏆 Words, all time".length }]);
    expect(String(state.sent[0][1].text)).toContain("2. bea: 30 words");
  });

  it("untagged, when Telegram refuses a tag", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    state.refuseMentions = true;
    state.links.set(B, 202);
    state.members.set(202, { id: 202, first_name: "Bea" });
    const { POST } = await import("@/app/api/telegram/webhook/route");
    await POST(post(typed("/leaderboard"), 3));
    // refused: once more without the icon (lib/telegram, which can't tell why), refused again for
    // the tag, then the same words untagged, with the icon
    await vi.waitFor(() => expect(state.sent.length).toBe(3));
    expect((state.sent[1][1].entities as { type: string }[]).map((e) => e.type)).toEqual(["bold", "text_mention"]);
    expect(state.sent[2][1].entities).toEqual([{ type: "custom_emoji", offset: 0, length: 2, custom_emoji_id: expect.stringMatching(/^\d+$/) }, { type: "bold", offset: 0, length: "🏆 Words, all time".length }]);
    expect(state.sent[2][1].text).toBe(state.sent[0][1].text);
  });
});

describe("the tag switch's place in the reminder choices", () => {
  it("is on unless stored false", () => {
    expect(tagOnIn(undefined)).toBe(true);
    expect(tagOnIn({})).toBe(true);
    expect(tagOnIn({ daily: false })).toBe(true);
    expect(tagOnIn({ [TELEGRAM_TAG_KEY]: false })).toBe(false);
    expect(tagOnIn({ [TELEGRAM_TAG_KEY]: "no" })).toBe(true);
  });

  it("a reminder saved keeps the tag choice, and the tag choice saved keeps every reminder", () => {
    const off = withTag({ daily: false, payday: true }, false);
    expect(off).toEqual({ daily: false, payday: true, [TELEGRAM_TAG_KEY]: false });
    // a reminder changed afterwards: the tag choice is kept exactly
    expect(mergeStored(off, { sold: false })).toEqual({ daily: false, payday: true, sold: false, [TELEGRAM_TAG_KEY]: false });
    // turned back on: only the default's absence is stored, and the reminders stay
    expect(withTag(off, true)).toEqual({ daily: false, payday: true });
    expect(withTag(undefined, false)).toEqual({ [TELEGRAM_TAG_KEY]: false });
  });
});
