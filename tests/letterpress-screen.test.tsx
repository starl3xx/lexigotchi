// @vitest-environment jsdom
/**
 * Guardrails for the Letterpress pre-launch screen ("Coming soon") and its navigation wiring:
 * - Renders locked mechanics ($2.00 fee pegged at 2× pack price, 1 press per profile per UTC day,
 *   5 loose lowercase letters -> 1 guaranteed Grail, standard 75/10/10/5 split).
 * - Derives every Grail reserve cap and total directly from `@/lib/economy` (`GRAILS`,
 *   `LETTER_FORGE_CAP`, `TOTAL_FORGE_CAP`, `FORGE_MULTIPLE`) so numbers never drift across
 *   dictionary updates.
 * - Obeys Lexigotchi house copy rules (no em dashes, no banned vocab).
 * - Wired into Collect rail (with Shop enabled or disabled), PUBLIC_VIEWS, MORE, MoreScreen,
 *   and QuickJump.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FORGE_MULTIPLE, GRAILS, LETTER_FORGE_CAP, TOTAL_FORGE_CAP } from "@/lib/economy";
import { LetterpressScreen } from "@/components/game/screens/LetterpressScreen";

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(cleanup);

describe("LetterpressScreen (Coming soon)", () => {
  it("renders locked Coming soon mechanics and the letterpress die-stamp icon", () => {
    const { container, getAllByText, getByText } = render(<LetterpressScreen />);
    expect(container.querySelector('[data-game-icon="letterpress"]')).toBeTruthy();
    expect(getAllByText("Coming soon").length).toBeGreaterThanOrEqual(1);
    expect(getByText("Press five extra letters into a Grail")).toBeTruthy();
    expect(getByText("1 press / day")).toBeTruthy();
    expect(getByText("Pay $2.00 in $WORD")).toBeTruthy();
    expect(getByText("75% Pool · 10% Jackpot · 10% Burn · 5% Treasury")).toBeTruthy();
    expect(getByText("1 per profile per UTC day")).toBeTruthy();
    expect(getByText(`${FORGE_MULTIPLE}× dictionary slots on the 5 Grails`)).toBeTruthy();
    expect(getByText(TOTAL_FORGE_CAP.toLocaleString("en-US"))).toBeTruthy();
  });

  it("renders all five Grails with their derived reserve caps and share percentages", () => {
    const { container } = render(<LetterpressScreen />);
    const items = container.querySelectorAll("[data-grail]");
    expect(items.length).toBe(GRAILS.length);

    for (const ch of GRAILS) {
      const el = container.querySelector(`[data-grail="${ch.toLowerCase()}"]`);
      expect(el, `missing Grail tile for ${ch}`).toBeTruthy();
      const cap = LETTER_FORGE_CAP[ch];
      const pct = ((cap / TOTAL_FORGE_CAP) * 100).toFixed(1);
      expect(el!.textContent).toContain(String(cap));
      expect(el!.textContent).toContain(`${pct}%`);
    }
  });

  it("follows Lexigotchi house copy rules (no em dashes or banned vocab)", () => {
    const { container } = render(<LetterpressScreen />);
    const text = container.textContent ?? "";
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);
  });
});

describe("Letterpress navigation wiring", () => {
  const app = readFileSync(join(process.cwd(), "src/components/game/GameApp.tsx"), "utf8");
  const more = readFileSync(join(process.cwd(), "src/components/game/screens/MoreScreen.tsx"), "utf8");
  const qj = readFileSync(join(process.cwd(), "src/components/game/QuickJump.tsx"), "utf8");

  it("registers letterpress as a public Collect screen in GameApp without dropping it when Shop is enabled", () => {
    expect(app).toContain('case "letterpress": return <LetterpressScreen />;');
    expect(app).toContain('letterpress: "Letterpress"');
    expect(app).toContain('letterpress: { label: "Collect",');
    expect(app).toMatch(/PUBLIC_VIEWS[\s\S]*?"letterpress"/);
    expect(app).toMatch(/MORE:\s*View\[\][\s\S]*?"letterpress"/);
    expect(app).toContain('{ view: "letterpress", label: "Letterpress", gameIcon: "letterpress", badge: "Soon" }');
    expect(app).toContain("...group.items.slice(1)");
  });

  it("exposes Letterpress in MoreScreen and QuickJump with Coming soon / Soon cues", () => {
    expect(more).toContain('nav("letterpress")');
    expect(more).toContain('name="letterpress"');
    expect(more).toContain("Coming soon");
    expect(qj).toContain('id: "room:letterpress"');
    expect(qj).toContain('name="letterpress"');
    expect(qj).toContain('go("letterpress")');
  });
});
