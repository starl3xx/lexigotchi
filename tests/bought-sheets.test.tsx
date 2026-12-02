// @vitest-environment jsdom
/**
 * A purchase on the Market celebrates (starl3xx, 2026-11-25: "we need an animation or popup ... when
 * a user purchases a word or letter"). A bought word stands in its scene on the "is yours" sheet
 * (sheets/CelebrateSheet); bought letters hop in over the word they now finish
 * (sheets/BoughtLettersSheet). Driven here through the practice store, the way a player does it.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { WORDS } from "@/lib/dictionary";
import { oneLetterShort, rarestFirst } from "@/lib/market/deals";

// The words the game offers (GET /api/dictionary/words, decisions.md #111): every word, here.
vi.mock("@/components/game/useSets", async (orig) => {
  const real = await orig<typeof import("@/components/game/useSets")>();
  const { WORDS } = await import("@/lib/dictionary");
  const offered = new Set(WORDS);
  return { ...real, useSets: () => ({ ...real.useSets(), offeredWords: WORDS, offered }) };
});


// jsdom has no matchMedia; this viewer doesn't ask for reduced motion
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

let world: { drawn?: Record<string, number> } | undefined;
vi.mock("@/components/game/useWorld", () => ({ useWorld: () => ({ data: world }), useMyWallets: () => new Set<string>(), shortAddress: (a: string) => a }));
// The scene pick is its own subject (tests/scenes.test.tsx); here every word stands on the stage.
vi.mock("@/components/scenes/useWordScene", () => ({ useWordScene: () => ({ scene: "stage" }) }));

const { GameProvider, useGame, mineLower, mineUpper, seedState } = await import("@/components/game/state");
const { stallPicks } = await import("@/components/game/market/practiceMarket");
const { CelebrateSheet, stakeStep } = await import("@/components/game/sheets/CelebrateSheet");
const { BoughtLettersSheet, newlySpellable, newlySpellableWith } = await import("@/components/game/sheets/BoughtLettersSheet");
type GameApi = ReturnType<typeof useGame>;

/** The two sheets, routed as GameApp routes them, and the store handed out for the test to drive. */
let g!: GameApi;
function Host() {
  g = useGame();
  const s = g.state.sheet;
  if (s?.kind === "celebrate") return <CelebrateSheet word={s.word} bought={s.bought} />;
  if (s?.kind === "boughtLetters") return <BoughtLettersSheet letterId={s.letterId} count={s.count} unitPrice={s.unitPrice} had={s.had} />;
  return null;
}
const play = () =>
  render(
    <GameProvider>
      <Host />
    </GameProvider>,
  );
const listing = (word: string) => g.wordBoard.find((l) => l.word === word)!;
// The stall names no word (decisions.md #111): each place takes a word on offer of its rarity, here
// from every word, never the player's own. Found by place, so no word is written here.
const PICKS = stallPicks(WORDS, new Set(seedState().words.map((w) => w.word)));
/** Common, all lowercase, 2.40M. */
const CHEAP = PICKS[7]!;
/** Common, all UPPERCASE. */
const UPPER = PICKS[8]!;
/** The Mythic, 310M: more than the practice bag holds. */
const RAREST = PICKS[0]!;
const ask = (letterId: number) => g.market.letterBook[letterId].asks[0];
const X = "X".charCodeAt(0) - 65;
const E = "E".charCodeAt(0) - 65;

afterEach(() => {
  cleanup();
  world = undefined;
});

describe("a word bought on the Market", () => {
  it("stands in its scene on the “is yours” sheet, over what the player paid", () => {
    play();
    const cheap = listing(CHEAP);
    act(() => g.buyWord(cheap.orderHash));
    expect(g.state.sheet).toEqual({ kind: "celebrate", word: CHEAP, bought: { price: cheap.price } });
    expect(screen.getByText("Congrats!")).toBeTruthy();
    expect(screen.getByText(`${CHEAP} is yours.`)).toBeTruthy();
    expect(screen.getByText(/Bought for/).textContent).toContain("2.40M $WORD");
    // the word is drawn in a scene, celebrating
    expect(document.querySelector("dialog svg")).toBeTruthy();
    // no toast says it a second time
    expect(g.state.toasts).toHaveLength(0);
  });

  it("offers the stake, which a bought word always needs (a staked word can’t be listed)", () => {
    play();
    act(() => g.buyWord(listing(UPPER).orderHash));
    expect(screen.getByText(/Stake it to enter it in the daily jackpot and start earning \$WORD\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Stake it/ }));
    expect(g.state.sheet).toBeNull();
    expect(g.state.words.find((w) => w.word === UPPER)?.staked).toBe(true);
  });

  it("opens the word’s own sheet (its card, Scene, Share) from “See its card”", () => {
    play();
    act(() => g.buyWord(listing(CHEAP).orderHash));
    fireEvent.click(screen.getByRole("button", { name: /See its card/ }));
    expect(g.state.sheet).toEqual({ kind: "word", word: CHEAP });
  });

  it("never promises the jackpot to a word the jackpot already drew", () => {
    world = { drawn: { [CHEAP]: 12, [UPPER]: 13 } };
    play();
    // lowercase and drawn: staking does nothing for it yet, so no Stake button
    act(() => g.buyWord(listing(CHEAP).orderHash));
    expect(screen.getByText(/The jackpot already drew it/)).toBeTruthy();
    expect(screen.queryByText(/enter it in the daily jackpot/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Stake it/ })).toBeNull();
    act(() => g.closeSheet());
    // all UPPERCASE and drawn: it still earns, staked
    act(() => g.buyWord(listing(UPPER).orderHash));
    expect(screen.getByText(/Stake it to start earning \$WORD\. The jackpot already drew it/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Stake it/ })).toBeTruthy();
  });

  it("says it with a toast when another sheet is open, and leaves that sheet alone", () => {
    play();
    act(() => g.openSheet({ kind: "cheatsheet" }));
    act(() => g.buyWord(listing(CHEAP).orderHash));
    expect(g.state.sheet).toEqual({ kind: "cheatsheet" });
    expect(g.state.toasts.map((t) => t.text)).toEqual([`${CHEAP} is yours.`]);
  });

  it("celebrates nothing when the purchase didn’t happen", () => {
    play();
    act(() => g.buyWord(listing(RAREST).orderHash)); // 310M: more than the practice bag holds
    expect(g.state.sheet?.kind).toBe("balance");
    expect(g.state.words.some((w) => w.word === RAREST)).toBe(false);
  });
});

describe("letters bought on the Market", () => {
  it("hop in over the word they finish, the same word the Market’s pick named", async () => {
    play();
    // What the Market's "For you" says an x finishes, before the purchase: nobody's words (a word on
    // the board is its seller's), counted against the one practice bag (decisions.md #32).
    const taken = new Set([...g.state.words.map((w) => w.word), ...g.wordBoard.map((l) => l.word)]);
    const bag = { lower: mineLower(g.state), upper: mineUpper(g.state) };
    const picked = oneLetterShort(bag, bag, WORDS.filter((w) => !taken.has(w))).get(X)!;
    expect(picked.length).toBeGreaterThan(1);
    const x = ask(X);
    await act(async () => void (await g.market.buyLetters(x, 1)));
    expect(g.state.sheet).toEqual({ kind: "boughtLetters", letterId: X, count: 1, unitPrice: x.unitPrice, had: 0 });
    expect(screen.getByText("x is yours.")).toBeTruthy();
    expect(screen.getByText(/Bought for/).textContent).toContain("9.80M $WORD");
    expect(screen.getByText("Now you can spell")).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(`^Claim ${picked[0]} ·`) })).toBeTruthy();
    expect(screen.getByText(`and ${picked.length - 1} more new words on Spell`)).toBeTruthy();
    expect(g.state.toasts).toHaveLength(0);
  });

  it("claim that word from the sheet, and the new word celebrates as a claim does", async () => {
    play();
    await act(async () => void (await g.market.buyLetters(ask(X), 1)));
    const claim = screen.getByRole("button", { name: /^Claim / });
    const word = claim.textContent!.match(/^Claim (\w+)/)![1];
    fireEvent.click(claim);
    expect(g.state.words.some((w) => w.word === word)).toBe(true);
    expect(g.state.sheet).toEqual({ kind: "celebrate", word });
    expect(screen.getByText("A new word")).toBeTruthy();
  });

  it("draw a row of tiles and a number for the rest, with the price for each", async () => {
    play();
    const e = ask(E);
    expect(e.available).toBe(6);
    await act(async () => void (await g.market.buyLetters(e, 6)));
    expect(screen.getByText("6 × e are yours.")).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
    const paid = screen.getByText(/Bought for/).textContent!;
    expect(paid).toContain("1.50M $WORD");
    expect(paid).toContain("250.0K each.");
  });

  it("celebrate what arrived when the listing had fewer than asked for", async () => {
    play();
    const e = ask(E);
    await act(async () => void (await g.market.buyLetters(e, 4)));
    act(() => g.closeSheet());
    // 2 are left of that listing; the row the player tapped is older and still says 6
    await act(async () => void (await g.market.buyLetters(e, 6)));
    expect(g.state.sheet).toMatchObject({ kind: "boughtLetters", count: 2 });
    expect(screen.getByText("2 × e are yours.")).toBeTruthy();
  });

  it("celebrate nothing when the listing is gone", async () => {
    play();
    const e = ask(E);
    await act(async () => void (await g.market.buyLetters(e, 6)));
    act(() => g.closeSheet());
    let ok = true;
    await act(async () => void (ok = await g.market.buyLetters(e, 1)));
    expect(ok).toBe(false);
    expect(g.state.sheet).toBeNull();
  });

  it("an UPPERCASE letter is drawn and named in its case", async () => {
    play();
    const E_UP = E + 26;
    await act(async () => void (await g.market.buyLetters(ask(E_UP), 1)));
    expect(screen.getByText("E is yours.")).toBeTruthy();
  });
});

describe("stakeStep", () => {
  type Word = Parameters<typeof stakeStep>[0];
  const word = (over: Partial<Word> = {}): Word => ({
    word: "OCEAN", tier: "Common", upper: [false, false, false, false, false], staked: false, daysUnfed: 0, prestigeLevel: 0, prestigePity: 0, mine: true, ...over,
  });
  const UP = [true, true, true, true, true];

  it("a bought word that arrives hungry is told to feed too: staking alone wouldn’t put it in the running", () => {
    // The hunger clock keeps running while a word is unstaked and for sale (Staking.stake).
    expect(stakeStep(word({ daysUnfed: 5 }), false, true)).toEqual({ line: "It arrives asleep: stake it and wake it to enter it in the daily jackpot.", offer: true });
    expect(stakeStep(word({ daysUnfed: 5, upper: UP }), false, true).line).toBe("It arrives asleep: stake it and wake it to enter it in the daily jackpot and start earning $WORD.");
    expect(stakeStep(word({ daysUnfed: 5, upper: UP }), true, true).line).toMatch(/^It arrives asleep: stake it and wake it to start earning \$WORD\./);
    // fed, or only peckish (still in the running): the plain line
    expect(stakeStep(word({ daysUnfed: 1 }), false, true).line).toBe("Stake it to enter it in the daily jackpot.");
  });

  it("a claimed word’s first stake starts fed, so a claim never says hungry", () => {
    expect(stakeStep(word({ daysUnfed: 5 }), false).line).toBe("Stake it to enter it in the daily jackpot.");
  });

  it("a staked word is never offered the stake again (it would unstake it)", () => {
    expect(stakeStep(word({ staked: true }), false).offer).toBe(false);
    expect(stakeStep(word({ staked: true, upper: UP }), true)).toEqual({ line: "It’s staked and earning $WORD.", offer: false });
  });
});

describe("newlySpellable", () => {
  const bag = (letters: string) => {
    const n = new Array<number>(26).fill(0);
    for (const ch of letters) n[ch.toUpperCase().charCodeAt(0) - 65]++;
    return n;
  };
  const none = new Array<number>(26).fill(0);

  it("names only the words the bag could not spell before the letters came", () => {
    // "unbo" + the bought x spells UNBOX; nothing else is new.
    expect(newlySpellable(bag("unbox"), none, X, 1, 0, new Set(), rarestFirst, WORDS).map((s) => s.word)).toEqual(["UNBOX"]);
    // The wallet already held an x: a second x finishes nothing new.
    expect(newlySpellable(bag("unboxx"), none, X, 1, 1, new Set(), rarestFirst, WORDS)).toEqual([]);
  });

  it("leaves out a word someone owns", () => {
    expect(newlySpellable(bag("unbox"), none, X, 1, 0, new Set(["UNBOX"]), rarestFirst, WORDS)).toEqual([]);
  });

  it("claims with the bought letter UPPERCASE when that is what was bought", () => {
    const upper = bag("x");
    expect(newlySpellable(bag("unbo"), upper, X + 26, 1, 0, new Set(), rarestFirst, WORDS)).toEqual([{ word: "UNBOX", cases: [false, false, false, false, true] }]);
  });

  it("names nothing while the bag doesn’t show the letters yet (a slow or failed read)", () => {
    // Nothing held before, and the bag hasn't caught up.
    expect(newlySpellable(bag("unbo"), none, X, 1, 0, new Set(), rarestFirst, WORDS)).toEqual([]);
    // One x held before, one bought, and the bag still shows the old one: UNBOX was spellable
    // already, so it must not be called new (it was, when "before" was the bag minus the count).
    expect(newlySpellable(bag("unbox"), none, X, 1, 1, new Set(), rarestFirst, WORDS)).toEqual([]);
  });

  it("measures from what the wallet held, however many the bag shows now", () => {
    // Held one e, bought two: "geese" needs three, so it is new; "unbox" was there all along.
    const now = bag("geeseunbox");
    expect(newlySpellable(now, none, E, 2, 1, new Set(), rarestFirst, WORDS).map((s) => s.word)).toContain("GEESE");
    expect(newlySpellable(now, none, E, 2, 1, new Set(), rarestFirst, WORDS).map((s) => s.word)).not.toContain("UNBOX");
  });

  // A pack in the mail brings several letters at once (sheets/MailSheet, decisions.md #49).
  describe("for several letters arriving together", () => {
    const N = "N".charCodeAt(0) - 65;
    const O = "O".charCodeAt(0) - 65;
    const words = (list: { word: string }[]) => list.map((s) => s.word);

    it("names a word that needed two of them, which neither letter alone would finish", () => {
      // "ub" held; the pack brought n, o, and x.
      const added = [
        { letterId: N, count: 1, had: 0 },
        { letterId: O, count: 1, had: 0 },
        { letterId: X, count: 1, had: 0 },
      ];
      expect(words(newlySpellableWith(bag("unbox"), none, added, new Set(), rarestFirst, WORDS))).toEqual(["UNBOX"]);
    });

    it("agrees with the one-letter rule for one letter", () => {
      const now = bag("geeseunbox");
      expect(newlySpellableWith(now, none, [{ letterId: E, count: 2, had: 1 }], new Set(), rarestFirst, WORDS)).toEqual(newlySpellable(now, none, E, 2, 1, new Set(), rarestFirst, WORDS));
    });

    it("leaves out a word the bag could already spell, and a word someone owns", () => {
      const added = [
        { letterId: E, count: 2, had: 1 },
        { letterId: X, count: 1, had: 1 },
      ];
      const got = words(newlySpellableWith(bag("geeseunboxx"), none, added, new Set(), rarestFirst, WORDS));
      expect(got).toContain("GEESE");
      expect(got).not.toContain("UNBOX");
      expect(words(newlySpellableWith(bag("geeseunboxx"), none, added, new Set(["GEESE"]), rarestFirst, WORDS))).not.toContain("GEESE");
    });

    it("names nothing until the bag shows every one of them", () => {
      // The x has landed in the bag and the o hasn't: a bag that is behind the chain names nothing.
      const added = [
        { letterId: O, count: 1, had: 0 },
        { letterId: X, count: 1, had: 0 },
      ];
      expect(newlySpellableWith(bag("unbx"), none, added, new Set(), rarestFirst, WORDS)).toEqual([]);
      expect(words(newlySpellableWith(bag("unbox"), none, added, new Set(), rarestFirst, WORDS))).toEqual(["UNBOX"]);
    });

    it("names nothing for no letters", () => {
      expect(newlySpellableWith(bag("unbox"), none, [], new Set(), rarestFirst, WORDS)).toEqual([]);
    });
  });
});
