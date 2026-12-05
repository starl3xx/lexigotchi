// @vitest-environment jsdom
/**
 * The icon moments (decisions.md #123): `lib/iconMotion` (the list), `styles/icon-motion.css` (the
 * motion), `GameIcon`'s named groups (the parts), and the player (`lib/useIconMoment`) stay in step.
 *
 * What a test here cannot see, the prototype kit checks in a browser: every moment frame by frame
 * in Chromium, WebKit, and Firefox, and that no moment's ink leaves the icon's box. CI has no
 * browser, so those stay a kit script (the PR that changes a moment reruns them).
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameIcon } from "@/components/game/GameIcon";
import { MomentIcon } from "@/components/game/MomentIcon";
import { markHairline } from "@/lib/engravedMark";
import { GAME_ICONS, type GameIconName } from "@/lib/gameIcons";
import { ICON_MOMENTS, ICON_PLACES, ICON_TOKENS, LOOPING_ICONS, MAX_PLAYING, MOTION_MIN_SIZE, hoverVia, type IconPlace } from "@/lib/iconMotion";

const ROOT = join(__dirname, "..");
const RAW = readFileSync(join(ROOT, "src/styles/icon-motion.css"), "utf8");
const CSS = RAW.replace(/\/\*[\s\S]*?\*\//g, "");

afterEach(cleanup);

/** The top-level blocks of a stylesheet: [prelude, body]. */
function blocks(css: string): [string, string][] {
  const out: [string, string][] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) {
      expect(css.slice(i).trim(), "text outside any block").toBe("");
      break;
    }
    let depth = 1;
    let j = open + 1;
    while (depth > 0 && j < css.length) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    out.push([css.slice(i, open).trim(), css.slice(open + 1, j - 1)]);
    i = j;
  }
  return out;
}

const top = blocks(CSS);
const inner = top.length === 1 ? blocks(top[0][1]) : [];
const rules = inner.filter(([p]) => !p.startsWith("@"));
const keyframes = new Map(inner.filter(([p]) => p.startsWith("@keyframes")).map(([p, b]) => [p.replace("@keyframes", "").trim(), b]));
/** The moment declarations: selector → { prop: value }. */
const moments = rules
  .filter(([, b]) => /--gi-(anim|hover|loop)\s*:/.test(b))
  .map(([sel, body]) => ({
    sel,
    icons: [...sel.matchAll(/\[data-game-icon="(\w+)"\]/g)].map((m) => m[1] as GameIconName),
    parts: [...sel.matchAll(/\.(gi-[\w-]+)/g)].map((m) => m[1]),
    decls: Object.fromEntries(
      body
        .split(";")
        .map((d) => d.trim())
        .filter(Boolean)
        .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()]),
    ) as Record<string, string>,
  }));
const animValues = moments.flatMap((m) =>
  (["--gi-anim", "--gi-hover", "--gi-loop"] as const).filter((k) => m.decls[k] && m.decls[k] !== "none" && m.decls[k] !== "initial").map((k) => ({ ...m, key: k, value: m.decls[k] })),
);

function liveMarkup(name: GameIconName, size = 40) {
  return renderToStaticMarkup(<GameIcon name={name} size={size} place="tile" loop />);
}

describe("icon-motion.css", () => {
  it("is one prefers-reduced-motion: no-preference block, so under reduce none of it exists", () => {
    expect(top).toHaveLength(1);
    expect(top[0][0]).toBe("@media (prefers-reduced-motion: no-preference)");
  });

  it("names only parts that the icon's markup has (and each named icon draws them when live)", () => {
    for (const m of moments) {
      for (const icon of m.icons) {
        const html = liveMarkup(icon);
        for (const part of m.parts) expect(html, `${icon} lacks .${part}`).toMatch(new RegExp(`class="[^"]*\\b${part}\\b`));
      }
    }
  });

  it("gives every icon in ICON_MOMENTS a block, and every block's icon a line in ICON_MOMENTS", () => {
    const inCss = new Set(moments.flatMap((m) => m.icons));
    expect([...inCss].sort()).toEqual(Object.keys(ICON_MOMENTS).sort());
  });

  it("times each icon on its listed token, and its hover version on its hover token", () => {
    for (const [icon, mo] of Object.entries(ICON_MOMENTS)) {
      const mine = animValues.filter((v) => v.icons.includes(icon as GameIconName));
      const anims = mine.filter((v) => v.key === "--gi-anim").map((v) => v.value).join(" ");
      expect(anims, `${icon}: ${mo.card}`).toContain(`var(${ICON_TOKENS[mo.token]})`);
      if (mo.hover) {
        const hovers = mine.filter((v) => v.key === "--gi-hover").map((v) => v.value).join(" ");
        expect(hovers, `${icon} hover`).toContain(`var(${ICON_TOKENS[mo.hover]})`);
      }
    }
  });

  it("uses a timing token for every duration and delay, never a raw number", () => {
    const tokens = new Set(Object.values(ICON_TOKENS).concat("--t-answer"));
    for (const v of animValues) {
      const raw = v.value.replace(/calc\(var\(--t-[\w-]+\) \* [\d.]+\)/g, "TOKEN").replace(/var\(--t-[\w-]+\)/g, "TOKEN");
      expect(raw, `${v.sel} ${v.key}`).not.toMatch(/\b\d+(\.\d+)?m?s\b/);
      for (const t of v.value.matchAll(/var\((--t-[\w-]+)\)/g)) expect(tokens.has(t[1]), `${t[1]} in ${v.sel}`).toBe(true);
    }
    for (const [sel, body] of rules) {
      const tr = /transition\s*:\s*([^;]+)/.exec(body)?.[1];
      if (tr) expect(tr.replace(/var\(--t-[\w-]+\)/g, ""), sel).not.toMatch(/\b\d+(\.\d+)?m?s\b/);
    }
  });

  it("repeats nothing, except the asleep face's doze (the one loop)", () => {
    for (const v of animValues) {
      if (v.key === "--gi-loop") expect(v.icons.every((i) => LOOPING_ICONS.includes(i)), v.sel).toBe(true);
      else expect(v.value, v.sel).not.toMatch(/\binfinite\b|\balternate\b/);
    }
  });

  it("defines every keyframe it plays and plays every keyframe it defines", () => {
    const played = new Set(animValues.map((v) => v.value.split(/\s+/)[0]));
    for (const k of played) expect(keyframes.has(k), `@keyframes ${k}`).toBe(true);
    for (const k of keyframes.keys()) expect(played.has(k), `unused @keyframes ${k}`).toBe(true);
  });

  it("moves only cheap properties, and every step lists the same transform functions", () => {
    const allowed = new Set(["transform", "opacity", "fill", "stroke-dashoffset", "animation-timing-function"]);
    for (const [name, body] of keyframes) {
      const lists: string[] = [];
      for (const step of body.matchAll(/([\d.%,\s]+)\{([^}]*)\}/g)) {
        for (const decl of step[2].split(";").map((d) => d.trim()).filter(Boolean)) {
          const prop = decl.slice(0, decl.indexOf(":")).trim();
          expect(allowed.has(prop), `${name}: ${prop}`).toBe(true);
          if (prop === "transform") {
            const value = decl.slice(decl.indexOf(":") + 1).trim();
            if (value !== "none") lists.push([...value.matchAll(/([a-zA-Z]+)\(/g)].map((m) => m[1]).filter((f) => f !== "calc" && f !== "var").join(" "));
          }
        }
      }
      expect(new Set(lists).size, `${name}: ${[...new Set(lists)].join(" | ")}`).toBeLessThanOrEqual(1);
    }
  });
});

describe("GameIcon's moving parts", () => {
  it("can move only with a place, from 18 px, and not muted", () => {
    const at = (size: number, place?: IconPlace, muted = false) =>
      renderToStaticMarkup(<GameIcon name="pot" size={size} place={place} muted={muted} />);
    expect(at(40)).not.toContain("data-gi-place");
    expect(at(MOTION_MIN_SIZE - 1, "tile")).not.toContain("data-gi-place");
    expect(at(40, "tile", true)).not.toContain("data-gi-place");
    expect(at(MOTION_MIN_SIZE, "tile")).toContain('data-gi-place="tile"');
    // the falling coin is drawn only where it can fall
    expect(at(40)).not.toContain("gi-drop");
    expect(at(40, "tile")).toContain("gi-drop");
  });

  it("is hovered through its host, or for a picture on itself from 30 px; a button's icon never on hover", () => {
    expect(hoverVia("tile", 26)).toBe("host");
    expect(hoverVia("button", 20)).toBeUndefined();
    expect(hoverVia("picture", 29)).toBeUndefined();
    expect(hoverVia("picture", 30)).toBe("self");
    expect(renderToStaticMarkup(<GameIcon name="today" size={20} place="nav" />)).toContain('data-gi-hover="host"');
  });

  it("loops only an asleep face that asks to", () => {
    expect(renderToStaticMarkup(<GameIcon name="asleep" size={20} place="row" loop />)).toContain("data-gi-loop");
    expect(renderToStaticMarkup(<GameIcon name="awake" size={20} place="row" loop />)).not.toContain("data-gi-loop");
    expect(renderToStaticMarkup(<GameIcon name="asleep" size={20} place="row" />)).not.toContain("data-gi-loop");
  });

  it("draws every motion mark (a sparkle, a z, a ray, a sound line) at the hairline", () => {
    for (const name of GAME_ICONS) {
      for (const size of [18, 24, 40]) {
        const { container } = render(<GameIcon name={name} size={size} place="tile" />);
        for (const el of container.querySelectorAll(".gi-mark")) {
          expect(Number(el.getAttribute("stroke-width")), `${name} at ${size}`).toBeCloseTo(markHairline(size), 2);
        }
        cleanup();
      }
    }
  });

  /**
   * The resting drawing, with the motion groups taken out, never changes by accident: pictures,
   * stickers, and server pages draw it. A change to a drawing updates this snapshot on purpose
   * (`npx vitest run tests/icon-motion -u`); when the groups came in, its renders matched PR #573's
   * pixel for pixel.
   */
  it("keeps every icon's resting drawing", () => {
    const strip = (m: string) => {
      const out: string[] = [];
      const stack: boolean[] = [];
      for (const tok of m.split(/(<[^>]+>)/)) {
        if (!tok) continue;
        if (/^<g class="gi-[^"]*">$/.test(tok)) stack.push(true);
        else if (/^<g[ >]/.test(tok) && !tok.endsWith("/>")) (stack.push(false), out.push(tok));
        else if (tok === "</g>") {
          if (!stack.pop()) out.push(tok);
        } else out.push(tok.replace(/ class="gi-[^"]*"/g, ""));
      }
      return out.join("");
    };
    const hashes: Record<string, string> = {};
    for (const name of GAME_ICONS) {
      const h = createHash("sha256");
      for (const size of [12, 14, 16, 18, 20, 24, 32, 40])
        for (const surface of ["light", "dark", undefined] as const)
          for (const muted of [false, true]) h.update(strip(renderToStaticMarkup(<GameIcon name={name} size={size} surface={surface} muted={muted} />)));
      hashes[name] = h.digest("hex").slice(0, 16);
    }
    expect(hashes).toMatchSnapshot();
  });
});

describe("where icons sit", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) ? [p] : [];
    });
  const sources = files(join(ROOT, "src")).map((p) => ({ p: p.slice(ROOT.length + 1), s: readFileSync(p, "utf8") }));

  it("never puts the tile's hover tilt (.press-icon) on an icon itself: the tilt is its wrapper's", () => {
    for (const { p, s } of sources)
      for (const m of s.matchAll(/<(?:GameIcon|MomentIcon)\b[^>]*>/g)) expect(m[0], p).not.toMatch(/press-icon/);
  });

  it("starts a moment only with triggers its place allows", () => {
    for (const { p, s } of sources) {
      for (const m of s.matchAll(/<MomentIcon\b([\s\S]*?)\/>/g)) {
        const place = /place="(\w+)"/.exec(m[1])?.[1] as IconPlace | undefined;
        expect(place, `${p}: a MomentIcon names its place`).toBeTruthy();
        const allows = ICON_PLACES[place!].triggers;
        if (/\b(playOn|arriving)=/.test(m[1])) expect(allows, `${p}: ${place} and an arrival`).toContain("arrival");
        if (/\btouchPlayOn=/.test(m[1])) expect(allows, `${p}: ${place} and a touch`).toContain("touch");
      }
    }
  });
});

describe("the player", () => {
  const media = { reduce: false, hover: false };
  beforeEach(() => {
    media.reduce = false;
    media.hover = false;
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce") ? media.reduce : q.includes("hover: hover") ? media.hover : false,
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  /** Lets the icon's first frames pass, so the next change is an arrival. */
  const settle = () => act(() => new Promise((r) => setTimeout(r, 80)));
  const playing = (c: HTMLElement) => c.querySelector("svg")!.hasAttribute("data-gi-play");

  it("plays a change, but never the first value, a change while it settles, unknown, or false", async () => {
    const view = (v: unknown) => <MomentIcon name="pot" size={24} place="tile" playOn={v} />;
    const { container, rerender } = render(view(1));
    expect(playing(container)).toBe(false);
    rerender(view(2)); // in its first frames: the load settling
    expect(playing(container)).toBe(false);
    await settle();
    rerender(view(3));
    expect(playing(container)).toBe(true);
    cleanup();

    const b = render(view(undefined));
    await settle();
    b.rerender(view(5)); // the first known value
    expect(playing(b.container)).toBe(false);
    b.rerender(view(false));
    expect(playing(b.container)).toBe(false);
  });

  it("stays still under reduced motion, below 18 px, and muted", async () => {
    for (const props of [{ size: 24, reduce: true }, { size: 16 }, { size: 24, muted: true }]) {
      media.reduce = Boolean(props.reduce);
      const view = (v: number) => <MomentIcon name="pot" size={props.size} muted={props.muted} place="tile" playOn={v} />;
      const { container, rerender } = render(view(1));
      await settle();
      rerender(view(2));
      expect(playing(container), JSON.stringify(props)).toBe(false);
      cleanup();
    }
  });

  it("plays a touch-only change only where there is no hover, deferring nav tab switches until settled", async () => {
    const view = (v: boolean) => <MomentIcon name="today" size={22} place="nav" touchPlayOn={v} />;
    media.hover = true;
    const a = render(view(false));
    await settle();
    a.rerender(view(true));
    await act(() => new Promise((r) => setTimeout(r, 320)));
    expect(playing(a.container)).toBe(false);
    cleanup();
    media.hover = false;
    const b = render(view(false));
    await settle();
    b.rerender(view(true));
    // Deferred past screen mount & `.nav-dock-ic` lift so it doesn't stutter on phones
    expect(playing(b.container)).toBe(false);
    await act(() => new Promise((r) => setTimeout(r, 320)));
    expect(playing(b.container)).toBe(true);
    cleanup();
    // Switching away before the settle window expires cancels the pending play
    const c = render(view(false));
    await settle();
    c.rerender(view(true));
    c.rerender(view(false));
    await act(() => new Promise((r) => setTimeout(r, 320)));
    expect(playing(c.container)).toBe(false);
    cleanup();
    // Re-entering a tab while its moment is still playing (or news firing in the same commit)
    // still waits out the nav settle window instead of restarting mid-lift
    const both = (active: boolean, news: number) => (
      <MomentIcon name="collection" size={22} place="nav" touchPlayOn={active} playOn={news} />
    );
    const d = render(both(false, 0));
    await settle();
    d.rerender(both(true, 1));
    expect(playing(d.container)).toBe(false);
    await act(() => new Promise((r) => setTimeout(r, 320)));
    expect(playing(d.container)).toBe(true);
    // Mid-play switch away and right back waits out the dock lift again
    d.rerender(both(false, 1));
    d.rerender(both(true, 1));
    expect(playing(d.container)).toBe(false);
    // Multiple news updates arriving mid-lift keep respecting the remaining nav settle window
    await act(() => new Promise((r) => setTimeout(r, 40)));
    d.rerender(both(true, 2));
    expect(playing(d.container)).toBe(false);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    d.rerender(both(true, 3));
    expect(playing(d.container)).toBe(false);
    await act(() => new Promise((r) => setTimeout(r, 240)));
    expect(playing(d.container)).toBe(true);
    // Leaving the tab cancels the lift deadline so subsequent news plays immediately
    d.rerender(both(false, 3));
    d.rerender(both(true, 3));
    d.rerender(both(false, 3));
    d.rerender(both(false, 4));
    expect(playing(d.container)).toBe(true);
  });

  it("skips hidden copies (desktop rail on phones) without mutating data-gi-play or calling getAnimations", async () => {
    const proto = SVGElement.prototype as unknown as { checkVisibility?: () => boolean; getAnimations?: () => unknown[] };
    const getAnims = vi.fn(() => []);
    proto.checkVisibility = () => false;
    proto.getAnimations = getAnims;
    try {
      const view = (v: number) => <MomentIcon name="pot" size={24} place="tile" playOn={v} />;
      const { container, rerender } = render(view(1));
      await settle();
      rerender(view(2));
      expect(playing(container)).toBe(false);
      expect(getAnims).not.toHaveBeenCalled();
    } finally {
      delete proto.checkVisibility;
      delete proto.getAnimations;
    }
  });

  /**
   * WebKit cancels the lamp's fill transitions as the light changes: waiting on them (or letting
   * one cancelled animation end the wait) cut the lamp's flicker off after 50 ms there.
   */
  it("waits for each moment animation to settle, never for a transition", async () => {
    let finish!: () => void;
    const timing = { getTiming: () => ({ iterations: 1 }) };
    const long = { animationName: "gi-a", effect: timing, finished: new Promise<void>((r) => (finish = r)) };
    const cancelled = { animationName: "gi-b", effect: timing, finished: Promise.reject(new Error("AbortError")) };
    cancelled.finished.catch(() => undefined);
    const transition = { transitionProperty: "fill", effect: timing, finished: new Promise(() => undefined) };
    const proto = SVGElement.prototype as unknown as { getAnimations?: () => unknown[] };
    proto.getAnimations = () => [long, cancelled, transition];
    try {
      const view = (v: number) => <MomentIcon name="pot" size={24} place="tile" playOn={v} />;
      const { container, rerender } = render(view(1));
      await settle();
      rerender(view(2));
      // Finish watcher attaches on the next animation frame so layout commits don't flush styles
      await act(() => new Promise((r) => setTimeout(r, 40)));
      expect(playing(container)).toBe(true); // the cancelled one settled; the moment still runs
      finish();
      await act(() => new Promise((r) => setTimeout(r, 0)));
      expect(playing(container)).toBe(false); // the transition was never waited for
    } finally {
      delete proto.getAnimations;
    }
  });

  it("plays an arriving icon as it appears, and no more than three at once", async () => {
    const { container } = render(
      <>
        {[0, 1, 2, 3].map((i) => (
          <MomentIcon key={i} name="coins" size={20} place="badge" arriving />
        ))}
      </>,
    );
    expect(container.querySelectorAll("[data-gi-play]")).toHaveLength(MAX_PLAYING);
  });
});
