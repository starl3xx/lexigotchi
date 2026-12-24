/**
 * The sixteen places, each pinned to the picture the owner approved (lib/cardArt/faces).
 *
 * Over one long review starl3xx locked each of the first nine as a final design (2026-11-28: "lock
 * it in", "is locked!", "is perfect; lock it in"), and then said "ship it!". Five replace the faces
 * the game had (the Stage, the Bookshelf, Spring, the Trophy Case, Outer Space); four are new (the
 * Marquee, the Sea Floor, Night Rooftop, Holidays 2026).
 *
 * A day later he locked seven more, one at a time, each with the words quoted beside its pin
 * (2026-11-29): the Writer's Desk, Bedtime, Winter Hill, the Telephone Wire, the Zen Garden,
 * Synthwave, and the Gondola.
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

// The face audit (decisions.md #129; the owner, 2026-12-05) moved thirteen of these pins. He asked for an audit of
// the faces "for any small design details like this we should fix", picked "Fix: 2, 4, 5, 6, 7, 8, 9, 10, 11, 12,
// 13, 14, 15, 16. Skip: 1, 3", and saw every face before and after on a review page. He approved ten in the second
// round ("B (floor light): as drawn", with only the Bookshelf, the Trophy Case, and the Telephone Wire marked to
// change) and the last three in the third ("Shelves: option 2 (116 and 124 deep). Telephone Wire: looks good.").
// Each moved pin says what changed and keeps the hash it replaced.
const APPROVED: Partial<Record<SceneId, { sha256: string; length: number }>> = {
  stage: { sha256: "05b0412c45e7d26f77dc349e24afa73d7af830d48e483270798e7e92b490761f", length: 106815 },
  // The audit: both rows run under the frame (#16), and the sides are 116 deep to one vanishing point, the shelf's
  // back edge 8 units forward, the wide back panel where it was (call A: "Shelves: option 2 (116 and 124 deep)"; he
  // had found 200 and 160 "way too deep" and asked to keep "the original design of the back wall"). The picture
  // before the audit was 4b030b6788fd9770a787b86e1dd0c6e0fd194a36f96edb6b471d767105bec64e.
  // Both rows in the case's perspective, set back from the shelves' edges, and the top row taller, with the globe's
  // top past the frame (the owner, 2026-12-23: "lock in both and ship them"; decisions.md #145). The picture before
  // that was 14f18db1a48ec447f5e9dc826300aa1e205775c62a0dc9c1cc76940cb0c0c973.
  bookshelf: { sha256: "4795e32246fdef0deb2d44928598e85faf006c24043b36568ccb2fd80157fa7c", length: 133813 },
  // The audit: one grass tuft turns the other way, so its seed head no longer ends on a daisy (#4). The picture
  // before the audit was 8ee7e1ed75cc9a7ffad2d4ce37eb945073af03b39a2f7cc1d89197ed2bb9d819.
  spring: { sha256: "1e710c59f42358a8219ebdd3aa303f98345b1081118449c3db6d268cfa64666f", length: 85964 },
  // The audit: the sides are 124 deep to one vanishing point, the velvet's far edge 8 units forward (call A, option
  // 2), and the wall is a darker green ("I want the green wall to be a darker green"; he picked the middle of
  // three). The picture before the audit was d015b80b11f901a122af9da1044be513a3a19c029e409141eaa80dcb92201fe7.
  // The prizes and their bay in the case's perspective, each prize over the middle of its base (the owner, 2026-12-23:
  // "lock in both and ship them"; decisions.md #145). The picture before that was
  // fb526f784444c331fb8089ac9ac37f7593ff5959a11282100f51ecd4cac82db4.
  trophy: { sha256: "379a7357eb12a664c344ed8c23c4c6b8b67159090f8a66fa2338e6d2ecf455c5", length: 80201 },
  // The Marquee's frame in a truer red (the owner, 2026-11-29, choosing one of three: "N2-A is much better, yeah";
  // decisions.md #82). Three colour uses changed and nothing else, so the length is what it was. The picture he
  // locked on 2026-11-28 was 347e1018d241a2b347461bfdc3cf11501057fc112337903364eb7bcd48e2e84a.
  // The audit: the canopy's bead and reel is centred, drawn as shapes, not a pattern (#15). The picture before the
  // audit was 59d6538cafd66dd85b79916bc3bf1b4d37c1bf69b634a47f26973e1470f7462f.
  marquee: { sha256: "f7f320c334570b1556d252ed5b1d9c8f712b842b7bb38a262d2e4fe5092d9116", length: 55042 },
  space: { sha256: "1687a777630e73bb7cf4d44c00e7df3df9692676773509fe37cfd9d3d8d3a327", length: 31675 },
  // The audit: the starfish is squashed like everything flat on the sand (#10), and the floor light lies in
  // perspective (call B: "as drawn"). The picture before the audit was
  // 2bb6712395e19f1b32ca93b116763c4cf356c004ef135c6a13fcff823e71ce33.
  seafloor: { sha256: "77c4473162c4c1c952d0b3c6361330832a2ddd15323f89651ee84715be98e71e", length: 135071 },
  // The string light's bulbs hang from the wire and turn with it (the owner, 2026-12-05: they "don't meet the wire"
  // and "are all completely horizontal, rather than tracking the arc of the wire"; decisions.md #125). Only the
  // lamps changed, and he approved it the same day ("gondola and rooftop look good"). The picture locked on 2026-11-28
  // was 019df0bcc4420b8c85e1a546a12a72237d7c3a435eb86c498f6619a37d67a1b0.
  // The audit: the fire-escape stairs reach each landing's floor (#9), and the floor light lies in perspective (call
  // B: "as drawn"). The picture before the audit was
  // 7444a34c9bf34fbe0075911c33730f5ad79be5af38ddf4f445b5eeca48ee3b98.
  rooftop: { sha256: "e4d09dd3f02a65ca299d2638eef74f9887f9c5801ef691a0f8ee491a6d12ecff", length: 52327 },
  // The audit: the right stocking keeps its shade on the right (#7), and the mantel's bead and reel is centred,
  // drawn as shapes (#14). The picture before the audit was
  // d6bba33dd967ca6eda60a165db56080a2b58cdf73f4f1043281047c3071fee65.
  holidays2026: { sha256: "6101f749ae77158ff6f4e9826a01edb614465bba8494a25646a7727538f540a5", length: 153684 },
  // "Much better! Lock in New Year 2027 (that's the name we'll use)" (2026-12-23, of its second version)
  // Its posts seen from the eye's height: "same would go for the New Year version as well, right" (the same
  // day). The picture before was f8ba7ada14c8a56c0c6bd07b41aa92ac05b38637551b694fc86e711146d94520.
  newyear2027: { sha256: "fd52a73ad71a117abd5975f43081f1a6290c6a562ec692d42f295fedbe29ac43", length: 103012 },
  // The seven of 2026-11-29, each as he locked it that day, in his words.
  // "N6-C! Lock it in!" (N6-C was the petrol blue wall, one of three walls he was shown in place of the green.)
  // The audit: the inkwell's collar is as wide as its mouth (#12). The picture before the audit was
  // cde313ffb6dfe387d8dd8c3f1a7af93dfc4421273920dcdc373cf4b9ed154b5c.
  writersdesk: { sha256: "c6fd982c7a32b3db8c8a9c60dc6f69b1dc8cbbb584630a1c849c8a4739892c57", length: 90649 },
  // "Bedtime is great; lock it in!"
  // The audit: the book stands 4 units in from the table's edge (#13). The picture before the audit was
  // a8cc4cfd4bb695a6d86b0a4144eb7cc306be055d597a3588f80918533ec1b821.
  bedtime: { sha256: "1636d14c8b3c2321c649f1b0fa534fde281129866a92e682dc8578d7dd9c4186", length: 110826 },
  // "winter hill is literally perfect; lock it in"
  // The audit: the far pine is 14 units shorter, its tip off the peak (#5), and the fox track starts at the crest
  // with each print level (#11). The picture before the audit was
  // 4859835354bb29b5f0d7ea352d0fb7eb4e1c56ab46ef112add2e4e26dba6060a.
  winterhill: { sha256: "a961bfdbc4ace842376b4c3b8be874b61f6e9edca4e98d657f196f47dbe1c7f0", length: 94895 },
  // "Zen garden is SO GOOD. Lock it in"
  // The audit: the pagoda stands 3 units lower, on the ridge (#6). The picture before the audit was
  // dde87b8b6a95427502ac8264f0c93d8164ccc0035d116160c0dd3bcecc9f4025.
  zengarden: { sha256: "ffa19760f393fa7177ae726e33731649c29782f7f211bb41cf2ffa29cb7644ac", length: 100381 },
  // "synthwave is good; lock it in"
  // The audit: the lit fronds are darker than the sky (#8). The picture before the audit was
  // 6b7da46e92ecfb7594097e5b0f553c36d2f38876ab14cbf60c1e6219e0305e47.
  synthwave: { sha256: "bca011cda134c00efb44e1152cf57701380452122c8b64d45b2f33392010cd9a", length: 80863 },
  // "omfg telephone wire is PERFECT... lock it in"
  // The audit: the two outer birds sit 8 to 9 units in, so their tails clear the arms (#2). The wires are main's:
  // "The original one is fine, tbh, just move the birds a little bit like you suggested. The wires were fine." The
  // picture before the audit was ca74feb65b8c542bfa76e3195e68569921a4ecb2156d67a6e12eed604774429f.
  telephonewire: { sha256: "2f48e877c17a3bdada800b70c276971c397910846e9aaafe3ef436d52cb834aa", length: 60406 },
  // "Gondola is G2g... lock it in!" Then its two poles moved behind the boat (the owner, 2026-12-05: "I want the
  // poles in the Gondola face to be in the background (behind the boat, closer to the sidewalk)"; decisions.md
  // #125). Only the poles changed, and he approved it the same day ("gondola and rooftop look good"). The picture
  // locked on 2026-11-29 was
  // bf028632489bab431410f1ed6d7a1d4308204505e78b79f44d792ec08fe06662.
  // Then details, before its release: "ship gondola version 4" (2026-12-23). The picture before was
  // e488e404ec5da5bcba7f96cc166c275dd5d759ac243b3966ad0005cdb180160a.
  gondola: { sha256: "b639f1fb8ba5dcbb4e2cb63c74f8d849df7585d4c91eca455b08ecc21f68043b", length: 86910 },
  // "harbor sunset v3 is beautiful; lock it in" (2026-12-23)
  harborsunset: { sha256: "1e5cb5687f057cb40f53effb88e40d02a8097c314220bd25e46346f22ce05c81", length: 71713 },
};

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

describe("the eighteen places are the pictures the owner approved", () => {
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
    expect(Object.keys(APPROVED)).toHaveLength(18);
  });

  it("is the same picture for every rarity, so one pin holds a place whatever word stands on it", () => {
    for (const id of Object.keys(APPROVED) as SceneId[]) for (const tier of TIERS) expect(sha256(cardArt(id, tier.name)), `${id}, ${tier.name}`).toBe(APPROVED[id]!.sha256);
  });
});
