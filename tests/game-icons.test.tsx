// @vitest-environment jsdom
/**
 * Guardrails for Lexigotchi's bespoke game-object icons (`lib/gameIcons`, `components/game/GameIcon`):
 * - Every icon draws cleanly in the shared 24 × 24 box with zero clipPath, id, gradient, filter,
 *   or `<text>` (works identically on the server and in multiple instances).
 * - Dark-surface mode flips the outer outline to warm paper (`#f4ead2`) so icons on active
 *   `bg-ink` navigation pills never vanish.
 * - Replaced Phosphor icons (`Trophy`, `Ticket`, `Coins`, `Alarm`, `Smiley*`, `Palette`, `Confetti`)
 *   stay out of `ui/icons.tsx` and player-facing components.
 */
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GameIcon } from "@/components/game/GameIcon";
import { GAME_ICONS, GAME_ICON_COLORS, GAME_ICON_DARK_COLORS, WIRE_GAME_ICONS } from "@/lib/gameIcons";

afterEach(cleanup);

describe("GameIcon drawings", () => {
  it.each(GAME_ICONS)("%s: draws cleanly with no clipPath, id, gradient, filter, or <text>", (name) => {
    for (const size of [16, 20, 40]) {
      const { container } = render(<GameIcon name={name} size={size} />);
      const svg = container.querySelector("svg")!;
      expect(svg).toBeTruthy();
      expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg.getAttribute("width")).toBe(String(size));
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(container.innerHTML).not.toMatch(/<clipPath|<linearGradient|<radialGradient|<filter|<mask|<text| id="/);
      cleanup();
    }
  });

  it("surface='dark' applies Lamplight Tabletop tokens (1A dark outline, 2A wire bare strokes, distinct paper vs wood)", () => {
    for (const name of GAME_ICONS) {
      const { container } = render(<GameIcon name={name} size={20} surface="dark" />);
      expect(container.innerHTML).toContain(`stroke="${GAME_ICON_DARK_COLORS.outline}"`);
      expect(container.innerHTML).not.toContain(`stroke="${GAME_ICON_COLORS.paper}"`);
      cleanup();
    }
    for (const name of WIRE_GAME_ICONS) {
      const { container } = render(<GameIcon name={name} size={20} surface="dark" />);
      expect(container.innerHTML).toContain(`stroke="${GAME_ICON_DARK_COLORS.wire}"`);
      cleanup();
    }
    // Material hierarchy stays distinct on dark surfaces (e.g. today cottage wall vs wood door).
    const { container } = render(<GameIcon name="today" size={20} surface="dark" />);
    expect(container.innerHTML).toContain(`fill="${GAME_ICON_DARK_COLORS.paper}"`);
    expect(container.innerHTML).toContain(`fill="${GAME_ICON_DARK_COLORS.wood}"`);
    cleanup();
  });

  it("surface='light' pins full Daylight tokens (3A) for cream pills, bright buttons, and physical cards", () => {
    for (const name of GAME_ICONS) {
      const { container } = render(<GameIcon name={name} size={20} surface="light" />);
      expect(container.innerHTML).toContain(`stroke="${GAME_ICON_COLORS.ink}"`);
      cleanup();
    }
  });

  it("keeps all 22 replaced game-object Phosphor icons out of ui/icons.tsx", () => {
    const iconsSrc = readFileSync(join(process.cwd(), "src/components/game/ui/icons.tsx"), "utf8");
    const banned = [
      "Trophy",
      "Ticket",
      "Coins",
      "Alarm",
      "Smiley",
      "SmileyMeh",
      "SmileyXEyes",
      "Palette",
      "Confetti",
      "House",
      "Backpack",
      "Basket",
      "Sparkle",
      "TextAa",
      "Ranking",
      "BookOpen",
      "Storefront",
      "ShoppingBag",
      "DiceFive",
      "Medal",
      "Package",
      "Gift",
      "BookBookmark",
    ];
    for (const name of banned) {
      expect(iconsSrc, `${name} should be removed from ui/icons.tsx`).not.toMatch(new RegExp(`^\\s+${name},$`, "m"));
    }
  });
});
