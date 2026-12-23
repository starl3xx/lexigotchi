// @vitest-environment jsdom
/** The "add the app" nudge in Farcaster (AddAppHost): twice at most, ever, and never twice in a visit. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

const openSheet = vi.hoisted(() => vi.fn());
const now = vi.hoisted(() => ({ state: {} as Record<string, unknown>, mini: {} as Record<string, unknown> }));
vi.mock("@/components/game/state", () => ({ useGame: () => ({ state: now.state, openSheet }) }));
vi.mock("@/components/game/useAddMiniApp", () => ({ useAddMiniApp: () => now.mini }));

const word = (o: Record<string, unknown> = {}) => ({ word: "CRANE", staked: false, lastFedAt: 0, ...o });

/** A fresh visit: what was shown in this one is kept outside the component. */
async function visit() {
  cleanup();
  vi.resetModules();
  now.state = { mintCount: 0, sheet: null, words: [word()], wordsLoading: false };
  const { AddAppHost } = await import("@/components/game/AddAppHost");
  const view = render(<AddAppHost />);
  return (change: Record<string, unknown>) => {
    now.state = { ...now.state, ...change };
    view.rerender(<AddAppHost />);
    act(() => void vi.advanceTimersByTime(10_000));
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
    then({ words: [word({ staked: true })] });
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("asks once more on a later visit, when a word is staked or woken, and then never again", async () => {
    (await visit())({ mintCount: 1 });
    openSheet.mockClear();
    let then = await visit();
    then({ mintCount: 1 }); // another mint is no reason
    expect(openSheet).not.toHaveBeenCalled();
    then({ words: [word({ staked: true })] });
    expect(openSheet).toHaveBeenCalledTimes(1);
    then = await visit();
    then({ words: [word({ staked: true })] });
    then({ words: [word({ staked: true, lastFedAt: 99 })] });
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("never takes the first read of the words for a stake, and waits for an open sheet", async () => {
    localStorage.setItem("lexigotchi:addapp-prompted:v1", "1");
    const then = await visit();
    then({ words: [word(), { ...word({ staked: true, lastFedAt: 5 }), word: "OXBOW" }] }); // a word that arrives staked
    expect(openSheet).not.toHaveBeenCalled();
    then({ sheet: { kind: "word" }, words: [word(), { ...word({ staked: true, lastFedAt: 50 }), word: "OXBOW" }] });
    expect(openSheet).not.toHaveBeenCalled();
    then({ sheet: null });
    expect(openSheet).toHaveBeenCalledTimes(1);
  });

  it("never asks on the web, or a player who has added it", async () => {
    now.mini = { ready: true, inFarcaster: false, added: false };
    (await visit())({ mintCount: 1 });
    now.mini = { ready: true, inFarcaster: true, added: true };
    (await visit())({ mintCount: 1, words: [word({ staked: true })] });
    now.mini = { ready: true, inFarcaster: true, added: false }; // took it off later
    (await visit())({ mintCount: 1 });
    expect(openSheet).not.toHaveBeenCalled();
  });
});
