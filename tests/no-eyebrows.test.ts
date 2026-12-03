/**
 * No eyebrows (the owner, 2026-12-02: "No eyebrows (design text) on the homepage or anywhere else
 * (“A word-pet game on Base” is fine)... we should be able to say what needs to be said in the
 * heading and whatever text/design follows"; decisions.md #113). An eyebrow is a small line of text
 * standing just above a heading. The landing hero's "A word-pet game on Base" is the one allowed.
 *
 * A label for a VALUE (a stat's name over its figure, a field's name over its control) is not a
 * heading's eyebrow, nor is a `span` in the heading's own row (a step's number in its circle, a tag
 * beside a name). The operator console and the server's pictures are not scanned.
 */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ALLOWED = ["A word-pet game on Base"];

const files = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f.endsWith(".tsx") && !f.startsWith("src/components/admin/") && !f.startsWith("src/app/_og/") && !f.startsWith("src/app/tile-lab/"));

const isHeading = (l: string) => /<h[1-4]\b/.test(l) || (/<(div|p|span)\b/.test(l) && /\bfont-display\b/.test(l) && /\bfont-extrabold\b/.test(l));
/** A line of small text on its own line: a block (`p`, `div`), never a `span` beside the heading. */
const isSmallText = (l: string) => /<(p|div)\b[^>]*className="[^"]*\btext-(xs|sm|\[1[0-4]px\])\b/.test(l);

/** The small-text block right above each heading, if there is one: its first line and its text. */
function eyebrows(src: string): { line: number; text: string }[] {
  const lines = src.split("\n");
  const found: { line: number; text: string }[] = [];
  lines.forEach((l, i) => {
    if (!isHeading(l)) return;
    let j = i - 1;
    while (j >= 0 && (!lines[j].trim() || /^\s*(\{\/\*|\/\/)/.test(lines[j]))) j--;
    if (j < 0) return;
    // the block above ends on this line: find where it opens (at most four lines up)
    let open = j;
    if (/^\s*<\/(p|div)>\s*$/.test(lines[j])) {
      while (open > Math.max(0, j - 4) && !isSmallText(lines[open])) open--;
    }
    if (!isSmallText(lines[open]) || /<(button|a|Link)\b/.test(lines[open])) return;
    const block = lines.slice(open, j + 1).join(" ");
    const text = block.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (text) found.push({ line: open + 1, text });
  });
  return found;
}

describe("no eyebrow above any heading", () => {
  it("finds the one allowed: the landing hero's", () => {
    const landing = eyebrows(readFileSync("src/components/landing/LandingPage.tsx", "utf8"));
    expect(landing.map((e) => e.text)).toEqual(["A word-pet game on Base"]);
  });

  it("finds none anywhere else a player looks", () => {
    const bad = files.flatMap((f) =>
      eyebrows(readFileSync(f, "utf8"))
        .filter((e) => !ALLOWED.some((a) => e.text.includes(a)))
        .map((e) => `${f}:${e.line} ${e.text}`),
    );
    expect(bad).toEqual([]);
  });

  it("would catch one, on one line or across a few", () => {
    expect(eyebrows(`<p className="text-sm font-medium text-candy">How it works</p>\n<h2 className="x">Title</h2>`)).toHaveLength(1);
    expect(eyebrows(`<div className="text-xs">\n  Sealed\n</div>\n<div className="font-display text-xl font-extrabold">Pack</div>`)).toHaveLength(1);
    // a label for a value is not a heading's eyebrow, nor a step's number beside its heading
    expect(eyebrows(`<div className="text-sm text-ink/70">Daily jackpot</div>\n<div className="fig text-4xl">12M</div>`)).toEqual([]);
    expect(eyebrows(`<span className="rounded-full text-sm">\n  {s.n}\n</span>\n<h3 className="x">Spell</h3>`)).toEqual([]);
  });

  it("a landing section's heading takes no eyebrow (SectionHead has no kicker)", () => {
    const landing = readFileSync("src/components/landing/LandingPage.tsx", "utf8");
    expect(landing).not.toMatch(/\bkicker\b/);
    expect(readFileSync("src/components/landing/CollabPage.tsx", "utf8")).not.toMatch(/\bkicker\b|heroPill/);
  });

  it("the player docs hide Mintlify's eyebrow (its group name above a page's title)", () => {
    expect(readFileSync("docs-site/style.css", "utf8")).toMatch(/#header \.eyebrow\s*\{\s*display:\s*none !important;\s*\}/);
  });
});
