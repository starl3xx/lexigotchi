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
import { markStroke } from "@/lib/engravedMark";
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

  it("carries at most two accent hues at rest (starl3xx, 2026-12-04: “I'm okay with icons having 2 accents (max)”)", () => {
    // The lamp's amber is light and counts as gold. A part hidden at rest (opacity 0) shows only in a moment.
    const families = (P: Record<string, string>) => ({
      [P.gold]: "gold", [P.goldGlint]: "gold", [P.lampLit]: "gold", [P.teal]: "teal", [P.candy]: "candy", [P.sky]: "sky",
    });
    for (const [surface, P] of [["light", GAME_ICON_COLORS], ["dark", GAME_ICON_DARK_COLORS]] as const) {
      const fam = families(P);
      for (const name of GAME_ICONS) {
        const { container } = render(<GameIcon name={name} size={40} surface={surface} />);
        const hues = new Set<string>();
        container.querySelectorAll("[fill], [stroke]").forEach((el) => {
          if (el.closest('[opacity="0"]')) return;
          for (const a of ["fill", "stroke"]) { const f = fam[el.getAttribute(a) ?? ""]; if (f) hues.add(f); }
        });
        expect([...hues].length, `${name} on ${surface}: ${[...hues].join(", ")}`).toBeLessThanOrEqual(2);
        cleanup();
      }
    }
  });

  it("never draws a line heavier than its outline, at any size (the icon review's C2: secondary lines are hairlines)", () => {
    for (const size of [12, 16, 20, 26, 32, 40, 80]) {
      const outline = markStroke(size);
      for (const name of GAME_ICONS) {
        const { container } = render(<GameIcon name={name} size={size} surface="light" />);
        container.querySelectorAll("[stroke-width]").forEach((el) => {
          // a part drawn at a scale (the front coin of `coins`) divides its widths by it: undo that
          const k = Number(el.closest("g[transform*='scale(']")?.getAttribute("transform")?.match(/scale\(([\d.]+)/)?.[1] ?? 1);
          const w = Number(el.getAttribute("stroke-width")) * k;
          expect(w, `${name} at ${size} px: a ${el.tagName} line of ${w} against an outline of ${outline}`).toBeLessThanOrEqual(outline + 1e-6);
        });
        cleanup();
      }
    }
  });

  it("keeps every replaced game-object Phosphor icon out of ui/icons.tsx", () => {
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
      // the icon review (2026-12-04): GameIcon wish / wishOn and burn
      "Heart",
      "Fire",
    ];
    for (const name of banned) {
      expect(iconsSrc, `${name} should be removed from ui/icons.tsx`).not.toMatch(new RegExp(`^\\s+${name},$`, "m"));
    }
  });
});
