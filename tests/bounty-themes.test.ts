import { describe, expect, it } from "vitest";
import {
  BOUNTY_POLL_SLATES,
  bountyThemeOverridesKey,
  canEditBountyPeriod,
  currentBountyPeriod,
  matchThemeByLabel,
  parseBountyThemeOverrides,
  periodDateRange,
  resolveThemeForPeriod,
  validateBountyThemeOverride,
} from "@/lib/bountyThemes";
import { THEMES, themeForPeriod } from "@/lib/themes";
import { bountyNotes } from "@/lib/notify/paid";
import { newThemeOn } from "@/lib/telegramRecap";
import { bountyText } from "@/lib/telegramCommands";

const THU_DEC_17_2026 = Date.UTC(2026, 11, 17, 12, 0, 0); // Period 2972

describe("bounty theme overrides (lib/bountyThemes)", () => {
  it("isolates keys per chain and parses only valid period -> themeIdx entries", () => {
    expect(bountyThemeOverridesKey(84532)).toBe("bounty.theme.overrides:84532");
    expect(bountyThemeOverridesKey(8453)).toBe("bounty.theme.overrides:8453");

    expect(
      parseBountyThemeOverrides({
        "2973": 0,
        "2974": THEMES.length - 1,
        "bad": 1,
        "-1": 1,
        "2975": THEMES.length,
        "2976": 1.5,
        "2977": "2",
      }),
    ).toEqual({ "2973": 0, "2974": THEMES.length - 1 });
    expect(parseBountyThemeOverrides(null)).toEqual({});
    expect(parseBountyThemeOverrides([0, 1])).toEqual({});
  });

  it("locks current and past weeks while allowing future weeks up to 52 ahead", () => {
    const cur = currentBountyPeriod(THU_DEC_17_2026);
    expect(cur).toBe(2972);
    expect(canEditBountyPeriod(cur - 1, THU_DEC_17_2026)).toBe(false);
    expect(canEditBountyPeriod(cur, THU_DEC_17_2026)).toBe(false);
    expect(canEditBountyPeriod(cur + 1, THU_DEC_17_2026)).toBe(true);

    expect(validateBountyThemeOverride({ period: cur, themeIdx: 0 }, THU_DEC_17_2026).ok).toBe(false);
    expect(validateBountyThemeOverride({ period: cur + 1, themeIdx: 9 }, THU_DEC_17_2026)).toEqual({
      ok: true,
      period: cur + 1,
      themeIdx: 9,
    });
    expect(validateBountyThemeOverride({ period: cur + 1, themeIdx: null }, THU_DEC_17_2026)).toEqual({
      ok: true,
      period: cur + 1,
      themeIdx: null,
    });
    expect(validateBountyThemeOverride({ period: cur + 1, themeIdx: 99 }, THU_DEC_17_2026).ok).toBe(false);
  });

  it("resolves overrides with fallback to default rotation and formats dates cleanly", () => {
    expect(resolveThemeForPeriod(2973, {})).toBe(themeForPeriod(2973));
    expect(resolveThemeForPeriod(2973, { "2973": 9 })).toBe(9);
    expect(resolveThemeForPeriod(2973, { "2973": 999 })).toBe(themeForPeriod(2973));

    expect(periodDateRange(2973)).toEqual({
      startIso: "2026-12-24",
      endIso: "2026-12-30",
      label: "Dec 24 to Dec 30",
    });

    expect(matchThemeByLabel(THEMES[9].name)).toBe(9);
    expect(matchThemeByLabel("BOOKENDS")).toBe(9);
    expect(matchThemeByLabel("Unknown theme")).toBeNull();
  });

  it("ships 4 curated non-overlapping 4-theme opening-month slates", () => {
    const seen = new Set<number>();
    expect(BOUNTY_POLL_SLATES).toHaveLength(4);
    for (const s of BOUNTY_POLL_SLATES) {
      expect(s.indices).toHaveLength(4);
      for (const idx of s.indices) {
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThan(THEMES.length);
        expect(seen.has(idx)).toBe(false);
        seen.add(idx);
      }
    }
  });

  it("flows overrides into payout notes, Telegram recap, and /bounty command", () => {
    const overrides = { "2973": 9 }; // Bookends instead of default idx 13
    const notes = bountyNotes(
      [
        {
          stream: "bounty",
          epochId: 2973,
          tokenId: "1",
          account: "0x0000000000000000000000000000000000000001",
          amount: 10n * 10n ** 18n,
        },
      ],
      (a) => a.toLowerCase(),
      overrides,
    );
    expect(notes).toHaveLength(1);
    expect(notes[0].facts?.[0]).toEqual(["Theme", THEMES[9].name]);

    // When neither DB nor onchain metadata answered (`null`), still send the payout receipt without guessing a theme.
    const fallbackNotes = bountyNotes(
      [
        {
          stream: "bounty",
          epochId: 2973,
          tokenId: "1",
          account: "0x0000000000000000000000000000000000000001",
          amount: 10n * 10n ** 18n,
        },
      ],
      (a) => a.toLowerCase(),
      null,
    );
    expect(fallbackNotes).toHaveLength(1);
    expect(fallbackNotes[0].facts).toHaveLength(1);
    expect(fallbackNotes[0].note.body).toContain("week’s bounty theme");

    const dec24Day = 2973 * 7;
    expect(newThemeOn(dec24Day, 7, overrides)).toBe(THEMES[9].name);
    expect(newThemeOn(dec24Day, 7, null)).toBeNull();

    const dec24Sec = dec24Day * 86_400 + 3600;
    expect(bountyText(500, dec24Sec, overrides)).toContain(THEMES[9].name);
    expect(bountyText(500, dec24Sec, null)).toContain("couldn’t be read");
  });
});
