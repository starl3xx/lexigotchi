// @vitest-environment jsdom
/**
 * A filter chip's count is in brackets after its name, in a lighter weight (starl3xx, 2026-11-30:
 * "the numbers in the pills should be parenthetical instead of dot(#)... like Mythic (46)", and
 * "the parenthetical in a lighter weight of font"). One component draws it (`ChipCount`), on Spell,
 * the Dictionary, the Market, and the Collection.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { ChipCount } from "@/components/game/controls";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });

describe("a chip's count", () => {
  afterEach(cleanup);

  it("reads (46), with a thousands comma, regular against the chip's medium", () => {
    const { container } = render(<ChipCount n={1375} active={false} />);
    const span = container.querySelector("span")!;
    expect(span.textContent).toBe("(1,375)");
    expect(span.className).toContain("font-normal");
    expect(span.className).toContain("text-ink/70");
  });

  it("stays readable on the chosen (ink) chip", () => {
    const { container } = render(<ChipCount n={46} active />);
    expect(container.textContent).toBe("(46)");
    expect(container.querySelector("span")!.className).toContain("text-paper/70");
  });

  it("is never the old dot form in the game", () => {
    for (const f of files("src/components/game")) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/>·\{/);
    }
  });
});
