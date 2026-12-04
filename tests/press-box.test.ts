/**
 * `.press` (globals.css) lifts an element and gives it a block shadow in ink as the pointer comes
 * over it: the game's clickable CEL. It belongs on a box that has an edge, a cel or a border, so
 * the shadow reads as the box's own. On a bare row it stood alone as a black corner inside the
 * card (Today's Sets rows), and under a faint dashed outline as a solid slab (a Dictionary word
 * that isn't unlocked yet): starl3xx, 2026-11-28, "the sets card is broken on hover". A row or a
 * quiet outline answers the pointer with a tint instead, as the rail's items do.
 *
 * So every line that writes the class names the box on that same line: `cel`, `cel-sm`, a
 * `border-` class, or a `box-shadow` of its own.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|jsx?)$/.test(name) ? [path] : [];
  });
}

/** The file with its comments blanked out, line for line (a comment may say "press"). */
function withoutComments(text: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  return text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/[^\n]*/g, blank);
}

/** The class `press` written in a string on this line (never press-icon, tile-press, or prose). */
const PRESS = /["'`\s]press(?=["'`\s]|$)/;
const BOX = /\bcel(-sm)?\b|\bborder-|box-shadow/;

/** Extract the className expression on a line, if any (never JSX text after a tag closes). */
const CLASS_ATTR = /\bclassName\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^\n]*)\})/;

describe("a press is a box", () => {
  it("every element with the `press` class has a cel, a border, or a shadow of its own", () => {
    const bare: string[] = [];
    for (const file of files(SRC)) {
      const lines = withoutComments(readFileSync(file, "utf8")).split("\n");
      lines.forEach((line, i) => {
        const m = line.match(CLASS_ATTR);
        const cls = m ? (m[1] ?? m[2] ?? m[3] ?? "") : /\bink-latch\b/.test(line) ? line : "";
        if (!cls || !PRESS.test(` ${cls}`)) return;
        if (!BOX.test(cls)) bare.push(`${relative(ROOT, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(bare).toEqual([]);
  });

  it("the rule sees the two that were broken", () => {
    // Today's Sets row and a waiting Dictionary entry, as they were written before the fix
    const before = [
      `      <button onClick={onOpen} className="press flex w-full items-center gap-3 py-2.5 text-left">`,
      "      className={`press flex min-w-0 flex-col items-start rounded-xl text-left ${compact ? \"gap-1.5 p-2\" : \"gap-2 p-3\"} ${",
    ];
    for (const line of before) {
      const at = line.search(PRESS);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(BOX.test(line)).toBe(false);
    }
    // and passes the ones that have a box, a press inside a ternary among them
    expect(BOX.test(`<li className={\`cel-sm isolate flex flex-col rounded-2xl bg-card p-3 \${opens ? "press" : ""}\`}>`)).toBe(true);
  });
});
