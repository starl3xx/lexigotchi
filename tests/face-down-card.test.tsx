// @vitest-environment jsdom
/**
 * The jackpot's secret word is a card (decisions.md #50, part 4; starl3xx: "it reinforces that a
 * card has to be held, not individual letters"): face down until it is revealed, then face up.
 *
 * The face-down card must say nothing about the word: it is given no word and no rarity, so it
 * cannot. These tests hold that, and that the Jackpot page shows a card in every state.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FaceDownCard } from "@/components/cards/FaceDownCard";
import { PEEK_EVERY_MS, PEEK_FIRST_MS, PEEK_MS, WaitingFaceDown } from "@/components/cards/WaitingFaceDown";

// jsdom has no matchMedia: answer "reduce" only when a test asks for reduced motion
let reduce = false;
window.matchMedia = ((q: string) => ({ matches: reduce && /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  reduce = false;
});
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const css = read("src/app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (selector: string) => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
};

describe("a card, face down", () => {
  it("is a card's back with the seal, and not one letter, number, or word", () => {
    const { container } = render(<FaceDownCard label="Today’s secret word: a card, face down" />);
    const card = container.firstElementChild as HTMLElement;
    expect(card.getAttribute("role")).toBe("img");
    expect(card.getAttribute("aria-label")).toBe("Today’s secret word: a card, face down");
    // nothing to read: no letters, no number, no facts
    expect(card.textContent).toBe("");
    expect(card.querySelector(".cb-no, .cb-stats, .cb-tiles, .cb-tier, .cb-foot, svg text")).toBeNull();
    // the back's own stock, on Common's plate (rules and a ruled ground, which are its frame), and the seal
    expect(card.querySelector(".cb .cb-mat .cb-tex")).not.toBeNull();
    expect((card.querySelector(".cb .cb-mat") as HTMLElement).style.backgroundImage).toContain("data:image/svg+xml");
    expect(card.querySelector(".cb .cb-frame")).toBeNull();
    expect((card.querySelector(".fd-seal") as HTMLElement).style.backgroundImage).toContain("data:image/svg+xml");
  });

  it("always wears the plain material: it is given no word and no rarity, so it can show neither", () => {
    const src = read("src/components/cards/FaceDownCard.tsx");
    // its whole input: what a screen reader says, and where it sits
    expect(src).toMatch(/export function FaceDownCard\(\{ label, className = "" \}/);
    expect(src).not.toMatch(/\bword\b\s*[:}=,]|tier\s*[:}=,]|materialOf|wordTier/);
    const { container } = render(<FaceDownCard label="x" />);
    const back = container.querySelector(".cb") as HTMLElement;
    expect(back.className).toBe("cb m-common");
  });

  it("stands on the page as a card does: the shadow on its own box, the ink edge and the clip on the face inside", () => {
    const { container } = render(<FaceDownCard label="x" className="mx-auto" />);
    const card = container.firstElementChild as HTMLElement;
    expect(card.className).toBe("fd card-stand mx-auto");
    expect((card.firstElementChild as HTMLElement).className).toBe("fd-face card-corner");
    // the box is the card, and the container the back measures itself in; it neither clips nor has the edge
    expect(rule(".fd")).toContain("aspect-ratio: 16 / 9");
    expect(rule(".fd")).toContain("container-type: inline-size");
    expect(rule(".fd")).not.toMatch(/overflow|border/);
    // the face is opaque to its edge (the shadow under it is solid)
    const face = rule(".fd-face");
    expect(face).toContain("overflow: hidden");
    expect(face).toContain("border: 3px solid #1b1714");
    expect(face).toContain("background: #1b1714");
  });
});

describe("the next secret word, waiting (starl3xx, 2026-11-29)", () => {
  it("is the face-down card and nothing more: it is given no word and no rarity either", () => {
    // its code, without the comments (which talk about the word it is never given)
    const src = read("src/components/cards/WaitingFaceDown.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(src).toMatch(/export function WaitingFaceDown\(\{ label, className = "" \}/);
    expect(src).toContain("<FaceDownCard label={label} />");
    expect(src).not.toMatch(/\bword\b\s*[:}=,]|tier\s*[:}=,]|materialOf|wordTier/);
    const { container } = render(<WaitingFaceDown label="The next secret word" className="mx-auto" />);
    const wrap = container.firstElementChild as HTMLElement;
    expect(wrap.className).toContain("fd-wait");
    expect(wrap.querySelector(".fd")?.getAttribute("aria-label")).toBe("The next secret word");
    expect(wrap.textContent).toBe("");
  });

  it("peeks a moment after it shows and then on its beat, and never with reduced motion", () => {
    vi.useFakeTimers();
    const card = () => document.querySelector(".fd-wait") as HTMLElement;
    render(<WaitingFaceDown label="x" />);
    expect(card().className).not.toContain("is-peeking");
    act(() => void vi.advanceTimersByTime(PEEK_FIRST_MS));
    expect(card().className).toContain("is-peeking");
    act(() => void vi.advanceTimersByTime(PEEK_MS));
    expect(card().className).not.toContain("is-peeking");
    act(() => void vi.advanceTimersByTime(PEEK_EVERY_MS - PEEK_MS));
    expect(card().className).toContain("is-peeking");
    cleanup();

    reduce = true;
    render(<WaitingFaceDown label="x" />);
    act(() => void vi.advanceTimersByTime(PEEK_FIRST_MS + PEEK_EVERY_MS * 2));
    act(() => card().click());
    expect(card().className).not.toContain("is-peeking");
  });

  it("peeks in a moment that only turns the face, never the shadow, and never changes its size", () => {
    const at = css.indexOf("@keyframes fd-peek");
    const frames = css.slice(at, css.indexOf("\n}", at));
    expect(frames).toMatch(/rotate\(-?\d/);
    expect(frames).not.toMatch(/scale|translateZ|perspective|width|height/);
    // the face turns (the shadow is .fd's own, and stays on the page), and only while motion is welcome
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.fd-wait\.is-peeking \.fd-face \{ animation: fd-peek/);
    // a fixed beat, never one that reads a rarity
    expect(read("src/components/cards/WaitingFaceDown.tsx")).not.toMatch(/finishFor|rarityFinish/);
  });
});

describe("the Jackpot page's secret word", () => {
  const page = read("src/components/game/screens/JackpotScreen.tsx");
  const hidden = page.slice(page.indexOf("{!practiceRevealed ? ("), page.indexOf(") : won ? ("));

  it("is a card face down before it is revealed, given nothing of the word", () => {
    expect(hidden.length).toBeGreaterThan(100);
    expect(hidden).toMatch(/<WaitingFaceDown\s+label=\{state\.chainBacked(?: \|\| process\.env\.NEXT_PUBLIC_DOCS_SHOTS === "1")? \? "[^"{]*" : "[^"{]*"\}\s+className="[^"{]*"\s+\/>/);
    // the word reaches nothing in this branch but the reveal's own toast wording
    expect(hidden).not.toMatch(/state\.jackpotWord|wordTier/);
    // no row of dark tiles with a "?"
    expect(page).not.toMatch(/bg-ink\/80/);
    expect(page).not.toMatch(/>\s*\?\s*</);
  });

  it("is a card face up after: the winner's own card, or the word in the plain scene", () => {
    expect(page).not.toContain("WordTiles");
    const shown = page.slice(page.indexOf(") : won ? ("));
    // a win: the card the player holds (their scene, their cases, their gilding)
    expect(shown).toContain("{ownedAnswer && <WonCard word={ownedAnswer} />}");
    // `watch`: its letters look at a mouse over them (decisions.md #79, part 2)
    expect(page).toMatch(/<SceneFrame scene=\{scene\} word=\{word\.word\} upper=\{word\.upper\} state="celebrate" gild=\{gild\} tier=\{word\.tier\} watch \/>/);
    // a loss: nobody's card, in lowercase, in the plain scene (the same card as the recent words' latest)
    expect(shown).toContain("<PlainCard word={state.jackpotWord} />");
    expect(page).toMatch(/<SceneFrame scene=\{DEFAULT_SCENE\} word=\{word\} upper=\{Array\(word\.length\)\.fill\(false\)\}/);
    // both stand on the page as cards, and arrive without changing size
    expect(page).toContain('<div className="card-stand animate-drop">');
    expect(page).toContain('className="card-corner overflow-hidden border-[3px] border-ink"');
  });
});
