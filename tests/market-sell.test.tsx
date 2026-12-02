// @vitest-environment jsdom
/**
 * Your Stall (`SellDesk`) + shared Collector's Appraisal modals (`SellWordSheet`, `SellLetterSheet`):
 * verifies visual word/letter listing, "Unstake to list" on staked words, shorthand K/M prices,
 * the dropped-zero confirmation guard, and direct Reprice / Take off sale.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
// jsdom has no <dialog>.showModal / close
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute("open");
};

// The words on offer are known, so the practice stall is open, as in the game (decisions.md #111).
vi.mock("@/components/game/useSets", async (orig) => {
  const real = await orig<typeof import("@/components/game/useSets")>();
  const { WORDS } = await import("@/lib/dictionary");
  const offered = new Set(WORDS);
  return { ...real, useSets: () => ({ ...real.useSets(), offeredWords: WORDS, offered }) };
});
vi.mock("@/components/game/ReminderToggle", () => ({ ReminderToggle: ({ label }: { label?: string }) => <button>{label}</button> }));
vi.mock("@/components/game/useWorld", () => ({ useWorld: () => ({ data: undefined }), useMyWallets: () => new Set<string>(), shortAddress: (a: string) => a }));

const { GameProvider, useGame } = await import("@/components/game/state");
const { SellDesk } = await import("@/components/game/market/SellDesk");
const { SellWordSheet, SellLetterSheet } = await import("@/components/game/sheets/SellAppraisalSheet");
type SellKind = import("@/components/game/market/SellDesk").SellKind;

function Host({ start = "words" as SellKind }) {
  const [kind, setKind] = useState<SellKind>(start);
  const { state } = useGame();
  return (
    <>
      <SellDesk kind={kind} setKind={setKind} />
      {state.sheet?.kind === "sellWord" && <SellWordSheet word={state.sheet.word} fromWord={state.sheet.fromWord} />}
      {state.sheet?.kind === "sellLetter" && <SellLetterSheet letterId={state.sheet.letterId} />}
    </>
  );
}

const show = (start?: SellKind) =>
  render(
    <GameProvider>
      <Host start={start} />
    </GameProvider>,
  );

afterEach(cleanup);

describe("Your Stall and shared Appraisal modal", () => {
  it("lists a word with shorthand (2.5M), shows ReminderToggle, and supports direct Reprice", async () => {
    show();
    expect(screen.queryByRole("button", { name: "Tell me when something sells" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: /List MOTEL/ })).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText(/Listing price/), { target: { value: "2.5M" } });
    expect(within(dialog).getByText(/= 2,500,000/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "List word" }));

    expect(await screen.findByRole("button", { name: "Tell me when something sells" })).toBeTruthy();
    // Direct Reprice opens the Appraisal modal pre-filled
    fireEvent.click(screen.getByRole("button", { name: "Reprice" }));
    const repriceDialog = screen.getByRole("dialog");
    expect(within(repriceDialog).getByRole("heading", { name: /Reprice MOTEL/ })).toBeTruthy();
    fireEvent.click(within(repriceDialog).getByRole("button", { name: "Cancel" }));
  });

  it("blocks severe underpricing (dropped zero) until the confirmation checkbox is ticked or ×10 repair is used", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    const dialog = screen.getByRole("dialog");
    const input = within(dialog).getByLabelText(/Listing price/);
    const submit = within(dialog).getByRole("button", { name: "List word" }) as HTMLButtonElement;

    // 100K is far below MOTEL's cost to make -> guard fires and disables submit
    fireEvent.change(input, { target: { value: "100K" } });
    expect(within(dialog).getByRole("alert").textContent).toContain("did you drop a zero?");
    expect(submit.disabled).toBe(true);

    // Ticking confirmation unlocks submit
    fireEvent.click(within(dialog).getByRole("checkbox"));
    expect(submit.disabled).toBe(false);
  });

  it("shows staked words dimmed with Unstake to list and toggles cleanly between Words and Letters", () => {
    show();
    expect(screen.getByRole("button", { name: "Your words · 1" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Your letters · 19" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Unstake to list" }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Your letters · 19" }));
    expect(screen.getByText(/Tap a letter to sell one or several/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "List" })).toBeNull();
  });

  it("lists a loose letter via the shared Appraisal modal with shorthand (1.45M), guards severe underpricing, and supports Reprice / Take off sale", async () => {
    const { container } = show("letters");
    const tiles = container.querySelectorAll<HTMLElement>('[data-section="sellLetters"] .tile-press');
    expect(tiles.length).toBeGreaterThan(5);
    fireEvent.click(tiles[0]); // UPPERCASE E (floor 1.50M)

    const dialog = screen.getByRole("dialog");
    const input = within(dialog).getByLabelText(/Price each/);
    const submit = within(dialog).getByRole("button", { name: /^List 1 ×/ }) as HTMLButtonElement;

    // 350K is >50% under UPPERCASE E's 1.50M floor -> dropped-zero guard blocks submit
    fireEvent.change(input, { target: { value: "350K" } });
    expect(within(dialog).getByText(/= 350,000/)).toBeTruthy();
    expect(within(dialog).getByRole("alert").textContent).toContain("did you drop a zero?");
    expect(submit.disabled).toBe(true);

    // Realistic shorthand (1.45M) clears guard and lists immediately
    fireEvent.change(input, { target: { value: "1.45M" } });
    expect(within(dialog).getByText(/= 1,450,000/)).toBeTruthy();
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    expect(await screen.findByText(/left to sell/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reprice" }));
    const editDialog = screen.getByRole("dialog");
    expect(within(editDialog).getByRole("heading", { name: /^Reprice / })).toBeTruthy();
    fireEvent.click(within(editDialog).getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Take off sale" }));
    expect(screen.getByText("Nothing of yours is for sale yet.")).toBeTruthy();
  });
});
