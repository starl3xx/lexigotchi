/**
 * Weekly bounty themes (src/lib/themes.ts): rotation length, legacy index stability, unique
 * labels, and balanced dictionary coverage.
 */
import { describe, it, expect } from "vitest";
import { WORDS } from "@/lib/dictionary";
import { THEMES, themeForPeriod } from "@/lib/themes";

describe("weekly bounty themes", () => {
  it("preserves the original five theme indices verbatim", () => {
    expect(THEMES[0].short).toBe("rare letters");
    expect(THEMES[1].short).toBe("double letters");
    expect(THEMES[2].short).toBe("-ING");
    expect(THEMES[3].short).toBe("vowel-start");
    expect(THEMES[4].short).toBe("-Y");
  });

  it("rotates across 20 unique themes", () => {
    expect(THEMES).toHaveLength(20);
    expect(new Set(THEMES.map((t) => t.name)).size).toBe(20);
    expect(new Set(THEMES.map((t) => t.short)).size).toBe(20);
    expect(themeForPeriod(0)).toBe(0);
    expect(themeForPeriod(19)).toBe(19);
    expect(themeForPeriod(20)).toBe(0);
    expect(themeForPeriod(2971)).toBe(2971 % THEMES.length);
  });

  it("matches a meaningful, non-trivial slice of the dictionary for every theme", () => {
    for (let i = 0; i < THEMES.length; i++) {
      const t = THEMES[i];
      let hits = 0;
      for (const w of WORDS) {
        if (t.test(w)) hits++;
      }
      const share = hits / WORDS.length;
      const minHits = i < 5 ? 25 : 100;
      expect(hits, `${t.name} matches too few words`).toBeGreaterThanOrEqual(minHits);
      expect(share, `${t.name} matches too much of the dictionary`).toBeLessThanOrEqual(0.4);
    }
  });
});
