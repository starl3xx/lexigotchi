/**
 * "Today’s word is out" (lib/notify/templates `wordRevealed`, /api/cron/reveal-ping; decisions.md
 * #128): an opt-in ping, once a day, that names the pot or the winner. The guards are the point:
 * only players who turned it on, once a day, never a held word, never before the reveal, and the
 * winner isn't told twice.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "@/lib/notify/limits";
import { KIND_INFO } from "@/lib/notify/kinds";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532"); // the Sepolia registry has a deployed suite

const recap = vi.hoisted(() => ({ next: null as unknown }));
vi.mock("@/lib/telegramRecap", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegramRecap")>()),
  readRecap: async () => recap.next,
}));

const marks = vi.hoisted(() => ({ claim: "claimed" as "claimed" | "taken" | "unavailable", has: false as boolean | null, log: [] as string[] }));
vi.mock("@/lib/db/reminderMarks", () => ({
  claimMark: async (account: string, kind: string, mark: string) => {
    marks.log.push(`claim ${account} ${kind} ${mark}`);
    return marks.claim;
  },
  hasMark: async (account: string, kind: string, mark: string) => {
    marks.log.push(`has ${account} ${kind} ${mark}`);
    return marks.has;
  },
  releaseMark: async () => {},
}));

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";
const prefs = vi.hoisted(() => ({ known: true, optedIn: [] as string[] }));
vi.mock("@/lib/db/reminderPrefs", () => ({
  loadPrefs: async () => ({ known: prefs.known, chose: (kind: string, on: boolean) => (kind === "reveal" && on ? prefs.optedIn : []), wants: () => true, emailsNow: () => true, weekly: () => [] }),
}));

const told = vi.hoisted(() => ({ kind: "", notes: [] as { account: string; note: { title: string; body: string; notificationId?: string } }[] }));
vi.mock("@/lib/notify/players", () => ({
  notifyPlayers: async (kind: string, build: (accountOf: (a: string) => string) => typeof told.notes) => {
    told.kind = kind;
    // B's account is A's: linked wallets are one player
    told.notes = [...build((a) => (a.toLowerCase() === B ? A : a.toLowerCase()))];
    return told.notes.length ? { players: told.notes.length, farcaster: told.notes.length, browsers: 0, unreached: 0, emailed: 0 } : null;
  },
}));

const { wordRevealed } = await import("@/lib/notify/templates");

describe("the ping's words", () => {
  it("has a fixed title, names the day's word and the pot, opens the Jackpot page, and is once a day by its id", () => {
    const n = wordRevealed({ word: "CRANE", winner: null }, 221_650_000, "$WORD", 20_792);
    expect(n).toEqual({
      title: "Today’s word is out",
      body: "CRANE. Nobody held it staked and awake, so the jackpot rolled over. It’s now 221.65M $WORD.",
      targetUrl: expect.stringMatching(/\/play\?go=jackpot$/),
      notificationId: "reveal-20792",
    });
  });

  it("names the winner by their game name, never with an @, and what the next jackpot starts at", () => {
    const n = wordRevealed({ word: "CRANE", winner: { name: "ann", amount: 221_650_000 } }, 5_000_000, "test $WORD", 1);
    expect(n.body).toBe("CRANE: won by ann, 221.65M test $WORD. The next jackpot starts at 5.00M test $WORD.");
  });

  it("strips an @ from a winner's name, so no channel reads it as a mention (Bugbot on #587)", () => {
    expect(wordRevealed({ word: "CRANE", winner: { name: "@ann", amount: 5 } }, null, "$WORD", 1).body).toBe("CRANE: won by ann, 5 $WORD.");
    expect(wordRevealed({ word: "CRANE", winner: { name: "@", amount: 5 } }, null, "$WORD", 1).body).toBe("CRANE: won by a player, 5 $WORD.");
  });

  it("names no word on a day whose word is held back in a set, and leaves an unread pot out", () => {
    expect(wordRevealed({ word: null, winner: null, held: true }, 221_650_000, "$WORD", 1).body).toBe("Today’s word is part of an upcoming themed set, so the jackpot rolled over. It’s now 221.65M $WORD.");
    expect(wordRevealed({ word: "CRANE", winner: null }, null, "$WORD", 1).body).toBe("CRANE. Nobody held it staked and awake, so the jackpot rolled over.");
  });

  it("fits every published limit, at the longest name and the biggest amounts, dropping the next jackpot first", () => {
    const name = "a".repeat(64);
    const cases = [
      wordRevealed({ word: "CRANE", winner: { name, amount: 999_999_999_999 } }, 999_999_999_999, "test $WORD", 99_999),
      wordRevealed({ word: "CRANE", winner: null }, 999_999_999_999, "test $WORD", 99_999),
      wordRevealed({ word: null, winner: null, held: true }, 999_999_999_999, "test $WORD", 99_999),
    ];
    for (const n of cases) {
      expect(n.title.length).toBeLessThanOrEqual(LIMITS.title);
      expect(n.body.length).toBeLessThanOrEqual(LIMITS.body);
      expect(n.body).not.toMatch(/—|'|\$\d|@|draw\b|hungry|fed\b/);
    }
    expect(cases[0].body).not.toContain("next jackpot");
  });

  it("starts off: it comes every day", () => {
    expect(KIND_INFO.reveal.on).toBe(false);
  });
});

describe("the route", () => {
  const call = (auth: string | null = "Bearer s3cret") => new Request("http://localhost/api/cron/reveal-ping", { headers: auth ? { authorization: auth } : {} });
  const ready = (draw: object) => ({ ok: true, day: 20_792, facts: { draw, pot: 221_650_000, made: [], newTheme: null } });

  async function run(auth?: string | null) {
    const quiet = [console.error, console.log] as const;
    console.error = console.log = () => {};
    try {
      const { GET } = await import("@/app/api/cron/reveal-ping/route");
      const res = await GET(call(auth));
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    } finally {
      [console.error, console.log] = quiet;
    }
  }

  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("REVEAL_PINGS", "");
    recap.next = ready({ word: "CRANE", winner: null });
    marks.claim = "claimed";
    marks.has = false;
    marks.log = [];
    prefs.known = true;
    prefs.optedIn = [A, "0x00000000000000000000000000000000000000cc"];
    told.kind = "";
    told.notes = [];
  });

  it("tells only the players who turned it on, once the day's mark is claimed", async () => {
    expect(await run()).toMatchObject({ status: 200, body: { ok: true, told: 20_792, players: 2 } });
    expect(marks.log).toContain("claim all reveal 20792");
    expect(told.kind).toBe("reveal");
    expect(told.notes.map((n) => n.account)).toEqual([A, "0x00000000000000000000000000000000000000cc"]);
    expect(told.notes[0].note).toMatchObject({ title: "Today’s word is out", notificationId: "reveal-20792" });
    expect(told.notes[0].note.body).toContain("test $WORD");
  });

  it("leaves out the winner, who hears that they won, through any wallet of theirs", async () => {
    recap.next = ready({ word: "CRANE", winner: { name: "ann", amount: 5, address: B } });
    await run();
    expect(told.notes.map((n) => n.account)).toEqual(["0x00000000000000000000000000000000000000cc"]);
    expect(told.notes[0].note.body).toContain("won by ann");
  });

  it("refuses a caller without the cron secret, and never sends outside production or when muted", async () => {
    expect((await run("Bearer wrong")).status).toBe(401);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await run()).body).toMatchObject({ skipped: "not_production" });
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("REVEAL_PINGS", "off");
    expect((await run()).body).toMatchObject({ skipped: "off" });
    expect(marks.log).toEqual([]);
    expect(told.notes).toEqual([]);
  });

  it("reads nothing once today is told, or when that can't be told", async () => {
    for (const has of [true, null]) {
      marks.has = has;
      recap.next = null; // would throw if read
      expect((await run()).body).toMatchObject({ skipped: "done" });
    }
    expect(told.notes).toEqual([]);
  });

  it("waits for the reveal and its word, and tells nobody when the choices can't be read, claiming nothing", async () => {
    recap.next = { ok: false, why: "draw_not_done" };
    expect((await run()).body).toMatchObject({ skipped: "draw_not_done" });
    recap.next = ready({ word: null, winner: null });
    expect((await run()).body).toMatchObject({ skipped: "word_unread" });
    recap.next = ready({ word: "CRANE", winner: null });
    prefs.known = false;
    expect((await run()).body).toMatchObject({ skipped: "choices_unread" });
    expect(marks.log.some((l) => l.startsWith("claim"))).toBe(false);
    expect(told.notes).toEqual([]);
  });

  it("names no word on a held day", async () => {
    recap.next = ready({ word: null, winner: null, held: true });
    await run();
    expect(told.notes[0].note.body).toMatch(/^Today’s word is part of an upcoming themed set/);
  });

  it("tells once: a taken mark tells nobody", async () => {
    marks.claim = "taken";
    expect((await run()).body).toMatchObject({ skipped: "already_told" });
    expect(told.notes).toEqual([]);
  });
});
