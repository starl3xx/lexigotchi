// @vitest-environment jsdom
/**
 * Guardrails for the Collector’s Tabletop App Shell & Daylight/Night Table system (Part 4 + 7):
 * - Defaults to Daylight Linen ("light") on first visit until toggled via ParlorLampButton.
 * - Theme state persists in localStorage and syncs `document.documentElement.dataset.theme`.
 * - ParlorLampButton renders our homespun pleated parlor lamp (`lamp` in Daylight, `lampLit` in Night).
 * - Hybrid 1A+1C tray keeps Craft + Care / Win / Collect (with Shop) + 2-up $WORD & LHAW chips,
 *   bespoke custom scroll, Rules Card cheat sheet, Sky Handbook docs, and XLogo.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { THEME_STORAGE_KEY, readAppTheme, setAppTheme, toggleAppTheme } from "@/lib/theme";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(cleanup);

describe("Daylight / Night Table theme state", () => {
  it("defaults to Daylight ('light') until toggled to Night Table ('night')", () => {
    expect(readAppTheme()).toBe("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();

    expect(toggleAppTheme()).toBe("night");
    expect(readAppTheme()).toBe("night");
    expect(document.documentElement.dataset.theme).toBe("night");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("night");

    setAppTheme("light");
    expect(readAppTheme()).toBe("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("ParlorLampButton toggles Daylight <-> Night Table and swaps unlit/lit lamp icons", () => {
    const { getByRole, container } = render(<ParlorLampButton />);
    const btn = getByRole("button", { name: "Lights off" });
    expect(btn.getAttribute("title")).toBe("Lights off");
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector('[data-game-icon="lamp"]')).toBeTruthy();

    fireEvent.click(btn);
    expect(readAppTheme()).toBe("night");
    expect(btn.getAttribute("aria-label")).toBe("Lights on");
    expect(btn.getAttribute("title")).toBe("Lights on");
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('[data-game-icon="lampLit"]')).toBeTruthy();

    fireEvent.click(btn);
    expect(readAppTheme()).toBe("light");
    expect(btn.getAttribute("title")).toBe("Lights off");
    expect(container.querySelector('[data-game-icon="lamp"]')).toBeTruthy();
  });
});

describe("Collector's Tabletop shell invariants", () => {
  const app = readFileSync(join(process.cwd(), "src/components/game/GameApp.tsx"), "utf8");
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const mintCss = readFileSync(join(process.cwd(), "docs-site/style.css"), "utf8");

  it("uses Craft + Care, Win, Collect (with Shop), and 2-up $WORD / LHAW chips in the floating tray", () => {
    expect(app).toContain('label: "Craft + Care"');
    expect(app).toContain('label: "Win"');
    expect(app).toContain('label: "Collect"');
    expect(app).toContain('name="rulesCard"');
    expect(app).toContain('name="docs"');
    expect(app).toContain("<ParlorLampButton");
    expect(app).toContain("tray-scroll-host");
    expect(app).toContain("stage-scroll-fade");
    expect(css).toContain(".stage-scroll-fade");
    expect(app).toContain("tray-nudge");
    expect(app).toContain("tray-rail-thumb");
    expect(app).toContain("<span>$WORD</span>");
    expect(app).toContain("<span>LHAW</span>");
    // $WORD & LHAW chips sit pinned outside the scroll region, directly above the lamp dock
    expect(app.indexOf("tray-rail-thumb")).toBeLessThan(app.indexOf("<span>$WORD</span>"));
    expect(app.indexOf("<span>LHAW</span>")).toBeLessThan(app.lastIndexOf("<ParlorLampButton"));
  });

  it("carries the Engraved Cross-Twill surface & Daylight/Night Table tokens into CSS and Mintlify docs", () => {
    expect(css).toContain("--bg-table: #eae0c7;");
    expect(css).toContain(':root[data-theme="night"]');
    expect(css).toContain("--bg-table: #14212b;");
    expect(css).toContain("--gi-outline: #1b1714;");
    expect(css).toContain("--gi-wire: #1b1714;");
    expect(css).toContain("--gi-outline: #0d161e;");
    expect(css).toContain("--gi-wire: #b6ab94;");
    expect(css).toMatch(/\.tray-nudge\s*\{\s*pointer-events:\s*none;\s*visibility:\s*hidden;/);
    expect(css).toMatch(/\.tray-fade\.is-show \.tray-nudge\s*\{\s*pointer-events:\s*auto;\s*visibility:\s*visible;/);
    expect(mintCss).toContain("--lexi-table: #eae0c7;");
    expect(mintCss).toContain("--lexi-table: #14212b;");
    // Night Table active "Soon" badge sits on the cream active pill and must override Night gold tokens
    const nightGoldBorder = css.indexOf(':root[data-theme="night"] .border-gold-ink\\/40');
    const nightActiveBadge = css.indexOf(':root[data-theme="night"] .tray-nav-btn.is-active .tray-nav-badge');
    expect(nightGoldBorder).toBeGreaterThan(-1);
    expect(nightActiveBadge).toBeGreaterThan(nightGoldBorder);
  });

  it("keeps hidden tray nudge buttons non-focusable and prevents purse flash timers from sticking", () => {
    expect(app).toContain("disabled={!scrollUi.showTop}");
    expect(app).toContain("disabled={!scrollUi.showBot}");
    expect(app).toContain("tabIndex={scrollUi.showTop ? 0 : -1}");
    expect(app).toContain("tabIndex={scrollUi.showBot ? 0 : -1}");
    expect(app).toContain("const flashTimer = useRef<number | undefined>(undefined);");
  });

  it("adapts Today placard, status marks, pager, and rarity badges cleanly for Night Table", () => {
    expect(css).toContain(':root[data-theme="night"] .tt-plate');
    expect(css).toContain(':root[data-theme="night"] .round-btn:hover');
    expect(css).toContain(':root[data-theme="night"] .ink-latch:hover:not(:disabled)');
    expect(css).toContain(':root[data-theme="night"] .tt-nav');
    expect(css).toContain(':root[data-theme="night"] .tt-count');
    expect(css).toContain(':root[data-theme="night"] .tm-val');
    expect(css).toContain(':root[data-theme="night"] .sc-more');
    expect(css).toContain(':root[data-theme="night"] .sc-more > div + div');
    expect(css).toContain(':root[data-theme="night"] .card-stand:not(.is-flipping)::before');
    expect(css).toContain(':root[data-theme="night"] .card-stand.is-flipping::before');
    expect(css).toContain(':root[data-theme="night"] .bg-tileFace');
  });

  it("keeps Mail envelopes, Sound switch knobs, standalone character stages, Market price tags, controls, and editorial bands legible in Night Table", () => {
    expect(css).toContain(':root[data-theme="night"] .ctl-switch .ctl-input:checked + .ctl-mark::after');
    expect(css).toContain(':root[data-theme="night"] .mail-piece .text-ink');
    expect(css).toContain(':root[data-theme="night"] .mail-status');
    expect(css).toContain(':root[data-theme="night"] .char-stage');
    expect(css).toContain(':root[data-theme="night"] .bg-night.text-paper');
    expect(css).toContain(':root[data-theme="night"] .bg-candy.text-paper');
    expect(css).toContain(':root[data-theme="night"] .mk-tag');
    expect(css).toContain(':root[data-theme="night"] .mk-slot[aria-pressed="true"] .mk-tag');
    expect(css).toContain(':root[data-theme="night"] .disabled\\:bg-paper-dark:disabled');
    expect(css).toContain(':root[data-theme="night"] .placeholder\\:text-ink\\/40::placeholder');
    expect(css).toContain(':root[data-theme="night"] .marker\\:text-ink\\/40 *::marker');
    expect(css).toContain(':root[data-theme="night"] .divide-ink\\/10 > :not([hidden]) ~ :not([hidden])');
    expect(css).toContain(':root[data-theme="night"] .ring-offset-paper');
    expect(css).toContain(':root[data-theme="night"] .tween[data-delta="up"]');
    expect(css).toContain(':root[data-theme="night"] .text-ink\\/60');
    expect(css).toContain(':root[data-theme="night"] .focus\\:bg-paper-dark\\/40:focus');
    expect(css).toContain(':root[data-theme="night"] .admin-toggle-knob');
  });

  it("covers every paper/card background, ink hover border, group-hover ink text, and accent-ink border utility used in TSX", () => {
    const nightCss = css.slice(css.indexOf(':root[data-theme="night"]'));
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (/\.tsx?$/.test(e.name) && !p.includes("/_og/") && !p.includes("/scenes/art") && !p.includes("cardArt")) {
          out.push(p);
        }
      }
      return out;
    };
    const files = [...walk(join(process.cwd(), "src/components")), ...walk(join(process.cwd(), "src/app"))];
    const escCss = (c: string) => c.replace(/([:/[\].#])/g, "\\$1");
    const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const hasExactNightRule = (tok: string) => {
      const pseudo = tok.startsWith("hover:")
        ? ":hover"
        : tok.startsWith("focus:")
          ? ":focus"
          : tok.startsWith("disabled:")
            ? ":disabled"
            : "";
      const prefix = tok.startsWith("group-hover:") ? "\\.group:hover\\s+" : "";
      const pat = new RegExp(
        `:root\\[data-theme="night"\\]\\s+${prefix}\\.${escRe(escCss(tok))}${pseudo}(?=\\s*[,{])`,
      );
      return pat.test(nightCss);
    };
    const watched =
      /(?<![\w:/.\[\]-])((?:(?:hover|focus|disabled|group-hover):)?(?:bg-paper(?:-dark)?|bg-card|bg-gold-ink|border-gold-(?:deep|ink)|border-teal-ink|border-candy-(?:deep|ink))(?:\/[\d[\].]+)?|(?:hover:)?bg-ink(?:\/[\d[\].]+)?|decoration-ink(?:\/[\d[\].]+)?|(?:md:)?border-ink(?:\/[\d[\].]+)?|(?:hover:border-ink|hover:text-(?:teal|candy|gold)-ink|group-hover:text-ink)(?:\/[\d[\].]+)?)(?![\w/.\[\]-])/g;
    const missing = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(watched)) {
        const tok = m[1];
        if (!hasExactNightRule(tok)) missing.add(tok);
      }
    }
    expect([...missing].sort()).toEqual([]);
  });
});
