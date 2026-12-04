/**
 * The mailbox's notes (decisions.md #77, part 3; lib/inbox/notes.ts, /api/inbox/notes): what is
 * kept, what a reader is shown, and how notes join the mailbox's count. The SQL is proven on a real
 * Postgres by scripts/notes-db-check.ts.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { ALL, KEPT_KINDS, goOfLink, noteForAll, noteRowsOf, notesForReader, parseNotes } from "@/lib/inbox/notes";
import { ago, newCount, noteKey, pruneSeen, seenNow, todosOf } from "@/components/game/inbox/inbox";

const note = (id: string, body = "SPOON sold for 120 $WORD.") => ({ title: "Sold", body, notificationId: id, targetUrl: "https://lexigotchi.fun/play?go=sets" });

describe("what is kept", () => {
  it("only the kinds that are news: never sleep or today's letter (the To do says those as they are)", () => {
    expect([...KEPT_KINDS].sort()).toEqual(["bounty", "deal", "jackpot", "letterpress", "payday", "sets", "sold"]);
    expect(noteRowsOf("hunger", [{ account: "0xA", note: note("h-1") }])).toEqual([]);
    expect(noteRowsOf("daily", [{ account: "0xA", note: note("d-1") }])).toEqual([]);
  });

  it("one a player, by the sender's own id for the event, and never without one", () => {
    const rows = noteRowsOf("sold", [
      { account: "0xABC", note: note("sold-0xt-3") },
      { account: "0xDEF", note: { title: "Sold", body: "no id" } },
    ]);
    expect(rows).toEqual([{ audience: "0xabc", kind: "sold", noteId: "sold-0xt-3", title: "Sold", body: "SPOON sold for 120 $WORD.", link: "https://lexigotchi.fun/play?go=sets" }]);
  });

  it("a set's moment to everyone, by its send-once mark", () => {
    expect(noteForAll("sets", "set-3-revealed", note("ignored"))).toMatchObject({ audience: ALL, kind: "sets", noteId: "set-3-revealed" });
    expect(noteForAll("hunger", "x", note("x"))).toBeNull();
  });
});

describe("what a reader is shown", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 10, 28, h));
  const rows = [
    { id: 1, audience: "0xa", kind: "sold", title: "Sold", body: "b", link: null, at: at(1) },
    { id: 2, audience: ALL, kind: "sets", title: "A new set", body: "b", link: "https://lexigotchi.fun/play?go=sets", at: at(3) },
    { id: 3, audience: "0xa", kind: "payday", title: "Paid", body: "b", link: null, at: at(2) },
    { id: 4, audience: "0xa", kind: "not-a-kind", title: "?", body: "b", link: null, at: at(4) },
  ];

  it("newest first, and never a kind this build doesn't know", () => {
    expect(notesForReader(rows, () => true).map((n) => n.id)).toEqual([2, 3, 1]);
  });

  it("a note to everyone follows the reader's choice for its kind; their own notes were kept by it already", () => {
    expect(notesForReader(rows, (k) => k !== "sets").map((n) => n.id)).toEqual([3, 1]);
  });

  it("a link opens only a known place in the game, never the link's own text", () => {
    expect(notesForReader(rows, () => true)[0].go).toBe("sets");
    expect(goOfLink("https://evil.example/play?go=sets")).toBe("sets"); // the place, not the site: the game navigates itself
    expect(goOfLink("https://lexigotchi.fun/play?go=nowhere")).toBeNull();
    expect(goOfLink("not a url at all")).toBeNull();
    expect(goOfLink(null)).toBeNull();
  });

  it("an answer that isn't the route's is \"couldn't read\", and a bad note in it is dropped", () => {
    expect(parseNotes(null)).toBeNull();
    expect(parseNotes({ ok: false })).toBeNull();
    expect(parseNotes({ ok: true, notes: [{ id: 1, kind: "sold", title: "t", body: "b", at: "2026-11-28T00:00:00Z", go: "nowhere" }, { id: "x" }] })).toEqual([
      { id: 1, kind: "sold", face: null, title: "t", body: "b", go: null, at: "2026-11-28T00:00:00Z" },
    ]);
  });
});

describe("notes in the mailbox's count", () => {
  const base = { known: true, mail: 0, daily: false, day: "2026-11-28", words: [], unfinished: new Set<string>(), shares: 0 };
  const todos = todosOf(base)!;

  it("an unread note is new; once the mailbox is opened with it, it isn't", () => {
    const notes = [{ id: 7 }, { id: 8 }];
    expect(newCount(todos, {}, notes)).toBe(2);
    expect(newCount(todos, seenNow(todos, notes), notes)).toBe(0);
  });

  it("no count while the first read is on its way; a failed read counts the to-dos alone", () => {
    expect(newCount(todos, {}, null)).toBeNull();
    expect(newCount(todosOf({ ...base, mail: 1 }), {}, "failed")).toBe(1);
  });

  it("notes that couldn't be read keep their place in the record; a note that left the list is forgotten", () => {
    const seen = seenNow(todos, [{ id: 7 }]);
    expect(pruneSeen(seen, todos, undefined, "failed")).toBe(seen);
    expect(pruneSeen(seen, todos, undefined, null)).toBe(seen);
    expect(pruneSeen(seen, todos, undefined, [])[noteKey(7)]).toBeUndefined();
  });

  it("says when a note came", () => {
    const now = Date.UTC(2026, 10, 28, 12);
    expect(ago(new Date(now - 30_000).toISOString(), now)).toBe("just now");
    expect(ago(new Date(now - 5 * 60_000).toISOString(), now)).toBe("5 min ago");
    expect(ago(new Date(now - 60_000).toISOString(), now)).toBe("1 min ago");
    expect(ago(new Date(now - 3 * 3_600_000).toISOString(), now)).toBe("3 hours ago");
    expect(ago(new Date(now - 30 * 3_600_000).toISOString(), now)).toBe("Yesterday");
    expect(ago(new Date(now - 4 * 86_400_000).toISOString(), now)).toBe("4 days ago");
  });
});

// The route, with the database stood in for.
const readNotes = vi.fn();
const prefsOf = vi.fn();
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));
vi.mock("@/lib/db/walletLinks", () => ({ accountOf: async (w: string) => (w.toLowerCase() === "0x00000000000000000000000000000000000000bb" ? "0x00000000000000000000000000000000000000aa" : w.toLowerCase()) }));
vi.mock("@/lib/db/reminderPrefs", () => ({ prefsOf: (a: string) => prefsOf(a) }));
vi.mock("@/lib/db/gameNotes", () => ({ readNotes: (a: string[]) => readNotes(a) }));

describe("GET /api/inbox/notes", () => {
  beforeEach(() => {
    readNotes.mockReset();
    prefsOf.mockReset();
    process.env.DATABASE_URL = "postgresql://localhost/nothing";
  });
  const get = async (q: string) => {
    const { GET } = await import("@/app/api/inbox/notes/route");
    const res = await GET(new Request(`http://localhost/api/inbox/notes${q}`));
    return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
  };

  it("refuses anything that isn't a wallet", async () => {
    expect((await get("?wallet=nope")).status).toBe(400);
  });

  it("reads the wallet's ACCOUNT and everyone's, and never caches", async () => {
    readNotes.mockResolvedValue([]);
    prefsOf.mockResolvedValue({ choices: {} });
    const r = await get("?wallet=0x00000000000000000000000000000000000000BB");
    expect(readNotes).toHaveBeenCalledWith(["0x00000000000000000000000000000000000000aa", ALL]);
    expect(r.body).toEqual({ ok: true, notes: [] });
    expect(r.cache).toContain("no-store");
  });

  it("no table yet is a true empty list; a failed read is a 503, never \"no notes\"", async () => {
    readNotes.mockResolvedValue("missing");
    expect((await get("?wallet=0x00000000000000000000000000000000000000aa")).body).toEqual({ ok: true, notes: [] });
    readNotes.mockResolvedValue(null);
    const failed = await get("?wallet=0x00000000000000000000000000000000000000aa");
    expect(failed.status).toBe(503);
    expect(failed.body.ok).toBe(false);
  });

  it("leaves out a note to everyone of a kind the reader turned off", async () => {
    readNotes.mockResolvedValue([{ id: 2, audience: ALL, kind: "sets", title: "A new set", body: "b", link: null, at: new Date() }]);
    prefsOf.mockResolvedValue({ choices: { sets: false } });
    expect((await get("?wallet=0x00000000000000000000000000000000000000aa")).body.notes).toEqual([]);
    prefsOf.mockRejectedValue(new Error("down"));
    // unreadable choices: the kind's default (sets is on by default)
    expect((await get("?wallet=0x00000000000000000000000000000000000000aa")).body.notes).toHaveLength(1);
  });
});
