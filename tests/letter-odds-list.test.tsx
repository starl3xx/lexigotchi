// @vitest-environment jsdom
/**
 * The Mint tab's odds list (components/game/LetterOdds.tsx): the whole alphabet, A to Z, each letter
 * with its actual odds (starl3xx, 2026-11-25). With the chain's supply, a sold-out letter says so and
 * the rest rise; only a letter running low says how many are left ("only for the low ones").
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, cleanup, within, fireEvent } from "@testing-library/react";
import { ALPHABET, GRAILS, LETTER_SLOTS, LETTER_SUPPLY_CAP } from "@/lib/economy";
import { LetterOdds, supplyStatus } from "@/components/game/LetterOdds";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const idx = (ch: string) => ch.toUpperCase().charCodeAt(0) - 65;
const caps = ALPHABET.map((ch) => LETTER_SUPPLY_CAP[ch]);
const plenty = caps.map((c) => Math.floor(c * 0.6));
const row = (letter: string) => document.querySelector<HTMLElement>(`li[data-letter="${letter}"]`)!;
const rows = () => [...document.querySelectorAll<HTMLElement>("li[data-letter]")];

afterEach(cleanup);

describe("the Mint tab’s letter odds", () => {
  it("lists the whole alphabet, A to Z, each with its odds", () => {
    render(<LetterOdds />);
    expect(rows().map((r) => r.dataset.letter).join("")).toBe("abcdefghijklmnopqrstuvwxyz");
    expect(within(row("e")).getByText("10.4%")).toBeTruthy();
    expect(within(row("q")).getByText("0.20%")).toBeTruthy();
    expect(within(row("j")).getByText("0.31%")).toBeTruthy();
    expect(screen.getByText("About 1 pack in 100 has a q.")).toBeTruthy();
    // nothing about supply where there is none (the practice game)
    expect(screen.queryByText(/left$/)).toBeNull();
    expect(screen.queryByText("Sold out")).toBeNull();
    expect(screen.queryByText(/Checking|Couldn’t check/)).toBeNull();
  });

  it("says “pull”, the Mint tab’s word, and never “draw” (docs/messaging.md)", () => {
    const supply = plenty.map((n, i) => (i === idx("q") ? 0 : n));
    for (const props of [{}, { available: supply, caps }, { status: "checking" as const }, { status: "failed" as const }]) {
      const { container, unmount } = render(<LetterOdds {...props} />);
      expect(container.textContent).not.toMatch(/\bdraw(s|n)?\b/i);
      unmount();
    }
    render(<LetterOdds />);
    expect(screen.getByText("A pack is 5 pulls")).toBeTruthy();
  });

  it("is not a card, and nothing in it moves", () => {
    const { container } = render(<LetterOdds />);
    expect(container.querySelector(".cel, .cel-sm")).toBeNull();
    expect(container.innerHTML).not.toMatch(/animate-/);
  });

  it("a sold-out letter says so, shows no odds, and the other letters’ odds rise", () => {
    render(<LetterOdds available={plenty.map((n, i) => (i === idx("e") ? 0 : n))} caps={caps} />);
    expect(within(row("e")).getByText("Sold out")).toBeTruthy();
    expect(within(row("e")).getByText("–")).toBeTruthy();
    expect(within(row("e")).queryByText(/%/)).toBeNull();
    // a was 8.5% with e in the draw
    expect(within(row("a")).getByText("9.5%")).toBeTruthy();
    expect(screen.getByText(/^e is sold out and can’t be pulled, so every other letter comes up more often\./)).toBeTruthy();
  });

  it("only a letter running low says how many are left", () => {
    const available = plenty.map((n, i) => (i === idx("x") ? 7 : n));
    render(<LetterOdds available={available} caps={caps} />);
    expect(within(row("x")).getByText("7 left")).toBeTruthy();
    expect(screen.getAllByText(/ left$/)).toHaveLength(1);
    // a plentiful letter: its odds, and nothing else
    expect(row("a").textContent).toBe("a:a8.5%");
  });

  it("names the rarest letter STILL in the draw, with the article its name takes", () => {
    render(<LetterOdds available={plenty.map((n, i) => (i === idx("q") || i === idx("j") ? 0 : n))} caps={caps} />);
    expect(screen.getByText(/^About 1 pack in \d+ has an x\.$/)).toBeTruthy();
    expect(screen.getByText(/^j and q are sold out/)).toBeTruthy();
  });

  it("counts the sold-out letters when there are many", () => {
    render(<LetterOdds available={plenty.map((n, i) => (i < 6 ? 0 : n))} caps={caps} />);
    expect(screen.getByText(/^6 letters are sold out/)).toBeTruthy();
  });

  it("with every letter sold out, shows no odds and promises nothing", () => {
    render(<LetterOdds available={caps.map(() => 0)} caps={caps} />);
    expect(screen.getAllByText("Sold out")).toHaveLength(26);
    expect(screen.queryByText(/About 1 pack/)).toBeNull();
    // nothing "comes up more often" when nothing can be pulled (Bugbot on #228)
    expect(screen.queryByText(/comes up more often|already count/)).toBeNull();
    expect(screen.getByText("Every letter is sold out, so nothing is left to pull. Letters still change hands in the Market.")).toBeTruthy();
  });

  it("says what the odds are while the supply read loads, and after it fails", () => {
    const { unmount } = render(<LetterOdds status="checking" />);
    expect(screen.getByText("Checking which letters can still be pulled…")).toBeTruthy();
    expect(within(row("e")).getByText("10.4%")).toBeTruthy();
    unmount();
    render(<LetterOdds status="failed" />);
    expect(screen.getByText(/^Couldn’t check which letters have sold out\. These are the odds with none sold out/)).toBeTruthy();
  });

  it("M1-M5: switches per-pack odds & rarest sort, marks the 5 Grails, inspects letters, and shows bag counts when held", () => {
    const held = new Array<number>(26).fill(0);
    held[idx("a")] = 3;
    const heldUpper = new Array<number>(26).fill(0);
    heldUpper[idx("q")] = 1;
    const onMarket = vi.fn();
    const onDict = vi.fn();
    const onPress = vi.fn();

    render(
      <LetterOdds
        held={held}
        heldUpper={heldUpper}
        onFindMarket={onMarket}
        onNeedsDictionary={onDict}
        onOpenLetterpress={onPress}
      />,
    );

    // M3: exact 5 Grails marked
    const grailLetters = rows()
      .filter((r) => r.dataset.grail === "true")
      .map((r) => r.dataset.letter?.toUpperCase())
      .sort();
    expect(grailLetters).toEqual([...GRAILS].sort());

    // M5: quiet bag counts appear when the player holds at least one letter
    expect(within(row("a")).getByText("×3")).toBeTruthy();
    expect(within(row("q")).getByText("need")).toBeTruthy();

    // M1: Per pull -> Per pack (5)
    fireEvent.click(screen.getByRole("button", { name: "Per pack" }));
    expect(within(row("q")).getByText("1.00%")).toBeTruthy();
    expect(within(row("q")).getByText("1 in 100")).toBeTruthy();

    // M2: A-Z (default) -> Rarest
    fireEvent.click(screen.getByRole("button", { name: "Rarest" }));
    expect(rows().slice(0, 5).map((r) => r.dataset.letter)).toEqual(["q", "j", "x", "z", "v"]);

    // M4: Tap-a-letter Specimen Inspector with Market, Dictionary & Letterpress jumps
    fireEvent.click(within(row("q")).getByRole("button"));
    const region = screen.getByRole("region", { name: "Letter q details" });
    expect(within(region).getByText("Grail")).toBeTruthy();
    expect(within(region).getByText(String(LETTER_SLOTS.Q))).toBeTruthy();
    expect(within(region).getByText("(+1 CAPS)")).toBeTruthy();

    fireEvent.click(within(region).getByRole("button", { name: "Find q in Market" }));
    fireEvent.click(within(region).getByRole("button", { name: "Words needing q" }));
    fireEvent.click(within(region).getByRole("button", { name: "Letterpress" }));
    expect(onMarket).toHaveBeenCalledWith("q");
    expect(onDict).toHaveBeenCalledWith("q");
    expect(onPress).toHaveBeenCalledTimes(1);

    // Closing dismisses the inspector
    fireEvent.click(within(region).getByRole("button", { name: "Close letter details" }));
    expect(screen.queryByRole("region", { name: "Letter q details" })).toBeNull();
  });

  it("hides quiet bag badges when a player holds zero letters", () => {
    render(<LetterOdds held={new Array<number>(26).fill(0)} />);
    expect(screen.queryByText("need")).toBeNull();
  });

  it("Collector’s Counter eyebrow stays concise without redundant “5 pulls”", () => {
    const src = readFileSync("src/components/game/screens/MintScreen.tsx", "utf8");
    expect(src).toContain("Sealed envelope");
    expect(src).not.toMatch(/Sealed envelope\s*·\s*5 pulls/i);
  });
});

describe("supplyStatus", () => {
  it("the practice game has no supply read, though its disabled query reads as pending", () => {
    expect(supplyStatus(false, false, true)).toBeUndefined();
  });
  it("the chain game: checking while it loads, failed when it has no answer, nothing once it has one", () => {
    expect(supplyStatus(true, false, true)).toBe("checking");
    expect(supplyStatus(true, false, false)).toBe("failed");
    expect(supplyStatus(true, true, false)).toBeUndefined();
  });
});
