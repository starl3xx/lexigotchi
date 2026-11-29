/**
 * Sending to every mailbox, and gifts (decisions.md #77, part 4; lib/inbox/gifts.ts, the console's
 * `/api/admin/inbox`, `/api/inbox/gifts`). The owner, 2026-11-28: "I can send notifications to
 * everyone ... send every active player a new free face for their cards". The SQL is proven on a
 * real Postgres by scripts/gifts-db-check.ts.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { BODY_MAX, TITLE_MAX, giftableFaces, mailingOf, mailingProblem, noteIdOf } from "@/lib/inbox/gifts";
import { ALL, notesForReader, parseNotes } from "@/lib/inbox/notes";
import { newCount, noteKey, openedKey, pruneSeen, seenNow, todosOf } from "@/components/game/inbox/inbox";
import { sceneSale, shopSceneOffer } from "@/lib/shop/scenes";
import { shopScenesFrom } from "@/components/game/useShop";

const listed = new Set(["space"]);

describe("what can be sent", () => {
  it("a face the Shop sells but doesn't list can be given; a listed one (Outer Space, a limited edition) can't", () => {
    const faces = giftableFaces(listed);
    expect(faces.map((f) => [f.id, f.giftable])).toEqual([
      ["bookshelf", true],
      ["space", false],
    ]);
    expect(faces[1].why).toMatch(/listed in the Shop/);
    // and never a free face: everyone has those already
    expect(faces.map((f) => f.id)).not.toContain("stock");
  });

  it("needs an id, a title, and words, within their lengths", () => {
    const ok = { sendId: "send-0001", title: "A new face", body: "For you." };
    expect(mailingProblem(ok, listed)).toBeNull();
    expect(mailingProblem({ ...ok, sendId: "x" }, listed)).toMatch(/no id/);
    expect(mailingProblem({ ...ok, title: "  " }, listed)).toMatch(/title/);
    expect(mailingProblem({ ...ok, title: "x".repeat(TITLE_MAX + 1) }, listed)).toMatch(/at most/);
    expect(mailingProblem({ ...ok, body: "" }, listed)).toMatch(/Say something/);
    expect(mailingProblem({ ...ok, body: "x".repeat(BODY_MAX + 1) }, listed)).toMatch(/at most/);
  });

  it("refuses a face it can't give: a listed one, a free one, anything else", () => {
    const ok = { sendId: "send-0001", title: "A new face", body: "For you." };
    expect(mailingProblem({ ...ok, face: "bookshelf" }, listed)).toBeNull();
    expect(mailingProblem({ ...ok, face: "space" }, listed)).toMatch(/listed in the Shop/);
    expect(mailingProblem({ ...ok, face: "stock" }, listed)).toMatch(/isn't a card face the game can give/);
    expect(mailingProblem({ ...ok, face: "<script>" }, listed)).toMatch(/isn't a card face/);
  });

  it("is sent once: the note's id is the send's", () => {
    expect(noteIdOf("send-0001")).toBe("mail-send-0001");
    expect(mailingOf({ sendId: "send-0001", title: " Hi ", body: " There ", face: "bookshelf" })).toEqual({ sendId: "send-0001", title: "Hi", body: "There", face: "bookshelf" });
    expect(mailingOf({ sendId: "send-0001", title: "Hi", body: "There", face: "nope" }).face).toBeNull();
  });
});

describe("in the mail", () => {
  const at = new Date(Date.UTC(2026, 10, 28, 12));
  it("a gift carries its face; the owner's note to everyone shows whatever the reader's choices", () => {
    const shown = notesForReader(
      [
        { id: 1, audience: "0xa", kind: "gift", title: "A new face", body: "For you.", link: null, at, attach: { face: "bookshelf" } },
        { id: 2, audience: ALL, kind: "news", title: "Hello", body: "To everyone.", link: null, at },
      ],
      () => false, // every reminder kind turned off: still shown, these aren't reminders
    );
    expect(shown.map((n) => [n.id, n.kind, n.face])).toEqual([
      [2, "news", null],
      [1, "gift", "bookshelf"],
    ]);
  });

  it("a gift with no face the game can show is no gift", () => {
    expect(parseNotes({ ok: true, notes: [{ id: 1, kind: "gift", title: "t", body: "b", at: "2026-11-28T00:00:00Z", face: "nope" }] })).toEqual([]);
    expect(parseNotes({ ok: true, notes: [{ id: 1, kind: "gift", title: "t", body: "b", at: "2026-11-28T00:00:00Z", face: "bookshelf" }] })).toEqual([
      { id: 1, kind: "gift", face: "bookshelf", title: "t", body: "b", go: null, at: "2026-11-28T00:00:00Z" },
    ]);
  });

  it("a gift stays in the count until it is OPENED (C-A), whatever has been seen; a note until it is seen", () => {
    const todos = todosOf({ known: true, mail: 0, daily: false, day: "2026-11-28", words: [], unfinished: new Set(), shares: 0 })!;
    const notes = [{ id: 7, kind: "gift" }, { id: 8, kind: "news" }];
    const seen = seenNow(todos, notes);
    expect(newCount(todos, seen, notes)).toBe(1); // the gift: seen, not opened
    expect(newCount(todos, { ...seen, [openedKey(7)]: 1 }, notes)).toBe(0);
  });

  it("opened stays opened while its note is in the list, and while the notes can't be read; it goes with its note", () => {
    const opened = { [noteKey(7)]: 1, [openedKey(7)]: 1 };
    expect(pruneSeen(opened, [], undefined, [{ id: 7 }])).toBe(opened);
    expect(pruneSeen(opened, [], undefined, "failed")).toBe(opened);
    expect(pruneSeen(opened, [], undefined, [])).toEqual({});
  });
});

describe("each kind of note has its own picture", () => {
  it("a note from the game wears the game's mark, never the coins that mean $WORD (the owner: \"why on earth is this the accompanying icon?!\")", () => {
    const src = readFileSync("src/components/game/inbox/InboxList.tsx", "utf8");
    // every kind is named: a new kind fails the typecheck instead of borrowing another kind's picture
    expect(src).toContain("const NOTE_ICON: Record<NoteKind, ReactNode> = {");
    expect(src).toMatch(/\n {2}news: gameMark,/);
    expect(src).not.toMatch(/\?\? <Coins/);
    // coins only where the note is about $WORD
    const coins = [...src.matchAll(/\n {2}(\w+): <Coins/g)].map((m) => m[1]);
    expect(coins.sort()).toEqual(["payday", "sold"]);
  });
});

describe("a gifted face is the player's wherever it is asked", () => {
  // the test network's Shop: Outer Space listed and on sale (item 2), nothing bought
  const registry = { paused: false, metaKnown: true, items: [{ id: 2, priceUsdc: 5_000_000n, start: 0, end: 0, maxSupply: 5, sold: 1, active: true, meta: { name: "Outer Space", kind: "scene" as const, art: "space" } }] };
  const nothing = new Map<number, number>();

  it("the game's rule counts a gift as had, and is known only once the gifts are read: loading, empty, failed", () => {
    const given = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: new Set(["bookshelf"] as const) });
    expect([...given.bought]).toEqual(["bookshelf"]);
    expect(given.known).toBe(true);
    // the gifts read is on its way: not known (a saved gifted face keeps showing), and nothing is called had
    const loading = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: undefined });
    expect(loading.known).toBe(false);
    // the gifts read answered "none": known, and Outer Space can be sold
    const empty = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: new Set() });
    expect(empty.known).toBe(true);
    expect(sceneSale({ known: empty.known, bought: empty.bought.has("space"), checking: false })).toBe("sell");
    // the gifts read failed: not known, so no Buy (it may be theirs), never "you don't have it"
    const failed = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: null });
    expect(failed.known).toBe(false);
    expect(sceneSale({ known: failed.known, bought: false, checking: false })).toBe("unknown");
    // a gift counts even where the Shop can't be read (a gift needs no Shop)
    expect([...shopScenesFrom({ chainBacked: true, registry: undefined, wardrobe: undefined, gifted: new Set(["bookshelf"] as const) }).bought]).toEqual(["bookshelf"]);
    // the practice game: nothing, and that is known
    expect(shopScenesFrom({ chainBacked: false, registry: undefined, wardrobe: undefined, gifted: undefined })).toMatchObject({ known: true });
  });

  it("while the gifts read loads, the Shop says it is checking, never \"unknown\"", () => {
    const src = readFileSync("src/components/game/useShop.ts", "utf8");
    expect(src).toContain("const checking = wardrobeQ.isLoading || shopQ.isLoading || giftsQ.isLoading;");
    expect(sceneSale({ known: false, bought: false, checking: true })).toBe("checking");
  });

  it("had is never sold, and is picked like any face", () => {
    expect(sceneSale({ known: true, bought: true, checking: false })).toBe("have");
    expect(shopSceneOffer({ bought: true, known: true, onSale: true, showing: false })).toBe("pick");
  });

  it("the server saves a pick of it: the save asks the faces the profile HAS, bought or given", () => {
    const route = readFileSync("src/app/api/scenes/route.ts", "utf8");
    expect(route).toContain("await facesOf(account, [...mine])");
    expect(route).not.toContain("boughtScenesOf(");
  });
});

// The console's route, with the database and the gate stood in for.
const gate = vi.fn();
const sendToMailboxes = vi.fn();
const listedFaces = vi.fn();
const activeAccounts = vi.fn();
const deleteMailing = vi.fn();
class MailboxNotReady extends Error {}
vi.mock("@/lib/admin/serverAuth", () => ({ checkAdmin: () => gate(), refusalBody: () => ({ ok: false, error: "not_admin" }) }));
vi.mock("@/lib/db/gifts", () => ({
  activeAccounts: () => activeAccounts(),
  listedFaces: () => listedFaces(),
  sendToMailboxes: (m: unknown) => sendToMailboxes(m),
  deleteMailing: (id: string, o: unknown) => deleteMailing(id, o),
  sentMailings: async () => [],
  MailboxNotReady,
  giftedFacesOf: async (keys: string[]) => new Set(keys.includes("0x00000000000000000000000000000000000000aa") ? ["bookshelf"] : []),
  accountsOfStrict: async (ws: string[]) => {
    if (linksDown) throw new Error("links down");
    return ws.map((w) => (w.toLowerCase() === "0x00000000000000000000000000000000000000bb" ? "0x00000000000000000000000000000000000000aa" : w.toLowerCase()));
  },
}));
let linksDown = false;
vi.mock("@/lib/ratelimit", () => ({ allow: async () => true }));

describe("POST /api/admin/inbox", () => {
  beforeEach(() => {
    gate.mockReset().mockResolvedValue({ ok: true });
    sendToMailboxes.mockReset().mockResolvedValue({ to: 3, notes: 3, faces: 3 });
    listedFaces.mockReset().mockResolvedValue(new Set(["space"]));
    activeAccounts.mockReset().mockResolvedValue(["a", "b", "c"]);
    process.env.DATABASE_URL = "postgresql://localhost/nothing";
  });
  const post = async (body: unknown) => {
    const { POST } = await import("@/app/api/admin/inbox/route");
    const res = await POST(new Request("http://localhost/api/admin/inbox", { method: "POST", body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const good = { sendId: "send-0001", title: "A new face", body: "For you.", face: "bookshelf", confirm: "SEND" };

  it("is the operator's alone", async () => {
    gate.mockResolvedValue({ ok: false, status: 401 });
    expect((await post(good)).status).toBe(401);
    expect(sendToMailboxes).not.toHaveBeenCalled();
  });

  it("asks for the typed word", async () => {
    expect((await post({ ...good, confirm: undefined })).body.error).toMatch(/Type SEND/);
    expect(sendToMailboxes).not.toHaveBeenCalled();
  });

  it("refuses a face the Shop lists, read fresh at the send", async () => {
    expect((await post({ ...good, face: "space" })).status).toBe(400);
    listedFaces.mockRejectedValue(new Error("down"));
    expect((await post(good)).status).toBe(503);
    expect(sendToMailboxes).not.toHaveBeenCalled();
  });

  it("sends, and says how many it reached", async () => {
    const r = await post(good);
    expect(r.body).toEqual({ ok: true, to: 3, notes: 3, faces: 3 });
    expect(sendToMailboxes).toHaveBeenCalledWith({ sendId: "send-0001", title: "A new face", body: "For you.", face: "bookshelf" });
  });

  it("says the migrations are owed when the tables aren't there", async () => {
    sendToMailboxes.mockRejectedValue(new MailboxNotReady());
    const r = await post(good);
    expect(r.status).toBe(503);
    expect(r.body.error).toMatch(/migrations 0024 and 0025/);
  });
});

describe("deleting a send (the owner: \"in case there's a typo or mistake or something\")", () => {
  beforeEach(() => {
    gate.mockReset().mockResolvedValue({ ok: true });
    deleteMailing.mockReset().mockResolvedValue({ notes: 3, faces: 0 });
    process.env.DATABASE_URL = "postgresql://localhost/nothing";
  });
  const del = async (body: unknown) => {
    const { POST } = await import("@/app/api/admin/inbox/route");
    const res = await POST(new Request("http://localhost/api/admin/inbox", { method: "POST", body: JSON.stringify({ action: "delete", ...(body as object) }) }));
    return { status: res.status, body: await res.json() };
  };

  it("is the operator's alone, and asks for the typed word", async () => {
    gate.mockResolvedValue({ ok: false, status: 401 });
    expect((await del({ noteId: "mail-send-0001", confirm: "DELETE" })).status).toBe(401);
    gate.mockResolvedValue({ ok: true });
    expect((await del({ noteId: "mail-send-0001" })).body.error).toMatch(/Type delete/);
    expect(deleteMailing).not.toHaveBeenCalled();
  });

  it("deletes only one of the owner's sends, never a reminder's note", async () => {
    expect((await del({ noteId: "sold-0xabc-3", confirm: "DELETE" })).body.error).toMatch(/isn’t one of your sends/);
    expect(deleteMailing).not.toHaveBeenCalled();
  });

  it("keeps a gift's faces unless asked to take them back", async () => {
    expect((await del({ noteId: "mail-send-0001", confirm: "DELETE" })).body).toEqual({ ok: true, notes: 3, faces: 0 });
    expect(deleteMailing).toHaveBeenLastCalledWith("mail-send-0001", { takeBack: false });
    await del({ noteId: "mail-send-0001", confirm: "DELETE", takeBack: true });
    expect(deleteMailing).toHaveBeenLastCalledWith("mail-send-0001", { takeBack: true });
  });

  it("a send id is a send's own (mail-…), and only that", async () => {
    const { isSendNoteId } = await import("@/lib/inbox/gifts");
    expect(isSendNoteId(noteIdOf("send-0001"))).toBe(true);
    expect(isSendNoteId("won-20785")).toBe(false);
    expect(isSendNoteId("mail-<x>")).toBe(false);
  });
});

describe("GET /api/inbox/gifts", () => {
  const get = async (q: string) => {
    const { GET } = await import("@/app/api/inbox/gifts/route");
    const res = await GET(new Request(`http://localhost/api/inbox/gifts${q}`));
    return { status: res.status, body: await res.json() };
  };

  it("refuses anything that isn't a list of wallets", async () => {
    expect((await get("?wallets=nope")).status).toBe(400);
  });

  it("answers the faces given to the wallets' profiles", async () => {
    process.env.DATABASE_URL = "postgresql://localhost/nothing";
    expect((await get("?wallets=0x00000000000000000000000000000000000000bb")).body).toEqual({ ok: true, faces: ["bookshelf"] });
    expect((await get("?wallets=0x00000000000000000000000000000000000000cc")).body).toEqual({ ok: true, faces: [] });
  });

  it("a failed link read is a 503, never \"no gifts\" (Bugbot on #376)", async () => {
    linksDown = true;
    expect((await get("?wallets=0x00000000000000000000000000000000000000bb")).status).toBe(503);
    linksDown = false;
  });
});
