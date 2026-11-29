/**
 * A large card shown outside the game watches the mouse: a standing rule (decisions.md #79;
 * starl3xx, 2026-11-28: "make sure this is saved as a rule moving forward so that it never gets
 * dropped or lost again"; and before it: "the card on the
 * landing page ... and anywhere else the cards are featured outside the main game in a large format
 * need to have the letter characters' eyes be responsive to the user's mouse"). The collab pitch
 * page did it first, with SceneFrame's `watch`; the landing page's hero and a word's share page did
 * not.
 *
 * So every card front drawn on a page outside the game (the landing page, the collab pages, a
 * word's share page, a token's live card) passes `watch`, or `onWord` where its word is a button,
 * or is drawn still on purpose (`animated={false}`, which has no life to give it).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");
/** Outside the game: pages a visitor lands on that are not /play. */
const OUTSIDE = ["src/app", "src/components/landing", "src/components/live"];
/** Not for visitors: the operator console and the drawing lab (noindex, no preview). */
const NOT_VISITORS = ["src/app/admin", "src/app/tile-lab", "src/app/play", "src/app/_og"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx$/.test(name) ? [path] : [];
  });
}

/** Every `<SceneFrame … />` in the visitor-facing files, as its file and its whole tag. */
function cardFronts() {
  const out: { file: string; tag: string }[] = [];
  for (const dir of OUTSIDE) {
    for (const path of files(resolve(ROOT, dir))) {
      const file = relative(ROOT, path);
      if (NOT_VISITORS.some((d) => file.startsWith(d + "/"))) continue;
      const src = readFileSync(path, "utf8");
      for (let at = src.indexOf("<SceneFrame"); at >= 0; at = src.indexOf("<SceneFrame", at + 1)) {
        out.push({ file, tag: src.slice(at, src.indexOf("/>", at) + 2) });
      }
    }
  }
  return out;
}

describe("a large card outside the game watches the mouse", () => {
  const fronts = cardFronts();

  it("finds the cards it is about (so an empty search can't pass)", () => {
    const where = new Set(fronts.map((f) => f.file));
    for (const f of [
      "src/components/landing/LandingPage.tsx",
      "src/components/landing/CollabPage.tsx",
      "src/app/s/[text]/page.tsx",
      "src/components/live/LiveWordCard.tsx",
    ]) {
      expect(where, f).toContain(f);
    }
  });

  it("every one passes watch, or onWord, or is drawn still on purpose", () => {
    for (const { file, tag } of fronts) {
      expect(/\swatch[\s/]|\sonWord=\{/.test(tag) || tag.includes("animated={false}"), `${file}: ${tag}`).toBe(true);
    }
  });

  it("the card's eyes follow by `watch` as they do by a tap target, on the same terms", () => {
    const frame = readFileSync(resolve(ROOT, "src/components/scenes/SceneFrame.tsx"), "utf8");
    expect(frame).toContain("const gaze = useGaze(wordRow, lively && (!!onWord || watch));");
  });
});
