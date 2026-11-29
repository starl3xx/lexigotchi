// @vitest-environment jsdom
/**
 * The game draws its own tick box, radio button, and switch (decisions.md #66, part 5; the design
 * audit's 6C; components/game/controls.tsx, `.ctl-*` in globals.css). Ink and paper, and ink is
 * "on". These hold that nothing player-facing goes back to the browser's own teal controls, that
 * each control still is the input it looks like (to a click, a label, the keyboard, and a screen
 * reader), and that the drawing keeps the approved rules.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { FilterChip, Radio, Select, Switch, Tick } from "@/components/game/controls";
import { Button, Pill } from "@/components/game/primitives";

const ROOT = join(__dirname, "..");
const CSS = readFileSync(join(ROOT, "src/app/globals.css"), "utf8");

/** Every .tsx a player can reach: the operator console and the tile lab (a drawing bench) are not. */
function playerFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (/[\\/](admin|tile-lab)$/.test(p)) continue;
      playerFiles(p, out);
    } else if (p.endsWith(".tsx") && !p.endsWith("controls.tsx")) out.push(p);
  }
  return out;
}

describe("nothing a player sees is the browser's own control", () => {
  const files = [...playerFiles(join(ROOT, "src/components")), ...playerFiles(join(ROOT, "src/app"))];

  it("finds the player-facing files", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("has no checkbox or radio input but the game's own", () => {
    const found = files.flatMap((f) => {
      const src = readFileSync(f, "utf8");
      return /type=\{?["'](checkbox|radio)["']\}?/.test(src) ? [f.slice(ROOT.length + 1)] : [];
    });
    expect(found, "use Tick, Radio, or Switch from components/game/controls").toEqual([]);
  });

  it("tints nothing with the browser's accent colour", () => {
    const found = files.filter((f) => /accent-\[|accent-(teal|candy|gold)/.test(readFileSync(f, "utf8"))).map((f) => f.slice(ROOT.length + 1));
    expect(found).toEqual([]);
  });
});

describe("each control is still the input it looks like", () => {
  it("a tick box ticks from its label, and says so to a screen reader", () => {
    const onChange = vi.fn();
    const { getByRole } = render(
      <label>
        <Tick checked={false} onChange={(e) => onChange(e.target.checked)} /> Tell me about deals
      </label>,
    );
    const box = getByRole("checkbox", { name: /Tell me about deals/ });
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("radio buttons are one group by name", () => {
    const { getByRole } = render(
      <div>
        <label>
          <Radio name="g" defaultChecked /> Each one
        </label>
        <label>
          <Radio name="g" /> Once a week
        </label>
      </div>,
    );
    const each = getByRole("radio", { name: /Each one/ }) as HTMLInputElement;
    const week = getByRole("radio", { name: /Once a week/ }) as HTMLInputElement;
    fireEvent.click(week);
    expect([each.checked, week.checked]).toEqual([false, true]);
  });

  it("a switch is a switch, and keeps disabled", () => {
    const { getByRole } = render(
      <label>
        <Switch defaultChecked disabled /> Sound
      </label>,
    );
    const sw = getByRole("switch", { name: /Sound/ }) as HTMLInputElement;
    expect(sw.checked).toBe(true);
    expect(sw.disabled).toBe(true);
  });

  it("the drawing is hidden from a screen reader, so nothing is read twice", () => {
    const { container } = render(<Tick readOnly checked />);
    expect(container.querySelector(".ctl-mark")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("the drawing keeps the approved rules", () => {
  const rule = (selector: string) => {
    const i = CSS.indexOf(`${selector} {`);
    expect(i, selector).toBeGreaterThan(-1);
    return CSS.slice(i, CSS.indexOf("}", i));
  };

  it("ink is on: a ticked box and a switch that is on fill with ink", () => {
    expect(rule(".ctl-tick .ctl-input:checked + .ctl-mark")).toContain("background: theme(colors.ink)");
    expect(rule(".ctl-switch .ctl-input:checked + .ctl-mark")).toContain("background: theme(colors.ink)");
  });

  it("the input is invisible and lies over its drawing, so the drawing takes the clicks' answer", () => {
    const input = rule(".ctl-input");
    expect(input).toContain("opacity: 0");
    expect(input).toContain("inset: 0");
  });

  it("a disabled control that is on still shows its mark (Bugbot on #340)", () => {
    // The knob of a switch that is on stays paper on its faint track; a radio's ring is never
    // filled, so its faint dot shows. One rule for "disabled and checked" had painted both alike.
    expect(rule(".ctl-tick .ctl-input:disabled:checked + .ctl-mark,\n.ctl-switch .ctl-input:disabled:checked + .ctl-mark")).toContain("ink / 40%");
    expect(CSS).not.toMatch(/\.ctl-radio[^{]*:checked \+ \.ctl-mark \{[^}]*background/);
    expect(CSS).not.toMatch(/(^|\n)\.ctl-input:disabled:checked \+ \.ctl-mark/);
    const faintMarks = CSS.slice(CSS.indexOf(".ctl-radio .ctl-input:disabled + .ctl-mark::after,"));
    expect(faintMarks.slice(0, faintMarks.indexOf("{"))).toContain(".ctl-switch .ctl-input:disabled:not(:checked) + .ctl-mark::after");
  });

  it("focus shows on the drawing, in the game's one ring", () => {
    expect(rule(".ctl-input:focus-visible + .ctl-mark")).toContain("outline: 3px solid theme(colors.candy.deep)");
  });

  it("under reduced motion the dot and the knob jump, and keep where they rest", () => {
    // Each control is named as its own transition names it: a plainer `.ctl-mark::after` lost to
    // `.ctl-switch .ctl-mark::after` and the knob still slid (seen in a browser with motion reduced).
    const blocks = [...CSS.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
    const ours = blocks.find((b) => b.includes(".ctl-"));
    expect(ours).toBeDefined();
    expect(ours).toContain(".ctl-radio .ctl-mark::after");
    expect(ours).toContain(".ctl-switch .ctl-mark::after");
    expect(ours).toMatch(/transition: none/);
    expect(ours).not.toMatch(/transform: none/);
  });

  it("flat controls family: Tick and Radio carry no resting cel shadow", () => {
    const sized = rule(".ctl-tick .ctl-mark,\n.ctl-radio .ctl-mark");
    expect(sized).not.toContain("box-shadow");
  });

  it("FilterChip uses chip-bounce and respects aria-pressed vs role=radio aria-checked", () => {
    const { getByRole, rerender } = render(<FilterChip active>All 12</FilterChip>);
    const btn = getByRole("button", { name: "All 12" });
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(btn.className).toContain("chip-bounce");
    rerender(
      <FilterChip role="radio" active={false}>
        No word
      </FilterChip>,
    );
    const radio = getByRole("radio", { name: "No word" });
    expect(radio.getAttribute("aria-checked")).toBe("false");
    expect(radio.hasAttribute("aria-pressed")).toBe(false);
  });

  it("Select keeps native <select> with ink-and-paper chrome and hidden caret", () => {
    const { getByRole, container } = render(
      <Select aria-label="Sort">
        <option value="a">A</option>
      </Select>,
    );
    expect(getByRole("combobox", { name: "Sort" })).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("read-only Pill uses a hairline border instead of 2 px black ink", () => {
    const { getByText } = render(<Pill tone="gold">Legendary</Pill>);
    const el = getByText("Legendary");
    expect(el.className).toContain("border-[1.25px]");
    expect(el.className).not.toContain("border-2");
  });

  it("ink-variant Button latches flat without carrying .press (Bugbot on #416)", () => {
    const { getByRole } = render(<Button variant="ink">Case</Button>);
    const btn = getByRole("button", { name: "Case" });
    expect(btn.className).toContain("ink-latch");
    expect(btn.className).not.toMatch(/\bpress\b/);
  });
});
