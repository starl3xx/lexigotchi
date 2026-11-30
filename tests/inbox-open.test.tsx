// @vitest-environment jsdom
/**
 * The mailbox while it is open (decisions.md #77): it marks what it shows as seen ONCE. Before this
 * test, every write woke the hook, which marked everything seen again and wrote again: an open
 * mailbox rewrote its record and re-rendered the game for as long as it stayed open (found while
 * building gifts; it shipped in #371). A write that changes nothing is never made (`sameSeen`).
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { useEffect } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { sameSeen } from "@/components/game/inbox/inbox";

vi.mock("wagmi", () => ({ useAccount: () => ({ address: undefined }) }));
vi.mock("@/components/game/DailyUnlock", () => ({ useDailyEligibility: () => ({ eligible: false, checking: false }) }));

const { GameProvider } = await import("@/components/game/state");
const { useInbox } = await import("@/components/game/inbox/useInbox");

afterEach(cleanup);

describe("an open mailbox", () => {
  it("writes its record once, not again and again", async () => {
    window.localStorage.clear();
    const writes: string[] = [];
    const set = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (k.startsWith("lexi-inbox")) writes.push(v);
      return set.call(this, k, v);
    });
    let renders = 0;
    let count: number | null = null;
    // what the panel and the sheet do: mark what they show as seen, whenever that changes
    function Open() {
      const inbox = useInbox();
      const { markSeen } = inbox;
      useEffect(() => markSeen(), [markSeen]);
      renders++;
      count = inbox.count;
      return null;
    }
    render(
      <GameProvider>
        <Open />
      </GameProvider>,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    const settled = renders;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    spy.mockRestore();
    expect(writes.length).toBeLessThanOrEqual(2);
    expect(renders).toBe(settled); // nothing more happens while it stays open
    expect(count).toBe(0); // and what it shows is seen
  });

  it("knows two records that say the same", () => {
    expect(sameSeen({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(sameSeen({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameSeen({ a: 1 }, { a: 1, b: 1 })).toBe(false);
  });
});
