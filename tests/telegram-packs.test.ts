/**
 * The game's Telegram packs (src/lib/telegramPacks.ts, drawn and uploaded by
 * scripts/telegram-stickers.tsx): the plan keeps Telegram's rules, every moving sticker loops, and
 * no sticker shows a dictionary word the owner didn't name (held words are private: decisions.md #97).
 */
import { describe, expect, it } from "vitest";
import { isWord } from "@/lib/dictionary";
import { GAME_ICONS } from "@/lib/gameIcons";
import { CLIP, CLIP_MS, EMOJI, ICONS, OWNER_WORDS, PACKS, RAY_SYMMETRY, STICKERS, TELEGRAM, fileOf, loopRate, packName, pictureCycleMs } from "@/lib/telegramPacks";

describe("the Telegram packs", () => {
  it("fit in a pack and in one first call where they must", () => {
    expect(EMOJI.length).toBeLessThanOrEqual(TELEGRAM.maxEmoji);
    expect(STICKERS.length).toBeLessThanOrEqual(TELEGRAM.maxStickers);
    expect(STICKERS.length).toBeGreaterThan(0);
  });

  it("have every letter in both cases, once, after the two logos", () => {
    expect(EMOJI.slice(0, 2).map((e) => e.kind)).toEqual(["logo", "logo"]);
    const letters = EMOJI.filter((e) => e.kind === "letter").map((e) => (e.kind === "letter" ? (e.upper ? e.char.toUpperCase() : e.char) : ""));
    const alphabet = [..."abcdefghijklmnopqrstuvwxyz"];
    expect(letters).toEqual([...alphabet, ...alphabet.map((c) => c.toUpperCase())]);
  });

  it("end with the game's whole icon set, each opening with an emoji no other item does", () => {
    // after the letters: Telegram keeps a pack's order, and the upload only adds at its end
    expect(EMOJI.slice(-ICONS.length)).toEqual(ICONS);
    expect(EMOJI.slice(2 + 52).every((e) => e.kind === "icon")).toBe(true);
    const tiers = ["Common", "Uncommon", "Rare", "Legendary", "Mythic"].map((t) => `tier-${t}`);
    const marks = ["star", "crown", "twinkle"].map((m) => `mark-${m}`);
    expect(ICONS.map((i) => i.icon).sort()).toEqual([...GAME_ICONS, ...tiers, ...marks].sort());
    // the upload tells by these that the pack is still in our order
    const firsts = ICONS.map((i) => i.emoji[0].replace(/\uFE0F/g, ""));
    const others = EMOJI.filter((e) => e.kind !== "icon").map((e) => e.emoji[0]);
    expect(new Set(firsts).size).toBe(firsts.length);
    expect(firsts.filter((f) => others.includes(f))).toEqual([]);
  });

  it("give each sticker 1 to 20 emoji and at most 20 keywords of 64 characters in all", () => {
    for (const item of [...EMOJI, ...STICKERS]) {
      expect(item.emoji.length).toBeGreaterThanOrEqual(1);
      expect(item.emoji.length).toBeLessThanOrEqual(TELEGRAM.maxEmojiPerSticker);
      expect(item.keywords.length).toBeLessThanOrEqual(20);
      expect(item.keywords.join("").length).toBeLessThanOrEqual(64);
    }
  });

  it("name each file once, even on a file system that ignores case", () => {
    const names = [...EMOJI.map((e) => `emoji/${fileOf(e)}`), ...STICKERS.map((s) => `stickers/${fileOf(s)}`)].map((n) => n.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it("have short names Telegram takes", () => {
    for (const pack of Object.values(PACKS)) {
      const name = packName(pack.name, "lexigotchi_bot");
      expect(name).toMatch(/^[a-z][a-z0-9_]*_by_lexigotchi_bot$/);
      expect(name).not.toMatch(/__/);
      expect(name.length).toBeLessThanOrEqual(TELEGRAM.maxNameLength);
      expect(pack.title.length).toBeLessThanOrEqual(TELEGRAM.maxTitleLength);
    }
    expect(packName("lexigotchi", "Lexigotchi_Bot")).toBe("lexigotchi_by_lexigotchi_bot");
  });

  it("never spell a dictionary word the owner didn't name", () => {
    for (const s of STICKERS) {
      if (s.kind !== "word" || OWNER_WORDS.includes(s.text)) continue;
      expect(isWord(s.text.toLowerCase()), s.text).toBe(false);
    }
  });

  it("make a clip Telegram takes", () => {
    expect(CLIP.fps).toBeLessThanOrEqual(TELEGRAM.maxFps);
    expect(CLIP_MS).toBeLessThan(TELEGRAM.maxVideoMs);
  });

  it("run every one of the rig's loops a whole number of times in the clip, near its own speed", () => {
    // the rig's cycles (tailwind.config.ts `tc-*`): breathe, sigh, sleep, hop, jump, brace, knock, wave, sweat, peek, confetti, zzz, the rays
    for (const [name, ms] of [["tcBreathe", 3600], ["tcSigh", 5200], ["tcSleep", 5600], ["tcHop", 1700], ["tcJump", 750], ["tcBrace", 170], ["tcKnock", 340], ["tcWave", 1700], ["tcSweat", 1500], ["tcPeekOpen", 3200], ["tcConfetti", 1500], ["tcZzz", 2400], ["tcRay", 18000]] as const) {
      const cycle = pictureCycleMs(name, ms);
      const rate = loopRate(cycle);
      const cycles = (CLIP_MS * rate) / cycle;
      expect(Math.abs(cycles - Math.round(cycles)), name).toBeLessThan(1e-9);
      expect(Math.round(cycles), name).toBeGreaterThanOrEqual(1);
      // no loop is run at more than twice or under half its own speed
      expect(rate, name).toBeGreaterThan(0.5);
      expect(rate, name).toBeLessThanOrEqual(2);
    }
    expect(pictureCycleMs("tcRay", 18000)).toBe(18000 / RAY_SYMMETRY);
    expect(pictureCycleMs("tcHop", 1700)).toBe(1700);
  });
});
