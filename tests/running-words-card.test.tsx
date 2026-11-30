// @vitest-environment jsdom
/**
 * The words card on the Jackpot page (components/game/RunningWords), pressed: "Wake all" wakes
 * every sleepy word the player has (g.feedAll), so it is offered only where the card lists them
 * all. The bounty's card lists the matching words alone, and wakes each by itself.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import type { OwnedWord } from "@/components/game/state";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const F = false;
const word = (w: string, o: Partial<OwnedWord> = {}): OwnedWord => ({ word: w, tier: "Common", upper: [F, F, F, F, F], staked: true, daysUnfed: 0, prestigeLevel: 0, prestigePity: 0, mine: true, ...o });
const TEASE = word("TEASE", { daysUnfed: 1 });
const VIVID = word("VIVID", { daysUnfed: 4 });
const CRANE = word("CRANE", { daysUnfed: 4 });
const MOTEL = word("MOTEL", { staked: false });
const all = [TEASE, VIVID, CRANE, MOTEL];

const woken: { words: string[]; all?: boolean }[] = [];
const staked: string[] = [];
vi.mock("@/components/game/wake/wakeRun", () => ({ useWake: () => (ws: OwnedWord[], o: { all?: boolean } = {}) => void woken.push({ words: ws.map((w) => w.word), all: o.all }) }));
vi.mock("@/components/game/useForSale", () => ({ useForSale: () => new Map() }));
vi.mock("@/components/game/useDictionary", () => ({ useOpenWord: () => () => {} }));
vi.mock("@/components/game/useRarity", async () => {
  const { wordTier } = await import("@/lib/economy");
  return { useTierOf: () => wordTier };
});
vi.mock("@/components/game/state", async (orig) => {
  const real = await orig<typeof import("@/components/game/state")>();
  return { ...real, useGame: () => ({ state: { status: "ready", words: all }, toggleStake: (w: string) => void staked.push(w), nav() {} }) };
});

const { RunningWords } = await import("@/components/game/RunningWords");
const card = (words: OwnedWord[]) =>
  render(<RunningWords words={words} heading={(n) => `In: ${n}`} intro="" sitsOut="the jackpot" putIn="in the running" empty={<p>none</p>} />);

afterEach(() => {
  cleanup();
  woken.length = 0;
  staked.length = 0;
});

describe("the words card's buttons", () => {
  it("on the jackpot's card, which lists every word, wakes them all in one send", () => {
    card(all);
    expect(screen.getByText("In: 1")).toBeTruthy(); // TEASE is sleepy and still in
    fireEvent.click(screen.getByRole("button", { name: "Wake all 3" }));
    // the card lists rarest first; the send wakes the same three whatever the order
    expect(woken.map((w) => ({ ...w, words: [...w.words].sort() }))).toEqual([{ words: ["CRANE", "TEASE", "VIVID"], all: true }]);
    fireEvent.click(screen.getByRole("button", { name: "Stake MOTEL" }));
    expect(staked).toEqual(["MOTEL"]);
  });

  it("on the bounty's card, which lists some words, wakes each by itself and never the rest", () => {
    card([TEASE, VIVID]);
    expect(screen.queryByRole("button", { name: /^Wake all/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Wake VIVID" }));
    fireEvent.click(screen.getByRole("button", { name: "Wake TEASE" }));
    expect(woken).toEqual([
      { words: ["VIVID"], all: undefined },
      { words: ["TEASE"], all: undefined },
    ]);
  });
});
