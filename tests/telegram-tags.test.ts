/**
 * The bot's one tag rule (lib/telegramTags, decisions.md #91 and #116): who may be tagged in the
 * game's Telegram group. The leaderboard's tests run it through `/leaderboard`; these hold what the
 * Mythic post adds: a claim names whichever wallet of a profile made the word, and the link and the
 * switch are kept by the profile's account.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const MAIN = "0x1111111111111111111111111111111111111111";
const SECOND = "0x2222222222222222222222222222222222222222";
const STRANGER = "0x3333333333333333333333333333333333333333";

const db = vi.hoisted(() => ({
  accounts: new Map<string, string>(),
  accountsDown: false,
  chats: new Map<string, number>(),
  off: new Set<string>() as Set<string> | null,
  asked: { chats: [] as string[], off: [] as string[] },
}));
vi.mock("@/lib/db/walletLinks", () => ({
  accountsOf: async (addresses: string[]) => {
    const out = new Map(addresses.map((a) => [a.toLowerCase(), a.toLowerCase()]));
    // accountsOf never throws: a failed read maps every wallet to itself
    if (!db.accountsDown) for (const [w, a] of db.accounts) if (out.has(w)) out.set(w, a);
    return out;
  },
}));
vi.mock("@/lib/db/telegramLinks", () => ({
  telegramChats: async (accounts: string[]) => {
    db.asked.chats = accounts;
    return new Map(accounts.filter((a) => db.chats.has(a)).map((a) => [a, db.chats.get(a)!]));
  },
}));
vi.mock("@/lib/db/reminderPrefs", () => ({
  telegramTagsOff: async (accounts: string[]) => {
    db.asked.off = accounts;
    return db.off === null ? null : new Set(accounts.filter((a) => db.off!.has(a)));
  },
}));
vi.mock("@/lib/telegram", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegram")>()),
  groupMember: async (id: number) => ({ member: true, user: { id, first_name: "Ann" } }),
}));

describe("who the bot may tag", () => {
  beforeEach(() => {
    db.accounts = new Map([[SECOND, MAIN]]); // SECOND is linked into MAIN's profile
    db.accountsDown = false;
    db.chats = new Map([[MAIN, 7]]); // the profile linked Telegram, kept by its account
    db.off = new Set();
  });

  it("reads a profile's second wallet as its account: tagged where the profile linked Telegram", async () => {
    const { tagStates } = await import("@/lib/telegramTags");
    const read = await tagStates([SECOND, MAIN, STRANGER]);
    expect(read).toEqual({ ok: true, linked: 1, each: [{ id: 7, user: { id: 7, first_name: "Ann" } }, { id: 7, user: { id: 7, first_name: "Ann" } }, "unlinked"] });
    expect(db.asked.chats).toEqual([MAIN, MAIN, STRANGER]);
  });

  it("honours the profile's switch for every one of its wallets", async () => {
    const { tagStates } = await import("@/lib/telegramTags");
    db.off = new Set([MAIN]);
    expect(await tagStates([SECOND])).toEqual({ ok: true, linked: 1, each: ["off"] });
    expect(db.asked.off).toEqual([MAIN]);
  });

  it("never tags on a failed read: unread choices tag nobody, and an unread account is no link", async () => {
    const { tagStates } = await import("@/lib/telegramTags");
    db.off = null;
    expect(await tagStates([SECOND])).toEqual({ ok: false, why: "choices", linked: 1 });
    db.off = new Set([MAIN]);
    // the account can't be read: the wallet is read as itself, which finds no link (never the switch's miss)
    db.accountsDown = true;
    expect(await tagStates([SECOND])).toEqual({ ok: true, linked: 0, each: ["unlinked"] });
  });
});
