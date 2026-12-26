/**
 * A card's letters watch the mouse: a standing rule (decisions.md #79; starl3xx, 2026-11-28:
 * "make sure this is saved as a rule moving forward so that it never gets dropped or lost again").
 *
 * Part 1, the cards outside the game: "the card on the landing page at https://lexigotchi.fun and
 * anywhere else the cards are featured outside the main game in a large format need to have the
 * letter characters' eyes be responsive to the user's mouse". The collab pitch page did it first,
 * with SceneFrame's `watch`; the landing page's hero and a word's share page did not.
 *
 * Part 2, the same day, the cards in the game ("they should, if the card is big enough; whatever
 * you decide that threshold should be") and the landing page's HEYOO ("should do it").
 *
 * So every card front in the app passes `watch`, or `onWord` where its word is a button (the
 * Today stage), unless it is a thumbnail (`small`), drawn still on purpose (`animated={false}`),
 * or has no word (the empty stage). How big is big enough is ONE rule, in useGaze: a letter at
 * least GAZE_MIN_TILE_PX wide (tests/tile-character.test.tsx holds it).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GAZE_MIN_TILE_PX } from "@/components/game/TileCharacter";

const ROOT = resolve(__dirname, "..");
const read = (f: string) => readFileSync(resolve(ROOT, f), "utf8");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx$/.test(name) ? [path] : [];
  });
}

/** Every `<SceneFrame … />` in the app, as its file and its whole tag. */
function cardFronts() {
  const out: { file: string; tag: string }[] = [];
  for (const path of files(resolve(ROOT, "src"))) {
    const file = relative(ROOT, path);
    if (file === "src/components/scenes/SceneFrame.tsx") continue;
    const src = readFileSync(path, "utf8");
    for (let at = src.indexOf("<SceneFrame"); at >= 0; at = src.indexOf("<SceneFrame", at + 1)) {
      // a SceneFrame named in a comment (`/** … <SceneFrame /> … */`, `// …`) draws no card
      const line = src.slice(src.lastIndexOf("\n", at) + 1, at);
      if (/^\s*(\*|\/\/|\/\*)/.test(line)) continue;
      const tag = src.slice(at, src.indexOf("/>", at) + 2);
      // a prop that holds JSX would end the tag early and hide the rest of it
      expect(tag.slice(1), `${file}: a SceneFrame prop holds JSX; read its tag another way`).not.toContain("<");
      out.push({ file, tag });
    }
  }
  return out;
}

describe("a card's letters watch the mouse (decisions.md #79)", () => {
  const fronts = cardFronts();

  it("finds the cards it is about (so an empty search can't pass)", () => {
    const where = new Set(fronts.map((f) => f.file));
    for (const f of [
      // outside the game (part 1)
      "src/components/landing/LandingPage.tsx",
      "src/components/landing/CollabPage.tsx",
      "src/app/s/[text]/page.tsx",
      "src/components/live/LiveWordCard.tsx",
      // in the game (part 2)
      "src/components/cards/WordSheetCard.tsx",
      "src/components/game/sheets/CelebrateSheet.tsx",
      "src/components/game/sheets/ShopItemSheet.tsx",
      "src/components/game/sheets/SceneSheet.tsx",
      "src/components/game/screens/JackpotScreen.tsx",
      "src/components/game/TodayStage.tsx",
    ]) {
      expect(where, f).toContain(f);
    }
  });

  it("every card passes watch or onWord, unless it is a thumbnail, still on purpose, or empty", () => {
    for (const { file, tag } of fronts) {
      const watches = /\swatch[\s/]|\sonWord=\{/.test(tag);
      const exempt = /\ssmall[\s/]/.test(tag) || tag.includes("animated={false}") || tag.includes('word=""');
      expect(watches || exempt, `${file}: ${tag}`).toBe(true);
    }
  });

  it("the card's eyes follow by `watch` as they do by a tap target, on the same terms", () => {
    expect(read("src/components/scenes/SceneFrame.tsx")).toContain("const gaze = useGaze(wordRow, lively && (!!onWord || watch));");
  });

  it("HEYOO watches too, at both of its sizes, on the landing page and the collab page's same closing call", () => {
    for (const f of ["src/components/landing/LandingPage.tsx", "src/components/landing/CollabPage.tsx"]) {
      const heyoo = read(f).match(/<TileWord word="HEYOO"[^>]*\/>/g) ?? [];
      expect(heyoo, f).toHaveLength(2);
      for (const tag of heyoo) expect(tag, f).toMatch(/\swatch \/>$/);
      // and both are drawn big enough to follow (64 and 96 px a letter)
      for (const size of heyoo.map((t) => Number(t.match(/size=\{(\d+)\}/)?.[1]))) expect(size, f).toBeGreaterThanOrEqual(GAZE_MIN_TILE_PX);
    }
  });

  it("the celebration of a claimed word (the word alone, no card) watches too, and is big enough", () => {
    const tag = read("src/components/game/sheets/CelebrateSheet.tsx").match(/<TileWord word=\{w\.word\}[^>]*\/>/)?.[0] ?? "";
    expect(tag).toMatch(/\swatch \/>$/);
    expect(Number(tag.match(/size=\{(\d+)\}/)?.[1])).toBeGreaterThanOrEqual(GAZE_MIN_TILE_PX);
  });

  it("big enough is a letter at least 44 px wide: where its pupil can move one whole pixel", () => {
    expect(GAZE_MIN_TILE_PX).toBe(44);
  });
});
