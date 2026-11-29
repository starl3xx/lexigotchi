/**
 * Three card faces are in the game's code and can't be had by anyone yet (decisions.md #81):
 *
 * - **Holidays 2026** is a surprise. The owner sends it to every mailbox himself, after the
 *   redeploy, and until then nothing a player reads may name it or hint at it.
 * - **Sea Floor** and **Night Rooftop** are Shop faces the Shop does not list. Until the owner
 *   lists one, nobody can get it, so nothing a player reads may say it exists, is on sale, or has a
 *   price. The player docs can't read a switch: they describe what a player can get today.
 *
 * The game itself is safe by its rules (the face picker shows such a face only to a profile that
 * HAS it: lib/scenes `needsRecord`, tests/scenes.test.tsx). This test holds the places that are
 * plain words with no rule behind them: the player docs, the cheat sheet, the intro, the landing
 * and collab pages, and everything the game sends (reminders, emails, the Telegram bot).
 *
 * **When the owner sends or lists a face, take its name out of NOT_OUT_YET in the same pull
 * request that adds it to the player docs** (docs/next-redeploy.md, section 5, says when). A
 * tester note is not a file, so no test can read one: the same rule holds there by hand.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { GIFT_SCENES, SCENES, SHOP_SCENES, type SceneId } from "@/lib/scenes";

const ROOT = resolve(__dirname, "..");

/** The faces nobody can get yet. A face leaves this list the day a player can have it. */
const NOT_OUT_YET: readonly SceneId[] = ["holidays2026", "seafloor", "rooftop"];

function walk(dir: string, keep: (path: string) => boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const path = `${dir}/${name}`;
    if (statSync(join(ROOT, path)).isDirectory()) out.push(...walk(path, keep));
    else if (keep(path)) out.push(path);
  }
  return out;
}

/** Words a player reads with no rule of the game between them and the page. */
function playerWords(): string[] {
  return [
    ...walk("docs-site", (p) => /\.(mdx|json)$/.test(p)),
    ...walk("src/components/landing", (p) => /\.tsx?$/.test(p)),
    ...walk("src/lib/notify", (p) => p.endsWith(".ts")),
    ...readdirSync(join(ROOT, "src/lib")).filter((n) => /^telegram[A-Za-z]*\.ts$/.test(n)).map((n) => `src/lib/${n}`),
    "src/components/game/sheets/CheatSheet.tsx",
    "src/components/game/Onboarding.tsx",
    "src/lib/howItWorks.ts",
    "config/telegram-commands.json",
  ];
}

/** A face's name as a player would read it, with any spacing or case, and its id. */
function namesOf(id: SceneId): RegExp {
  const name = SCENES.find((s) => s.id === id)?.name ?? id;
  return new RegExp(`${name.split(/\s+/).join("[\\s\\u00a0-]*")}|${id}`, "i");
}

describe("the faces nobody can get yet", () => {
  it("are faces that need a record: the Shop's unlisted ones and the one that is only given", () => {
    for (const id of NOT_OUT_YET) expect(SHOP_SCENES.includes(id) || GIFT_SCENES.includes(id), id).toBe(true);
    // Outer Space is listed, so it is named freely; every gift-only face is a surprise until sent
    expect(NOT_OUT_YET).not.toContain("space");
  });

  it("are named nowhere a player reads plain words: the docs, the cheat sheet, the intro, the website, and what the game sends", () => {
    const files = playerWords();
    expect(files.length).toBeGreaterThan(30); // a moved folder would make this pass on nothing
    const named: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const id of NOT_OUT_YET) if (namesOf(id).test(text)) named.push(`${f} names ${id}`);
    }
    expect(named, "A player can't get this face yet. Take its name out, or, if the owner has sent or listed it, take the face out of NOT_OUT_YET in this file.").toEqual([]);
  });

  it("finds a name however it is spaced or cased, and the id too", () => {
    expect(namesOf("holidays2026").test("the holidays  2026 face")).toBe(true);
    expect(namesOf("holidays2026").test("scene=holidays2026")).toBe(true);
    expect(namesOf("seafloor").test("the Sea-Floor")).toBe(true);
    expect(namesOf("rooftop").test("Night Rooftop")).toBe(true);
    expect(namesOf("rooftop").test("a rooftop")).toBe(true); // the id is the plain word: a docs line about a roof is worth a look
    expect(namesOf("seafloor").test("Outer Space is in the Shop")).toBe(false);
  });
});
