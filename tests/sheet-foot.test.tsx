// @vitest-environment jsdom
/**
 * A sheet's foot (decisions.md #81, the checks in the running game): what stays in view under a
 * sheet's body while the body scrolls. The face picker's Done is one. It was the last thing in the
 * scrolling body, and from three rows of faces (nine or more) the sheet's lower edge cut it on a
 * computer (seen at 1280 x 900 with eleven faces, 2026-11-29).
 *
 * What must hold:
 * - the foot is under the body and outside it, and it never shrinks: the body is the part that
 *   gives way, and the sheet's ONE scroller (a second scroller inside a sheet is two scrollbars);
 * - it is the title bar's mirror: the sheet's paper and one rule, flat, no shadow of its own;
 * - a sheet with no foot is drawn exactly as it always was.
 */
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { Sheet } from "@/components/game/primitives";

afterEach(cleanup);

const panelOf = (c: Element) => c.querySelector(".sheet-panel") as HTMLElement;
const SCROLLS = '[class*="overflow-y-auto"], [class*="overflow-auto"], [class*="overflow-y-scroll"], [class*="overflow-scroll"]';

describe("a sheet's foot", () => {
  it("stands under the body, outside the one part that scrolls, and never shrinks", () => {
    const { container } = render(
      <Sheet open onClose={() => {}} title="A sheet" foot={<button>Done</button>}>
        <p>the body</p>
      </Sheet>,
    );
    const panel = panelOf(container);
    expect(panel.children).toHaveLength(3);
    const [bar, body, foot] = [...panel.children];
    expect(body.textContent).toBe("the body");
    expect(foot.textContent).toBe("Done");
    expect(body.contains(foot)).toBe(false);
    expect(body.className).toContain("overflow-y-auto");
    expect(body.className.split(/\s+/)).toContain("min-h-0"); // the body gives way
    expect(foot.className.split(/\s+/)).toContain("shrink-0"); // the foot never does
    expect(bar.className.split(/\s+/)).toContain("shrink-0");
    // one scroller in the whole sheet, and it is the body
    expect([...panel.querySelectorAll(SCROLLS)]).toEqual([body]);
    expect(panel.className).toContain("overflow-hidden");
  });

  it("is the title bar's mirror: the sheet's paper and one rule, and no shadow of its own", () => {
    const { container } = render(
      <Sheet open onClose={() => {}} title="A sheet" foot={<button>Done</button>}>
        <p>the body</p>
      </Sheet>,
    );
    const [bar, , foot] = [...panelOf(container).children];
    expect(bar.className).toContain("border-b-2 border-ink/15 bg-paper");
    expect(foot.className).toContain("border-t-2 border-ink/15 bg-paper");
    expect(foot.className).not.toMatch(/shadow/);
    // a phone's bottom sheet ends at the screen's edge: the foot keeps clear of the home indicator
    expect(foot.className).toContain("env(safe-area-inset-bottom)");
  });

  it("a sheet without one is drawn as it always was: a title bar and a body, and nothing after", () => {
    const { container } = render(
      <Sheet open onClose={() => {}} title="A sheet">
        <p>the body</p>
      </Sheet>,
    );
    const panel = panelOf(container);
    expect(panel.children).toHaveLength(2);
    expect(panel.lastElementChild!.className).toBe(
      "ink-scroll min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pb-6",
    );
  });

  it("the face picker's Done is its sheet's foot, never the last thing in the scrolling body", () => {
    const src = readFileSync(join(__dirname, "..", "src/components/game/sheets/SceneSheet.tsx"), "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, ""); // the code, not the note about it
    const foot = /foot=\{\s*<Button variant="ghost" full onClick=\{close\}>\s*Done\s*<\/Button>\s*\}/.exec(code);
    expect(foot).not.toBeNull();
    // Done is there once: in the foot, and nowhere in the body
    expect(code.match(/>\s*Done\s*</g)).toHaveLength(1);
    const body = code.slice(code.indexOf(foot![0]) + foot![0].length);
    expect(body).toContain("<SceneFrame");
    expect(body).toContain("<ScenePicker");
    expect(body).not.toMatch(/\bDone\b/);
  });
});
