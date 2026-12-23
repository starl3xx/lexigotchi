// @vitest-environment jsdom
/**
 * A word's card in its plastic case (components/cards/CardCase, decisions.md #42 and #89): which
 * side shows at an angle, where a let-go case rests, what the sticker says (nothing the card says),
 * that the back shows it through the plastic, that the side is closed all the way round, and the
 * rules its styles keep (no loop, no transition on the turn).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import type { OwnedWord } from "@/components/game/state";

/**
 * A turn settles frame by frame on the real clock, in well under a second on an idle machine. On a
 * busy one (other suites and browsers running beside this) the frames come late: three seconds was
 * not always enough, and these tests failed for no reason of their own. The wait is long, and it
 * ends the moment the case has settled, so a passing run is no slower.
 */
const SETTLE_MS = 20_000;
vi.setConfig({ testTimeout: 60_000 });

// The back reads the game's state and the chain; the case's own behavior is what's under test.
vi.mock("@/components/cards/CardBack", () => ({
  CardBack: ({ word, live }: { word: OwnedWord; live?: boolean }) => <div data-testid="back">{`${word.word} back${live ? " live" : ""}`}</div>,
}));
const { BAR_MODULES, CORNER_STEPS, CardCase, CaseThumb, CASE_REST, TILT_MAX, barcodeBars, caseCorners, dragTilt, isBackSide, nearestSide, restAngle, settleTilt, showsBack } = await import("@/components/cards/CardCase");
const { flipKey, useFlipOf } = await import("@/components/cards/useFlipOf");

// jsdom has no matchMedia. This viewer doesn't ask for reduced motion, unless a test says so.
let reducedMotion = false;
window.matchMedia = ((q: string) => ({ matches: reducedMotion && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(() => {
  cleanup();
  reducedMotion = false;
  vi.restoreAllMocks();
});

const word = (w: string, tier: OwnedWord["tier"] = "Mythic"): OwnedWord => ({
  word: w,
  tier,
  upper: [true, true, true, true, true],
  staked: true,
  daysUnfed: 0,
  prestigeLevel: 0,
  prestigePity: 0,
  mine: true,
});
const css = readFileSync("src/app/globals.css", "utf8");

describe("which side of the case shows", () => {
  it("is the front until the case is past edge-on, either way round", () => {
    for (const a of [0, CASE_REST.y, 45, 89, -89, 271, 360, -360, 720 - 14]) expect(showsBack(a), String(a)).toBe(false);
    for (const a of [91, 180, 166, 269, -91, -180, -269, 540]) expect(showsBack(a), String(a)).toBe(true);
  });

  it("rests each side at an angle that shows that side", () => {
    for (let turns = -6; turns <= 6; turns++) expect(showsBack(restAngle(turns)), String(turns)).toBe(isBackSide(turns));
  });

  it("rests a let-go case on the side that is showing, so settling never passes edge-on", () => {
    // every half degree over three turns each way, but the edge-on angles themselves
    for (let a = -1080; a <= 1080; a += 0.5) {
      if (Math.abs(((a % 180) + 180) % 180 - 90) < 0.01) continue;
      const side = nearestSide(a);
      expect(isBackSide(side), String(a)).toBe(showsBack(a));
      // and the way from there to its rest angle stays on that side
      const end = restAngle(side);
      for (let k = 0; k <= 10; k++) expect(showsBack(a + ((end - a) * k) / 10), `${a} → ${end}`).toBe(showsBack(a));
    }
  });

  it("counts half-turns either way", () => {
    expect([0, 2, -2, 4].map(isBackSide)).toEqual([false, false, false, false]);
    expect([1, 3, -1, -3].map(isBackSide)).toEqual([true, true, true, true]);
  });
});

describe("a card in its case", () => {
  it("says on its sticker only what the card doesn't: the seal, Authenticated and the day it was cased, a barcode, and the site", () => {
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} since={Date.UTC(2026, 10, 16)} />);
    const label = container.querySelector(".cc-label-front")!;
    expect(label.textContent).toBe("Authenticated16 Nov 2026lexigotchi.fun");
    // never the word, its number, or its rarity: the card under the sticker says those
    expect(label.textContent).not.toMatch(/jazzy|mythic|one of one|No\./i);
    // the game's seal, as a picture, its rim in the label's ink, and a barcode nobody reads
    expect((label.querySelector(".cc-seal") as HTMLElement).style.backgroundImage).toContain("data:image/svg+xml");
    expect(css).toMatch(/\.cc-seal \{[^}]*border: [^;]*var\(--cc-ink\)/);
    expect(label.querySelector("svg.cc-bars")!.getAttribute("aria-hidden")).toBe("true");
    // in Söhne, never the card's serif (the owner: "text on the sticker should be Sohne, not
    // serif"), and in sentence case: Söhne capitals are how the game sets a word
    expect(css).toMatch(/\.cc-label \{[^}]*font-family: var\(--font-display\);/);
    expect(label.querySelector(".cf-caps")).toBeNull();
  });

  it("fits the seal inside the sticker's inner rule: sized by the sticker's height, never by its text", () => {
    // the seal stands --cc-in inside the outer rule on left/top/bottom; right padding adds 2cqw so the barcode clears the pill curve
    const label = css.match(/\.cc-label \{([^}]*)\}/)![1];
    expect(label).toMatch(/height: var\(--cc-lh\)/);
    expect(label).toMatch(/padding: 0 calc\(var\(--cc-in\) \+ 2cqw\) 0 var\(--cc-in\)/);
    // --cc-in runs past the inner rule (the second inset ring) with a gap to spare
    const ring = label.match(/inset 0 0 0 (max\([^)]*\)) color-mix/)![1];
    expect(label).toContain(`--cc-in: calc(${ring} + `);
    expect(css).toMatch(/\.cc-seal \{[^}]*width: calc\(var\(--cc-lh\) - 2 \* \(var\(--cc-b\) \+ var\(--cc-in\)\)\); aspect-ratio: 1;/);
    // .cc-plastic and .cc-gloss keep concentric inner corner radius so inset rims curve with the slab
    expect(css).toMatch(/\.cc-plastic \{[^}]*border-radius: calc\(var\(--cc-r\) - 3px\);/);
    expect(css).toMatch(/\.cc-gloss \{[^}]*border-radius: calc\(var\(--cc-r\) - 3px\);/);
    // "Authenticated", barcode, and lexigotchi.fun use palette ink black (#1b1714)
    expect(css).toMatch(/\.cc-auth > span \{[^}]*color: #1b1714;/);
    expect(css).toMatch(/\.cc-code \{[^}]*color: #1b1714;/);
  });

  it("leaves the day off while it isn't known, and never guesses one", () => {
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} />);
    expect(container.querySelector(".cc-label-front")!.textContent).toBe("Authenticatedlexigotchi.fun");
  });

  it("rules its label in the rarity's ink", () => {
    const { container, rerender } = render(<CardCase word={word("JAZZY", "Mythic")} front={<p>scene</p>} />);
    const ink = () => (container.querySelector(".cc") as HTMLElement).style.getPropertyValue("--cc-ink");
    const mythic = ink();
    rerender(<CardCase word={word("JAZZY", "Rare")} front={<p>scene</p>} />);
    expect(ink()).not.toBe(mythic);
  });

  it("draws no back until it is turned over", () => {
    render(<CardCase word={word("JAZZY")} front={<p>scene</p>} since={Date.UTC(2026, 10, 16)} />);
    expect(screen.queryByTestId("back")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Turn JAZZY over" }));
    // the card's own back, still: the live light isn't drawn under the plastic
    expect(screen.getByTestId("back").textContent).toBe("JAZZY back");
  });

  it("has no label of its own on the back: the front's sticker shows through the plastic, mirrored", () => {
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} since={Date.UTC(2026, 10, 16)} />);
    const front = container.querySelector(".cc-label-front")!;
    const back = container.querySelector(".cc-label-back")!;
    // the same sticker, nothing added, and read once: the copy seen from behind is hidden from a screen reader
    expect(back.innerHTML).toBe(front.innerHTML);
    expect(back.getAttribute("aria-hidden")).toBe("true");
    expect(front.hasAttribute("aria-hidden")).toBe(false);
    // seen from behind: turned about its upright axis, and through the plastic
    expect(css).toMatch(/\.cc-label-back \{ transform: scaleX\(-1\); \}/);
  });

  it("is the card's one turn: the button turns the case, tells the host, and the side turned away can't be reached", async () => {
    const onFlip = vi.fn();
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} onFlip={onFlip} />);
    const side = (q: string) => container.querySelector(q)!;
    expect(side(".cc-frontface").hasAttribute("inert")).toBe(false);
    expect(side(".cc-backface").hasAttribute("inert")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Turn JAZZY over" }));
    expect(onFlip).toHaveBeenLastCalledWith(true);
    expect(container.querySelector(".cc")!.classList.contains("is-back")).toBe(true);
    expect(side(".cc-frontface").hasAttribute("inert")).toBe(true);
    expect(side(".cc-backface").hasAttribute("inert")).toBe(false);
    // the turn is drawn a frame at a time: the back shows once the case is past edge-on, and the
    // case comes to rest on it, the pressed button's twin holding the focus
    const slab = side(".cc-slab") as HTMLElement;
    await waitFor(() => expect(slab.style.transform).toBe(`rotateX(${CASE_REST.x.toFixed(1)}deg) rotateY(${restAngle(1).toFixed(1)}deg)`), { timeout: SETTLE_MS });
    expect((side(".cc-backface") as HTMLElement).style.visibility).toBe("visible");
    expect((side(".cc-frontface") as HTMLElement).style.visibility).toBe("hidden");
    const home = screen.getByRole("button", { name: "Show JAZZY’s front" });
    // (the last frames round to the rest angle before the turn's end hands the focus over)
    await waitFor(() => expect(document.activeElement).toBe(home), { timeout: SETTLE_MS });
    fireEvent.click(home);
    expect(onFlip).toHaveBeenLastCalledWith(false);
    // it goes on round the same way, to the front again
    await waitFor(() => expect(slab.style.transform).toBe(`rotateX(${CASE_REST.x.toFixed(1)}deg) rotateY(${restAngle(2).toFixed(1)}deg)`), { timeout: SETTLE_MS });
    expect((side(".cc-frontface") as HTMLElement).style.visibility).toBe("visible");
    // no flip of the card inside the case
    expect(container.querySelector(".sc-inner")).toBeNull();
  });

  it("under reduced motion swaps its sides at once, and hands the focus over only once the new side can take it", async () => {
    reducedMotion = true;
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} />);
    const slab = container.querySelector(".cc-slab") as HTMLElement;
    // whether the button was reachable when the focus was sent to it (an inert one refuses a focus)
    const sent: { label: string | null; inert: boolean }[] = [];
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (this: HTMLElement, ...args) {
      sent.push({ label: this.getAttribute("aria-label"), inert: !!this.closest("[inert]") });
      return focus.apply(this, args);
    });
    const turn = screen.getByRole("button", { name: "Turn JAZZY over" });
    turn.focus();
    sent.length = 0;
    fireEvent.click(turn);
    // no turn is drawn: the back is up in the same instant
    expect(slab.style.transform).toBe(`rotateX(${CASE_REST.x.toFixed(1)}deg) rotateY(${restAngle(1).toFixed(1)}deg)`);
    expect((container.querySelector(".cc-backface") as HTMLElement).style.visibility).toBe("visible");
    const home = screen.getByRole("button", { name: "Show JAZZY’s front" });
    await waitFor(() => expect(document.activeElement).toBe(home), { timeout: SETTLE_MS });
    expect(sent).toEqual([{ label: "Show JAZZY’s front", inert: false }]);
  });

  it("turns with a drag only where its host says so", () => {
    const { container, rerender } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} />);
    expect(container.querySelector(".cc")!.classList.contains("cc-drag")).toBe(false);
    rerender(<CardCase word={word("JAZZY")} front={<p>scene</p>} drag />);
    expect(container.querySelector(".cc")!.classList.contains("cc-drag")).toBe(true);
  });

  // Pointer events as the game's handlers read them (jsdom's own carry no pointer type).
  const pointer = (el: Element, type: string, at: { x: number; y: number }, pointerType: "mouse" | "touch", buttons = 1) => {
    const e = new MouseEvent(type, { bubbles: true, clientX: at.x, clientY: at.y, button: 0, buttons });
    Object.defineProperty(e, "pointerType", { value: pointerType });
    Object.defineProperty(e, "pointerId", { value: 1 });
    el.dispatchEvent(e);
  };
  const angleOf = (slab: HTMLElement) => Number(slab.style.transform.match(/rotateY\((-?[\d.]+)deg\)/)![1]);

  it("turns under a finger that moves sideways, and rests on the side it was left showing", async () => {
    const onFlip = vi.fn();
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} drag onFlip={onFlip} />);
    const stage = container.querySelector(".cc")!;
    const slab = container.querySelector(".cc-slab") as HTMLElement;
    pointer(stage, "pointerdown", { x: 300, y: 200 }, "touch");
    pointer(stage, "pointermove", { x: 290, y: 201 }, "touch"); // the move that starts the turn
    pointer(stage, "pointermove", { x: 90, y: 204 }, "touch"); // 200 px on: 110 degrees round
    expect(angleOf(slab)).toBeCloseTo(restAngle(0) - 110, 0);
    expect(showsBack(angleOf(slab))).toBe(true);
    expect((container.querySelector(".cc-backface") as HTMLElement).style.visibility).toBe("visible");
    expect((container.querySelector(".cc-frontface") as HTMLElement).style.visibility).toBe("hidden");
    // a finger doesn't tilt it: only a mouse does
    expect(slab.style.transform).toContain(`rotateX(${CASE_REST.x.toFixed(1)}deg)`);
    pointer(stage, "pointerup", { x: 90, y: 204 }, "touch", 0);
    expect(onFlip).toHaveBeenLastCalledWith(true);
    await waitFor(() => expect(angleOf(slab)).toBe(restAngle(-1)), { timeout: SETTLE_MS });
  });

  it("leaves a finger's up-and-down move to the page, even one that drifts sideways", () => {
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} drag />);
    const stage = container.querySelector(".cc")!;
    const slab = container.querySelector(".cc-slab") as HTMLElement;
    const before = slab.style.transform;
    pointer(stage, "pointerdown", { x: 300, y: 200 }, "touch");
    pointer(stage, "pointermove", { x: 302, y: 230 }, "touch");
    pointer(stage, "pointermove", { x: 306, y: 260 }, "touch"); // 6 px sideways, 60 down: a scroll
    pointer(stage, "pointermove", { x: 200, y: 262 }, "touch"); // the page has the gesture now
    expect(slab.style.transform).toBe(before);
    expect(container.querySelector(".cc")!.classList.contains("is-dragging")).toBe(false);
  });

  it("doesn't turn for a press on its button, a mouse with no button held, or where its host gave it no drag", () => {
    const { container, rerender } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} drag />);
    const stage = container.querySelector(".cc")!;
    const slab = container.querySelector(".cc-slab") as HTMLElement;
    const before = slab.style.transform;
    // a press on the corner button is a press on the button
    pointer(screen.getByRole("button", { name: "Turn JAZZY over" }), "pointerdown", { x: 300, y: 200 }, "mouse");
    pointer(stage, "pointermove", { x: 200, y: 200 }, "mouse");
    expect(slab.style.transform).toBe(before);
    // a press let go somewhere else, then the mouse comes back with no button held
    pointer(stage, "pointerdown", { x: 300, y: 200 }, "mouse");
    pointer(stage, "pointermove", { x: 200, y: 200 }, "mouse", 0);
    pointer(stage, "pointermove", { x: 100, y: 200 }, "mouse", 0);
    expect(slab.style.transform).toBe(before);
    // on the Today stage a drag is the swipe between words
    rerender(<CardCase word={word("JAZZY")} front={<p>scene</p>} />);
    pointer(stage, "pointerdown", { x: 300, y: 200 }, "mouse");
    pointer(stage, "pointermove", { x: 200, y: 200 }, "mouse");
    expect(slab.style.transform).toBe(before);
  });

  it("ends a turn whose release it never saw: a mouse that comes back with no button held", async () => {
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} drag />);
    const stage = container.querySelector(".cc")!;
    const slab = container.querySelector(".cc-slab") as HTMLElement;
    pointer(stage, "pointerdown", { x: 300, y: 200 }, "mouse");
    pointer(stage, "pointermove", { x: 290, y: 200 }, "mouse");
    pointer(stage, "pointermove", { x: 240, y: 200 }, "mouse"); // turning
    expect(angleOf(slab)).toBeLessThan(restAngle(0) - 20);
    await waitFor(() => expect(container.querySelector(".cc")!.classList.contains("is-dragging")).toBe(true));
    // let go outside the case (no release reaches it), then the mouse passes over again
    pointer(stage, "pointermove", { x: 100, y: 200 }, "mouse", 0);
    await waitFor(() => expect(container.querySelector(".cc")!.classList.contains("is-dragging")).toBe(false));
    await waitFor(() => expect(angleOf(slab)).toBe(restAngle(0)), { timeout: SETTLE_MS });
    const rested = slab.style.transform;
    pointer(stage, "pointermove", { x: 40, y: 200 }, "mouse", 0);
    expect(slab.style.transform).toBe(rested);
  });

  it("is shown with nothing in it on the Shop's card, with no word and no number", () => {
    const { container } = render(
      <CaseThumb>
        <p>art</p>
      </CaseThumb>,
    );
    // the sticker with no day on it, and the seal
    expect(container.querySelector(".cc-label")!.textContent).toBe("Authenticatedlexigotchi.fun");
    expect(container.querySelector(".cc-label .cc-seal")).not.toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });
});

describe("the sticker's barcode", () => {
  const ok = (bars: { x: number; w: number }[]) => {
    // two thin bars at each end, every bar 1 to 3 modules, inside the code, with a gap between each two
    expect(bars.slice(0, 2)).toEqual([{ x: 0, w: 1 }, { x: 2, w: 1 }]);
    expect(bars.slice(-2)).toEqual([{ x: BAR_MODULES - 3, w: 1 }, { x: BAR_MODULES - 1, w: 1 }]);
    for (const b of bars) {
      expect(b.w).toBeGreaterThanOrEqual(1);
      expect(b.w).toBeLessThanOrEqual(3);
      expect(b.x + b.w).toBeLessThanOrEqual(BAR_MODULES);
    }
    for (let i = 1; i < bars.length; i++) expect(bars[i].x).toBeGreaterThan(bars[i - 1].x + bars[i - 1].w);
  };

  it("is the same every time for a word, and another word's is its own", () => {
    for (const w of ["JAZZY", "CRANE", "a", "", "lexigotchi"]) {
      ok(barcodeBars(w));
      expect(barcodeBars(w)).toEqual(barcodeBars(w));
    }
    expect(barcodeBars("JAZZY")).not.toEqual(barcodeBars("CRANE"));
    // enough bars to read as a barcode
    expect(barcodeBars("JAZZY").length).toBeGreaterThan(12);
  });
});

describe("the case's side", () => {
  const rad = Math.PI / 180;
  it("rounds each corner in chords that meet end to end, from where one straight run stops to where the next starts", () => {
    const pieces = caseCorners();
    expect(pieces).toHaveLength(4 * CORNER_STEPS);
    // a chord's two ends, from its middle, its length, and the way it runs (units of the radius)
    const ends = (p: (typeof pieces)[number]) => {
      const [hx, hy] = [(Math.cos(p.turn * rad) * p.length) / 2, (Math.sin(p.turn * rad) * p.length) / 2];
      return [
        [p.dx - hx, p.dy - hy],
        [p.dx + hx, p.dy + hy],
      ];
    };
    for (let c = 0; c < 4; c++) {
      const corner = pieces.slice(c * CORNER_STEPS, (c + 1) * CORNER_STEPS);
      for (const p of corner) for (const [x, y] of ends(p)) expect(Math.hypot(x, y)).toBeCloseTo(1, 9); // on the corner's arc
      for (let k = 1; k < corner.length; k++) {
        const [a, b] = [ends(corner[k - 1])[1], ends(corner[k])[0]];
        expect(a[0]).toBeCloseTo(b[0], 9);
        expect(a[1]).toBeCloseTo(b[1], 9);
      }
      // the corner runs a quarter turn, from one run's end to the next one's start: each end is
      // straight out from the centre along one axis, where the straight runs stop (--cc-r from the case's edge)
      const [first, last] = [ends(corner[0])[0], ends(corner.at(-1)!)[1]];
      for (const e of [first, last]) expect(Math.min(Math.abs(e[0]), Math.abs(e[1]))).toBeCloseTo(0, 9);
      expect(first[0] * last[0] + first[1] * last[1]).toBeCloseTo(0, 9);
      // and it bulges away from the case's middle, toward its own corner
      const mid = corner[Math.floor(CORNER_STEPS / 2)];
      expect(Math.sign(mid.dx)).toBe(corner[0].right ? 1 : -1);
      expect(Math.sign(mid.dy)).toBe(corner[0].bottom ? 1 : -1);
    }
  });

  it("draws every piece of it as an edge, so reduced motion takes the whole side away, and at the faces' own corner", () => {
    const { container } = render(<CardCase word={word("JAZZY")} front={<p>scene</p>} />);
    expect(container.querySelectorAll(".cc-corner")).toHaveLength(4 * CORNER_STEPS);
    for (const p of container.querySelectorAll(".cc-corner")) expect(p.classList.contains("cc-edge")).toBe(true);
    expect(css).toMatch(/\.cc-face \{[^}]*border-radius: var\(--cc-r\);/);
    expect(css).toMatch(/\.cc-edge-l, \.cc-edge-r \{ top: var\(--cc-r\); bottom: var\(--cc-r\);/);
    expect(css).toMatch(/\.cc-edge-t, \.cc-edge-b \{ left: var\(--cc-r\); right: var\(--cc-r\);/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.cc-edge \{ display: none; \}/);
  });
});

describe("the case's styles", () => {
  const rules = css.split("\n").filter((l) => /^\s*\.cc[\w-]*|^\s*\.cc\b/.test(l) || l.includes(".cc-"));

  it("never loop, and leave the turn to the component: no animation and no transition", () => {
    expect(rules.length).toBeGreaterThan(20);
    for (const rule of rules) {
      expect(rule, rule.slice(0, 60)).not.toMatch(/animation\s*:/);
      expect(rule, rule.slice(0, 60)).not.toMatch(/infinite/);
      expect(rule, rule.slice(0, 60)).not.toMatch(/transition\s*:/);
    }
  });

  it("show one side at a time from the component, never by backface-visibility (WebKit drew the back mirrored)", () => {
    for (const rule of rules) expect(rule, rule.slice(0, 60)).not.toMatch(/backface-visibility/);
    expect(css).toMatch(/\.cc-backface \{[^}]*visibility: hidden/);
  });

  it("let a finger scroll the page over a draggable case, keep a drag from selecting the label, and isolate 3D spin overflow from scroll sheets", () => {
    expect(css).toMatch(/\.cc-drag \{[^}]*touch-action: pan-y;[^}]*user-select: none/);
    expect(css).toMatch(/\.cc-drag \{[^}]*overflow: clip;[^}]*padding-block: 10%;/);
    expect(css).toMatch(/\.cc-showcase \{[^}]*padding-block: 11\.5%;/);
  });

  it("bounds mouse vertical tilt and tapers it near edge-on during both drag and mid-settle flips", () => {
    expect(Math.abs(dragTilt(-999, 0))).toBeCloseTo(TILT_MAX, 5);
    expect(Math.abs(dragTilt(999, 0))).toBeCloseTo(TILT_MAX, 5);
    // Turning edge-on (90° / 270°) tapers vertical tilt down to 25% of full range
    expect(Math.abs(dragTilt(-999, 90))).toBeCloseTo(TILT_MAX * 0.25, 5);
    expect(Math.abs(dragTilt(999, 270))).toBeCloseTo(TILT_MAX * 0.25, 5);
    // A flip started while tilted near ±TILT_MAX is capped to CASE_REST.x magnitude through edge-on
    expect(settleTilt(-TILT_MAX, 90)).toBe(-Math.abs(CASE_REST.x));
    expect(settleTilt(TILT_MAX, 270)).toBe(Math.abs(CASE_REST.x));
    // A normal flip from rest stays steady at CASE_REST.x throughout
    expect(settleTilt(CASE_REST.x, 90)).toBe(CASE_REST.x);
  });

  it("keep listing a cased card's dropped rows until its back is the full one (the two widths must agree)", () => {
    // The card in its case is narrower than its host: the stage's side padding, then the side's
    // border and padding and the well's padding, all read from the styles themselves.
    const num = (re: RegExp) => Number(css.match(re)![1]);
    const stage = num(/\.cc \{[^}]*padding: [\d.]+% ([\d.]+)%;/) / 100;
    const border = num(/\.cc-face \{[^}]*border: (\d+)px solid/);
    const facePad = num(/\.cc-face \{[^}]*padding: ([\d.]+)cqw;/) / 100;
    const wellPad = num(/\.cc-well \{[^}]*padding: ([\d.]+)cqw;/) / 100;
    const cardWidth = (host: number) => host * (1 - 2 * stage) * (1 - 2 * (facePad + wellPad)) - 2 * border;
    // the back is the short one under 470 px (tests/scene-card.test.tsx holds that number)
    const upTo = num(/@container \(min-width: 470px\) and \(max-width: (\d+)px\) \{ \.cc-host \.sc-more \{ display: grid; \} \}/);
    expect(cardWidth(upTo)).toBeLessThan(470);
    expect(cardWidth(upTo + 1)).toBeGreaterThanOrEqual(470);
  });

  it("keep a narrow back's values on the card: a wider ledger, seated low, and a long value on two lines (measured at 320 px)", () => {
    // every card under 340 px, bare or cased: at the wider measures a date ran past the card's edge
    const narrow = css.match(/@container \(max-width: 339px\) \{\s*\.cb-body \{([^}]*)\}\s*\.cb-stats \{([^}]*)\}\s*\.cb-stat dd \{([^}]*)\}/);
    expect(narrow, "the rule for a card under 340 px").not.toBeNull();
    const [, body, stats, value] = narrow!;
    const [name, ledger] = body.match(/grid-template-columns: ([\d.]+)fr ([\d.]+)fr/)!.slice(1).map(Number);
    expect(ledger).toBeGreaterThan(name * 1.5);
    expect(stats).toContain("align-self: end"); // clear of the corner button
    expect(value).toContain("white-space: normal");
    // a thumbnail's back is one column, whatever the width: its rule must still win
    expect(css).toMatch(/\.sc-small \.cb-body \{ grid-template-columns: 1fr;/);
  });

  it("give the third button its own row where three don't fit side by side", () => {
    expect(css).toMatch(/@container \(max-width: 339px\) \{\s*\.sc-actions-3 \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}\s*\.sc-actions-3 > :last-child \{ grid-column: 1 \/ -1; \}/);
  });
});

describe("whether a card is turned over, for what is shown now", () => {
  it("is \"not turned\" on the very first render with something else, never a frame late", () => {
    const seen: [string | null, boolean][] = [];
    const { result, rerender } = renderHook(
      ({ k }: { k: string | null }) => {
        const r = useFlipOf(k);
        seen.push([k, r[0]]);
        return r;
      },
      { initialProps: { k: flipKey("JAZZY", true) as string | null } },
    );
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    // the word comes out of its case: the bare card takes the case's place, on its front
    rerender({ k: flipKey("JAZZY", false) });
    expect(result.current[0]).toBe(false);
    expect(seen.filter(([k, back]) => k === flipKey("JAZZY", false) && back)).toEqual([]);
    // back in a case: a new case, on its front (the old one's turn is forgotten)
    rerender({ k: flipKey("JAZZY", true) });
    expect(result.current[0]).toBe(false);
    expect(seen.filter(([k]) => k === flipKey("JAZZY", true)).at(-1)).toEqual([flipKey("JAZZY", true), false]);
  });

  it("follows the card it is asked about, and nothing is turned with no card", () => {
    const { result, rerender } = renderHook(({ k }: { k: string | null }) => useFlipOf(k), { initialProps: { k: flipKey("CRANE", false) as string | null } });
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
    rerender({ k: null });
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(false);
  });

  it("tells a word's bare card from its case, and one word from another", () => {
    expect(flipKey("JAZZY", true)).not.toBe(flipKey("JAZZY", false));
    expect(flipKey("JAZZY", false)).not.toBe(flipKey("CRANE", false));
  });
});
