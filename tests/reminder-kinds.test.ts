/**
 * A player's choice of reminders (lib/notify/kinds.ts, lib/db/reminderPrefs.ts): which kinds they
 * get, for every channel. The promises under test: a player who changes nothing gets what they got
 * before choices existed; a kind turned off is never sent; and choices that can't be read send
 * nothing, where a table that doesn't exist yet sends the defaults.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DIGESTED_KINDS, KIND_INFO, REMINDER_KINDS, changedFromDefaults, effectiveKinds, emailedNow, mergeStored, parseCadence, parseChoices, wantsKind } from "@/lib/notify/kinds";
import { prefsBookFrom } from "@/lib/db/reminderPrefs";

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";

describe("the kinds", () => {
  it("every kind that existed before choices did is on by default: nothing changes for a player who changes nothing", () => {
    for (const k of ["hunger", "daily", "jackpot", "sold"] as const) expect(wantsKind(undefined, k)).toBe(true);
    expect(effectiveKinds(null)).toEqual({ hunger: true, daily: true, jackpot: true, sold: true, bounty: true, payday: false, deal: false, wish: true, sets: true, letterpress: true, reveal: false });
  });

  it("a kind that comes every day starts OFF: a second daily message nobody chose gets the first one switched off", () => {
    expect(wantsKind(undefined, "payday")).toBe(false);
    expect(wantsKind(undefined, "deal")).toBe(false); // up to once a day, too
    // The one exception, on the owner's word (2026-11-30, "Own reminder, on"; decisions.md #92): the
    // wishlist alert comes only when something the player asked for is for sale, each thing once a week.
    expect(wantsKind(undefined, "wish")).toBe(true);
    expect(wantsKind({ payday: true }, "payday")).toBe(true);
    // a weekly one at most starts on
    expect(wantsKind(undefined, "bounty")).toBe(true);
    // and an opt-in is what gets stored for it
    expect(changedFromDefaults({ payday: true, bounty: true })).toEqual({ payday: true });
  });

  it("each has words for its checkbox", () => {
    for (const k of REMINDER_KINDS) {
      expect(KIND_INFO[k].label.length).toBeGreaterThan(5);
      expect(KIND_INFO[k].hint.length).toBeGreaterThan(10);
    }
  });

  it("a choice wins over the default, kind by kind", () => {
    expect(wantsKind({ daily: false }, "daily")).toBe(false);
    expect(wantsKind({ daily: false }, "hunger")).toBe(true);
    expect(effectiveKinds({ daily: false, sold: false })).toEqual({ hunger: true, daily: false, jackpot: true, sold: false, bounty: true, payday: false, deal: false, wish: true, sets: true, letterpress: true, reveal: false });
  });

  it("takes only known kinds with true or false from outside", () => {
    expect(parseChoices({ daily: false, hunger: true })).toEqual({ daily: false, hunger: true });
    // a kind from a newer build is dropped, not refused: its row must still read
    expect(parseChoices({ daily: false, someday: true })).toEqual({ daily: false });
    for (const bad of [null, undefined, "daily", 5, [], ["daily"], { daily: "no" }, { daily: 0 }, { hunger: null }]) expect(parseChoices(bad)).toBeNull();
  });

  it("stores only what differs from the defaults", () => {
    expect(changedFromDefaults({ daily: false, hunger: true, sold: true })).toEqual({ daily: false });
    expect(changedFromDefaults({ daily: true })).toEqual({});
  });
});

describe("mergeStored: what a save writes", () => {
  it("lays the change over the row, and keeps only what differs from the defaults", () => {
    expect(mergeStored({ sold: false }, { daily: false })).toEqual({ sold: false, daily: false });
    expect(mergeStored({ sold: false, daily: false }, { daily: true })).toEqual({ sold: false });
    expect(mergeStored(undefined, { hunger: true })).toEqual({});
  });

  it("keeps a kind this build doesn’t know exactly as a newer build stored it", () => {
    // mid-deploy: a newer server stored a kind this one doesn't know, and this one saves another box
    expect(mergeStored({ digest: true, daily: false }, { sold: false })).toEqual({ digest: true, daily: false, sold: false });
    expect(mergeStored({ digest: false }, { daily: true })).toEqual({ digest: false });
  });

  it("drops what was never a choice", () => {
    expect(mergeStored({ digest: "yes", daily: false }, {})).toEqual({ daily: false });
    expect(mergeStored("broken", { daily: false })).toEqual({ daily: false });
  });
});

describe("the book of everyone’s choices", () => {
  const book = prefsBookFrom([
    { account: A.toUpperCase().replace("0X", "0x"), kinds: { daily: false } },
    { account: B, kinds: { sold: false, daily: true } },
  ]);

  it("answers by account, whatever the address’s case", () => {
    expect(book.wants(A, "daily")).toBe(false);
    expect(book.wants(A, "hunger")).toBe(true);
    expect(book.wants(B, "sold")).toBe(false);
    // an account with no row follows the defaults
    expect(book.wants("0x00000000000000000000000000000000000000cc", "daily")).toBe(true);
  });

  it("lists the accounts that chose a value, to find an opt-out without scanning every player", () => {
    expect(book.chose("daily", false)).toEqual([A]);
    expect(book.chose("daily", true)).toEqual([B]);
    expect(book.chose("hunger", false)).toEqual([]);
  });

  it("a stored row that isn’t choices at all reads as no choices", () => {
    expect(prefsBookFrom([{ account: A, kinds: "broken" }]).wants(A, "daily")).toBe(true);
  });

  it("refuses everything when the choices could not be read", () => {
    const blind = prefsBookFrom([], false);
    expect(blind.known).toBe(false);
    for (const k of REMINDER_KINDS) expect(blind.wants(A, k)).toBe(false);
    expect(blind.chose("daily", false)).toEqual([]);
  });
});

describe("how often email comes", () => {
  it("a weekly digest stands in for the kinds that can come every day, and only those", () => {
    // "reveal" comes every day, so a player on the weekly email isn't emailed it (decisions.md #128)
    expect([...DIGESTED_KINDS].sort()).toEqual(["daily", "deal", "payday", "reveal", "wish"]);
    for (const k of REMINDER_KINDS) expect(emailedNow("each", k)).toBe(true);
    // these can't wait a week, or are rare and the player's own business
    for (const k of ["hunger", "jackpot", "sold", "bounty"] as const) expect(emailedNow("weekly", k)).toBe(true);
    for (const k of DIGESTED_KINDS) expect(emailedNow("weekly", k)).toBe(false);
  });

  it("takes only the two cadences from outside", () => {
    expect(parseCadence("weekly")).toBe("weekly");
    expect(parseCadence("each")).toBe("each");
    for (const bad of [null, undefined, "", "monthly", true, 7]) expect(parseCadence(bad)).toBeNull();
  });

  it("the book knows who takes the digest, and reads a null column as each one as it happens", () => {
    const book = prefsBookFrom([
      { account: A, kinds: {}, emailCadence: "weekly" },
      { account: B, kinds: { daily: false }, emailCadence: null },
    ]);
    expect(book.weekly()).toEqual([A]);
    expect(book.emailsNow(A, "daily")).toBe(false);
    expect(book.emailsNow(A, "hunger")).toBe(true);
    expect(book.emailsNow(B, "daily")).toBe(true);
    expect(book.emailsNow("0x00000000000000000000000000000000000000cc", "payday")).toBe(true);
    // unreadable: nothing is emailed, and nobody is on the digest's list
    const blind = prefsBookFrom([], false);
    expect(blind.emailsNow(A, "hunger")).toBe(false);
    expect(blind.weekly()).toEqual([]);
  });
});

describe("loadPrefs", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.doUnmock("@/lib/db/client"));
  const dbThatThrows = (err: unknown) =>
    vi.doMock("@/lib/db/client", () => ({
      getDb: () => ({
        select: () => ({
          from: async () => {
            throw err;
          },
        }),
      }),
    }));

  it("reads a missing table as the defaults: the migration hasn’t run, so nobody has chosen", async () => {
    dbThatThrows(Object.assign(new Error('relation "reminder_prefs" does not exist'), { code: "42P01" }));
    const book = await (await import("@/lib/db/reminderPrefs")).loadPrefs();
    expect(book.known).toBe(true);
    expect(book.wants(A, "hunger")).toBe(true);
  });

  it("reads any other failure as unknown, and sends nothing: someone may have turned a kind off", async () => {
    dbThatThrows(new Error("connection terminated"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const book = await (await import("@/lib/db/reminderPrefs")).loadPrefs();
    expect(book.known).toBe(false);
    expect(book.wants(A, "hunger")).toBe(false);
    quiet.mockRestore();
  });
});
