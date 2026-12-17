/**
 * The game's icons in the bot's messages (lib/telegramSigns): every kind's emoji is an icon or
 * stays plain for a reason, every icon is in the pack with an id, only the emoji a message opens
 * with is covered, and an icon never costs a message.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import pack from "../config/telegram-emoji.json";
import { MYTHICS } from "@/lib/ranking";
import { TELEGRAM_EMOJI, telegramMessage } from "@/lib/notify/telegram";
import { NO_COLLAB } from "@/lib/rarity";
import { sendMessage, sendPhoto } from "@/lib/telegram";
import { alertPost } from "@/lib/telegramAlerts";
import { boardText } from "@/lib/telegramLeaderboard";
import { EMOJI, fileOf } from "@/lib/telegramPacks";
import { recapPost } from "@/lib/telegramRecap";
import { PLAIN, SIGN_ICONS, signOf } from "@/lib/telegramSigns";
import { salePost } from "@/lib/telegramSales";
import { buyPost, movePost } from "@/lib/telegramWord";

// The sends below lay a stand-in id, so they don't wait on the pack's upload; the pack's own ids
// are read straight from the file.
vi.mock("@/lib/telegramSigns", async (orig) => {
  const real = await orig<typeof import("@/lib/telegramSigns")>();
  return { ...real, signOf: (text: string, ids: Record<string, string | undefined> = { "icon-wake": "99" }) => real.signOf(text, ids) };
});

const ids: Record<string, string | undefined> = pack.ids;
/** The emoji a text opens with: one grapheme. */
const opening = (text: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)][0].segment;

/** Every heading the bot writes itself, as it writes it. */
const HEADINGS: Record<string, string> = {
  ...Object.fromEntries(Object.keys(TELEGRAM_EMOJI).map((kind) => [`reminder ${kind}`, telegramMessage(kind as keyof typeof TELEGRAM_EMOJI, { title: "T", body: "B" }).text])),
  recap: recapPost({ draw: { word: "CRANE", winner: null }, pot: 1, made: [], newTheme: null }).text,
  mythic: alertPost({ word: MYTHICS[0], upper: [false, false, false, false, false] }, "ann", NO_COLLAB, null).text,
  "word up": movePost({ change: 0.12, since: 86400, packNow: 1, packThen: 2, testnet: true }).text,
  "word down": movePost({ change: -0.12, since: 86400, packNow: 2, packThen: 1, testnet: true }).text,
  "big buy": buyPost({ word: 1_000_000, eth: 0.02 }).text,
  "market sale": salePost({ words: [{ word: "CRANE", amount: 1 }], letters: [] }, { tierOf: null, testnet: true }).text,
  leaderboard: boardText({ board: "words", scope: "all", rows: [{ name: { text: "ann" }, value: 1 }] }).text,
};

describe("the game's icons in the bot's messages", () => {
  it("cover every heading's emoji, or leave it plain for a stated reason", () => {
    for (const [what, text] of Object.entries(HEADINGS)) {
      const emoji = opening(text);
      expect(emoji in SIGN_ICONS || emoji in PLAIN, `${what} opens with ${emoji}`).toBe(true);
    }
  });

  it("are icons in the emoji pack, each with the id the upload recorded", () => {
    const items = new Set(EMOJI.map(fileOf));
    for (const [emoji, item] of Object.entries(SIGN_ICONS)) {
      expect(items.has(item), `${emoji} → ${item}`).toBe(true);
      expect(/^\d+$/.test(ids[item] ?? ""), `${item} has no id yet: run the pack's upload (npm run telegram:stickers -- --upload)`).toBe(true);
    }
  });

  it("match the uploaded pack's order, so an id belongs to the item at its place", () => {
    const uploaded = Object.keys(ids);
    expect(uploaded).toEqual(EMOJI.slice(0, uploaded.length).map(fileOf));
  });

  it("cover only the emoji a message opens with, measured in UTF-16 as Telegram counts", () => {
    const fake = { "icon-pack": "1", "icon-market": "2", "icon-wake": "3" };
    expect(signOf("✉️ Your free letter is here", fake)).toEqual([{ type: "custom_emoji", offset: 0, length: 2, custom_emoji_id: "1" }]);
    expect(signOf("🏷️ Your word sold", fake)).toEqual([{ type: "custom_emoji", offset: 0, length: 3, custom_emoji_id: "2" }]);
    expect(signOf("⏰ Time to wake your words", fake)[0].length).toBe(1);
    expect(signOf("Your word sold 🏷️", fake)).toEqual([]);
    expect(signOf("📈 $WORD is up", fake)).toEqual([]); // kept plain
    // no id yet: the plain emoji stays
    expect(signOf("🎉 You won the jackpot", fake)).toEqual([]);
  });
});

describe("a send with the icon", () => {
  const calls: { url: string; body: unknown }[] = [];
  afterEach(() => {
    vi.unstubAllGlobals();
    calls.length = 0;
  });
  /** A Telegram that answers each call in turn. */
  const telegram = (...answers: (object | Error)[]) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        const body = init.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(String(init.body));
        calls.push({ url, body });
        const a = answers.shift() ?? { ok: true, result: {} };
        if (a instanceof Error) throw a;
        return new Response(JSON.stringify(a));
      }),
    );
  const text = "⏰ Your words are getting sleepy\nWake them.";
  const bold = [{ offset: 2, length: 29 }];
  const iconOf = () => signOf(text)[0];
  const entities = (i: number) => (calls[i].body as { entities?: { type: string }[] }).entities ?? [];

  it("lays the icon over the opening emoji, beside the bold", async () => {
    telegram({ ok: true, result: {} });
    await sendMessage(1, text, { bold, sign: true }, "T");
    expect(calls).toHaveLength(1);
    expect(entities(0)).toEqual([iconOf(), { type: "bold", ...bold[0] }]);
  });

  it("is sent once more without the icon when Telegram refuses it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    telegram({ ok: false, description: "Bad Request: custom emoji not allowed" }, { ok: true, result: {} });
    await sendMessage(1, text, { bold, sign: true }, "T");
    expect(calls).toHaveLength(2);
    expect(entities(1)).toEqual([{ type: "bold", ...bold[0] }]);
  });

  it("is never sent twice after a timeout or a server error: the first may have arrived", async () => {
    telegram(new Error("The operation was aborted due to timeout"));
    await expect(sendMessage(1, text, { sign: true }, "T")).rejects.toThrow(/timeout/);
    expect(calls).toHaveLength(1);
    telegram({ ok: false, description: "Internal Server Error" });
    await expect(sendMessage(1, text, { sign: true }, "T")).rejects.toThrow(/Internal/);
    expect(calls).toHaveLength(2);
  });

  it("is never asked for: no icon without `sign`, as the console's Broadcast sends", async () => {
    telegram({ ok: true, result: {} });
    await sendMessage(1, text, {}, "T");
    expect(calls[0].body).not.toHaveProperty("entities");
  });

  it("goes in a picture's caption too", async () => {
    telegram({ ok: true, result: {} });
    await sendPhoto(1, new Blob(["png"]), text, { sign: true }, "T");
    expect(JSON.parse((calls[0].body as { caption_entities: string }).caption_entities)).toEqual([iconOf()]);
  });
});
