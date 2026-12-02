// @vitest-environment jsdom
/**
 * Interactive landing page modules:
 * - LandingHeroCard switches across live faces/presets and flips front <-> back.
 * - LandingCardPlayground previews any 5-letter dictionary word, rejects unknown words cleanly,
 *   switches card faces and finishes, and flips front <-> back.
 * - WakeDemo wakes the sleeping letter on tap and toggles aria-pressed.
 * - OnchainSpecs renders the ERC-1155 / ERC-721 / fairness breakdown with derived dictionary count.
 * - The whole page: a row that scrolls in its own box sits in grid boxes that may shrink, so the
 *   hero fits a phone.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { EXAMPLE_COUNT, HOUSE_WORD, exampleSlots } from "@/lib/examples";
import { EXAMPLE_POOL } from "@/lib/examplePool";
import { MYTHICS } from "@/lib/ranking";
import { WORDS as ALL_WORDS } from "@/lib/dictionary";
import { slotsFor } from "@/lib/sets/landingExamples";
import { LandingHeroCard, type HeroPreset } from "@/components/landing/LandingHeroCard";
import { LandingCardPlayground } from "@/components/landing/LandingCardPlayground";
import { WakeDemo } from "@/components/landing/WakeDemo";
import { OnchainSpecs } from "@/components/landing/OnchainSpecs";
import { LandingPage } from "@/components/landing/LandingPage";
import { WORDS } from "@/lib/howItWorks";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(cleanup);

// The words the game offers (GET /api/dictionary/words, decisions.md #111): every word unless a
// test holds some back, and not known at all while `known` is false. Made-up held words only: a
// whole block of the example pool, never a guess at a real set.
const offeredMock = vi.hoisted(() => ({ held: new Set<string>(), known: true }));
// the server's one-word answer, from the bundled list (decisions.md #111: the browser has none)
vi.mock("@/components/game/useWordLookup", () => import("./word-lookup-mock"));
vi.mock("@/components/landing/useOfferedWords", async () => {
  const { WORDS: ALL } = await import("@/lib/dictionary");
  return {
    useOfferedWords: () => {
      if (!offeredMock.known) return { words: null, offered: null, failed: false };
      const words = ALL.filter((w) => !offeredMock.held.has(w));
      return { words, offered: new Set(words), failed: false };
    },
  };
});
/** The page's slots when every word is on offer. */
const ALL_OFFERED = exampleSlots(MYTHICS[0], EXAMPLE_POOL.slice(0, EXAMPLE_COUNT))!;
/** A made-up held block: the pool's first EXAMPLE_COUNT words. */
const FIRST_BLOCK = EXAMPLE_POOL.slice(0, EXAMPLE_COUNT);

const PRESETS: readonly HeroPreset[] = [
  { word: "JAZZY", scene: "stage", faceName: "Stage", upper: [true, true, false, false, false], gild: 0 },
  { word: "QUILL", scene: "bookshelf", faceName: "Bookshelf", upper: [true, true, true, false, false], gild: 0 },
];

describe("interactive landing modules", () => {
  it("LandingHeroCard switches presets and flips to the engraved back", () => {
    render(<LandingHeroCard presets={PRESETS} initialFront={<div data-testid="ssr-front">JAZZY</div>} />);
    expect(screen.getByTestId("ssr-front")).toBeTruthy();

    // Flip to back
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Back" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByAltText(/The back of JAzzy’s card/)).toBeTruthy();

    // Switch preset resets to front and updates caption
    fireEvent.click(screen.getByRole("button", { name: /QUILL/ }));
    expect(screen.getByRole("button", { name: "Front" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Bookshelf/, { selector: "p" })).toBeTruthy();
  });

  it("LandingCardPlayground accepts dictionary words, flags invalid 5-letter input, and switches faces/finishes", () => {
    render(<LandingCardPlayground initial={ALL_OFFERED.lead} quick={ALL_OFFERED.quick} />);
    const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ });
    expect((input as HTMLInputElement).value).toBe("CRANE");

    // Invalid 5-letter word shows polite feedback and keeps previous valid word on card
    fireEvent.change(input, { target: { value: "zzzzz" } });
    expect(screen.getByText(/ZZZZZ isn’t in the dictionary/)).toBeTruthy();

    // Clicking a quick pick switches the live word
    fireEvent.click(screen.getByRole("button", { name: "JAZZY" }));
    expect((input as HTMLInputElement).value).toBe("JAZZY");

    // Switching face and finish updates aria-pressed (Shop face is clearly marked)
    const spaceBtn = screen.getByRole("button", { name: /Outer Space · Shop/ });
    fireEvent.click(spaceBtn);
    expect(spaceBtn.getAttribute("aria-pressed")).toBe("true");

    const holoBtn = screen.getByRole("button", { name: "Holographic" });
    fireEvent.click(holoBtn);
    expect(holoBtn.getAttribute("aria-pressed")).toBe("true");

    // Flip button turns to back
    fireEvent.click(screen.getByRole("button", { name: "Flip to back" }));
    expect(screen.getByRole("button", { name: "Show front" })).toBeTruthy();
  });

  it("LandingCardPlayground never draws or offers a word held back for a set (decisions.md #111)", async () => {
    offeredMock.held = new Set(FIRST_BLOCK);
    // the page couldn't read the words (the house card, no picks): the playground asks the server for
    // its picks (the pool stays there), and this browser can read the words on offer
    const served = slotsFor(new Set(ALL_WORDS.filter((w) => !offeredMock.held.has(w))))!.quick;
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ ok: true, quick: served }), { status: 200 });
    });
    try {
      render(<LandingCardPlayground initial={HOUSE_WORD} quick={null} />);
      const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ }) as HTMLInputElement;
      const next = EXAMPLE_POOL[EXAMPLE_COUNT]; // the first word of the pool on offer
      await waitFor(() => expect(input.value).toBe(next));
      expect(asked).toEqual(["/api/dictionary/examples"]);
      expect(screen.getByText(`Like how ${next} looks?`)).toBeTruthy();
      expect(screen.getByRole("button", { name: next })).toBeTruthy(); // the control for the next line
      for (const w of FIRST_BLOCK) expect(screen.queryByRole("button", { name: w })).toBeNull();
      // typed in, a held word is the game's one line, and the card stays
      fireEvent.change(input, { target: { value: FIRST_BLOCK[1].toLowerCase() } });
      expect(screen.getByText(`${FIRST_BLOCK[1]} joins the game in an upcoming themed set.`)).toBeTruthy();
      expect(screen.getByText(`Like how ${next} looks?`)).toBeTruthy();
    } finally {
      offeredMock.held = new Set();
      vi.unstubAllGlobals();
    }
  });

  it("LandingCardPlayground asks the server only when the page had no picks, and offers none when it can't answer", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ ok: false }), { status: 503 });
    });
    try {
      render(<LandingCardPlayground initial={ALL_OFFERED.lead} quick={ALL_OFFERED.quick} />);
      expect(screen.getByRole("button", { name: ALL_OFFERED.quick[1] })).toBeTruthy();
      cleanup();
      render(<LandingCardPlayground initial={HOUSE_WORD} quick={null} />);
      await waitFor(() => expect(asked).toEqual(["/api/dictionary/examples"]));
      expect(screen.queryByRole("group", { name: "Sample words" })?.querySelectorAll("button").length ?? 0).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("LandingCardPlayground draws a word typed before the words on offer were known, once they are (Bugbot on #526)", () => {
    offeredMock.known = false;
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
    try {
      const { rerender } = render(<LandingCardPlayground initial={HOUSE_WORD} quick={null} />);
      const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ }) as HTMLInputElement;
      expect(input.value).toBe(""); // the house card is no word to search for
      expect(screen.queryByRole("group", { name: "Sample words" })?.querySelectorAll("button").length ?? 0).toBe(0); // no pick yet
      fireEvent.change(input, { target: { value: "pixel" } });
      expect(screen.getByText(`Like how ${HOUSE_WORD} looks?`)).toBeTruthy(); // not drawn: can't tell yet
      offeredMock.known = true;
      rerender(<LandingCardPlayground initial={HOUSE_WORD} quick={null} />);
      expect(screen.getByText("Like how PIXEL looks?")).toBeTruthy();
    } finally {
      offeredMock.known = true;
      vi.unstubAllGlobals();
    }
  });

  it("the front page hands the playground no picks when it couldn't read the words, so it asks the server (step 3)", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ ok: false }), { status: 503 });
    });
    try {
      render(<LandingPage examples={null} />);
      await waitFor(() => expect(asked).toContain("/api/dictionary/examples"));
      cleanup();
      asked.length = 0;
      render(<LandingPage examples={ALL_OFFERED} />);
      await new Promise((r) => setTimeout(r, 50));
      expect(asked).not.toContain("/api/dictionary/examples"); // the page's own picks: no question
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the front page's HTML names only words the game offers, and none at all when it can't tell (decisions.md #111)", () => {
    // A made-up held block: the pool's first words and the ten rarest Mythics.
    const held = new Set([...FIRST_BLOCK, ...MYTHICS.slice(0, 10)]);
    const slots = slotsFor(new Set(ALL_WORDS.filter((w) => !held.has(w))))!;
    // On the server the browser's own read hasn't happened: the hook has nothing yet.
    offeredMock.known = false;
    // Class names are not words a reader sees (a colour is named `candy`).
    const html = renderToStaticMarkup(<LandingPage examples={slots} />).replace(/class="[^"]*"/g, "");
    // the control: the words it picked are in the HTML as words
    for (const w of [slots.rarest, slots.lead, ...slots.hero, ...slots.deck, ...slots.quick]) expect(html, w).toMatch(new RegExp(`\\b${w}\\b`));
    expect(slots.rarest).toBe(MYTHICS[10]);
    for (const w of held) expect(html, w).not.toMatch(new RegExp(`\\b${w}\\b`, "i"));

    const unknown = renderToStaticMarkup(<LandingPage examples={null} />).replace(/class="[^"]*"/g, "");
    expect(unknown).toContain(HOUSE_WORD);
    for (const w of [...EXAMPLE_POOL, ...MYTHICS]) expect(unknown, w).not.toMatch(new RegExp(`\\b${w}\\b`, "i"));
    offeredMock.known = true;
  });

  it("WakeDemo toggles sleeping y awake on tap", () => {
    render(<WakeDemo />);
    const btn = screen.getByRole("button", { name: /Tap to wake y/ });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(btn.textContent).toContain("Awake! Tap to nap");
  });

  it("OnchainSpecs displays ERC-1155, ERC-721, and derived dictionary count", () => {
    render(<OnchainSpecs example="QUILL" />);
    expect(screen.getByText(/Only one wallet can hold QUILL at a time/)).toBeTruthy();
    cleanup();
    render(<OnchainSpecs example={null} />);
    expect(screen.getByText(/Only one wallet can hold a word at a time/)).toBeTruthy();
    expect(screen.getByText("ERC-1155")).toBeTruthy();
    expect(screen.getByText(/ERC-721/)).toBeTruthy();
    expect(screen.getByText(new RegExp(WORDS))).toBeTruthy();
  });

  it("a row that scrolls in its own box sits in grid boxes that may shrink, so the hero fits a phone", () => {
    // A grid item is never narrower than its contents unless it carries `min-w-0`, and a row that
    // does not wrap is as wide as all its chips. Without the class the hero’s one column was
    // 687 px wide on every phone: the card and the paragraph were cut at the right edge, and the
    // switcher had nothing to scroll, so its last chips could not be reached. jsdom lays nothing
    // out, so this holds the classes; the widths themselves were measured in Chromium and WebKit.
    const { container } = render(<LandingPage />);
    const switcher = screen.getByRole("group", { name: "Featured cards" });
    // one swipeable row on a phone: a scroller of its own, no wider than its column
    expect(switcher.classList.contains("overflow-x-auto")).toBe(true);
    expect(switcher.classList.contains("max-w-full")).toBe(true);

    const isGrid = (el: Element) => [...el.classList].some((c) => /(^|:)(inline-)?grid$/.test(c));
    const scrollers = [...container.querySelectorAll(`[class~="overflow-x-auto"]`)];
    expect(scrollers).toContain(switcher);
    for (const row of scrollers) {
      for (let el: Element = row; el.parentElement && el !== container; el = el.parentElement) {
        if (isGrid(el.parentElement)) expect(el.classList.contains("min-w-0"), `<${el.tagName.toLowerCase()} class="${el.className}"> holds a row that scrolls`).toBe(true);
      }
    }
  });
});
