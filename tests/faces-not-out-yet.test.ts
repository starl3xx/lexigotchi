/**
 * Three card faces are in the game's code and can't be had by anyone yet (decisions.md #81, #86, #143, #144):
 *
 * - **New Year 2027** is a gift, and a surprise until it is sent: at 6pm ET / 23:00 UTC on December
 *   31, 2026, to every wallet that has connected by then. Once it is out, the pull request that
 *   names it in the player docs takes it off this list.
 * - **Gondola and Harbor Sunset** are Shop faces that Base mainnet's Shop doesn't list yet. The owner
 *   held the Gondola back on 2026-12-02 ("let's not release gondola in the shop yet"), and gave his
 *   word for both on 2026-12-23 ("gondola and harbor sunset can go into the shop for $5"). Until he
 *   signs the two listings, nobody can get them, so nothing a player reads may say it exists, is on sale,
 *   or has a price. The player docs can't read a switch: they describe what a player can get
 *   today.
 *
 * The owner lists the Shop's faces a step at a time (2026-11-29, of the first six): "keep
 * Outer space in the shop as it is (5 only), and only add Sea floor and Synthwave for $5 USDC but
 * don't cap them at 5 each; they should be unlimited. Then on Tuesday we'll redeploy with all 6 in
 * the shop ($5, unlimited)." So **the Sea Floor left this list on 2026-11-29, in the pull request
 * that added Synthwave to the game, and Synthwave was never on it**: he listed those two that day,
 * once that pull request was deployed. Night Rooftop and the Zen Garden left it on 2026-12-02, when
 * the redeploy listed them. **Holidays 2026**, the gift-only face, was a surprise until it was sent:
 * on 2026-12-22, opening night, to the testers who finished the beta checklist, as a token in their
 * wallets with a note in their mailboxes.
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
import { GIFT_SCENES, SCENES, SCENE_WORDS, SHOP_SCENES, type SceneId } from "@/lib/scenes";
import { STUDIO_RANDOM_SKIP } from "@/lib/admin/cardStudio";

const ROOT = resolve(__dirname, "..");

/** The faces nobody can get yet. A face leaves this list the day a player can have it. */
const NOT_OUT_YET: readonly SceneId[] = ["gondola", "harborsunset", "newyear2027"];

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

  it("is the Gondola and Harbor Sunset, which the Shop doesn't list yet, and New Year 2027, which is not sent yet (Holidays 2026 was, on 2026-12-22)", () => {
    expect([...NOT_OUT_YET].sort()).toEqual(["gondola", "harborsunset", "newyear2027"]);
    expect(GIFT_SCENES).toContain("holidays2026");
    expect(SHOP_SCENES.filter((id) => !NOT_OUT_YET.includes(id))).toEqual(["space", "seafloor", "rooftop", "zengarden", "synthwave"]);
    // a face that opens by words is never on it: every player can earn one from the day it ships
    for (const id of NOT_OUT_YET) expect(id in SCENE_WORDS, id).toBe(false);
  });

  it("are the faces Card Studio's Randomize never picks (a promo from a random pick could name a surprise)", () => {
    expect([...STUDIO_RANDOM_SKIP].sort()).toEqual([...NOT_OUT_YET].sort());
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
    expect(namesOf("newyear2027").test("the New Year 2027 face")).toBe(true);
    expect(namesOf("newyear2027").test("Happy new year")).toBe(false);
    // the two names that joined on 2026-11-29
    expect(namesOf("zengarden").test("the Zen Garden")).toBe(true);
    expect(namesOf("zengarden").test("a zen  garden")).toBe(true);
    expect(namesOf("zengarden").test("Zen\u00a0Garden")).toBe(true); // a no-break space, as the docs may set a name
    expect(namesOf("zengarden").test("scene=zengarden")).toBe(true);
    expect(namesOf("gondola").test("the Gondola")).toBe(true);
    expect(namesOf("gondola").test("along a gondola")).toBe(true); // the id is the plain word here too
    expect(namesOf("gondola").test("scene=gondola")).toBe(true);
    expect(namesOf("zengarden").test("a garden of words")).toBe(false);
    expect(namesOf("harborsunset").test("the Harbor  Sunset face")).toBe(true);
    expect(namesOf("harborsunset").test("Perched on the line at sunset")).toBe(false);
    expect(namesOf("gondola").test("Synthwave is in the Shop")).toBe(false);
  });
});
