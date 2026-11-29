/**
 * The nine places, each pinned to the picture the owner approved (lib/cardArt/faces).
 *
 * Over one long review starl3xx locked each of these as a final design (2026-11-28: "lock it in",
 * "is locked!", "is perfect; lock it in"), and then said "ship it!". Five replace the faces the
 * game had (the Stage, the Bookshelf, Spring, the Trophy Case, Outer Space); four are new (the
 * Marquee, the Sea Floor, Night Rooftop, Holidays 2026).
 *
 * Each pin is the SHA-256, and the length, of `cardArt(id, "Rare")` as he approved it: the whole
 * picture, character for character. So nothing in a drawing can be tidied, rounded, reordered, or
 * "improved" without this test failing.
 *
 * **A drawing changes only with the owner's word, and then its pin changes in the same commit.**
 * Never change a pin to make this test pass. If it fails and nobody meant to change a drawing,
 * the drawing is what is wrong: write the old and the new markup to two files and diff them.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { TIERS } from "@/lib/economy";
import { cardArt, RARITY_FACES } from "@/lib/cardArt/scenes";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";

const APPROVED: Partial<Record<SceneId, { sha256: string; length: number }>> = {
  stage: { sha256: "05b0412c45e7d26f77dc349e24afa73d7af830d48e483270798e7e92b490761f", length: 106815 },
  bookshelf: { sha256: "4b030b6788fd9770a787b86e1dd0c6e0fd194a36f96edb6b471d767105bec64e", length: 72821 },
  spring: { sha256: "8ee7e1ed75cc9a7ffad2d4ce37eb945073af03b39a2f7cc1d89197ed2bb9d819", length: 85963 },
  trophy: { sha256: "d015b80b11f901a122af9da1044be513a3a19c029e409141eaa80dcb92201fe7", length: 75348 },
  // The Marquee's frame in a truer red (the owner, 2026-11-29, choosing one of three: "N2-A is much better, yeah";
  // decisions.md #82). Three colour uses changed and nothing else, so the length is what it was. The picture he
  // locked on 2026-11-28 was 347e1018d241a2b347461bfdc3cf11501057fc112337903364eb7bcd48e2e84a.
  marquee: { sha256: "59d6538cafd66dd85b79916bc3bf1b4d37c1bf69b634a47f26973e1470f7462f", length: 51259 },
  space: { sha256: "1687a777630e73bb7cf4d44c00e7df3df9692676773509fe37cfd9d3d8d3a327", length: 31675 },
  seafloor: { sha256: "2bb6712395e19f1b32ca93b116763c4cf356c004ef135c6a13fcff823e71ce33", length: 133963 },
  rooftop: { sha256: "019df0bcc4420b8c85e1a546a12a72237d7c3a435eb86c498f6619a37d67a1b0", length: 51716 },
  holidays2026: { sha256: "d6bba33dd967ca6eda60a165db56080a2b58cdf73f4f1043281047c3071fee65", length: 150268 },
};

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

describe("the nine places are the pictures the owner approved", () => {
  for (const [id, want] of Object.entries(APPROVED) as [SceneId, { sha256: string; length: number }][]) {
    it(`${id} is its approved drawing, character for character`, () => {
      const art = cardArt(id, "Rare");
      // the length first: when a drawing has changed, it says by how much before the hash says "different"
      expect(art.length, `${id}'s markup length`).toBe(want.length);
      expect(sha256(art), `${id}'s fingerprint`).toBe(want.sha256);
    });
  }

  it("pins every face that is a place, and only those: the two stock faces are printed in the word's rarity", () => {
    expect(Object.keys(APPROVED).sort()).toEqual(SCENE_IDS.filter((id) => !RARITY_FACES.has(id)).sort());
    expect(Object.keys(APPROVED)).toHaveLength(9);
  });

  it("is the same picture for every rarity, so one pin holds a place whatever word stands on it", () => {
    for (const id of Object.keys(APPROVED) as SceneId[]) for (const tier of TIERS) expect(sha256(cardArt(id, tier.name)), `${id}, ${tier.name}`).toBe(APPROVED[id]!.sha256);
  });
});
