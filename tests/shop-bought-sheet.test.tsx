// @vitest-environment jsdom
/**
 * Post-purchase Shop celebration sheet (`sheets/ShopBoughtSheet`) and `arrive` replacement rules:
 * - Card faces open with title "Hey, nice Face!", live celebrating card preview, permanent
 *   Collection copy, a word switcher when the player holds 2+ words, and one-tap "Put it on WORD"
 *   that equips the face, closes the sheet, and fires a confirmation toast.
 * - Cases and other items open with "Congrats!".
 * - In the reducer, `arrive` with `replaceShopItem` replaces an open `shopItem` sheet for that
 *   same item (or opens when no sheet is open), and falls back to a toast if a different sheet is
 *   open so it never hijacks what the player moved on to.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import type { OwnedWord } from "@/components/game/state";
import { reducer, seedState } from "@/components/game/state";
import { recordBoughtItemInCache, recordGiftedFaceInCache } from "@/components/game/useShop";

const closeSheet = vi.fn();
const toast = vi.fn();
const setScene = vi.fn();
const invalidateQueries = vi.fn();
const setQueriesData = vi.fn();
let lastWordSceneArg = "";

const mockWords: { list: OwnedWord[] } = { list: [] };

vi.mock("@tanstack/react-query", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries, setQueriesData }),
  };
});

vi.mock("@/components/game/state", async (orig) => {
  const actual = await orig<typeof import("@/components/game/state")>();
  return {
    ...actual,
    useGame: () => ({
      state: { words: mockWords.list },
      closeSheet,
      toast,
    }),
  };
});

vi.mock("@/components/scenes/useWordScene", () => ({
  useWordScene: (word: string) => {
    lastWordSceneArg = word;
    return { scene: "stock", chosen: null, set: setScene };
  },
}));

vi.mock("@/components/cards/useCardNumber", () => ({
  useCardNumber: () => 1,
}));

vi.mock("@/components/scenes/SceneFrame", () => ({
  SceneFrame: ({ scene, word, state, watch }: { scene: string; word: string; state: string; watch?: boolean }) => (
    <div data-testid="scene-frame" data-scene={scene} data-word={word} data-state={state} data-watch={String(!!watch)} />
  ),
  SceneThumb: ({ scene }: { scene: string }) => <div data-testid="scene-thumb" data-scene={scene} />,
}));

vi.mock("@/components/cards/CardCase", () => ({
  CaseThumb: ({ children }: { children: React.ReactNode }) => <div data-testid="case-thumb">{children}</div>,
}));

import { ShopBoughtSheet } from "@/components/game/sheets/ShopBoughtSheet";

const makeWord = (word: string, mine = true): OwnedWord => ({
  word,
  tier: "Rare",
  upper: [true, true, true, true, true],
  staked: true,
  daysUnfed: 0,
  lastFedAt: Date.now(),
  prestigeLevel: 0,
  prestigePity: 0,
  mine,
});

afterEach(() => {
  cleanup();
  closeSheet.mockClear();
  toast.mockClear();
  setScene.mockClear();
  invalidateQueries.mockClear();
  setQueriesData.mockClear();
  lastWordSceneArg = "";
});

describe("ShopBoughtSheet", () => {
  it("celebrates a bought card face with Hey, nice Face!, lets the player switch words, and equips + closes + toasts", () => {
    mockWords.list = [makeWord("DOUGH"), makeWord("BUGGY"), makeWord("WORDY")];

    const { getByRole, getByTestId, getByText } = render(
      <ShopBoughtSheet name="Sea Floor" scene="seafloor" isCase={false} word="BUGGY" />,
    );

    expect(getByRole("heading", { name: "Hey, nice Face!" })).toBeTruthy();
    expect(getByText("Sea Floor is yours.")).toBeTruthy();
    expect(getByText(/permanently in your Collection/i)).toBeTruthy();

    // Starts on the word passed from ShopItemSheet, celebrating with watch enabled
    const frame = getByTestId("scene-frame");
    expect(frame.getAttribute("data-scene")).toBe("seafloor");
    expect(frame.getAttribute("data-word")).toBe("BUGGY");
    expect(frame.getAttribute("data-state")).toBe("celebrate");
    expect(frame.getAttribute("data-watch")).toBe("true");
    expect(getByRole("button", { name: "Put it on BUGGY" })).toBeTruthy();

    // Switching word chip updates the preview and CTA label
    const group = getByRole("radiogroup", { name: "Choose a word" });
    fireEvent.click(within(group).getByRole("radio", { name: "DOUGH" }));
    expect(getByTestId("scene-frame").getAttribute("data-word")).toBe("DOUGH");
    expect(lastWordSceneArg).toBe("DOUGH");

    // Equipping saves the face, closes the sheet, and fires a confirmation toast
    fireEvent.click(getByRole("button", { name: "Put it on DOUGH" }));
    expect(setScene).toHaveBeenCalledWith("seafloor");
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("Sea Floor is now on DOUGH.", "good");
  });

  it("omits the word switcher when the player holds only one word, and Later closes without equipping", () => {
    mockWords.list = [makeWord("DOUGH")];

    const { queryByRole, getByRole } = render(<ShopBoughtSheet name="Synthwave" scene="synthwave" isCase={false} />);
    expect(queryByRole("radiogroup", { name: "Choose a word" })).toBeNull();
    expect(getByRole("button", { name: "Put it on DOUGH" })).toBeTruthy();

    fireEvent.click(getByRole("button", { name: "Later" }));
    expect(setScene).not.toHaveBeenCalled();
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("handles players with no words yet cleanly without calling useWordScene", () => {
    mockWords.list = [];

    const { getByRole, getByTestId, getByText } = render(<ShopBoughtSheet name="Outer Space" scene="space" isCase={false} />);
    expect(getByRole("heading", { name: "Hey, nice Face!" })).toBeTruthy();
    expect(getByTestId("scene-thumb").getAttribute("data-scene")).toBe("space");
    expect(getByText(/Once you spell a word/i)).toBeTruthy();
    expect(lastWordSceneArg).toBe("");

    fireEvent.click(getByRole("button", { name: "Done" }));
    expect(closeSheet).toHaveBeenCalledTimes(1);
  });

  it("celebrates a bought case with Congrats! and CaseThumb", () => {
    mockWords.list = [makeWord("DOUGH")];

    const { getByRole, getByTestId, getByText } = render(<ShopBoughtSheet name="Clear Case" scene={null} isCase />);
    expect(getByRole("heading", { name: "Congrats!" })).toBeTruthy();
    expect(getByTestId("case-thumb")).toBeTruthy();
    expect(getByText("Clear Case is yours.")).toBeTruthy();
    expect(getByText(/Case button under its card/i)).toBeTruthy();
  });

  it("celebrates an airmail gift face with the sender note, refreshes gifts, and shares the same equip flow", () => {
    mockWords.list = [makeWord("DOUGH"), makeWord("BUGGY")];

    const { getByRole, getByTestId, getByText } = render(
      <ShopBoughtSheet
        name="Holidays 2026"
        scene="holidays2026"
        isCase={false}
        note={{ title: "Happy holidays from Lexigotchi", body: "A cozy card face for your collection." }}
      />,
    );

    expect(setQueriesData).toHaveBeenCalledWith({ queryKey: ["gifts"] }, expect.any(Function));
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["gifts"] });
    expect(getByRole("heading", { name: "Hey, nice Face!" })).toBeTruthy();
    expect(getByText("Happy holidays from Lexigotchi")).toBeTruthy();
    expect(getByText("A cozy card face for your collection.")).toBeTruthy();
    expect(getByText("Holidays 2026 is yours.")).toBeTruthy();
    expect(getByTestId("scene-frame").getAttribute("data-scene")).toBe("holidays2026");

    fireEvent.click(getByRole("button", { name: "Put it on DOUGH" }));
    expect(setScene).toHaveBeenCalledWith("holidays2026");
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("Holidays 2026 is now on DOUGH.", "good");
  });
});

describe("arrive reducer with replaceShopItem", () => {
  const boughtSheet = { kind: "shopBought" as const, id: 3, name: "Sea Floor", scene: "seafloor" as const, isCase: false, word: "DOUGH" };

  it("opens shopBought when no sheet is open", () => {
    const s0 = seedState();
    const s1 = reducer(s0, { t: "arrive", sheet: boughtSheet, text: "Sea Floor is yours.", replaceShopItem: 3 });
    expect(s1.sheet).toEqual(boughtSheet);
    expect(s1.toasts).toHaveLength(0);
  });

  it("replaces an open shopItem sheet for the same item", () => {
    const s0 = reducer(seedState(), { t: "sheet", sheet: { kind: "shopItem", id: 3, word: "DOUGH" } });
    const s1 = reducer(s0, { t: "arrive", sheet: boughtSheet, text: "Sea Floor is yours.", replaceShopItem: 3 });
    expect(s1.sheet).toEqual(boughtSheet);
    expect(s1.toasts).toHaveLength(0);
  });

  it("falls back to a toast when a different shopItem or another sheet is open", () => {
    const otherItem = reducer(seedState(), { t: "sheet", sheet: { kind: "shopItem", id: 4 } });
    const r1 = reducer(otherItem, { t: "arrive", sheet: boughtSheet, text: "Sea Floor is yours.", replaceShopItem: 3 });
    expect(r1.sheet).toEqual({ kind: "shopItem", id: 4 });
    expect(r1.toasts.at(-1)?.text).toBe("Sea Floor is yours.");

    const mailOpen = reducer(seedState(), { t: "sheet", sheet: { kind: "mail" } });
    const r2 = reducer(mailOpen, { t: "arrive", sheet: boughtSheet, text: "Sea Floor is yours.", replaceShopItem: 3 });
    expect(r2.sheet).toEqual({ kind: "mail" });
    expect(r2.toasts.at(-1)?.text).toBe("Sea Floor is yours.");
  });
});

describe("optimistic wardrobe and gifts cache seeding", () => {
  it("seeds a bought item into loaded wardrobe Maps without turning unknown (null) into known", () => {
    const qc = new QueryClient();
    qc.setQueryData(["shop", "wardrobe", "0xabc"], new Map([[2, 1]]));
    qc.setQueryData(["shop", "wardrobe", "0xdef"], null);

    recordBoughtItemInCache(qc, 3);

    const known = qc.getQueryData<Map<number, number>>(["shop", "wardrobe", "0xabc"]);
    expect(known?.get(2)).toBe(1);
    expect(known?.get(3)).toBe(1);
    expect(qc.getQueryData(["shop", "wardrobe", "0xdef"])).toBeNull();
  });

  it("seeds an opened airmail gift face into loaded gifts Sets without turning unknown (null) into known", () => {
    const qc = new QueryClient();
    qc.setQueryData(["gifts", 84532, "0xabc"], new Set(["bookshelf"]));
    qc.setQueryData(["gifts", 84532, "0xdef"], null);

    recordGiftedFaceInCache(qc, "holidays2026");

    const known = qc.getQueryData<ReadonlySet<string>>(["gifts", 84532, "0xabc"]);
    expect(known?.has("bookshelf")).toBe(true);
    expect(known?.has("holidays2026")).toBe(true);
    expect(qc.getQueryData(["gifts", 84532, "0xdef"])).toBeNull();
  });
});
