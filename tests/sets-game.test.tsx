// @vitest-environment jsdom
/**
 * Reserved word sets in the game (decisions.md, "Reserved word sets"): what each state of a set
 * says (components/game/sets.ts), and the Dictionary's Sets section (SetsSection).
 *
 * A set nobody has seen is a locked slot and nothing else; a revealed set shows its name and words
 * and counts down; a released set's words open like any word, and for its first day it says the
 * one-word rule. Nothing shows while the sets aren't known.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { PublicSet } from "@/lib/sets/rules";
import { firstDayAhead, firstDayNote, firstDayRule, leftText, releasedSetNames, setLines, setsPollMs, setStanding, upcomingSetsNote, upcomingSetsShort } from "@/components/game/sets";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SetsSection } from "@/components/game/SetsSection";
import { DictionaryEntry, type Dict } from "@/components/game/DictionaryEntry";

const NOW = Date.parse("2026-12-01T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();
const H = 3_600_000;

const locked: PublicSet = { kind: "locked" };
const revealed = (releaseAt: string | null): PublicSet => ({
  kind: "revealed",
  id: 2,
  name: "Kitchen",
  words: [{ word: "CRANE", headliner: true }, { word: "MOTEL", headliner: false }],
  collab: null,
  firstDay: "verified",
  firstDayLabel: null,
  releaseAt,
});
const released = (gateUntil: string | null, perPlayerLimit = 1, releasedAt: string | null = iso(NOW - H)): PublicSet => ({
  kind: "released",
  id: 3,
  name: "Garden",
  words: [{ word: "GRAPE", headliner: false }, { word: "BLAZE", headliner: false }],
  collab: null,
  firstDay: "verified",
  firstDayLabel: null,
  releasedAt,
  gateUntil,
  perPlayerLimit,
});

describe("how long is left", () => {
  it("minutes, then hours and minutes, then days; nothing once the time has come", () => {
    expect(leftText(30_000)).toBe("1 min");
    expect(leftText(59 * 60_000)).toBe("59 min");
    expect(leftText(H)).toBe("1 h 00 min");
    expect(leftText(5 * H + 7 * 60_000)).toBe("5 h 07 min");
    expect(leftText(47 * H)).toBe("47 h 00 min");
    expect(leftText(48 * H)).toBe("2 days");
    expect(leftText(9 * 24 * H + H)).toBe("9 days");
    expect(leftText(0)).toBeNull();
    expect(leftText(-5)).toBeNull();
  });
});

describe("what a set says of itself", () => {
  it("a locked slot has no name to show", () => {
    expect(setLines(locked, NOW)).toEqual({ title: "A new set is coming", status: "Locked", gated: false });
  });
  it("a revealed set counts down to its unlock", () => {
    expect(setLines(revealed(iso(NOW + 26 * H)), NOW)).toEqual({ title: "Kitchen", status: "Unlocks in 26 h 00 min", gated: false });
    expect(setLines(revealed(iso(NOW - 1000)), NOW).status).toBe("Unlocks any moment now"); // the owner's transaction is what unlocks it
    expect(setLines(revealed(null), NOW).status).toBe("Unlocks soon");
  });
  it("a released set says the first-day rule while its gate is up, and when it opens to everyone", () => {
    expect(setLines(released(iso(NOW + 5 * H)), NOW)).toEqual({
      title: "Garden",
      status: "Opens to everyone in 5 h 00 min",
      rule: "First day: one word per player",
      gated: true,
    });
    expect(setLines(released(iso(NOW + 5 * H), 2), NOW).rule).toBe("First day: 2 words per player");
  });
  it("and is simply unlocked after it, or when it never had a gate", () => {
    expect(setLines(released(iso(NOW - 1000)), NOW)).toEqual({ title: "Garden", status: "Unlocked", gated: false });
    expect(setLines(released(null), NOW)).toEqual({ title: "Garden", status: "Unlocked", gated: false });
  });
  it("the rule in words", () => {
    expect(firstDayRule(1)).toBe("First day: one word per player");
    expect(firstDayRule(3)).toBe("First day: 3 words per player");
  });
  it("what the rule means follows the set's own limit, and never says “today” (a gate may run longer)", () => {
    expect(firstDayNote(1)).toBe("Each verified player can claim one word from this set until it opens to everyone. After that, every word that’s left is open to all.");
    expect(firstDayNote(3)).toContain("up to 3 words");
    expect(firstDayNote(1)).not.toMatch(/today/i);
  });
  it("a first day with its own rule says who it is open to, in the operator's words or the plain ones, and still asks for a verified player", () => {
    expect(firstDayNote(1, "token", "holders of a test token")).toBe(
      "The first day is open to holders of a test token. Each of them who is verified can claim one word until the set opens to everyone. After that, every word that’s left is open to all.",
    );
    expect(firstDayNote(2, "allowlist", null)).toContain("open to players on this set’s list. Each of them who is verified can claim up to 2 words");
    expect(firstDayNote(1, "token", "  ")).toContain("open to holders of this set’s token.");
    expect(firstDayNote(1, "verified", "ignored")).toBe(firstDayNote(1));
    expect(firstDayAhead("players on this set’s list")).toBe("Its first day is open to players on this set’s list.");
  });
  it("a set's lines carry its partner always, and who its first day is open to only until that day ends", () => {
    const collab = { partner: "P", url: null, colorA: "#112233", colorB: "#aabbcc", stamp: null };
    const ruled = { collab, firstDay: "allowlist" as const, firstDayLabel: "friends" };
    expect(setLines({ ...revealed(null), ...ruled }, NOW)).toMatchObject({ partner: { name: "P", url: null }, openTo: "friends" });
    expect(setLines({ ...released(iso(NOW + H)), ...ruled }, NOW)).toMatchObject({ partner: { name: "P" }, openTo: "friends", gated: true });
    const over = setLines({ ...released(iso(NOW - H)), ...ruled }, NOW);
    expect(over.partner).toEqual({ name: "P", url: null });
    expect(over.openTo).toBeUndefined();
    expect(setLines(revealed(null), NOW).partner).toBeUndefined();
    // where the network's Words has no gate, nothing is said of who a first day is open to
    expect(setLines({ ...revealed(null), ...ruled }, NOW, false).openTo).toBeUndefined();
  });
  it("asks about the sets every minute, and every few seconds around a set's unlock", () => {
    expect(setsPollMs([], NOW)).toBe(60_000);
    expect(setsPollMs([locked, released(null), revealed(iso(NOW + 26 * H)), revealed(null)], NOW)).toBe(60_000);
    expect(setsPollMs([revealed(iso(NOW + 5 * 60_000))], NOW)).toBe(8_000); // about to unlock
    expect(setsPollMs([revealed(iso(NOW - 3 * H))], NOW)).toBe(8_000); // past its time: the owner's transaction is due
  });
  it("only a RELEASED set names its words' set (what a card's back carries)", () => {
    const names = releasedSetNames([locked, revealed(null), released(null)]);
    expect([...names.entries()].sort()).toEqual([["BLAZE", "Garden"], ["GRAPE", "Garden"]]);
  });
});

// --- the Dictionary's section ---
const sets = vi.hoisted(() => ({ known: true, list: [] as unknown[], opened: [] as string[], gate: true, released: undefined as number | undefined, total: undefined as number | undefined }));
vi.mock("@/components/game/useSets", () => ({
  useSets: () => ({ known: sets.known, sets: sets.list, setNameOf: () => undefined, released: sets.released, total: sets.total, gate: sets.gate }),
  useMinuteClock: () => Date.parse("2026-12-01T12:00:00Z"),
}));
vi.mock("@/components/game/useDictionary", () => ({ useOpenWord: () => (w: string) => void sets.opened.push(w) }));
// A word's entry is handed its rarity and its fee by the screen, and draws a holder as a chip.
const P = { tierOf: () => "Common" as const, claimFee: () => 2_110_000 };
vi.mock("@/components/game/PlayerChip", () => ({ PlayerChip: ({ address }: { address: string }) => <span data-testid="holder">{address}</span> }));

/** What the Dictionary knows (useDictionary), as the screen hands it to the section: nobody owns anything, the player holds no letters. */
const bag = (letters = ""): { lower: number[]; upper: number[] } => {
  const lower = Array.from({ length: 26 }, () => 0);
  for (const ch of letters) lower[ch.charCodeAt(0) - 97] += 1;
  return { lower, upper: Array.from({ length: 26 }, () => 0) };
};
const dict = (over: Partial<Dict> = {}): Dict =>
  ({
    ownersKnown: true,
    checkFailed: false,
    owners: {},
    holderOf: () => undefined,
    profiles: undefined,
    numbers: undefined,
    claimedCount: 0,
    ownedSet: new Set<string>(),
    caseOf: new Map(),
    listings: new Map(),
    here: bag(),
    all: bag(),
    hasLetters: false,
    statusOf: () => "open",
    offered: undefined,
    ...over,
  }) as Dict;

afterEach(() => {
  cleanup();
  sets.known = true;
  sets.gate = true;
  sets.list = [];
  sets.opened = [];
  sets.released = undefined;
  sets.total = undefined;
});

describe("the Dictionary's Sets section", () => {
  it("shows nothing while the sets aren't known, when there are none, or when every set is still locked", async () => {
    sets.known = false;
    sets.list = [locked];
    expect(render(<SetsSection {...P} dict={dict()} counting={false} />).container.innerHTML).toBe("");
    cleanup();
    sets.known = true;
    sets.list = [];
    expect(render(<SetsSection {...P} dict={dict()} counting={false} />).container.innerHTML).toBe("");
    cleanup();
    sets.list = [locked, locked, locked];
    expect(render(<SetsSection {...P} dict={dict()} counting={false} />).container.innerHTML).toBe("");
  });

  it("collapses any number of remaining locked drafts into one More coming footer beside public sets", async () => {
    expect(upcomingSetsShort(308)).toBe("308 held for upcoming sets");
    expect(upcomingSetsShort(null)).toBe("More sets unlock over time");
    expect(upcomingSetsNote(308)).toBe("308 more words are held back for upcoming themed sets.");
    expect(upcomingSetsNote(null)).toBe("More themed sets unlock over time.");

    sets.list = [revealed(iso(NOW + 26 * H)), locked, locked, locked];
    sets.released = 4071;
    sets.total = 4379;
    const onFilterSet = vi.fn();
    const onOpenReminders = vi.fn();
    render(<SetsSection {...P} dict={dict({ statusOf: () => "held" })} counting={false} onFilterSet={onFilterSet} onOpenReminders={onOpenReminders} />);
    expect(screen.queryByText("A new set is coming")).toBeNull();
    expect(screen.getAllByText("More coming")).toHaveLength(1);
    expect(screen.getByText("308 more words are held back for upcoming themed sets.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set reminders" }));
    expect(onOpenReminders).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "View in Words" }));
    expect(onFilterSet).toHaveBeenCalledWith(2);
  });

  it("a revealed themed set's teaser says the rest of its words stay a surprise (decisions.md #97)", async () => {
    sets.list = [{ ...revealed(iso(NOW + 26 * H)), more: true } as PublicSet];
    render(<SetsSection {...P} dict={dict({ statusOf: () => "held" })} counting={false} />);
    expect(screen.getByText("Its headliners. The rest of its words stay a surprise until it unlocks.")).toBeTruthy();
  });

  it("a revealed set shows its name, its words, and its countdown, and a word opens its view (to get ready for it)", async () => {
    sets.list = [revealed(iso(NOW + 26 * H))];
    // a revealed set's words are held back: that is their status everywhere in the game
    const { container } = render(<SetsSection {...P} dict={dict({ statusOf: () => "held" })} counting={false} />);
    expect(screen.getByText("Kitchen")).toBeTruthy();
    expect(screen.getByText("Unlocks in 26 h 00 min")).toBeTruthy();
    // not claimable yet, and its dashed edge says so; a tap still opens the word
    const word = screen.getByText("CRANE").closest("button")!;
    expect(word.className).toContain("border-dashed");
    expect(container.querySelectorAll("button")).toHaveLength(2);
    fireEvent.click(word);
    expect(sets.opened).toEqual(["CRANE"]);
  });

  it("the section is where a link to the sets lands", async () => {
    sets.list = [revealed(iso(NOW + H))];
    const { container } = render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(container.querySelector("section[data-section='sets']")).toBeTruthy();
  });

  it("a released set in its first day says the rule, and its words open like any word", async () => {
    sets.list = [released(iso(NOW + 5 * H))];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getByText("First day: one word per player.")).toBeTruthy();
    expect(screen.getByText(/Each verified player can claim one word from this set until it opens to everyone/)).toBeTruthy();
    expect(screen.getByText("Opens to everyone in 5 h 00 min")).toBeTruthy();
    fireEvent.click(screen.getByText("GRAPE"));
    expect(sets.opened).toEqual(["GRAPE"]);
  });

  it("a collab set says it is a collaboration, with the partner's name and link, before and after its unlock", async () => {
    const partner = { partner: "Test partner", url: "https://partner.example/", colorA: "#112233", colorB: "#aabbcc", stamp: null };
    sets.list = [{ ...revealed(iso(NOW + 26 * H)), collab: partner }, { ...released(iso(NOW - H)), collab: { ...partner, url: null } }];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getAllByText(/A collaboration with/)).toHaveLength(2);
    // The unlocked set is listed first (it is news, and its words can be claimed); it has no link.
    const [plain, linked] = screen.getAllByText("Test partner");
    expect(plain.closest("a")).toBeNull(); // no link: only the name
    const link = linked.closest("a")!;
    expect(link.getAttribute("href")).toBe("https://partner.example/");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer nofollow"); // an outside link, opened apart from the game
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("says who a first day with its own rule is open to: before the unlock, and during the day", async () => {
    sets.list = [
      { ...revealed(iso(NOW + 26 * H)), firstDay: "token", firstDayLabel: "holders of a test token" },
      { ...released(iso(NOW + 5 * H)), firstDay: "allowlist", firstDayLabel: null },
    ];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getByText("Its first day is open to holders of a test token.")).toBeTruthy();
    expect(screen.getByText(/The first day is open to players on this set’s list\. Each of them who is verified can claim one word/)).toBeTruthy();
  });

  it("says nothing of a first day's rule on a network that can't enforce one: there the set opens to everyone at once", async () => {
    sets.gate = false;
    sets.list = [{ ...revealed(iso(NOW + 26 * H)), firstDay: "token", firstDayLabel: "holders of a test token" }];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getByText("Kitchen")).toBeTruthy();
    expect(screen.queryByText(/first day/i)).toBeNull();
  });

  it("an answer kept from before the collab fields existed still draws: no partner, the plain first day", async () => {
    const old = (s: object) => Object.fromEntries(Object.entries(s).filter(([k]) => !["collab", "firstDay", "firstDayLabel"].includes(k)));
    sets.list = [old(revealed(iso(NOW + 26 * H))), old(released(iso(NOW + 5 * H)))];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getByText("Kitchen")).toBeTruthy();
    expect(screen.getByText(/Each verified player can claim one word from this set/)).toBeTruthy();
    expect(screen.queryByText(/A collaboration with/)).toBeNull();
    expect(screen.queryByText(/first day is open to/i)).toBeNull();
  });

  it("for a day after its unlock, with no first day running, it still shows its words (it is news)", async () => {
    sets.list = [released(null), { ...released(iso(NOW - H), 1, iso(NOW - 7 * H)), id: 4, name: "Orchard", words: [{ word: "ABOUT", headliner: false }] }];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getAllByText("Unlocked")).toHaveLength(2);
    expect(screen.queryByText(/First day/)).toBeNull();
    expect(screen.getByText("GRAPE")).toBeTruthy(); // unlocked an hour ago, on a network with no first day
    expect(screen.getByText("ABOUT")).toBeTruthy(); // a short first day ended; unlocked seven hours ago
    expect(screen.queryByText(/Show its/)).toBeNull();
  });

  it("what can be claimed comes before what is coming, and old news comes last", async () => {
    sets.list = [
      { ...released(null, 1, iso(NOW - 9 * 24 * H)), id: 5, name: "Attic" },
      revealed(iso(NOW + H)),
      released(null),
    ];
    const { container } = render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect([...container.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["Garden", "Kitchen", "Attic"]);
  });

  it("once it is old news it says nothing of the rule, and folds to its name", async () => {
    sets.list = [released(iso(NOW - 2 * H), 1, iso(NOW - 26 * H))];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getByText("Unlocked")).toBeTruthy();
    expect(screen.queryByText(/First day/)).toBeNull();
    expect(screen.queryByText("GRAPE")).toBeNull(); // old news: its words are in the list below
    fireEvent.click(screen.getByText("Show its 2 words"));
    fireEvent.click(screen.getByText("GRAPE"));
    expect(sets.opened).toEqual(["GRAPE"]);
    fireEvent.click(screen.getByText("Hide its words"));
    expect(screen.queryByText("GRAPE")).toBeNull();
  });

  it("a long set shows a few words until asked for all", async () => {
    const many = ["CRANE", "MOTEL", "GRAPE", "BLAZE", "ABOUT", "ABOVE", "ACORN", "ADAPT", "ADMIT", "ADOPT"];
    sets.list = [{ ...revealed(iso(NOW + H)), words: many.map((word) => ({ word, headliner: false })) }];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.getByText("CRANE")).toBeTruthy();
    expect(screen.queryByText("ADOPT")).toBeNull();
    fireEvent.click(screen.getByText("Show all 10 words"));
    expect(screen.getByText("ADOPT")).toBeTruthy();
  });
});

describe("a set's words are the Dictionary's own entries", () => {
  // the owner, 2026-11-28: "this needs to show the letters in terms of what I have and what I'm
  // missing", "also needs to show words that have been claimed, let me know that I've already
  // claimed my limit"
  const tiles = (word: string) => [...screen.getByText(word).closest("button")!.querySelectorAll(".mini-tile")];
  const missing = (word: string) => tiles(word).filter((t) => t.classList.contains("is-missing")).map((t) => t.textContent);

  it("an unlocked word shows the letters the player holds and the ones they miss, and says what it needs", () => {
    sets.list = [released(null)];
    // the player holds g, r, a, p (GRAPE lacks its e) and nothing of BLAZE but the a
    const have = bag("grap");
    render(<SetsSection {...P} dict={dict({ here: have, all: have, hasLetters: true })} counting />);
    expect(tiles("GRAPE")).toHaveLength(5);
    expect(missing("GRAPE")).toEqual(["e"]);
    expect(missing("BLAZE")).toEqual(["b", "l", "z", "e"]);
    expect(screen.getByText("GRAPE").closest("button")!.textContent).toMatch(/need|e/i);
    expect(screen.queryByText("You can spell it")).toBeNull();
  });

  it("says “You can spell it” when the player holds every letter, and the fee to claim", () => {
    sets.list = [released(null)];
    const have = bag("grape");
    render(<SetsSection {...P} dict={dict({ here: have, all: have, hasLetters: true })} counting />);
    const entry = screen.getByText("GRAPE").closest("button")!;
    expect(missing("GRAPE")).toEqual([]);
    expect(entry.textContent).toContain("You can spell it");
    expect(entry.textContent).toContain("to claim");
  });

  it("with no letters to count, a word nobody has is “Unclaimed”, in whole tiles", () => {
    sets.list = [released(null)];
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(missing("GRAPE")).toEqual([]);
    expect(screen.getByText("GRAPE").closest("button")!.textContent).toContain("Unclaimed");
  });

  it("a claimed word shows who has it and steps back; the player's own says “Yours”; neither says a fee", () => {
    sets.list = [released(null)];
    const statusOf = (w: string) => (w === "GRAPE" ? "taken" : "mine");
    render(<SetsSection {...P} dict={dict({ statusOf: statusOf as Dict["statusOf"], holderOf: () => ({ address: "0xabc", profile: undefined }) })} counting />);
    const taken = screen.getByText("GRAPE").closest("button")!;
    expect(taken.querySelector("[data-testid='holder']")?.textContent).toBe("0xabc");
    expect(taken.querySelector(".opacity-50")).toBeTruthy();
    expect(taken.textContent).not.toContain("to claim");
    const mine = screen.getByText("BLAZE").closest("button")!;
    expect(mine.textContent).toContain("Yours");
    expect(mine.textContent).not.toContain("to claim");
    expect(mine.className).toContain("bg-teal/10");
  });

  it("says how many of the set's words are claimed", () => {
    sets.list = [released(null)];
    render(<SetsSection {...P} dict={dict({ statusOf: ((w: string) => (w === "GRAPE" ? "taken" : "open")) as Dict["statusOf"] })} counting={false} />);
    expect(screen.getByText("1 of 2 claimed.")).toBeTruthy();
    cleanup();
    render(<SetsSection {...P} dict={dict({ statusOf: (() => "taken") as Dict["statusOf"] })} counting={false} />);
    expect(screen.getByText("All 2 are claimed.")).toBeTruthy();
    cleanup();
    render(<SetsSection {...P} dict={dict()} counting={false} />);
    expect(screen.queryByText(/claimed\./)).toBeNull(); // none yet: nothing to say
  });

  it("in a first day, tells the player they have their word, and when the rest open to everyone", () => {
    sets.list = [released(iso(NOW + 5 * H))];
    render(<SetsSection {...P} dict={dict({ statusOf: ((w: string) => (w === "GRAPE" ? "mine" : "open")) as Dict["statusOf"] })} counting={false} />);
    expect(screen.getByText("You have your one word of the first day. The rest open to everyone in 5 h 00 min.")).toBeTruthy();
    expect(screen.getByText("1 of 2 claimed.")).toBeTruthy();
  });

  it("a revealed set's word counts the player's letters too, and never says it can be spelled", () => {
    sets.list = [revealed(iso(NOW + 26 * H))];
    const have = bag("crane");
    render(<SetsSection {...P} dict={dict({ statusOf: () => "held", here: have, all: have, hasLetters: true })} counting />);
    expect(missing("CRANE")).toEqual([]);
    expect(missing("MOTEL")).toEqual(["m", "o", "t", "l"]);
    const ready = screen.getByText("CRANE").closest("button")!;
    expect(ready.textContent).toContain("You have its letters");
    expect(ready.textContent).not.toContain("You can spell it");
    expect(ready.className).toContain("border-dashed");
    expect(screen.queryByText(/claimed\./)).toBeNull(); // nothing of owners before the unlock
  });
});

describe("the entry itself, in the list", () => {
  const have = bag("cran");
  const held = dict({ statusOf: () => "held", here: have, all: have, hasLetters: true });
  it("a word of a revealed set is counted in the list as in its set's box, so the two agree", () => {
    render(<DictionaryEntry {...P} word="CRANE" d={held} counting onOpen={() => {}} ahead />);
    const entry = screen.getByText("CRANE").closest("button")!;
    expect([...entry.querySelectorAll(".mini-tile.is-missing")].map((t) => t.textContent)).toEqual(["e"]);
    expect(entry.textContent).toContain("to claim");
    expect(entry.textContent).not.toContain("Unclaimed");
    // and the list asks for it: the screen marks the revealed sets' words
    const screenSrc = readFileSync(join(__dirname, "..", "src/components/game/screens/DictionaryScreen.tsx"), "utf8");
    expect(screenSrc).toContain("ahead={revealed.has(w)}");
    expect(screenSrc).toContain('s.kind === "revealed" ? s.words.map((x) => x.word) : []');
  });
  it("a revealed set's word never looks claimable, even when the list of held words is missing and it reads as open", () => {
    const have = bag("crane");
    // `statusOf` says "open": the held list is its own read, and it can be absent
    render(<DictionaryEntry {...P} word="CRANE" d={dict({ statusOf: () => "open", here: have, all: have, hasLetters: true })} counting onOpen={() => {}} ahead />);
    const entry = screen.getByText("CRANE").closest("button")!;
    expect(entry.className).toContain("border-dashed");
    expect(entry.textContent).toContain("You have its letters");
    expect(entry.textContent).not.toContain("You can spell it");
    cleanup();
    // with no letters to count, it says it is not unlocked, never "Unclaimed"
    render(<DictionaryEntry {...P} word="CRANE" d={dict({ statusOf: () => "open" })} counting={false} onOpen={() => {}} ahead />);
    expect(screen.getByText("CRANE").closest("button")!.textContent).toContain("Not unlocked yet");
    cleanup();
    // a word somebody held before it was put in the set is still theirs, revealed set or not
    render(<DictionaryEntry {...P} word="CRANE" d={dict({ statusOf: () => "mine" })} counting onOpen={() => {}} ahead />);
    const mine = screen.getByText("CRANE").closest("button")!;
    expect(mine.textContent).toContain("Yours");
    expect(mine.className).not.toContain("border-dashed");
  });
  it("a held word of a set nobody has seen stays as it was: whole tiles, no fee, nothing counted", () => {
    render(<DictionaryEntry {...P} word="CRANE" d={held} counting onOpen={() => {}} />);
    const entry = screen.getByText("CRANE").closest("button")!;
    expect(entry.querySelectorAll(".mini-tile.is-missing")).toHaveLength(0);
    expect(entry.textContent).toContain("Unclaimed");
    expect(entry.textContent).not.toContain("to claim");
    expect(entry.className).not.toContain("border-dashed");
  });
  it("calls no hook: the list draws 80 of them, and the screen asks for the rarity and the fee once", () => {
    const src = readFileSync(join(__dirname, "..", "src/components/game/DictionaryEntry.tsx"), "utf8");
    expect(src).not.toMatch(/\buse[A-Z]\w*\(/);
  });
});

describe("where a released set stands", () => {
  const set = released(iso(NOW + 5 * H)) as Extract<PublicSet, { kind: "released" }>;
  it("counts the claimed words, and says nothing while any owner is unknown", () => {
    expect(setStanding(set, ["open", "open"], NOW)).toEqual({ claimed: null, limit: null });
    expect(setStanding(set, ["taken", "open"], NOW).claimed).toBe("1 of 2 claimed");
    expect(setStanding(set, ["sale", "taken"], NOW).claimed).toBe("All 2 are claimed");
    expect(setStanding(set, ["taken", "unknown"], NOW)).toEqual({ claimed: null, limit: null });
    expect(setStanding(set, [], NOW)).toEqual({ claimed: null, limit: null });
  });
  it("the limit: only in a first day, only once the player holds that many, in any of their wallets", () => {
    expect(setStanding(set, ["open", "open"], NOW).limit).toBeNull();
    expect(setStanding(set, ["mine", "open"], NOW).limit).toBe("You have your one word of the first day. The rest open to everyone in 5 h 00 min.");
    expect(setStanding(set, ["mineAway", "open"], NOW).limit).toBe("You have your one word of the first day. The rest open to everyone in 5 h 00 min.");
    // every word claimed: nothing is left to open
    expect(setStanding(set, ["mine", "taken"], NOW).limit).toBe("You have your one word of the first day.");
    // a limit of two
    const two = { ...set, perPlayerLimit: 2 };
    expect(setStanding(two, ["mine", "open"], NOW).limit).toBeNull();
    expect(setStanding(two, ["mine", "mine"], NOW).limit).toBe("You have your 2 words of the first day.");
    // the first day is over, or this network has none
    expect(setStanding({ ...set, gateUntil: iso(NOW - H) }, ["mine", "open"], NOW).limit).toBeNull();
    expect(setStanding({ ...set, gateUntil: null }, ["mine", "open"], NOW).limit).toBeNull();
    expect(setStanding(set, ["mine", "open"], NOW, false).limit).toBeNull();
  });
});
