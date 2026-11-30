/**
 * The hand-off to Spell (components/game/spellHandoff; decisions.md #31): a word waits between the
 * tap and Spell mounting, and is taken exactly once. The Jackpot page's "You could spell" uses it.
 * The word view no longer does: it claims in place (decisions.md #31, amended 2026-11-30;
 * tests/word-view-claim.test.tsx), through the store's one claim.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { queueSpell, takeQueuedSpell } from "@/components/game/spellHandoff";

describe("handing a word to Spell", () => {
  it("gives the word once, then nothing", () => {
    expect(takeQueuedSpell()).toBeNull();
    queueSpell("bingo");
    expect(takeQueuedSpell()).toBe("BINGO");
    expect(takeQueuedSpell()).toBeNull();
  });

  it("keeps only the latest word", () => {
    queueSpell("BINGO");
    queueSpell("ABOUT");
    expect(takeQueuedSpell()).toBe("ABOUT");
    expect(takeQueuedSpell()).toBeNull();
  });
});

describe("one claim, in the store", () => {
  const read = (f: string) => readFileSync(f, "utf8");

  it("the Dictionary's list never claims: a tap opens the word, whose view claims through the store", () => {
    for (const f of ["src/components/game/screens/DictionaryScreen.tsx", "src/components/game/useDictionary.ts"]) {
      expect(read(f), f).not.toMatch(/\bg\.claim\(|\.claim\(/);
    }
  });

  it("Spell takes the queued word on arrival", () => {
    const spell = read("src/components/game/screens/ClaimScreen.tsx");
    expect(spell).toContain("takeQueuedSpell()");
    // and only loads it when these letters still spell it
    expect(spell).toMatch(/takeQueuedSpell\(\);\s*\n\s*if \(!w \|\| !canSpell\(w, lower, upper\)\) return;/);
  });

  it("the list draws flat tiles, never the letter characters (80 words a page)", () => {
    // The list draws each word with the Dictionary's one entry (which the Sets section draws too),
    // and that entry is flat tiles: neither file ever draws the letter characters.
    const list = read("src/components/game/screens/DictionaryScreen.tsx");
    const entry = read("src/components/game/DictionaryEntry.tsx");
    expect(list).toContain("<DictionaryEntry");
    expect(entry).toContain("<MiniTiles");
    for (const src of [list, entry, read("src/components/game/SetsSection.tsx")]) expect(src).not.toMatch(/TileCharacter|TileWord|WordTiles/);
  });
});
