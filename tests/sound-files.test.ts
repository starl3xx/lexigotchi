/**
 * The game's sound files (decisions.md #49 part 4, #123; public/sfx/{mail,roll,ascend,word}/).
 *
 * The build asks only whether `mail/drop.mp3` is there before it offers the Sound switch
 * (next.config.mjs), so a cue whose file is missing would be silent with nothing said. And each
 * file is the take the owner chose by ear: a file swapped by accident would sound across the game
 * before anyone noticed. So every cue has a file, each file is the chosen take, and nothing else
 * sits in any bank folder. A new or changed sound changes this list in the same PR, with his word.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { BANK_CUES, BANKS, CUE_PATHS, CUES, cueUrl, type Cue, type SoundBank } from "@/lib/sound";

const SFX_ROOT = join(__dirname, "..", "public", "sfx");

/** The first 12 hex digits of each chosen take's SHA-256, as decisions.md #49 / #123 record them. */
const TAKES: Record<Cue, string> = {
  // Bank 1: Mail / pack-ripping
  drop: "81d6dda2b38f",
  stamp: "9dd088eb3d7b",
  postmark: "d88493fade0a",
  rustle: "904d9bf8a324",
  tear: "01925566caec",
  hop: "b7b10b6ccc63",
  rare: "c33d90a4e5a2",
  sweep: "7d9d0fab1d3e",
  // Bank 2: Letter Roll / Raise
  roll_start: "8ed5826660ec",
  roll_win: "0c2dea376112",
  roll_miss: "f0d83788f1c3",
  // Bank 3: Word Ascension
  ascend_try: "d020fb91dada",
  ascend_gilded: "522643cc4ef8",
  ascend_holo: "d43c39ad4f51",
  ascend_miss: "51df96332fc7",
  // Bank 4: Spell, Claim & Wake
  tile_place: "ca1d3fa9fe27",
  word_claim: "85d9be415c4a",
  wake: "b5673101d0df",
};

const BANK_CAPS: Record<SoundBank, number> = {
  mail: 150_000,
  roll: 60_000,
  ascend: 120_000,
  word: 60_000,
};

describe("the game's sound files (Banks 1-4)", () => {
  it("every cue has its file, where the game asks for it", () => {
    for (const cue of CUES) {
      const rel = `${CUE_PATHS[cue]}.mp3`;
      expect(cueUrl(cue)).toBe(`/sfx/${rel}`);
      expect(existsSync(join(SFX_ROOT, rel)), rel).toBe(true);
    }
  });

  it("each file is the take the owner chose", () => {
    for (const cue of CUES) {
      const rel = `${CUE_PATHS[cue]}.mp3`;
      const sha = createHash("sha256").update(readFileSync(join(SFX_ROOT, rel))).digest("hex");
      expect(sha.slice(0, 12), rel).toBe(TAKES[cue]);
    }
  });

  it("each bank folder holds only its cues and nothing else", () => {
    expect(readdirSync(SFX_ROOT).sort()).toEqual([...BANKS].sort());
    for (const bank of BANKS) {
      const expected = BANK_CUES[bank].map((c) => `${CUE_PATHS[c].split("/")[1]}.mp3`).sort();
      expect(readdirSync(join(SFX_ROOT, bank)).sort(), bank).toEqual(expected);
    }
  });

  it("each bank stays within its byte budget", () => {
    for (const bank of BANKS) {
      const total = BANK_CUES[bank].reduce(
        (sum, cue) => sum + readFileSync(join(SFX_ROOT, `${CUE_PATHS[cue]}.mp3`)).length,
        0,
      );
      expect(total, bank).toBeLessThan(BANK_CAPS[bank]);
    }
  });
});
