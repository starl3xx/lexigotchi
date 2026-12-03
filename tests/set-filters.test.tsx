// @vitest-environment jsdom
/**
 * The Sets filter on Spell and in the Dictionary, and Spell's search (the owner, 2026-11-28: "Spell
 * tab needs: search / typing ability; ability to filter by Sets. Likewise, Dictionary needs Sets
 * filter"). The rules (lib/dictionaryList, components/game/spellList, components/game/sets), the
 * chip row (SetChips), and both screens driven in the practice game with made-up sets.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WORDS, isWord } from "@/lib/dictionary";
import { wordTier } from "@/lib/economy";
import { listDictionary, type DictQuery, type EntryStatus } from "@/lib/dictionaryList";
import { bagTotals, distanceOf, type LetterBag } from "@/lib/wordNeed";
import type { PublicSet } from "@/lib/sets/rules";
import { chosenSet, filterSets, setPick, type ShownSet } from "@/components/game/sets";
import { hiddenBySearch, spellList, typedWhy } from "@/components/game/spellList";
import { SetChips } from "@/components/game/SetChips";

// jsdom has no matchMedia; this viewer doesn't ask for reduced motion
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const NOW = Date.parse("2026-12-01T12:00:00Z");
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const shown = { collab: null, firstDay: "verified" as const, firstDayLabel: null };
const word = (w: string) => ({ word: w, headliner: false });

// Made-up sets over the practice bag (AABCDEEGINOLRSTTU, UPPERCASE R and E): ABODE and ACORN it can
// spell; JAZZY is on the practice Market stall; QUAKE and FUZZY need letters it doesn't hold.
// ACRID and ACTED are a revealed set's (held back, though the bag spells them); ABUSE is held back
// in a set nobody has seen.
const GARDEN: ShownSet = { kind: "released", id: 3, name: "Garden Party", words: ["ABODE", "ACORN", "JAZZY", "QUAKE"].map(word), ...shown, releasedAt: iso(NOW - 30 * H), gateUntil: null, perPlayerLimit: 1 };
const ROCKS: ShownSet = { kind: "released", id: 4, name: "Rocks", words: ["QUAKE", "FUZZY"].map(word), ...shown, releasedAt: iso(NOW - 2 * H), gateUntil: null, perPlayerLimit: 1 };
const KITCHEN: ShownSet = { kind: "revealed", id: 2, name: "Kitchen", words: ["ACRID", "ACTED"].map(word), ...shown, releaseAt: iso(NOW + 26 * H) };
const LOCKED: PublicSet = { kind: "locked" };
const HELD = new Set(["ACRID", "ACTED", "ABUSE"]);

const bag = (lower: string, upper = ""): LetterBag => {
  const l = new Array(26).fill(0);
  const u = new Array(26).fill(0);
  for (const c of lower) l[c.charCodeAt(0) - 65]++;
  for (const c of upper) u[c.charCodeAt(0) - 65]++;
  return { lower: l, upper: u };
};
const PRACTICE = bag("AABCDEEGINOLRSTTU", "RE");
const DIST = WORDS.map((w) => distanceOf(w, bagTotals(PRACTICE), null));
const statusOf = (w: string): EntryStatus => (HELD.has(w) ? "held" : w === "JAZZY" ? "sale" : "open");
const q = (over: Partial<DictQuery> = {}): DictQuery => ({ query: "", tier: "All", filter: "all", sort: "closest", ...over });

it("the made-up sets are dictionary words", () => {
  for (const s of [GARDEN, ROCKS, KITCHEN]) for (const w of s.words) expect(isWord(w.word), w.word).toBe(true);
  expect(isWord("ABUSE")).toBe(true);
});

describe("the Dictionary's list, narrowed to a set", () => {
  it("shows only that set's words, under every other filter, and counts under it", () => {
    expect(listDictionary(q({ sort: "az", set: setPick(GARDEN) }), statusOf, DIST, wordTier, WORDS).words).toEqual(["ABODE", "ACORN", "JAZZY", "QUAKE"]);
    const can = listDictionary(q({ filter: "can", set: setPick(GARDEN) }), statusOf, DIST, wordTier, WORDS);
    expect(can.words.sort()).toEqual(["ABODE", "ACORN"]);
    expect(can.counts.can).toBe(2);
    expect(listDictionary(q({ query: "orn", set: setPick(GARDEN) }), statusOf, DIST, wordTier, WORDS).words).toEqual(["ACORN"]);
    expect(listDictionary(q({ filter: "claimed", set: setPick(GARDEN) }), statusOf, DIST, wordTier, WORDS).words).toEqual(["JAZZY"]);
  });

  it("a held word is listed only under its own REVEALED set's chip, and never from the list of held words", () => {
    const all = listDictionary(q(), statusOf, DIST, wordTier, WORDS).words;
    for (const w of HELD) expect(all).not.toContain(w);
    expect(listDictionary(q({ sort: "az", set: setPick(KITCHEN) }), statusOf, DIST, wordTier, WORDS).words).toEqual(["ACRID", "ACTED"]);
    // a held word of a set nobody has seen stays out, even in a set's words when that set is released
    const stray = setPick({ ...GARDEN, words: [...GARDEN.words, word("ABUSE")] });
    expect(listDictionary(q({ set: stray }), statusOf, DIST, wordTier, WORDS).words).not.toContain("ABUSE");
  });

  it("a revealed set's words are never counted as open: not spellable, one or two away, finished, or unclaimed", () => {
    // the bag spells ACRID and ACTED, and the list of held words may be missing: they read as open
    const readsOpen = (w: string): EntryStatus => (w === "JAZZY" ? "sale" : "open");
    for (const status of [statusOf, readsOpen]) {
      const r = listDictionary(q({ set: setPick(KITCHEN), letter: 0 }), status, DIST, wordTier, WORDS);
      expect(r.counts).toEqual({ can: 0, one: 0, two: 0, letter: 0 });
      for (const filter of ["can", "one", "two", "unclaimed", "letter"] as const) expect(listDictionary(q({ filter, letter: 0, set: setPick(KITCHEN) }), status, DIST, wordTier, WORDS).words).toEqual([]);
    }
  });

  it("“Can spell” with a set is exactly Spell's list for that set", () => {
    const spellable = WORDS.filter((w, i) => statusOf(w) === "open" && DIST[i].missing === 0 && DIST[i].away === 0);
    for (const s of [GARDEN, ROCKS]) {
      const dict = listDictionary(q({ filter: "can", sort: "az", set: setPick(s) }), statusOf, DIST, wordTier, WORDS).words;
      const spell = spellList(spellable, { query: "", tier: "All", set: setPick(s).words, order: "az" }, wordTier);
      expect(dict).toEqual(spell);
    }
  });
});

describe("which sets a filter offers", () => {
  const all = [LOCKED, KITCHEN, GARDEN, ROCKS];
  it("Spell: released sets only, soonest news first; the Dictionary: revealed ones too; never a locked slot", () => {
    expect(filterSets(all, NOW, false).map((s) => s.id)).toEqual([4, 3]); // Rocks is fresh, Garden Party old news
    expect(filterSets(all, NOW, true).map((s) => s.id)).toEqual([4, 2, 3]);
  });
  it("a chosen set that is no longer offered is no choice at all", () => {
    expect(chosenSet([GARDEN], 3)).toBe(GARDEN);
    expect(chosenSet([GARDEN], 2)).toBeNull();
    expect(chosenSet([GARDEN], null)).toBeNull();
  });
});

describe("Spell's list", () => {
  const spellable = ["ABODE", "ACORN", "ABORT", "BREAD"];
  it("the search matches anywhere in the word, in any case, under the rarity and the set", () => {
    const base = { tier: "All" as const, set: null, order: "az" as const };
    expect(spellList(spellable, { ...base, query: " or " }, wordTier)).toEqual(["ACORN", "ABORT"]);
    expect(spellList(spellable, { ...base, query: "ab", set: new Set(["ABODE", "ACORN"]) }, wordTier)).toEqual(["ABODE"]);
    expect(spellList(spellable, { ...base, query: "" }, wordTier)).toEqual(spellable);
  });
  it("counts what the search finds that the switch and the chips hide", () => {
    expect(hiddenBySearch(spellable, [], "ab")).toBe(2);
    expect(hiddenBySearch(spellable, ["ABODE"], "ab")).toBe(1);
    expect(hiddenBySearch(spellable, [], "")).toBe(0);
  });
  it("says why a whole word isn't listed, only when the list is empty", () => {
    const everything = new Set(spellable);
    const revealed = (w: string) => KITCHEN.words.some((x) => x.word === w);
    const why = (typed: string, listed: string[] = []) => typedWhy(typed, listed, everything, statusOf, revealed, true, isWord);
    expect(why("zzzzz")).toBe("notWord");
    expect(why("abort")).toBe("hidden");
    expect(why("ABUSE")).toBe("notYet"); // held, in a set nobody has seen: named in no set
    expect(why("ACRID")).toBe("entry"); // a revealed set's: the Dictionary's entry says it
    expect(why("QUAKE")).toBe("entry");
    expect(why("JAZZY")).toBe("entry");
    expect(why("abor")).toBeNull();
    expect(why("ABORT", ["ABORT"])).toBeNull();
  });
});

describe("the chip row", () => {
  afterEach(cleanup);
  it("draws nothing with no sets to offer", () => {
    const { container } = render(<SetChips sets={[]} counts={new Map()} chosen={null} onChoose={() => {}} />);
    expect(container.innerHTML).toBe("");
  });
  it("a tap chooses a set, a tap on the chosen chip lets it go, and the chosen chip is never disabled", () => {
    const chose: (number | null)[] = [];
    const { rerender } = render(<SetChips sets={[GARDEN, ROCKS]} counts={new Map([[3, 2], [4, 0]])} chosen={null} onChoose={(id) => chose.push(id)} />);
    const chip = (name: RegExp) => within(screen.getByRole("group", { name: "Sets" })).getByRole("button", { name });
    expect((chip(/Rocks/) as HTMLButtonElement).disabled).toBe(true);
    expect(chip(/Garden Party/).textContent).toContain("(2)");
    fireEvent.click(chip(/Garden Party/));
    rerender(<SetChips sets={[GARDEN, ROCKS]} counts={new Map([[3, 0], [4, 0]])} chosen={3} onChoose={(id) => chose.push(id)} />);
    expect(chip(/Garden Party/).getAttribute("aria-pressed")).toBe("true");
    expect((chip(/Garden Party/) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(chip(/Garden Party/));
    expect(chose).toEqual([3, null]);
  });
  it("a collab set's chip carries its logo first, as supplied; a set with no stamp carries none", () => {
    const stamp = "/api/sets/5/stamp?v=1";
    const COLLAB: ShownSet = { ...GARDEN, id: 5, name: "Made-up Collab", collab: { partner: "Made-up", url: null, colorA: "#123456", colorB: "#abcdef", stamp } };
    const NO_STAMP: ShownSet = { ...GARDEN, id: 6, name: "No Stamp", collab: { partner: "Made-up", url: null, colorA: "#123456", colorB: "#abcdef", stamp: null } };
    render(<SetChips sets={[COLLAB, NO_STAMP, ROCKS]} counts={new Map([[5, 2], [6, 1], [4, 1]])} chosen={5} onChoose={() => {}} />);
    const chip = (name: RegExp) => within(screen.getByRole("group", { name: "Sets" })).getByRole("button", { name });
    const img = chip(/Made-up Collab/).querySelector("img")!;
    expect(img.getAttribute("src")).toBe(stamp);
    // on the left, before the name, on the chosen chip as on any other
    expect(chip(/Made-up Collab/).firstElementChild!.contains(img)).toBe(true);
    // only ever scaled: no filter, blend, or opacity of its own
    expect(img.getAttribute("style")).toBeNull();
    expect(img.className).not.toMatch(/opacity|blend|grayscale|invert|brightness|sepia|saturate|hue/);
    expect(chip(/No Stamp/).querySelector("img")).toBeNull();
    expect(chip(/Rocks/).querySelector("img")).toBeNull();
  });
});

// ---- the screens, in the practice game ----

const fake = { known: true, list: [] as PublicSet[], held: null as Set<string> | null, released: undefined as number | undefined, total: undefined as number | undefined };
/** The words the game offers (decisions.md #111): every word but the held ones. */
function offeredLess(held: ReadonlySet<string> | null) {
  const offeredWords = held ? WORDS.filter((w) => !held.has(w)) : WORDS;
  return { offeredWords, offered: new Set(offeredWords) };
}
// the server's one-word answer, from the bundled list (decisions.md #111: the browser has none)
vi.mock("@/components/game/useWordLookup", () => import("./word-lookup-mock"));
vi.mock("@/components/game/useSets", () => ({
  useSets: () => ({ held: fake.held, collab: new Map(), known: fake.known, sets: fake.list, setNameOf: () => undefined, released: fake.released, total: fake.total, gate: false, ...offeredLess(fake.held) }),
  useMinuteClock: () => NOW,
}));
vi.mock("@/components/game/useWorld", () => ({ useWorld: () => ({ data: undefined }), useMyWallets: () => new Set<string>(), shortAddress: (a: string) => a }));
vi.mock("@/components/scenes/useWordScene", () => ({ useWordScene: () => ({ scene: "stage" }) }));

const { GameProvider, useGame } = await import("@/components/game/state");
const { ClaimScreen } = await import("@/components/game/screens/ClaimScreen");
const { DictionaryScreen } = await import("@/components/game/screens/DictionaryScreen");
let g!: ReturnType<typeof useGame>;
function Grab() {
  g = useGame();
  return null;
}
const play = (Screen: () => React.JSX.Element) => {
  fake.list = [LOCKED, KITCHEN, GARDEN, ROCKS];
  fake.held = HELD;
  fake.known = true;
  return render(
    <GameProvider>
      <Grab />
      <Screen />
    </GameProvider>,
  );
};
const chips = () => within(screen.getByRole("group", { name: "Sets" }));
const tap = (name: RegExp) => act(() => void fireEvent.click(chips().getByRole("button", { name })));

describe("Spell", () => {
  afterEach(cleanup);
  // a word's row: its name in the row's own heading
  const rows = (c: HTMLElement) => [...c.querySelectorAll(".cel-sm .flex-1 > .font-display")].map((e) => e.textContent);
  const search = (text: string) => act(() => void fireEvent.change(screen.getByRole("searchbox", { name: "Search the words you can spell" }), { target: { value: text } }));

  it("offers released sets only, each with the words the letters spell in it", () => {
    play(ClaimScreen);
    expect(chips().queryByRole("button", { name: /Kitchen/ })).toBeNull();
    expect(chips().getByRole("button", { name: /Garden Party/ }).textContent).toContain("(2)");
    expect((chips().getByRole("button", { name: /Rocks/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a set chip lists exactly its spellable words; a second tap shows every word again", () => {
    const { container } = play(ClaimScreen);
    const before = rows(container);
    for (const w of HELD) expect(before).not.toContain(w);
    tap(/Garden Party/);
    expect(rows(container).sort()).toEqual(["ABODE", "ACORN"]);
    tap(/Garden Party/);
    expect(rows(container)).toEqual(before);
  });

  it("the search narrows the list as the player types", () => {
    const { container } = play(ClaimScreen);
    search("abo");
    const found = rows(container);
    expect(found.length).toBeGreaterThan(1);
    for (const w of found) expect(w).toContain("ABO");
  });

  it("a whole word that isn't listed says why: not a word, not available yet, hidden, or as the Dictionary shows it", () => {
    const { container } = play(ClaimScreen);
    search("zzzzz");
    expect(screen.getByText("ZZZZZ isn’t a dictionary word.")).toBeTruthy();
    search("abuse");
    expect(screen.getByText("ABUSE joins the game in an upcoming themed set.")).toBeTruthy();
    search("quake");
    expect(screen.getByText("You can’t claim QUAKE now.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /QUAKE/ })).toBeTruthy(); // the Dictionary's entry: a tap opens the word
    search("acrid");
    expect(screen.getByText("You can’t claim ACRID now.")).toBeTruthy();
    expect(screen.getByText("You have its letters")).toBeTruthy(); // a revealed set's word: counted, never "You can spell it"
    // a word the letters spell, hidden by the chosen set
    search("");
    tap(/Garden Party/);
    search("abort");
    expect(screen.getByText(/ABORT is hidden by your filters/)).toBeTruthy();
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Show all" })));
    expect(rows(container)).toEqual(["ABORT"]);
    expect(chips().getByRole("button", { name: /Garden Party/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("a part of a word that only the filters hide says so, and never “No word” (Bugbot on #352)", () => {
    const { container } = play(ClaimScreen);
    tap(/Garden Party/);
    search("bor");
    expect(rows(container)).toEqual([]);
    const line = screen.getByText(/you can spell (has|have) “bor” in (it|them), but your filters hide (it|them)\./);
    expect(line.textContent).not.toMatch(/No word/);
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Show all" })));
    expect(rows(container).length).toBeGreaterThan(0);
    for (const w of rows(container)) expect(w).toContain("BOR");
    // with nothing hidden, the plain line
    search("xq");
    expect(screen.getByText("No word you can spell has “xq” in it.")).toBeTruthy();
  });

  it("no row while the sets aren't known", () => {
    play(ClaimScreen);
    cleanup();
    fake.known = false;
    render(
      <GameProvider>
        <ClaimScreen />
      </GameProvider>,
    );
    expect(screen.queryByRole("group", { name: "Sets" })).toBeNull();
  });
});

describe("the Dictionary", () => {
  afterEach(() => {
    cleanup();
    fake.released = undefined;
    fake.total = undefined;
  });
  // the list's entries, not the Sets section's above it
  const entries = (c: HTMLElement) =>
    [...c.querySelectorAll("button span.font-display")].filter((e) => !e.closest("[data-section='sets']")).map((e) => e.textContent);

  it("offers revealed sets too, and a set chip lists its words under the other filters", () => {
    const { container } = play(DictionaryScreen);
    expect(chips().getByRole("button", { name: /Kitchen/ }).textContent).toContain("(2)");
    tap(/Garden Party/);
    expect(entries(container).sort()).toEqual(["ABODE", "ACORN", "JAZZY", "QUAKE"]);
    tap(/Kitchen/);
    expect(entries(container).sort()).toEqual(["ACRID", "ACTED"]);
    expect(entries(container)).not.toContain("ABUSE");
  });

  it("the Market's link lands on every word it counted: it lets go of a chosen set", () => {
    play(DictionaryScreen);
    tap(/Garden Party/);
    act(() => g.nav("dictionary", "needs:q"));
    expect(chips().getByRole("button", { name: /Garden Party/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("at launch (only locked sets), shows no Sets tab and no locked wall, just an inline held-word note linking to reminders", () => {
    fake.list = Array.from({ length: 14 }, () => LOCKED);
    fake.held = HELD;
    fake.known = true;
    fake.released = 4071;
    fake.total = 4379;
    render(
      <GameProvider>
        <Grab />
        <DictionaryScreen />
      </GameProvider>,
    );
    expect(screen.queryByText("A new set is coming")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Sets · / })).toBeNull();
    const toggle = screen.getByRole("button", { name: /308 held for upcoming sets/ });
    act(() => void fireEvent.click(toggle));
    expect(screen.getByText(/308 more words are held back for upcoming themed sets\./)).toBeTruthy();
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Set reminders" })));
    expect(g.state.sheet).toEqual({ kind: "profile", focus: "reminders" });
  });

  it("once sets are public, switches cleanly between Words and Sets, lands on Sets from nav('dictionary', 'sets'), and jumps back via Filter in Words", () => {
    const { container } = play(DictionaryScreen);
    // Opens on Words with the slim live-drop callout (Rocks is fresh, Kitchen is revealed)
    expect(screen.getByRole("button", { name: /^Words · / })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Sets · 3/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Open Sets/ })).toBeTruthy();
    // Leftover search / filter on Words must be cleared when jumping from Sets via Filter in Words
    act(() => void fireEvent.change(screen.getByRole("searchbox", { name: "Search the dictionary" }), { target: { value: "zzzz" } }));
    // Clicking the live-drop callout opens the Sets tab with Live & upcoming + Unlocked sets + single More coming footer
    act(() => void fireEvent.click(screen.getByRole("button", { name: /Open Sets/ })));
    expect(container.querySelector("section[data-section='sets']")).toBeTruthy();
    expect(screen.getByText("Live & upcoming")).toBeTruthy();
    expect(screen.getByText("Unlocked sets")).toBeTruthy();
    expect(screen.getAllByText("More coming")).toHaveLength(1);
    // Filter in Words switches back to Words with Garden Party chosen and leftover search cleared
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Filter in Words" })));
    expect((screen.getByRole("searchbox", { name: "Search the dictionary" }) as HTMLInputElement).value).toBe("");
    expect(chips().getByRole("button", { name: /Garden Party/ }).getAttribute("aria-pressed")).toBe("true");
    expect(entries(container).sort()).toEqual(["ABODE", "ACORN", "JAZZY", "QUAKE"]);
    // Deep link to sets opens Sets tab; deep link to needs:<letter> returns to Words
    act(() => g.nav("dictionary", "sets"));
    expect(container.querySelector("section[data-section='sets']")).toBeTruthy();
    act(() => g.nav("dictionary", "needs:q"));
    expect(container.querySelector("section[data-section='sets']")).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Search the dictionary" })).toBeTruthy();
  });
});
