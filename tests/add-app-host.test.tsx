// @vitest-environment jsdom
/** The "add the app" nudge in Farcaster (AddAppHost): twice at most, ever, and never twice in a visit. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

const openSheet = vi.hoisted(() => vi.fn());
const now = vi.hoisted(() => ({ state: {} as Record<string, unknown>, mini: {} as Record<string, unknown> }));
// `openSheet` is a new function on every render, as the store's is on every update.
vi.mock("@/components/game/state", async (real) => ({ ...(await real<object>()), useGame: () => ({ state: now.state, openSheet: (s: unknown) => openSheet(s) }) }));
vi.mock("@/components/game/useAddMiniApp", () => ({ useAddMiniApp: () => now.mini }));

const word = (o: Record<string, unknown> = {}) => ({ word: "CRANE", staked: true, daysUnfed: 0, mine: true, ...o });

/** A fresh visit: what was shown in this one is kept outside the component. */
async function visit() {
  cleanup();
  vi.resetModules();
  now.state = { mintCount: 0, sheet: null, words: [] };
  const { AddAppHost } = await import("@/components/game/AddAppHost");
  const view = render(<AddAppHost />);
  return (change: Record<string, unknown>, ms = 10_000) => {
    now.state = { ...now.state, ...change };
    view.rerender(<AddAppHost />);
    act(() => void vi.advanceTimersByTime(ms));
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  openSheet.mockClear();
  now.mini = { ready: true, inFarcaster: true, added: false };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("AddAppHost", () => {
  it("asks after the first mint, and not again that visit when a word is staked", async () => {
    const then = await visit();
    expect(openSheet).not.toHaveBeenCalled();
    then({ mintCount: 1 });
    expect(openSheet.mock.calls).toEqual([[{ kind: "addapp" }]]);
    then({ words: [word()] });
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("asks once more on a later visit, with a staked word and none left to wake, and then never again", async () => {
    (await visit())({ mintCount: 1 });
    openSheet.mockClear();
    let then = await visit();
    then({ mintCount: 1 }); // another mint is no reason
    expect(openSheet).not.toHaveBeenCalled();
    then({ words: [word()] });
    expect(openSheet).toHaveBeenCalledTimes(1);
    then = await visit();
    then({ words: [word({ daysUnfed: 1 })] });
    then({ words: [word()] });
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("needs the player's own staked word, and waits until every sleeper is awake", async () => {
    localStorage.setItem("lexigotchi:addapp-prompted:v1", "1");
    const then = await visit();
    then({ words: [word({ staked: false })] });
    then({ words: [word({ mine: false })] }); // a linked wallet's
    then({ words: [word(), word({ word: "OXBOW", daysUnfed: 2 })] });
    expect(openSheet).not.toHaveBeenCalled();
    then({ words: [word(), word({ word: "OXBOW" })] });
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("waits for an open sheet, and an update of the game never starts the wait again", async () => {
    localStorage.setItem("lexigotchi:addapp-prompted:v1", "1");
    const then = await visit();
    then({ sheet: { kind: "word" }, words: [word()] });
    expect(openSheet).not.toHaveBeenCalled();
    then({ sheet: null }, 3_000);
    expect(openSheet).not.toHaveBeenCalled();
    then({}, 3_000); // 6 s in all, with a new openSheet halfway
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("never asks on the web, or a player who has added it", async () => {
    now.mini = { ready: true, inFarcaster: false, added: false };
    (await visit())({ mintCount: 1 });
    now.mini = { ready: true, inFarcaster: true, added: true };
    (await visit())({ mintCount: 1, words: [word()] });
    now.mini = { ready: true, inFarcaster: true, added: false }; // took it off later
    (await visit())({ mintCount: 1, words: [word()] });
    expect(openSheet).not.toHaveBeenCalled();
  });
});
