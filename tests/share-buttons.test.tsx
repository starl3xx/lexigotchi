// @vitest-environment jsdom
/**
 * The share buttons (starl3xx, 2026-11-30): Share wears Phosphor's share-network with its three
 * circles open, never filled; Cast wears the Farcaster arch; and "Copy link" stands beside each
 * share's Post on X, copying the link the post carries.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FarcasterArch } from "@/components/game/ui/icons";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
const read = (f: string) => readFileSync(f, "utf8");

const { GameCtx, useGame } = await import("@/components/game/state");
const { CopyLink } = await import("@/components/game/CopyLink");
type GameApi = ReturnType<typeof useGame>;

describe("the share buttons", () => {
  afterEach(cleanup);

  it("Share's three circles are open everywhere a player sees one", () => {
    for (const f of [...files("src/components/game"), ...files("src/components/cards"), ...files("src/components/landing")]) {
      expect(read(f), f).not.toMatch(/<ShareNetwork[^>]*weight="fill"/);
    }
  });

  it("Cast wears the Farcaster arch, drawn in the text's own colour", () => {
    for (const f of [
      "src/components/cards/WordSheetCard.tsx",
      "src/components/game/sheets/EarningsSheet.tsx",
      "src/components/game/sheets/CelebrateSheet.tsx",
      "src/components/game/sheets/MailSheet.tsx",
    ]) {
      expect(read(f), f).toContain("<FarcasterArch /> Cast");
      expect(read(f), f).not.toMatch(/<ShareNetwork[^>]*\/>\s*Cast/);
    }
    const { container } = render(<FarcasterArch />);
    const arch = container.firstElementChild as HTMLElement;
    expect(arch.getAttribute("aria-hidden")).toBe("true");
    expect(arch.style.backgroundColor).toBe("currentcolor");
    expect(arch.getAttribute("style")).toContain("fc-arch-icon.png");
  });

  it("Copy link stands beside Post on X, and copies the link the post carries", () => {
    const card = read("src/components/cards/WordSheetCard.tsx");
    // one link for the post, Copy link, and the cast: the word's stage and, in its case, the case's day (decisions.md #110)
    expect(card).toContain("const link = showcaseUrl(text, scene, word.prestigeLevel, caseDay);");
    expect(card).toContain("url: link })}>");
    expect(card).toContain("<CopyLink url={link} />");
    expect(card).toContain("embed: link })}>");
    expect(read("src/components/game/sheets/EarningsSheet.tsx")).toMatch(/postToX\(\{ text: words\("x"\), url \}\)[\s\S]{0,200}<CopyLink url=\{url\} compact \/>/);
    expect(read("src/components/game/sheets/CelebrateSheet.tsx")).toMatch(/postToX\(\{ text: xText, url: link \}\)[\s\S]{0,200}<CopyLink url=\{link\} size="sm" compact \/>/);
  });
});

describe("Copy link", () => {
  afterEach(cleanup);
  const inGame = (node: React.ReactNode) => {
    const toast = vi.fn();
    render(<GameCtx.Provider value={{ toast } as unknown as GameApi}>{node}</GameCtx.Provider>);
    return toast;
  };
  const URL_ = "https://lexigotchi.fun/s/CRAne?scene=stage";

  it("copies the link and says so", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const toast = inGame(<CopyLink url={URL_} />);
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect(writeText).toHaveBeenCalledWith(URL_);
    expect(toast).toHaveBeenCalledWith("Link copied", "good");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("where the browser won't copy, it shows the link to copy by hand", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) }, configurable: true });
    const toast = inGame(<CopyLink url={URL_} />);
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(URL_);
    expect(toast).not.toHaveBeenCalled();
  });

  it("keeps its name for a screen reader when it shows its icon alone", () => {
    inGame(<CopyLink url={URL_} compact />);
    const label = screen.getByText("Copy link");
    expect(label.className).toContain("max-sm:sr-only");
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
  });
});
