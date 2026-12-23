/**
 * Sending to every mailbox, and gifts (decisions.md #77, part 4; lib/inbox/gifts.ts, the console's
 * `/api/admin/inbox`, `/api/inbox/gifts`). The owner, 2026-11-28: "I can send notifications to
 * everyone ... send every active player a new free face for their cards". The SQL is proven on a
 * real Postgres by scripts/gifts-db-check.ts.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { BODY_MAX, GIVABLE_FACES, TITLE_MAX, giftableFaces, mailingOf, mailingProblem, noteIdOf } from "@/lib/inbox/gifts";
import { GIFT_SCENES, SCENE_IDS, SHOP_SCENES, canUseScene, sceneShows, type SceneId } from "@/lib/scenes";
import { ALL, notesForReader, parseNotes } from "@/lib/inbox/notes";
import { newCount, noteKey, openedKey, pruneSeen, seenNow, todosOf } from "@/components/game/inbox/inbox";
import { sceneSale, shopSceneOffer } from "@/lib/shop/scenes";
import { shopScenesFrom } from "@/components/game/useShop";

// These tests are about a network with no contracts (tests/helpers/practiceRegistry).
vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));

const listed = new Set(["space"]);

describe("what can be sent", () => {
  it("a face the Shop sells but doesn't list can be given; a listed one (Outer Space, a limited edition) can't", () => {
    const faces = giftableFaces(listed);
    expect(faces.map((f) => [f.id, f.giftable])).toEqual([
      ["holidays2026", true],
      ["newyear2027", true],
      ["space", false],
      ["seafloor", true],
      ["rooftop", true],
      ["zengarden", true],
      ["synthwave", true],
      ["gondola", true],
      ["harborsunset", true],
    ]);
    expect(faces[2].why).toMatch(/listed in the Shop/);
    // never a free face (everyone has those already), nor one that opens by words (it is earned):
    // the Bookshelf left the Shop's class on 2026-11-28 and can't be given any more
    for (const id of ["stock", "darkstock", "stage", "bookshelf", "writersdesk", "bedtime", "spring", "winterhill", "trophy", "marquee", "telephonewire"]) expect(faces.map((f) => f.id)).not.toContain(id);
  });

  it("stops offering a Shop face the day the Shop lists it: the Sea Floor and Synthwave are next (the owner, 2026-11-29)", () => {
    // "keep Outer space in the shop as it is (5 only), and only add Sea floor and Synthwave for $5
    // USDC ... Then on Tuesday we'll redeploy with all 6 in the shop". The console reads what is
    // listed from the `shop_items` rows, so nothing here changes on either day.
    const threeListed = new Set(["space", "seafloor", "synthwave"]);
    expect(giftableFaces(threeListed).filter((f) => f.giftable).map((f) => f.id)).toEqual(["holidays2026", "newyear2027", "rooftop", "zengarden", "gondola", "harborsunset"]);
    const ok = { sendId: "send-0001", title: "A new face", body: "For you." };
    for (const face of ["seafloor", "synthwave"]) expect(mailingProblem({ ...ok, face }, threeListed), face).toMatch(/listed in the Shop/);
    for (const face of ["rooftop", "zengarden", "gondola", "harborsunset"]) expect(mailingProblem({ ...ok, face }, threeListed), face).toBeNull();
    const allSix = new Set<string>(SHOP_SCENES);
    expect(giftableFaces(allSix).filter((f) => f.giftable).map((f) => f.id)).toEqual(["holidays2026", "newyear2027"]);
  });

  it("the gift-only face can ALWAYS be given: it is never sold, so no Buy can stand beside it", () => {
    expect(GIVABLE_FACES).toEqual([...GIFT_SCENES, ...SHOP_SCENES]);
    // even were a `shop_items` row to name it (such a row grants nothing: tests/shop-scenes)
    const everything = new Set<string>(SCENE_IDS);
    const faces = giftableFaces(everything);
    expect(faces.find((f) => f.id === "holidays2026")).toEqual({ id: "holidays2026", name: "Holidays 2026", giftable: true, why: null });
    for (const shop of SHOP_SCENES) expect(faces.find((f) => f.id === shop)?.giftable, shop).toBe(false);
    const ok = { sendId: "send-0001", title: "Happy holidays", body: "A card face, from us." };
    expect(mailingProblem({ ...ok, face: "holidays2026" }, everything)).toBeNull();
    expect(mailingProblem({ ...ok, face: "holidays2026" }, new Set())).toBeNull();
  });

  it("a checked send KEEPS its face, for every face that can be given (a send with no face is a note to everyone)", () => {
    // `mailingOf` once read a list of its own (the Shop's faces). A face missing from it would be
    // dropped without a word, and the gift would give nothing.
    for (const id of GIVABLE_FACES) expect(mailingOf({ sendId: "send-0001", title: "Hi", body: "There", face: id }).face, id).toBe(id);
    for (const f of giftableFaces(new Set())) expect(mailingOf({ sendId: "send-0001", title: "Hi", body: "There", face: f.id }).face, f.id).toBe(f.id);
    // and what can't be given is never kept
    for (const id of SCENE_IDS.filter((s) => !GIVABLE_FACES.includes(s))) expect(mailingOf({ sendId: "send-0001", title: "Hi", body: "There", face: id }).face, id).toBeNull();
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
    expect(mailingProblem({ ...ok, face: "seafloor" }, listed)).toBeNull();
    expect(mailingProblem({ ...ok, face: "space" }, listed)).toMatch(/listed in the Shop/);
    expect(mailingProblem({ ...ok, face: "stock" }, listed)).toMatch(/isn't a card face the game can give/);
    expect(mailingProblem({ ...ok, face: "bookshelf" }, listed)).toMatch(/isn't a card face the game can give/); // it opens by words now
    expect(mailingProblem({ ...ok, face: "stage" }, listed)).toMatch(/isn't a card face the game can give/);
    for (const face of ["writersdesk", "bedtime", "winterhill", "telephonewire"]) expect(mailingProblem({ ...ok, face }, listed), face).toMatch(/isn't a card face the game can give/); // each opens by words
    expect(mailingProblem({ ...ok, face: "<script>" }, listed)).toMatch(/isn't a card face/);
  });

  it("can go to everyone who has ever connected (the owner, 2026-12-23: \"any wallet that's connected to the game\")", () => {
    const ok = { sendId: "send-0001", title: "Happy New Year", body: "For you.", face: "newyear2027", everyone: true };
    expect(mailingProblem(ok, listed)).toBeNull();
    // a note with no face goes to everyone already, and a value that isn't yes is refused, never dropped
    expect(mailingProblem({ ...ok, face: null }, listed)).toMatch(/only for a face/);
    for (const everyone of [false, "yes", 1, ""]) expect(mailingProblem({ ...ok, everyone }, listed), String(everyone)).toMatch(/isn't clear/);
    // and a checked send keeps it: without it, the face would go to the active players alone
    expect(mailingOf(ok).everyone).toBe(true);
    expect("everyone" in mailingOf({ ...ok, everyone: undefined })).toBe(false);
  });

  it("is sent once: the note's id is the send's", () => {
    expect(noteIdOf("send-0001")).toBe("mail-send-0001");
    expect(mailingOf({ sendId: "send-0001", title: " Hi ", body: " There ", face: "holidays2026" })).toEqual({ sendId: "send-0001", title: "Hi", body: "There", face: "holidays2026" });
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
    // (each kind names its icon, which a note that lands while the inbox is open plays: decisions.md #123)
    expect(src).toContain("const NOTE_ICON: Record<NoteKind, GameIconName | null> = {");
    expect(src).toMatch(/\n {2}news: null, \/\/ the game's mark/);
    expect(src).toMatch(/return name \? <MomentIcon name=\{name\}[^;]*: gameMark;/);
    expect(src).not.toMatch(/\?\? (?:<(?:Coins|GameIcon name="(?:wordCoin|coins)")|"(?:wordCoin|coins)")/);
    // the coins only where the note is $WORD reaching the player (decisions.md #122: two coins)
    const coins = [...src.matchAll(/\n {2}(\w+): "(?:wordCoin|coins)"/g)].map((m) => m[1]);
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
    expect(shopScenesFrom({ chainBacked: false, registry: undefined, wardrobe: undefined, gifted: undefined })).toMatchObject({ known: true, giftsKnown: true });
  });

  it("a GIVEN Bookshelf is still reported, though words open it now: the profile keeps it at any count", () => {
    // The console could give the Bookshelf while it was the Shop's (until 2026-11-28). Whether it
    // ever did is in a database this test can't see, so the answer is held right either way.
    const given = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: new Set(["bookshelf"] as const) });
    expect(given.bought.has("bookshelf")).toBe(true);
    for (const words of [0, 2, 3]) expect(canUseScene("bookshelf", words, given.bought), `${words} words`).toBe(true);
    expect(sceneShows("bookshelf", { wordsSpelled: 0, wordsKnown: true, has: given.bought, shopKnown: given.known, giftsKnown: given.giftsKnown })).toBe(true);
    // a profile that was NOT given it waits for its 3 words
    const not = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: new Set() });
    expect(canUseScene("bookshelf", 2, not.bought)).toBe(false);
    expect(canUseScene("bookshelf", 3, not.bought)).toBe(true);
    // and a gift is of ONE face: it opens no other
    expect(canUseScene("stage", 0, given.bought)).toBe(false);
  });

  it("the gift-only face is theirs exactly when a gift row says so, and it asks the gifts alone", () => {
    const face = "holidays2026" as const;
    const has = (r: { bought: ReadonlySet<SceneId>; known: boolean; giftsKnown: boolean }, words = 99) =>
      sceneShows(face, { wordsSpelled: words, wordsKnown: true, has: r.bought, shopKnown: r.known, giftsKnown: r.giftsKnown });
    // given: theirs, with no words at all, whatever the Shop says
    const given = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted: new Set([face]) });
    expect(given.bought.has(face)).toBe(true);
    expect(has(given, 0)).toBe(true);
    expect(has(shopScenesFrom({ chainBacked: true, registry: undefined, wardrobe: undefined, gifted: new Set([face]) }), 0)).toBe(true);
    // a positive "not given": not theirs, however many words, whatever they bought
    const not = shopScenesFrom({ chainBacked: true, registry, wardrobe: new Map([[2, 1]]), gifted: new Set() });
    expect(not.bought.has("space")).toBe(true);
    expect(has(not)).toBe(false);
    // no Shop on this network, or one that can't be read: the gifts still answer, and "no" is no
    const noShop = shopScenesFrom({ chainBacked: true, registry: undefined, wardrobe: undefined, gifted: new Set() });
    expect(noShop).toMatchObject({ known: false, giftsKnown: true });
    expect(has(noShop)).toBe(false);
    // the gifts are loading, or their read failed: unknown is not "no", so a saved pick keeps showing
    for (const gifted of [undefined, null]) {
      const unknown = shopScenesFrom({ chainBacked: true, registry, wardrobe: nothing, gifted });
      expect(unknown.giftsKnown).toBe(false);
      expect(has(unknown, 0)).toBe(true);
      // and the picker lists it only where their word is already showing it, never as a thing to get
      expect(shopSceneOffer({ bought: false, known: unknown.giftsKnown, onSale: false, showing: false })).toBeNull();
      expect(shopSceneOffer({ bought: false, known: unknown.giftsKnown, onSale: false, showing: true })).toBe("pick");
    }
    // no item can put it on sale, so nothing ever offers to sell it
    const sold = { ...registry, items: [...registry.items, { id: 9, priceUsdc: 5_000_000n, start: 0, end: 0, maxSupply: 0, sold: 0, active: true, meta: { name: "Holidays", kind: "scene" as const, art: face } }] };
    const withRow = shopScenesFrom({ chainBacked: true, registry: sold, wardrobe: new Map([[9, 1]]), gifted: new Set() });
    expect(withRow.onSale.has(face)).toBe(false);
    expect(withRow.bought.has(face)).toBe(false); // "bought", and still not theirs
    // the practice game has no mail: nobody has it there
    expect(has(shopScenesFrom({ chainBacked: false, registry: undefined, wardrobe: undefined, gifted: undefined }))).toBe(false);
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
    // and it guards every face that needs a record, the gift-only face too (never the Shop's alone)
    expect(route).toContain("needsRecord(p.scene)");
    expect(route).not.toContain("isShopScene(");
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
  const good = { sendId: "send-0001", title: "A new face", body: "For you.", face: "holidays2026", confirm: "SEND" };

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
    // and one that can't be given at all: the Bookshelf opens by words now
    expect((await post({ ...good, face: "bookshelf" })).status).toBe(400);
    listedFaces.mockRejectedValue(new Error("down"));
    expect((await post(good)).status).toBe(503);
    expect(sendToMailboxes).not.toHaveBeenCalled();
  });

  it("sends, and says how many it reached", async () => {
    const r = await post(good);
    expect(r.body).toEqual({ ok: true, to: 3, notes: 3, faces: 3 });
    // the face reaches the send: with none, the send would be a plain note to everyone
    expect(sendToMailboxes).toHaveBeenCalledWith({ sendId: "send-0001", title: "A new face", body: "For you.", face: "holidays2026" });
  });

  it("sends to everyone who has ever connected, and refuses a value it can't read", async () => {
    await post({ ...good, everyone: true });
    expect(sendToMailboxes).toHaveBeenCalledWith({ sendId: "send-0001", title: "A new face", body: "For you.", face: "holidays2026", everyone: true });
    sendToMailboxes.mockClear();
    expect((await post({ ...good, everyone: "yes" })).status).toBe(400);
    expect(sendToMailboxes).not.toHaveBeenCalled();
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
