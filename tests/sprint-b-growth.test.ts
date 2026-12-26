/**
 * Sprint B acquisition tests:
 * 1. Gasless onboarding sponsorship wiring (`ChainGameProvider.tsx` + `MintScreen.tsx`).
 * 2. Telegram Inline Mode (`src/lib/telegramInline.ts`) & webhook `inline_query` + multi-chat isolation.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WORDS } from "@/lib/dictionary";
import { heldLine } from "@/lib/sets/copy";
import { OFFER_UNREAD } from "@/lib/telegramCommands";
import type { WordAvailability } from "@/lib/wordAvailability";

const hoisted = vi.hoisted(() => ({
  held: new Set<string>(),
  offeredKnown: true,
  availability: null as WordAvailability | null,
  allowRate: true,
  allowKinds: [] as string[],
}));

vi.mock("@/lib/raritySoon", async (orig) => {
  const real = await orig<typeof import("@/lib/raritySoon")>();
  const { WORDS: ALL } = await import("@/lib/dictionary");
  return {
    ...real,
    offeredSoon: async () => (hoisted.offeredKnown ? new Set(ALL.filter((w) => !hoisted.held.has(w))) : null),
    collabSoon: async () => new Map(),
  };
});

vi.mock("@/lib/wordAvailabilityServer", () => ({
  readWordAvailability: async () => hoisted.availability,
}));

vi.mock("@/lib/ratelimit", () => ({
  allow: async (kind: string) => {
    hoisted.allowKinds.push(kind);
    return hoisted.allowRate;
  },
}));

const { buildInlineWordResult, inlineResultsFor } = await import("@/lib/telegramInline");
const { POST: telegramWebhook } = await import("@/app/api/telegram/webhook/route");

beforeEach(() => {
  hoisted.held = new Set();
  hoisted.offeredKnown = true;
  hoisted.availability = null;
  hoisted.allowRate = true;
  hoisted.allowKinds = [];
});

describe("Sprint B gasless onboarding wiring", () => {
  it("sponsors free pack, free daily, fallback wallet reveal, word claim, staking, and daily free wakes in ChainGameProvider", () => {
    const src = readFileSync("src/components/game/ChainGameProvider.tsx", "utf8");
    // Free daily, free pack, and wallet reveal fallback pass sponsored: true
    expect(src).toMatch(/run\("Daily", calls, \{ settles: true, sponsored: true,/);
    expect(src).toMatch(/run\(\s*"Pack",[\s\S]{0,300}\{ settles: true, sponsored: true,/);
    expect(src).toMatch(/run\("Reveal", \(\) => revealCalls\([\s\S]{0,120}\{ sponsored: true \}/);
    // Word claim passes sponsored: true; stake sponsors staking only (not unstake)
    expect(src).toMatch(/`Claim \$\{word\}`[\s\S]{0,600}\{ sponsored: true \}/);
    const toggleBlock = src.slice(src.indexOf("toggleStake:"), src.indexOf("feed:"));
    expect(toggleBlock).toContain("{ sponsored: staking }");
    // Free wakes (voucher present) pass sponsored: Boolean(voucher)
    expect(src).toMatch(/`Wake \$\{word\}`[\s\S]{0,700}\{ sponsored: Boolean\(voucher\) \}/);
    expect(src).toMatch(/"Wake all"[\s\S]{0,700}\{ sponsored: Boolean\(voucher\) \}/);
  });

  it("updates MintScreen zero-ETH note honestly when Paymaster is enabled", () => {
    const mint = readFileSync("src/components/game/screens/MintScreen.tsx", "utf8");
    expect(mint).toContain('process.env.NEXT_PUBLIC_PAYMASTER_ENABLED === "1"');
    expect(mint).toContain("gas is covered on smart wallets");
  });
});

describe("Telegram Inline Mode (@lexigotchi_bot <query>)", () => {
  it("builds article results with large-media /s/ link previews for Unclaimed, For sale, and Owned words cleanly", () => {
    const unclaimed = buildInlineWordResult({
      word: "CRANE",
      tier: "Common",
      availability: { state: "unclaimed" },
    });
    expect(unclaimed.type).toBe("article");
    if (unclaimed.type === "article") {
      expect(unclaimed.input_message_content.link_preview_options).toEqual({
        is_disabled: false,
        url: "https://lexigotchi.fun/s/CRANE",
        prefer_large_media: true,
        show_above_text: true,
      });
      expect(unclaimed.input_message_content.message_text).toContain("Unclaimed: nobody owns CRANE yet.");
      expect(unclaimed.reply_markup?.inline_keyboard[0][0]).toEqual({
        text: "Claim CRANE",
        url: "https://lexigotchi.fun/play?word=CRANE",
      });
    }

    const forSale = buildInlineWordResult({
      word: "JAZZY",
      tier: "Mythic",
      availability: {
        state: "owned",
        ownerLabel: "@alice",
        collectorSlug: "0x00000000000000000000000000000000000000aa",
        number: 4,
        salePriceWord: 4_500_000,
      },
    });
    expect(forSale.type).toBe("article");
    if (forSale.type === "article") {
      expect(forSale.input_message_content.message_text).toContain("For sale on the Market for 4.50M $WORD.");
      expect(forSale.reply_markup?.inline_keyboard[0][0].text).toBe("See JAZZY on the Market");
      expect(forSale.input_message_content.message_text).not.toContain("@");
    }

    const owned = buildInlineWordResult({
      word: "PIXEL",
      tier: "Rare",
      availability: {
        state: "owned",
        ownerLabel: "@mabel",
        collectorSlug: "0x00000000000000000000000000000000000000bb",
        number: 12,
        salePriceWord: null,
      },
    });
    expect(owned.type).toBe("article");
    if (owned.type === "article") {
      expect(owned.input_message_content.message_text).toContain("Owned by mabel. One of one on Base.");
      // Never write "@" before a player name in Telegram
      expect(owned.input_message_content.message_text).not.toContain("@");
      expect(owned.input_message_content.message_text).not.toMatch(/—/);
    }
  });

  it("never leaks held-back words or guesses when offered words cannot be read", async () => {
    const heldWord = WORDS[0];
    hoisted.held = new Set([heldWord]);
    hoisted.availability = { state: "unclaimed" };

    const heldRes = await inlineResultsFor(heldWord.toLowerCase());
    expect(heldRes).toHaveLength(1);
    expect(heldRes[0].type).toBe("article");
    if (heldRes[0].type === "article") {
      expect(heldRes[0].input_message_content.message_text).toBe(heldLine(heldWord));
    }

    // Prefix search excludes held words too
    const prefixRes = await inlineResultsFor(heldWord.slice(0, 4));
    expect(prefixRes.every((r) => r.id !== `prefix-${heldWord}`)).toBe(true);

    // Unread offered words never guess
    hoisted.offeredKnown = false;
    const unreadRes = await inlineResultsFor("CRANE");
    expect(unreadRes).toHaveLength(1);
    expect(unreadRes[0].type).toBe("article");
    if (unreadRes[0].type === "article") {
      expect(unreadRes[0].input_message_content.message_text).toBe(OFFER_UNREAD);
    }
  });

  it("handles empty, partial prefix, non-word, and malformed inline queries cleanly", async () => {
    const empty = await inlineResultsFor("");
    expect(empty.map((r) => r.id)).toEqual(["play", "check"]);

    const prefix = await inlineResultsFor("cra");
    expect(prefix.length).toBeGreaterThan(0);
    expect(prefix.every((r) => r.type === "article")).toBe(true);

    const nonWord = await inlineResultsFor("zzzzz");
    expect(nonWord).toHaveLength(1);
    expect(nonWord[0].type).toBe("article");
    expect(nonWord[0].title).toContain("isn’t in the dictionary");

    const bad = await inlineResultsFor("https://spam.example");
    expect(bad).toHaveLength(1);
    expect(bad[0].id).toBe("bad-query");
    if (bad[0].type === "article") {
      expect(bad[0].input_message_content.message_text).not.toContain("spam.example");
    }
  });

  it("webhook answers inline_query updates, ignores bots, and clears spinner on rate limit", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:test");
    vi.stubEnv("TELEGRAM_CHAT_ID", "-5000000001");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "hook-secret");
    hoisted.availability = { state: "unclaimed" };

    const calls: { method: string; body: Record<string, unknown> }[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push({ method: u.split("/").pop()!, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
    }) as typeof fetch;

    const post = (body: unknown) =>
      new Request("http://localhost/api/telegram/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "hook-secret" },
        body: JSON.stringify(body),
      });

    try {
      const res = await telegramWebhook(
        post({
          update_id: 9001,
          inline_query: { id: "iq-1", from: { id: 42, first_name: "Ann" }, query: "crane" },
        }),
      );
      expect(res.status).toBe(200);
      await vi.waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0].method).toBe("answerInlineQuery");
      expect(calls[0].body.inline_query_id).toBe("iq-1");
      expect(hoisted.allowKinds).toContain("telegram-inline");
      expect(hoisted.allowKinds).not.toContain("telegram");
      const results = calls[0].body.results as { type: string; id: string }[];
      expect(results[0]).toMatchObject({ type: "article", id: "word-CRANE" });

      // Bot inline query is ignored
      await telegramWebhook(
        post({
          update_id: 9002,
          inline_query: { id: "iq-bot", from: { id: 99, is_bot: true }, query: "crane" },
        }),
      );
      await new Promise((r) => setTimeout(r, 40));
      expect(calls).toHaveLength(1);

      // Rate-limited user gets empty results so Telegram clears the spinner cleanly
      hoisted.allowRate = false;
      await telegramWebhook(
        post({
          update_id: 9003,
          inline_query: { id: "iq-limit", from: { id: 42, first_name: "Ann" }, query: "crane" },
        }),
      );
      await vi.waitFor(() => expect(calls).toHaveLength(2));
      expect(calls[1].body).toMatchObject({ inline_query_id: "iq-limit", results: [] });

      // External group /help works (omits /bug, includes play link); external /bug stays silent
      hoisted.allowRate = true;
      await telegramWebhook(
        post({
          update_id: 9004,
          message: {
            message_id: 10,
            chat: { id: -9999999, type: "supergroup" },
            from: { id: 77, first_name: "Sam" },
            text: "/help",
            entities: [{ type: "bot_command", offset: 0, length: 5 }],
          },
        }),
      );
      await vi.waitFor(() => expect(calls).toHaveLength(3));
      expect(calls[2].method).toBe("sendMessage");
      expect(String(calls[2].body.text)).toContain("lexigotchi.fun/play");
      expect(String(calls[2].body.text)).not.toContain("/bug");

      await telegramWebhook(
        post({
          update_id: 9005,
          message: {
            message_id: 11,
            chat: { id: -9999999, type: "supergroup" },
            from: { id: 77, first_name: "Sam" },
            text: "/bug test report",
            entities: [{ type: "bot_command", offset: 0, length: 4 }],
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 40));
      expect(calls).toHaveLength(3);
    } finally {
      globalThis.fetch = realFetch;
      vi.unstubAllEnvs();
    }
  });
});
