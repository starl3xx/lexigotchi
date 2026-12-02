// @vitest-environment jsdom
/**
 * The Dictionary's chips and search after the owner's answers of 2026-11-30: every chip counts what
 * tapping it would show ("Follow filters, add all"), the rows are labelled and scroll sideways on a
 * phone (wrapping from sm), the search takes letters in place with ? as any letter, "No words match." offers "Clear
 * filters", the header reads "You own", and a faded set chip keeps its logo whole.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WORDS } from "@/lib/dictionary";
import { wordTier } from "@/lib/economy";
import { fitsPattern, isPattern, listDictionary, patternLetters, type DictQuery, type EntryStatus } from "@/lib/dictionaryList";
import type { PublicSet } from "@/lib/sets/rules";
import type { ShownSet } from "@/components/game/sets";
import { SetChips } from "@/components/game/SetChips";

// jsdom has no matchMedia; this viewer doesn't ask for reduced motion
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

describe("letters in place", () => {
  it("reads a query with ? or _ from the first letter, each ? or _ any letter", () => {
    expect(isPattern("?A??E")).toBe(true);
    expect(isPattern("A_")).toBe(true);
    expect(isPattern("ABE")).toBe(false);
    expect(fitsPattern("CRANE", "??A?E")).toBe(true);
    expect(fitsPattern("CRANE", "?A??E")).toBe(false);
    expect(fitsPattern("CRANE", "C_")).toBe(true); // half typed: the rest is free
    expect(fitsPattern("CRANE", "?????")).toBe(true);
    expect(fitsPattern("CRANE", "??????")).toBe(false); // a word has five letters
  });

  it("finds exactly the words with those letters in those places", () => {
    const q: DictQuery = { query: "?a??e", tier: "All", filter: "all", sort: "az" };
    const open = (): EntryStatus => "open";
    const words = listDictionary(q, open, null, wordTier, WORDS).words;
    expect(words).toEqual(WORDS.filter((w) => w[1] === "A" && w[4] === "E"));
    expect(words.length).toBeGreaterThan(20);
    // without a ? it is the old search: anywhere in the word
    expect(listDictionary({ ...q, query: "ae" }, open, null, wordTier, WORDS).words).toEqual(WORDS.filter((w) => w.includes("AE")));
  });

  it("names the letters it puts in place, lower case, in order", () => {
    expect(patternLetters("?a??e")).toEqual([
      { letter: "a", place: 2 },
      { letter: "e", place: 5 },
    ]);
    expect(patternLetters("???")).toEqual([]);
    expect(patternLetters("crane")).toEqual([]);
  });
});

describe("the list's totals", () => {
  it("count every word the list could show, nobody's, and someone's, under the search and the rarity", () => {
    const taken = new Set(["CRANE", "JAZZY", "QUAKE"]);
    const statusOf = (w: string): EntryStatus => (taken.has(w) ? "taken" : "open");
    const q: DictQuery = { query: "", tier: "All", filter: "all", sort: "az" };
    const all = listDictionary(q, statusOf, null, wordTier, WORDS);
    expect(all.totals).toEqual({ all: WORDS.length, unclaimed: WORDS.length - 3, claimed: 3, wished: 0 });
    expect(listDictionary({ ...q, filter: "unclaimed" }, statusOf, null, wordTier, WORDS).words.length).toBe(all.totals.unclaimed);
    expect(listDictionary({ ...q, filter: "claimed" }, statusOf, null, wordTier, WORDS).words.length).toBe(all.totals.claimed);
    // the totals don't move with the quick filter chosen: they are its chips' counts
    expect(listDictionary({ ...q, filter: "claimed" }, statusOf, null, wordTier, WORDS).totals).toEqual(all.totals);
    const mythic = listDictionary({ ...q, tier: "Mythic" }, statusOf, null, wordTier, WORDS);
    expect(mythic.totals.all).toBe(WORDS.filter((w) => wordTier(w) === "Mythic").length);
  });
});

describe("a set chip with nothing to show", () => {
  afterEach(cleanup);
  it("fades its words and border, never its logo", () => {
    const set: ShownSet = {
      kind: "released",
      id: 7,
      name: "Made-up Collab",
      words: ["ABODE", "ACORN", "JAZZY", "QUAKE", "CRANE"].map((word) => ({ word, headliner: false })),
      collab: { partner: "Made-up", url: null, colorA: "#123456", colorB: "#abcdef", stamp: "/api/sets/7/stamp?v=1" },
      firstDay: "verified",
      firstDayLabel: null,
      releasedAt: null,
      gateUntil: null,
      perPlayerLimit: 1,
    };
    render(<SetChips sets={[set]} counts={new Map([[7, 0]])} chosen={null} onChoose={() => {}} />);
    const chip = within(screen.getByRole("group", { name: "Sets" })).getByRole("button", { name: /Made-up Collab/ }) as HTMLButtonElement;
    expect(chip.disabled).toBe(true);
    expect(chip.className).not.toContain("opacity");
    expect(chip.className).toContain("disabled:text-ink/40");
    expect(chip.querySelector("img")).toBeTruthy();
  });
});

// ---- the screen, in the practice game ----

const NOW = Date.parse("2026-12-01T12:00:00Z");
const GARDEN: ShownSet = {
  kind: "released",
  id: 3,
  name: "Garden Party",
  words: ["ABODE", "ACORN", "JAZZY", "QUAKE"].map((word) => ({ word, headliner: false })),
  collab: null,
  firstDay: "verified",
  firstDayLabel: null,
  releasedAt: new Date(NOW - 30 * 3_600_000).toISOString(),
  gateUntil: null,
  perPlayerLimit: 1,
};
const fake = { list: [GARDEN] as PublicSet[] };
vi.mock("@/components/game/useSets", () => ({
  useSets: () => ({ held: new Set<string>(), collab: new Map(), known: true, sets: fake.list, setNameOf: () => undefined, released: undefined, gate: false, offeredWords: WORDS, offered: new Set(WORDS) }),
  useMinuteClock: () => NOW,
}));
vi.mock("@/components/game/useWorld", () => ({ useWorld: () => ({ data: undefined }), useMyWallets: () => new Set<string>(), shortAddress: (a: string) => a }));
vi.mock("@/components/scenes/useWordScene", () => ({ useWordScene: () => ({ scene: "stage" }) }));

const { GameProvider } = await import("@/components/game/state");
const { DictionaryScreen } = await import("@/components/game/screens/DictionaryScreen");

const play = () =>
  render(
    <GameProvider>
      <DictionaryScreen />
    </GameProvider>,
  );
const group = (name: string) => within(screen.getByRole("group", { name }));
const tap = (name: string, button: RegExp) => act(() => void fireEvent.click(group(name).getByRole("button", { name: button })));
const countOf = (el: HTMLElement) => Number((el.textContent!.match(/\(([\d,]+)\)/) ?? [])[1]?.replace(/,/g, ""));
// how many words the list holds: the cards drawn, and the rest a "Show more" counts
const listed = (c: HTMLElement) => {
  const cards = [...c.querySelectorAll("button span.font-display")].filter((e) => !e.closest("[data-section='sets']")).length;
  const left = c.textContent!.match(/· ([\d,]+) left/);
  return cards + (left ? Number(left[1].replace(/,/g, "")) : 0);
};
const search = (text: string) => act(() => void fireEvent.change(screen.getByRole("searchbox", { name: "Search the dictionary" }), { target: { value: text } }));

describe("the Dictionary's chips", () => {
  afterEach(cleanup);

  it("are in labelled rows, and the long ones scroll sideways on a phone", () => {
    const { container } = play();
    for (const [name, label] of [["Filter words", "Show"], ["Rarity", "Rarity"], ["This week’s bounty", "Bounty"], ["Sets", "Sets"]] as const) {
      const row = screen.getByRole("group", { name });
      expect(row.firstElementChild!.textContent, name).toBe(label);
    }
    for (const name of ["Filter words", "Rarity", "Sets"]) {
      expect(screen.getByRole("group", { name }).lastElementChild!.className, name).toMatch(/overflow-x-auto.*sm:flex-wrap/);
    }
    expect(container.textContent).toMatch(/You own \d/);
  });

  it("every chip counts what tapping it shows, under everything else that is on", () => {
    const { container } = play();
    const pressed = (name: string) => group(name).queryAllByRole("button").find((b) => b.getAttribute("aria-pressed") === "true") ?? null;
    let checked = 0;
    const check = (on: string[]) => {
      for (const name of ["Filter words", "Rarity", "This week’s bounty", "Sets"]) {
        for (const label of group(name).getAllByRole("button").map((b) => b.textContent!)) {
          const chip = group(name).getByRole("button", { name: label });
          if ((chip as HTMLButtonElement).disabled) continue;
          const n = countOf(chip);
          expect(Number.isFinite(n), `${name}: ${label}`).toBe(true);
          const before = pressed(name);
          // the chosen chip's count is what the list shows now
          if (before === chip) {
            expect(listed(container), `${name}: ${label} (on)`).toBe(n);
            continue;
          }
          act(() => void fireEvent.click(chip));
          expect(listed(container), `${name}: ${label}`).toBe(n);
          checked++;
          // put the row back as it was: the chip chosen before, or this one off again
          act(() => void fireEvent.click(before ? group(name).getByRole("button", { name: before.textContent! }) : group(name).getByRole("button", { name: chip.textContent! })));
        }
      }
      // what was on is still on
      for (const label of on) expect(screen.getAllByRole("button", { name: new RegExp(`^${label}`) }).some((b) => b.getAttribute("aria-pressed") === "true"), label).toBe(true);
    };
    check([]);
    // with "Can spell" on, Mythic counts the Mythic words the player can spell, and so on
    tap("Filter words", /^Can spell/);
    check(["Can spell"]);
    tap("This week’s bounty", /./);
    check(["Can spell"]);
    expect(checked).toBeGreaterThan(20);
    // Unclaimed and Claimed between them are every word
    tap("Filter words", /^All/);
    const all = countOf(group("Filter words").getByRole("button", { name: /^All/ }));
    const un = countOf(group("Filter words").getByRole("button", { name: /^Unclaimed/ }));
    const cl = countOf(group("Filter words").getByRole("button", { name: /^Claimed/ }));
    expect(un + cl).toBe(all);
  });

  it("the search takes letters in place, and says what it asks for", () => {
    const { container } = play();
    expect((screen.getByRole("searchbox", { name: "Search the dictionary" }) as HTMLInputElement).placeholder).toBe("Search the dictionary… (? for any letter)");
    search("?a??e");
    expect(container.textContent).toContain("Words with a as their second letter and e as their fifth.");
    const cards = [...container.querySelectorAll("button span.font-display")].filter((e) => !e.closest("[data-section='sets']")).map((e) => e.textContent!);
    expect(cards.length).toBeGreaterThan(0);
    for (const w of cards) expect(w[1] + w[4], w).toBe("AE");
    search("???");
    expect(container.textContent).toContain("Each ? is any letter.");
    search("??????");
    expect(container.textContent).toContain("A word has five letters.");
    expect(container.textContent).toContain("No words match.");
  });

  it("“No words match.” offers Clear filters, which keeps the search", () => {
    const { container } = play();
    tap("Sets", /Garden Party/);
    search("zz");
    expect(container.textContent).toContain("JAZZY");
    tap("Rarity", /^Common/);
    expect(container.textContent).toContain("No words match.");
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Clear filters" })));
    expect(listed(container)).toBe(WORDS.filter((w) => w.includes("ZZ")).length);
    expect((screen.getByRole("searchbox", { name: "Search the dictionary" }) as HTMLInputElement).value).toBe("zz");
    // with nothing but the search on, there is nothing to clear
    search("qqq");
    expect(container.textContent).toContain("No words match.");
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });
});

describe("the Dictionary's wishlist", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("has no Wishlist chip until a word is wished for", () => {
    localStorage.clear();
    play();
    expect(group("Filter words").queryByRole("button", { name: /^Wishlist/ })).toBeNull();
  });

  it("counts the wished words, shows exactly them, and hearts them", () => {
    localStorage.setItem("lexigotchi:wishes:v1:practice", JSON.stringify({ words: ["QUAKE", "ACORN"], queue: [] }));
    const { container } = play();
    const chip = group("Filter words").getByRole("button", { name: /^Wishlist/ });
    expect(countOf(chip)).toBe(2);
    tap("Filter words", /^Wishlist/);
    const cards = [...container.querySelectorAll("button span.font-display")].filter((e) => !e.closest("[data-section='sets']")).map((e) => e.textContent).sort();
    expect(cards).toEqual(["ACORN", "QUAKE"]);
    expect(container.querySelectorAll('[aria-label="On your wishlist"]').length).toBeGreaterThanOrEqual(2);
  });
});
