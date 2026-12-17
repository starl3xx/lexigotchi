import { describe, expect, it } from "vitest";
import {
  BOUNTY_POLL_SLATES,
  BOUNTY_THEME_COOLDOWN_WEEKS,
  bountyPollTargetPeriod,
  bountyThemeOverridesKey,
  canEditBountyPeriod,
  checkBountyThemeCooldown,
  currentBountyPeriod,
  formatThemeCooldownShort,
  getBountyThemeCooldowns,
  matchThemeByLabel,
  parseBountyThemeOverrides,
  periodDateRange,
  resolveThemeForPeriod,
  suggestBountyPollSlate,
  validateBountyPollOptions,
  validateBountyThemeOverride,
  wasDefaultThemeShifted,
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

  it("enforces a 6-week cooldown across prior runs and future locked overrides", () => {
    expect(BOUNTY_THEME_COOLDOWN_WEEKS).toBe(6);
    const cur = currentBountyPeriod(THU_DEC_17_2026); // 2972 (default theme 12)
    const target = cur + 1; // 2973

    // Default themes from periods 2967..2972 (indices 7..12) are on cooldown for 2973;
    // period 2966 (index 6) is 7 weeks earlier, so it is eligible again.
    const cooldowns = getBountyThemeCooldowns(target, {});
    expect(cooldowns.size).toBe(6);
    for (let p = target - 6; p <= target - 1; p++) {
      expect(cooldowns.has(themeForPeriod(p))).toBe(true);
    }
    expect(cooldowns.has(themeForPeriod(target - 7))).toBe(false);

    // Explicitly blocked via validateBountyThemeOverride when overrides are supplied
    expect(validateBountyThemeOverride({ period: target, themeIdx: 12 }, THU_DEC_17_2026, {}).ok).toBe(false);
    expect(validateBountyThemeOverride({ period: target, themeIdx: 7 }, THU_DEC_17_2026, {}).ok).toBe(false);
    expect(validateBountyThemeOverride({ period: target, themeIdx: 6 }, THU_DEC_17_2026, {}).ok).toBe(true);

    // Override on 2973 (theme 0) blocks 2974..2979, then allows theme 0 again on 2980 (7 weeks later).
    const withOv = { "2973": 0 };
    for (let d = 1; d <= 6; d++) {
      const check = checkBountyThemeCooldown(2973 + d, 0, withOv);
      expect(check.ok).toBe(false);
    }
    expect(checkBountyThemeCooldown(2973 + 7, 0, withOv).ok).toBe(true);

    // Future locked override at 2976 (theme 2) also blocks locking theme 2 on 2973 (3 weeks earlier).
    const futureLock = { "2976": 2 };
    const blocked = checkBountyThemeCooldown(2973, 2, futureLock);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok && blocked.info) {
      expect(blocked.info.weeksAgo).toBe(-3);
      expect(formatThemeCooldownShort(blocked.info)).toContain("locked 3w later");
    }

    // Resetting 2973 back to its default (13) is blocked if 2974 is explicitly locked to 13.
    const conflictReset = checkBountyThemeCooldown(2973, null, { "2973": 0, "2974": 13 });
    expect(conflictReset.ok).toBe(false);
    expect(checkBountyThemeCooldown(2973, null, { "2973": 0, "2974": 2 }).ok).toBe(true);
  });

  it("auto-shifts un-overridden defaults that collide with a recent override without cascading", () => {
    // Period 2974's default is 2974 % 20 = 14 ("Contains C and H").
    // If 2973 is overridden to 14, 2974 must not repeat 14 back-to-back.
    const overrides = { "2973": 14 };
    const p2974 = resolveThemeForPeriod(2974, overrides);
    expect(p2974).not.toBe(14);
    expect(wasDefaultThemeShifted(2974, overrides)).toBe(true);
    expect(wasDefaultThemeShifted(2973, overrides)).toBe(false);

    // Shifted pick (14 + 7 = 1) does not collide with prior 6 weeks or cascade into 2975..2980.
    expect(p2974).toBe(1);
    for (let p = 2975; p <= 2981; p++) {
      expect(resolveThemeForPeriod(p, overrides)).toBe(themeForPeriod(p));
      expect(wasDefaultThemeShifted(p, overrides)).toBe(false);
    }

    // Causality: a future override never alters past/current periods.
    expect(resolveThemeForPeriod(2972, { "2973": 14 })).toBe(themeForPeriod(2972));

    // Jump-ahead optimization stays exact & fast across huge period gaps.
    expect(resolveThemeForPeriod(1_000_000, { "10": 14 })).toBe(themeForPeriod(1_000_000));

    // Out-of-order guard: if 2975 is already locked to 1, locking 2973 to 14 would shift 2974 onto 1.
    expect(checkBountyThemeCooldown(2973, 14, { "2975": 1 }).ok).toBe(false);

    // Pre-existing legacy conflict at 2975 (default 2974 is already 14) must not block unrelated edits on 2973.
    expect(checkBountyThemeCooldown(2973, 2, { "2975": 14 }).ok).toBe(true);
    expect(checkBountyThemeCooldown(2973, null, { "2973": 2, "2975": 14 }).ok).toBe(true);
  });

  it("validates bounty poll options against the 6-week cooldown and suggests eligible slates", () => {
    // Poll closing inside period 2972 targets 2973; closing inside 2973 targets 2974.
    expect(bountyPollTargetPeriod(THU_DEC_17_2026)).toBe(2973);
    expect(bountyPollTargetPeriod(THU_DEC_17_2026 + 7 * 86_400_000)).toBe(2974);

    // For period 2973 with no overrides, indices 7..12 are on cooldown (including idx 12 & idx 9 "bookends").
    const badFull = validateBountyPollOptions([THEMES[0].name, THEMES[12].name], 2973, {});
    expect(badFull.ok).toBe(false);
    const badShort = validateBountyPollOptions([THEMES[0].name, "bookends"], 2973, {});
    expect(badShort.ok).toBe(false);

    // Duplicate theme via full name + short alias is rejected even when eligible.
    const dupAlias = validateBountyPollOptions([THEMES[4].name, "-Y"], 2973, {});
    expect(dupAlias.ok).toBe(false);

    // Eligible themes + custom non-theme label pass.
    expect(validateBountyPollOptions([THEMES[0].name, THEMES[2].name, THEMES[4].name, "Surprise theme"], 2973, {}).ok).toBe(
      true,
    );

    // Suggested slates across all 20 rotation offsets & tight pools never include near-duplicate pairs.
    const slateA = suggestBountyPollSlate(2973, { "2972": 0 }, 4, 0);
    const slateB = suggestBountyPollSlate(2973, { "2972": 0 }, 4, 1);
    expect(slateA).toHaveLength(4);
    expect(new Set(slateA).size).toBe(4);
    expect(slateA).not.toEqual(slateB);
    for (let p = 2973; p < 2993; p++) {
      for (let seed = 0; seed < 4; seed++) {
        const slate = suggestBountyPollSlate(p, {}, 4, seed);
        expect(slate).toHaveLength(4);
        expect(new Set(slate).size).toBe(4);
        for (const idx of slate) {
          expect(checkBountyThemeCooldown(p, idx, {}).ok).toBe(true);
        }
        expect(slate.includes(1) && slate.includes(5)).toBe(false);
        expect(slate.includes(3) && slate.includes(12)).toBe(false);
        expect(slate.includes(6) && slate.includes(13)).toBe(false);
      }
    }
    // Even asking for a large slate never pairs two near-duplicate themes together.
    const largeSlate = suggestBountyPollSlate(2973, {}, 18, 0);
    expect(largeSlate.includes(1) && largeSlate.includes(5)).toBe(false);
    expect(largeSlate.includes(3) && largeSlate.includes(12)).toBe(false);
    expect(largeSlate.includes(6) && largeSlate.includes(13)).toBe(false);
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
