// @vitest-environment jsdom
/**
 * The face picker's "In the Shop" section: unowned Shop faces sit below the main radiogroup under
 * an "In the Shop" heading, with each tile's name and price on separate lines so the title never
 * overlaps the price on narrow desktop tiles. Already-purchased Shop faces stay above in the main
 * radiogroup and are never duplicated in "In the Shop".
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import type { RegistryItem } from "@/lib/shop/rules";
import type { SceneId } from "@/lib/scenes";

const nav = vi.fn();
const openSheet = vi.fn();
const setScene = vi.fn();

const mockState = {
  scene: "bedtime" as SceneId,
  bought: new Set<SceneId>(["space"]),
  known: true,
  giftsKnown: true,
  onSale: new Map<SceneId, RegistryItem>(),
  spelledCount: 10,
};

vi.mock("@/components/game/state", () => ({
  useGame: () => ({ nav, openSheet }),
}));

vi.mock("@/components/scenes/useWordScene", () => ({
  useWordScene: () => ({ scene: mockState.scene, set: setScene }),
  useSceneUnlock: () => ({ count: mockState.spelledCount, known: true }),
}));

vi.mock("@/components/game/useShop", () => ({
  useShopScenes: () => ({
    bought: mockState.bought,
    known: mockState.known,
    giftsKnown: mockState.giftsKnown,
    onSale: mockState.onSale,
  }),
}));

vi.mock("@/components/scenes/SceneFrame", () => ({
  SceneThumb: ({ scene }: { scene: string }) => <div data-testid={`thumb-${scene}`} />,
}));

import { ScenePicker } from "@/components/scenes/ScenePicker";

const item = (id: number, priceUsdc = 5_000_000n): RegistryItem => ({
  id,
  priceUsdc,
  start: 0,
  end: 0,
  maxSupply: 0,
  sold: 0,
  active: true,
});

afterEach(() => {
  cleanup();
  nav.mockClear();
  openSheet.mockClear();
  setScene.mockClear();
});

describe("ScenePicker In the Shop section", () => {
  it("shows already-purchased Shop faces above in the radiogroup and unowned ones below under In the Shop, with no duplicates", () => {
    mockState.bought = new Set(["space"]);
    mockState.known = true;
    mockState.onSale = new Map([
      ["space", item(2)],
      ["seafloor", item(3)],
      ["synthwave", item(4)],
    ]);

    const { container, getByRole, getByText } = render(<ScenePicker word="BUGGY" tier="Mythic" />);
    const group = getByRole("radiogroup", { name: "BUGGY’s card face" });
    const radios = within(group).getAllByRole("radio");
    const radioNames = radios.map((r) => r.textContent);

    // Outer Space is owned: selectable in the radiogroup above
    expect(radioNames).toContain("Outer Space");
    expect(radioNames).not.toContain("Sea Floor");
    expect(radioNames).not.toContain("Synthwave");

    // In the Shop section sits outside and below the radiogroup
    const heading = getByText("In the Shop");
    expect(group.contains(heading)).toBe(false);
    expect(group.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const shopSection = heading.closest("div")!;
    const shopButtons = within(shopSection).getAllByRole("button");
    expect(shopButtons).toHaveLength(2);
    // Purchased Outer Space is NOT duplicated in the Shop section
    expect(within(shopSection).queryByText("Outer Space")).toBeNull();

    // Each Shop tile puts its title and price in separate sibling spans (never sharing one row)
    for (const [btn, expectedName] of [
      [shopButtons[0], "Sea Floor"],
      [shopButtons[1], "Synthwave"],
    ] as const) {
      const spans = [...btn.children];
      expect(spans).toHaveLength(3); // thumbnail wrapper, title line, price line
      expect(spans[1].textContent).toBe(expectedName);
      expect(spans[2].textContent).toMatch(/5\.00/);
      expect(spans[1].textContent).not.toContain("5.00");
    }

    // Clicking a Shop tile navigates to the Shop faces tab and opens the item sheet on this word
    fireEvent.click(shopButtons[0]);
    expect(nav).toHaveBeenCalledWith("shop", "faces");
    expect(openSheet).toHaveBeenCalledWith({ kind: "shopItem", id: 3, word: "BUGGY" });

    // Outer Space appears exactly once in the entire picker
    expect(container.querySelectorAll('[data-testid="thumb-space"]')).toHaveLength(1);
  });

  it("omits the In the Shop section when the player owns every listed Shop face", () => {
    mockState.bought = new Set(["space", "seafloor", "synthwave"]);
    mockState.known = true;
    mockState.onSale = new Map([
      ["space", item(2)],
      ["seafloor", item(3)],
      ["synthwave", item(4)],
    ]);

    const { queryByText, getByRole } = render(<ScenePicker word="BUGGY" tier="Mythic" />);
    expect(queryByText("In the Shop")).toBeNull();
    const radios = within(getByRole("radiogroup")).getAllByRole("radio").map((r) => r.textContent);
    expect(radios).toEqual(expect.arrayContaining(["Outer Space", "Sea Floor", "Synthwave"]));
  });
});
