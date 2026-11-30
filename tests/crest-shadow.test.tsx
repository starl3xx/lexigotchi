// @vitest-environment jsdom
/**
 * A letter's ground shadow on a crest (the owner, 2026-11-28, of Spring's hill: "the shadows
 * shouldn't go above the arc. There's nothing for the shadow to land on."; and "It's the same for
 * anything else that's curved, like the outer space one").
 *
 * Where the ground's top edge is the line the shoes rest on, with sky behind, only the part of the
 * shadow at or below that line is drawn. On every flat floor the shadow is whole. One rule, in all
 * three places a card's front is drawn: the game, the server's pictures, and the share video.
 *
 * And a letter on a PERCH (the Telephone Wire's cable: air behind the shoes and under them) has no
 * shadow at all: the same rule taken to its end, approved with that face on 2026-11-29. The same
 * three places, the same one list each (PERCH_SCENES), and the shoes stay.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { TileCharacter } from "@/components/game/TileCharacter";
import { FOOT_Y, SHADOW_LINES, SHADOW_LINES_CREST, SHADOW_LINES_PERCH, SHOE, VB, shadowLines } from "@/components/game/tileShapes";
import { FOOT_SHARE } from "@/components/scenes/layout";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { OgTile } from "@/app/_og/tile";
import { wordCard } from "@/app/_og/wordCard";
import { pieceOf } from "@/components/cards/loop/liveFront";
import { CREST_SCENES, GROUND, PERCH_SCENES } from "@/lib/cardArt/scenes";
import { NO_LOOKS } from "@/lib/collabLook";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A shadow line as it is drawn: "M x y H x". Its height (y), in the rig's units. */
const LINE = /^M ([\d.]+) ([\d.]+) H ([\d.]+)$/;
const heights = (paths: Iterable<Element>) =>
  [...paths]
    .map((p) => LINE.exec(p.getAttribute("d") ?? ""))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[2]));
const ALL = SHADOW_LINES.map((l) => l.y);
const CREST = SHADOW_LINES_CREST.map((l) => l.y);
/** A perched letter's shadow: no line. */
const NONE: number[] = [];
/** How many shoes are drawn (the shoe's own path): a perch takes the shadow away, never the shoes. */
const shoes = (paths: Iterable<Element>) => [...paths].filter((p) => p.getAttribute("d") === SHOE).length;

describe("which faces are a crest", () => {
  it("Spring, Outer Space, and Winter Hill, named on purpose, and no other face", () => {
    // Winter Hill (2026-11-29) is Spring's own hill under a night sky: the same circle, and sky behind it.
    expect([...CREST_SCENES].sort()).toEqual(["space", "spring", "winterhill"]);
    for (const id of CREST_SCENES) expect(SCENE_IDS).toContain(id);
  });

  it("every crest has a ground of its own: a crest is a curve the word stands on", () => {
    for (const id of CREST_SCENES) {
      const ground = GROUND[id];
      expect(ground, id).toBeTypeOf("function");
      // a crest falls away to both sides of its top, where the middle letter stands upright on the feet line
      expect(ground!(0)).toEqual({ drop: 0, deg: 0 });
      expect(ground!(-300).drop).toBeGreaterThan(0);
      expect(ground!(300).drop).toBeGreaterThan(0);
    }
  });

  it("the set is its own list, never worked out from the curved grounds (a curved deck seen from above keeps its whole shadow)", () => {
    const scenes = readFileSync(join(__dirname, "..", "src/lib/cardArt/scenes.ts"), "utf8");
    expect(scenes).toContain('export const CREST_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["spring", "space", "winterhill"]);');
    // nobody asks GROUND whether a face is a crest
    for (const file of ["src/components/scenes/SceneFrame.tsx", "src/app/_og/wordCard.tsx", "src/components/cards/loop/liveFront.tsx"]) {
      const src = readFileSync(join(__dirname, "..", file), "utf8");
      expect(src, file).toMatch(/CREST_SCENES\.has\(/);
      expect(src, file).not.toMatch(/\bGROUND\b/);
    }
  });
});

describe("which curved faces are NOT a crest", () => {
  it("the Zen Garden's bridge and the Gondola's deck: a curved ground with boards behind the shoes, so the whole shadow", () => {
    // The very case CREST_SCENES' note names: "a bridge's deck seen from above curves too, and its
    // floor runs on behind the feet". Each of these two is drawn with a deck that has depth (its far
    // edge 13 units above the shoes' line at the card's middle, its near edge 24 below), so every
    // line of a letter's shadow lands on boards.
    for (const id of ["zengarden", "gondola"] as const) {
      expect(GROUND[id], id).toBeTypeOf("function");
      expect(CREST_SCENES.has(id), id).toBe(false);
      expect(PERCH_SCENES.has(id), id).toBe(false);
      // a hollow: the ground rises to both sides of the middle, where a crest falls away
      expect(GROUND[id]!(-300).drop, id).toBeLessThan(0);
      expect(GROUND[id]!(300).drop, id).toBeLessThan(0);
    }
  });
});

describe("which faces are a perch", () => {
  // The owner's rule for a crest, taken to its end (2026-11-28, of Spring: "the shadows shouldn't
  // go above the arc. There's nothing for the shadow to land on."): on a wire there is only air
  // behind the shoes AND under them, so a perched letter has no ground shadow at all. Approved with
  // the face that needs it (2026-11-29: "omfg telephone wire is PERFECT... lock it in").
  //
  // These tests hold the LIST. What each of the three renderers draws on a perch face is tested
  // beside the crest's own drawing, below.
  it("the Telephone Wire, named on purpose, and no other face", () => {
    expect([...PERCH_SCENES]).toEqual(["telephonewire"]);
    for (const id of PERCH_SCENES) expect(SCENE_IDS).toContain(id);
    const scenes = readFileSync(join(__dirname, "..", "src/lib/cardArt/scenes.ts"), "utf8");
    expect(scenes).toContain('export const PERCH_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["telephonewire"]);');
  });

  it("a face is a crest or a perch, never both: a crest keeps the lower lines of the shadow, a perch keeps none", () => {
    for (const id of PERCH_SCENES) expect(CREST_SCENES.has(id), id).toBe(false);
    for (const id of CREST_SCENES) expect(PERCH_SCENES.has(id), id).toBe(false);
  });

  it("every perch has a ground of its own, and it is a hollow: a wire hangs in a curve, lowest in the middle", () => {
    for (const id of PERCH_SCENES) {
      const ground = GROUND[id];
      expect(ground, id).toBeTypeOf("function");
      expect(ground!(0).drop, id).toBeCloseTo(0, 9); // the middle letter is on the feet line (a hollow gives -0 there)
      expect(ground!(0).deg, id).toBeCloseTo(0, 9);
      expect(ground!(-300).drop, id).toBeLessThan(0);
      expect(ground!(300).drop, id).toBeLessThan(0);
    }
  });

  it("all three renderers of a card's front ask the one list, and none works a perch out from the grounds", () => {
    for (const file of ["src/components/scenes/SceneFrame.tsx", "src/app/_og/wordCard.tsx", "src/components/cards/loop/liveFront.tsx"]) {
      const src = readFileSync(join(__dirname, "..", file), "utf8");
      expect(src, file).toMatch(/PERCH_SCENES\.has\(/);
      expect(src, file).not.toMatch(/\bGROUND\b/);
      // and each tells its letters with the one prop
      expect(src, file).toContain("perch={perch}");
    }
  });
});

describe("the shadow's lines", () => {
  it("a crest keeps the lines at or below the line the shoes rest on: four of the seven", () => {
    expect(SHADOW_LINES).toHaveLength(7);
    // the feet line every layout stands a letter on (scenes/layout, FOOT_SHARE)
    const feet = FOOT_Y + 2;
    expect(FOOT_SHARE).toBe(feet / VB.h);
    expect(SHADOW_LINES_CREST).toEqual(SHADOW_LINES.filter((l) => l.y >= feet));
    expect(SHADOW_LINES_CREST).toHaveLength(4);
    for (const l of SHADOW_LINES_CREST) expect(l.y).toBeGreaterThanOrEqual(feet);
    for (const l of SHADOW_LINES.filter((s) => !SHADOW_LINES_CREST.includes(s))) expect(l.y).toBeLessThan(feet);
    // a kept line is the same line: its ends and its weight are untouched
    for (const l of SHADOW_LINES_CREST) expect(SHADOW_LINES).toContain(l);
    expect(shadowLines(true)).toBe(SHADOW_LINES_CREST);
    expect(shadowLines(false)).toBe(SHADOW_LINES);
  });

  it("a perch keeps none, and a perch wins over a crest: a face change can have both on the card at once", () => {
    expect(SHADOW_LINES_PERCH).toEqual([]);
    expect(shadowLines(false, true)).toBe(SHADOW_LINES_PERCH);
    expect(shadowLines(true, true)).toBe(SHADOW_LINES_PERCH);
    // without a perch, nothing has changed
    expect(shadowLines(true, false)).toBe(SHADOW_LINES_CREST);
    expect(shadowLines(false, false)).toBe(SHADOW_LINES);
  });
});

describe("the game's letter (the rig)", () => {
  const floor = (props: Partial<Parameters<typeof TileCharacter>[0]> = {}) => render(<TileCharacter char="g" size={140} detail="full" {...props} />).container.querySelector('[data-layer="floor"]')!;

  it("draws all seven lines without `crest`, and only the four at or below the feet line with it", () => {
    expect(heights(floor().querySelectorAll("path"))).toEqual(ALL);
    expect(heights(floor({ crest: true }).querySelectorAll("path"))).toEqual(CREST);
    expect(heights(floor({ crest: false }).querySelectorAll("path"))).toEqual(ALL);
  });

  it("changes nothing else of the letter: with `crest` it is the same drawing less three lines", () => {
    const whole = render(<TileCharacter char="q" upper gild={2} tier="Rare" size={180} detail="full" flat still />).container.querySelector("svg")!;
    const crest = render(<TileCharacter char="q" upper gild={2} tier="Rare" size={180} detail="full" flat still crest />).container.querySelector("svg")!;
    const gone = new Set(SHADOW_LINES.filter((l) => !SHADOW_LINES_CREST.includes(l)).map((l) => `M ${l.x0} ${l.y} H ${l.x1}`));
    // ids differ between two renders (each letter makes its own), so compare the drawing with ids named alike
    const shape = (svg: Element, drop: boolean) => {
      const copy = svg.cloneNode(true) as Element;
      if (drop) copy.querySelectorAll("path").forEach((p) => gone.has(p.getAttribute("d") ?? "") && p.remove());
      return copy.outerHTML.replace(/_r_\w+_|«\w+»|:\w+:/g, "ID");
    };
    expect(shape(crest, false)).toBe(shape(whole, true));
    expect(crest.querySelectorAll("path").length).toBe(whole.querySelectorAll("path").length - 3);
  });

  it("draws no shadow line with `perch`, whatever `crest` says, and keeps both shoes", () => {
    for (const crest of [false, true]) {
      const f = floor({ perch: true, crest });
      expect(heights(f.querySelectorAll("path")), `crest ${crest}`).toEqual(NONE);
      expect(shoes(f.querySelectorAll("path")), `crest ${crest}`).toBe(2);
      cleanup();
    }
    // and a letter that does not perch is as it was
    expect(heights(floor({ perch: false }).querySelectorAll("path"))).toEqual(ALL);
    expect(shoes(floor().querySelectorAll("path"))).toBe(2);
  });

  it("changes nothing else of the letter: with `perch` it is the same drawing less its seven lines", () => {
    const whole = render(<TileCharacter char="q" upper gild={5} tier="Mythic" size={180} detail="full" flat still />).container.querySelector("svg")!;
    const perch = render(<TileCharacter char="q" upper gild={5} tier="Mythic" size={180} detail="full" flat still perch />).container.querySelector("svg")!;
    const gone = new Set(SHADOW_LINES.map((l) => `M ${l.x0} ${l.y} H ${l.x1}`));
    const shape = (svg: Element, drop: boolean) => {
      const copy = svg.cloneNode(true) as Element;
      if (drop) copy.querySelectorAll("path").forEach((p) => gone.has(p.getAttribute("d") ?? "") && p.remove());
      return copy.outerHTML.replace(/_r_\w+_|«\w+»|:\w+:/g, "ID");
    };
    expect(shape(perch, false)).toBe(shape(whole, true));
    expect(perch.querySelectorAll("path").length).toBe(whole.querySelectorAll("path").length - 7);
  });
});

describe("the game's card", () => {
  const card = (scene: SceneId) => render(<SceneFrame scene={scene} word="CRANE" upper={[true, true, true, false, false]} tier="Common" animated={false} collab={null} />).container;
  const perLetter = (c: Element) => [...c.querySelectorAll(".cf-word [data-tc]")].map((t) => heights(t.querySelectorAll('[data-layer="floor"] path')));

  it("on Spring and on Outer Space every letter's shadow stops at the crest", () => {
    for (const scene of CREST_SCENES) {
      const letters = perLetter(card(scene));
      expect(letters, scene).toHaveLength(5);
      for (const l of letters) expect(l, scene).toEqual(CREST);
      cleanup();
    }
  });

  it("on the Telephone Wire no letter has a shadow line, and every letter keeps its shoes", () => {
    for (const scene of PERCH_SCENES) {
      const c = card(scene);
      const letters = perLetter(c);
      expect(letters, scene).toHaveLength(5);
      for (const l of letters) expect(l, scene).toEqual(NONE);
      for (const t of c.querySelectorAll(".cf-word [data-tc]")) expect(shoes(t.querySelectorAll('[data-layer="floor"] path')), scene).toBe(2);
      cleanup();
    }
  });

  it("on every other face the shadow is whole: a floor runs on behind the feet (the two curved decks among them)", () => {
    const whole = SCENE_IDS.filter((id) => !CREST_SCENES.has(id) && !PERCH_SCENES.has(id));
    // every face less the crests and the perch
    expect(whole).toHaveLength(SCENE_IDS.length - CREST_SCENES.size - PERCH_SCENES.size);
    expect(whole).toContain("zengarden");
    expect(whole).toContain("gondola");
    for (const scene of whole) {
      const letters = perLetter(card(scene));
      expect(letters, scene).toHaveLength(5);
      for (const l of letters) expect(l, scene).toEqual(ALL);
      cleanup();
    }
  });
});

describe("a face change: the letters still stand on the old ground until it has ended", () => {
  // Found in held frames of the running game (2026-11-29): on a change away from Outer Space every
  // letter got its whole shadow at once, while the old face was still under it. The upper three
  // lines stood in the sky above the arc until the new face had slid over the letter. So while a
  // change is in flight (the old face is kept under the new one: SceneFrame, `was`), the shadow is
  // a crest's if EITHER face is a crest, in the picker's slide and in the plain fade alike.
  const frame = (scene: SceneId, change: "fade" | "slide") => <SceneFrame scene={scene} word="CRANE" upper={[true, true, true, false, false]} tier="Common" animated={false} collab={null} change={change} />;
  const perLetter = (c: Element) => [...c.querySelectorAll(".cf-word [data-tc]")].map((t) => heights(t.querySelectorAll('[data-layer="floor"] path')));
  const changing = (c: Element) => c.querySelector(".cf")!.classList.contains("cf-changing");
  const every = (c: Element, want: number[], say: string) => {
    const letters = perLetter(c);
    expect(letters, say).toHaveLength(5);
    for (const l of letters) expect(l, say).toEqual(want);
  };
  const FLAT: SceneId[] = ["darkstock", "marquee", "stage"];

  for (const change of ["slide", "fade"] as const) {
    it(`crest to flat (${change}): four lines for as long as the old face is kept, and seven once the change has ended`, () => {
      vi.useFakeTimers();
      for (const from of CREST_SCENES)
        for (const to of FLAT) {
          const say = `${from} to ${to}`;
          const { container, rerender, unmount } = render(frame(from, change));
          every(container, CREST, say);
          rerender(frame(to, change));
          expect(changing(container), say).toBe(true);
          every(container, CREST, `${say}, at the start`);
          act(() => void vi.advanceTimersByTime(500));
          expect(changing(container), say).toBe(true);
          every(container, CREST, `${say}, 500 ms in`);
          act(() => void vi.advanceTimersByTime(100));
          expect(changing(container), say).toBe(false);
          every(container, ALL, `${say}, ended`);
          unmount();
        }
    });

    it(`flat to crest (${change}): four lines from the start, and four after`, () => {
      vi.useFakeTimers();
      for (const from of FLAT)
        for (const to of CREST_SCENES) {
          const say = `${from} to ${to}`;
          const { container, rerender, unmount } = render(frame(from, change));
          every(container, ALL, say);
          rerender(frame(to, change));
          every(container, CREST, `${say}, at the start`);
          act(() => void vi.advanceTimersByTime(600));
          expect(changing(container), say).toBe(false);
          every(container, CREST, `${say}, ended`);
          unmount();
        }
    });

    it(`flat to flat (${change}): always seven`, () => {
      vi.useFakeTimers();
      const { container, rerender } = render(frame("stage", change));
      every(container, ALL, "before");
      rerender(frame("darkstock", change));
      expect(changing(container)).toBe(true);
      every(container, ALL, "at the start");
      act(() => void vi.advanceTimersByTime(300));
      every(container, ALL, "300 ms in");
      act(() => void vi.advanceTimersByTime(300));
      every(container, ALL, "ended");
    });
  }

  it("crest to crest: four throughout", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(frame("spring", "slide"));
    rerender(frame("space", "slide"));
    every(container, CREST, "at the start");
    act(() => void vi.advanceTimersByTime(600));
    every(container, CREST, "ended");
  });

  it("follows the faces that are DRAWN: a second pick inside the change drops the first face, and its crest with it", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(frame("space", "slide"));
    rerender(frame("stage", "slide"));
    every(container, CREST, "space is still under the Stage");
    act(() => void vi.advanceTimersByTime(200));
    // the Stage is the old face now, and Outer Space is not drawn any more: two flat floors
    rerender(frame("darkstock", "slide"));
    every(container, ALL, "the Stage under Stock (dark)");
    // and back to a crest inside a change: the crest is one of the two faces again
    rerender(frame("space", "slide"));
    every(container, CREST, "Stock (dark) under Outer Space");
    act(() => void vi.advanceTimersByTime(600));
    every(container, CREST, "ended on Outer Space");
  });

  // The perch, by the same rule: while EITHER face that is drawn is a perch, no letter has a shadow.
  // A shadow that hangs in the air while the wire is still under the letter, or that is still under
  // a letter already on the cable, is the fault. It comes back only when the change has ended.
  const WIRE: SceneId = "telephonewire";
  const NOT_A_PERCH: SceneId[] = [...FLAT, "zengarden", "gondola"];
  for (const change of ["slide", "fade"] as const) {
    it(`perch to flat (${change}): no line for as long as the wire is kept, and seven once the change has ended`, () => {
      vi.useFakeTimers();
      for (const to of NOT_A_PERCH) {
        const say = `${WIRE} to ${to}`;
        const { container, rerender, unmount } = render(frame(WIRE, change));
        every(container, NONE, say);
        rerender(frame(to, change));
        expect(changing(container), say).toBe(true);
        every(container, NONE, `${say}, at the start`);
        act(() => void vi.advanceTimersByTime(500));
        expect(changing(container), say).toBe(true);
        every(container, NONE, `${say}, 500 ms in`);
        act(() => void vi.advanceTimersByTime(100));
        expect(changing(container), say).toBe(false);
        every(container, ALL, `${say}, ended`);
        unmount();
      }
    });

    it(`flat to perch (${change}): no line from the start, and none after`, () => {
      vi.useFakeTimers();
      for (const from of NOT_A_PERCH) {
        const say = `${from} to ${WIRE}`;
        const { container, rerender, unmount } = render(frame(from, change));
        every(container, ALL, say);
        rerender(frame(WIRE, change));
        expect(changing(container), say).toBe(true);
        every(container, NONE, `${say}, at the start`);
        act(() => void vi.advanceTimersByTime(600));
        expect(changing(container), say).toBe(false);
        every(container, NONE, `${say}, ended`);
        unmount();
      }
    });

    it(`crest and perch (${change}): the perch wins while both are drawn, and the crest's four lines come back only at the end`, () => {
      vi.useFakeTimers();
      for (const hill of CREST_SCENES) {
        // a hill to the wire: none from the start
        const up = render(frame(hill, change));
        every(up.container, CREST, `${hill}`);
        up.rerender(frame(WIRE, change));
        every(up.container, NONE, `${hill} to the wire, at the start`);
        act(() => void vi.advanceTimersByTime(600));
        every(up.container, NONE, `${hill} to the wire, ended`);
        up.unmount();
        // the wire to a hill: none while the wire is kept, then the crest's four
        const down = render(frame(WIRE, change));
        down.rerender(frame(hill, change));
        every(down.container, NONE, `the wire to ${hill}, at the start`);
        act(() => void vi.advanceTimersByTime(500));
        every(down.container, NONE, `the wire to ${hill}, 500 ms in`);
        act(() => void vi.advanceTimersByTime(100));
        expect(changing(down.container)).toBe(false);
        every(down.container, CREST, `the wire to ${hill}, ended`);
        down.unmount();
      }
    });
  }

  it("a perch follows the faces that are DRAWN: a second pick inside the change drops the wire, and its rule with it", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(frame(WIRE, "slide"));
    rerender(frame("stage", "slide"));
    every(container, NONE, "the wire is still under the Stage");
    act(() => void vi.advanceTimersByTime(200));
    // the Stage is the old face now, and the wire is not drawn any more: two flat floors
    rerender(frame("darkstock", "slide"));
    every(container, ALL, "the Stage under Stock (dark)");
    // and back to the wire inside a change: the perch is one of the two faces again
    rerender(frame(WIRE, "slide"));
    every(container, NONE, "Stock (dark) under the wire");
    act(() => void vi.advanceTimersByTime(600));
    every(container, NONE, "ended on the wire");
  });

  it("a perched letter keeps its shoes through a change, and a letter's shadow group is never taken out of the page", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(frame("stage", "slide"));
    const groups = () => [...container.querySelectorAll('.cf-word [data-layer="floor"] > g[opacity]')];
    const before = groups();
    expect(before).toHaveLength(5);
    rerender(frame(WIRE, "slide"));
    // the same five elements, emptied: the lines come and go inside them
    expect(groups()).toEqual(before);
    for (const t of container.querySelectorAll(".cf-word [data-tc]")) expect(shoes(t.querySelectorAll('[data-layer="floor"] path'))).toBe(2);
    rerender(frame("stage", "slide"));
    act(() => void vi.advanceTimersByTime(600));
    expect(groups()).toEqual(before);
    every(container, ALL, "back on the Stage");
  });

  it("the card asks both faces, from what it already keeps: the old face, for as long as it is drawn (no timer of its own)", () => {
    const src = readFileSync(join(__dirname, "..", "src/components/scenes/SceneFrame.tsx"), "utf8");
    expect(src).toContain("const crest = CREST_SCENES.has(scene) || (was !== null && CREST_SCENES.has(was));");
    expect(src).toContain("const perch = PERCH_SCENES.has(scene) || (was !== null && PERCH_SCENES.has(was));");
    // one timer ends a face change, and it is the one that drops the old face
    expect(src.match(/window\.setTimeout\(/g)).toHaveLength(1);
  });
});

describe("the server's letter and its card", () => {
  const og = (markup: string) => heights(new DOMParser().parseFromString(`<div>${markup}</div>`, "text/html").querySelectorAll("path"));

  it("the letter draws all seven lines, or a crest's four", () => {
    expect(og(renderToStaticMarkup(OgTile({ char: "g", uid: "x" })))).toEqual(ALL);
    expect(og(renderToStaticMarkup(OgTile({ char: "g", uid: "x", crest: true })))).toEqual(CREST);
    // a tile with no limbs has no shadow at all, crest or not
    expect(og(renderToStaticMarkup(OgTile({ char: "g", uid: "x", limbs: false, crest: true })))).toEqual([]);
  });

  it("the letter draws no line on a perch, whatever `crest` says, and keeps both shoes", () => {
    const paths = (markup: string) => new DOMParser().parseFromString(`<div>${markup}</div>`, "text/html").querySelectorAll("path");
    for (const crest of [false, true]) {
      const markup = renderToStaticMarkup(OgTile({ char: "g", uid: "x", perch: true, crest }));
      expect(og(markup), `crest ${crest}`).toEqual(NONE);
      expect(shoes(paths(markup)), `crest ${crest}`).toBe(2);
    }
    // the same letter less its seven lines, and nothing else
    const whole = renderToStaticMarkup(OgTile({ char: "Q", upper: true, gild: 5, tier: "Mythic", uid: "x" }));
    const perched = renderToStaticMarkup(OgTile({ char: "Q", upper: true, gild: 5, tier: "Mythic", uid: "x", perch: true }));
    expect(paths(perched).length).toBe(paths(whole).length - 7);
    const lines = SHADOW_LINES.map((l) => renderToStaticMarkup(<path d={`M ${l.x0} ${l.y} H ${l.x1}`} fill="none" stroke="#2a1e1a" strokeOpacity={0.62} strokeWidth={l.w} strokeLinecap="round" />));
    let less = whole;
    for (const line of lines) {
      expect(less).toContain(line);
      less = less.replace(line, "");
    }
    expect(perched).toBe(less);
  });

  it("a word's card tells its letters when the face is a crest face, and only then", () => {
    const tiles = [..."CRANE"].map((char, i) => ({ char, upper: i < 3 }));
    const lines = (scene: SceneId) => og(renderToStaticMarkup(wordCard({ tiles, scene, cardW: 1200, collab: NO_LOOKS, bare: true })));
    for (const scene of CREST_SCENES) expect(lines(scene), scene).toEqual([...CREST, ...CREST, ...CREST, ...CREST, ...CREST]);
    // a flat floor, and the two curved decks, where boards run on behind the shoes
    for (const scene of ["stock", "stage", "seafloor", "rooftop", "zengarden", "gondola"] as const) expect(lines(scene), scene).toEqual([...ALL, ...ALL, ...ALL, ...ALL, ...ALL]);
    // a perch: no line under any letter, and all ten shoes
    for (const scene of PERCH_SCENES) {
      const markup = renderToStaticMarkup(wordCard({ tiles, scene, cardW: 1200, collab: NO_LOOKS, bare: true }));
      expect(og(markup), scene).toEqual(NONE);
      expect(shoes(new DOMParser().parseFromString(`<div>${markup}</div>`, "text/html").querySelectorAll("path")), scene).toBe(10);
    }
    // the front without its letters (the video's stage) draws no letter and so no shadow
    expect(og(renderToStaticMarkup(wordCard({ tiles, scene: "spring", cardW: 1200, collab: NO_LOOKS, bare: true, letters: false })))).toEqual([]);
  });
});

describe("the share video's letters", () => {
  it("the floor piece is cut from the rig's own drawing, so a crest's letter brings a crest's shadow into the video", () => {
    const drawing = (crest: boolean) => render(<TileCharacter char="q" upper gild={1} index={1} linkLeft linkRight size={180} detail="full" flat still crest={crest} />).container.querySelector("svg") as SVGSVGElement;
    const piece = (crest: boolean) => new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${pieceOf(drawing(crest), "floor")}</svg>`, "image/svg+xml");
    expect(heights(piece(true).querySelectorAll("path"))).toEqual(CREST);
    expect(heights(piece(false).querySelectorAll("path"))).toEqual(ALL);
    // no other piece of the letter holds a shadow line
    for (const layer of ["rings", "legs", "body", "top"]) {
      const other = pieceOf(drawing(true), layer);
      if (other) expect(heights(new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${other}</svg>`, "image/svg+xml").querySelectorAll("path")), layer).toEqual([]);
    }
  });

  it("a perched letter's floor piece has no shadow line and still has both shoes, so the video still draws the piece", () => {
    const drawing = render(<TileCharacter char="q" upper gild={1} index={1} linkLeft linkRight size={180} detail="full" flat still perch />).container.querySelector("svg") as SVGSVGElement;
    const floor = pieceOf(drawing, "floor");
    expect(floor).not.toBeNull();
    const paths = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${floor}</svg>`, "image/svg+xml").querySelectorAll("path");
    expect(heights(paths)).toEqual(NONE);
    expect(shoes(paths)).toBe(2);
    // and the video never leaves the floor piece out: it is made for every letter, and drawn whenever it was made
    const src = readFileSync(join(__dirname, "..", "src/components/cards/loop/liveFront.tsx"), "utf8");
    expect(src).toContain('floor: await raster(pieceOf(svg, "floor")),');
    expect(src).toContain("if (s.floor) g.drawImage(s.floor, x, y, L.tileW, L.tileH);");
  });

  it("the video draws each letter with the face's crest and its perch, from the two lists", () => {
    const src = readFileSync(join(__dirname, "..", "src/components/cards/loop/liveFront.tsx"), "utf8");
    expect(src).toContain("const crest = CREST_SCENES.has(spec.scene);");
    expect(src).toContain("const perch = PERCH_SCENES.has(spec.scene);");
    // on the rig's one drawing of each letter, the drawing every piece is cut from
    const drawn = src.slice(src.indexOf("drawLetter("), src.indexOf("const build = async"));
    expect(drawn).toContain("<TileCharacter");
    expect(drawn).toContain('detail="full"');
    expect(drawn).toContain("flat");
    expect(drawn).toContain("still");
    expect(drawn).toContain("crest={crest}");
    expect(drawn).toContain("perch={perch}");
  });
});
