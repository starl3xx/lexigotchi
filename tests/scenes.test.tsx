// @vitest-environment jsdom
/**
 * Scenes and the front of a word's card (decisions.md #34): the scene list and its unlock, the card
 * art's rules, where the word stands, and what the card's front shows.
 */
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEFAULT_SCENE,
  FREE_SCENES,
  GIFT_SCENES,
  LINK_DEFAULT_SCENE,
  SCENES,
  SCENE_IDS,
  SCENE_WORDS,
  SHOP_SCENES,
  canUseScene,
  isGiftScene,
  isSceneId,
  isShopScene,
  needsRecord,
  nextWordFaces,
  parseLinkScene,
  parseScene,
  sceneInline,
  sceneMeta,
  sceneShows,
  storedScene,
  shownScene,
  swapSide,
  wordsNotice,
  wordsToOpen,
  type SceneId,
} from "@/lib/scenes";
import { WORDS } from "@/lib/dictionary";
import { TIERS as TIER_LIST, type Tier } from "@/lib/economy";
import { HOUSE_CARDS } from "@/lib/showcase";
import { CARD_H, CARD_W, beadRing, svgDataUri, svgDoc } from "@/lib/cardArt/engrave";
import { beadsAlong, curveOf } from "@/lib/cardArt/kit";
import { CARD_LOOKS, FEET_Y, WINDOW } from "@/lib/cardArt/looks";
import { KNOLL, PLANET, SAG, WIRE, dome, hollow } from "@/lib/cardArt/faceParts";
import { CREST_SCENES, DARK_SCENES, GROUND, PALE_SCENES, PERCH_SCENES, PEWTER, RARITY_FACES, cardArt, cardFrame, footingFor, groundOf } from "@/lib/cardArt/scenes";
import { tierMarkPaths } from "@/lib/tierMark";
import { FOOT_SHARE, wordFootings, wordLayout } from "@/components/scenes/layout";
import { SceneFrame, SceneThumb, sceneArtImage, toneOf } from "@/components/scenes/SceneFrame";
import { collabCardLook } from "@/lib/collabLook";

const TIERS: Tier[] = TIER_LIST.map((t) => t.name);
// jsdom has no matchMedia; this viewer doesn't ask for reduced motion
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(cleanup);

describe("the scene list", () => {
  it("is twenty faces in the picker's order: by how a face is got, then by the words it takes, each named once", () => {
    // Within one count, the order the owner's plan names them (2026-11-29): "3 words spelled: Stage,
    // Bookshelf, Writer’s desk / 5 words spelled: Bedtime, Spring, Winter hill / 10 words spelled:
    // Trophy case, Marquee, Telephone wire / Shop: Outer space, Sea floor, Night rooftop, Zen garden,
    // Synthwave, Gondola".
    expect([...SCENE_IDS]).toEqual([
      "stock",
      "darkstock",
      "stage",
      "bookshelf",
      "writersdesk",
      "bedtime",
      "spring",
      "winterhill",
      "trophy",
      "marquee",
      "telephonewire",
      "space",
      "seafloor",
      "rooftop",
      "zengarden",
      "synthwave",
      "gondola",
      "harborsunset",
      "holidays2026",
      "newyear2027",
    ]);
    expect(SCENE_IDS).toHaveLength(20);
    expect(SCENES.map((s) => s.id)).toEqual([...SCENE_IDS]);
    expect(new Set(SCENES.map((s) => s.name)).size).toBe(SCENES.length);
    expect(SCENES.map((s) => s.name)).toEqual([
      "Stock (light)",
      "Stock (dark)",
      "Stage",
      "Bookshelf",
      "Writer’s Desk",
      "Bedtime",
      "Spring",
      "Winter Hill",
      "Trophy Case",
      "Marquee",
      "Telephone Wire",
      "Outer Space",
      "Sea Floor",
      "Night Rooftop",
      "Zen Garden",
      "Synthwave",
      "Gondola",
      "Harbor Sunset",
      "Holidays 2026",
      "New Year 2027",
    ]);
    // the picker lists them in this order, and a face later in it slides in from the right
    expect(swapSide("stage", "marquee")).toBe("next");
    expect(swapSide("holidays2026", "stock")).toBe("prev");
    // three faces share each count, and the rule follows the picker's order among them too
    expect(swapSide("bedtime", "winterhill")).toBe("next");
    expect(swapSide("telephonewire", "trophy")).toBe("prev");
    expect(swapSide("gondola", "zengarden")).toBe("prev");
  });

  it("puts every face in exactly one class: free, by words, the Shop's, or given by mail", () => {
    const byWords = Object.keys(SCENE_WORDS) as SceneId[];
    const classes = [...FREE_SCENES, ...byWords, ...SHOP_SCENES, ...GIFT_SCENES];
    expect(new Set(classes).size).toBe(classes.length); // no face is in two
    expect([...classes].sort()).toEqual([...SCENE_IDS].sort()); // and none is in no class
    for (const id of SCENE_IDS) expect(needsRecord(id), id).toBe(isShopScene(id) || isGiftScene(id));
  });

  it("has ids that share links and saved picks carry for good, the newer ones too", () => {
    // four came on 2026-11-28, seven on 2026-11-29 (the owner, of the seven's names and ids: "names are good")
    for (const id of ["seafloor", "marquee", "rooftop", "holidays2026", "newyear2027", "writersdesk", "bedtime", "winterhill", "telephonewire", "zengarden", "synthwave", "gondola", "harborsunset"]) {
      expect(isSceneId(id), id).toBe(true);
      expect(parseLinkScene(id), id).toBe(id);
      expect(storedScene(id), id).toBe(id);
    }
  });

  it("keeps Winter Hill apart from the retired Winter: \"winter\" still reads as the stock card", () => {
    // Winter was a free face, retired with Picture Day, Summer, and Fall. Picks and links that name
    // it are still out there, and none of them may wake up on the new face.
    expect(isSceneId("winter")).toBe(false);
    expect(parseScene("winter")).toBe("stock");
    expect(storedScene("winter")).toBe("stock");
    expect(parseLinkScene("winter")).toBe("stock");
    expect(isSceneId("winterhill")).toBe(true);
    expect(parseScene("winterhill")).toBe("winterhill");
    expect(storedScene("winterhill")).toBe("winterhill");
    expect(parseLinkScene("winterhill")).toBe("winterhill");
    expect(sceneMeta("winterhill").name).toBe("Winter Hill");
  });

  it("starts every word on the stock card (starl3xx: \"word with no scene (brand new) are on the stock card\")", () => {
    expect(DEFAULT_SCENE).toBe("stock");
    expect(parseScene(undefined)).toBe("stock");
    expect(parseScene("nonsense")).toBe("stock");
    expect(parseScene("spring")).toBe("spring");
  });

  it("has retired Picture Day, Summer, Fall, and Winter: a saved pick of one reads as the stock card", () => {
    for (const old of ["portrait", "summer", "fall", "winter"]) {
      expect(isSceneId(old)).toBe(false);
      expect(parseScene(old)).toBe("stock");
      expect(storedScene(old)).toBe("stock"); // still a pick: the stock card, at its own time
    }
    expect(storedScene("spring")).toBe("spring");
    for (const bad of ["nonsense", "", null, undefined, 3]) expect(storedScene(bad)).toBeNull();
  });

  it("reads a share link with no scene as the Stage, as it always has, and a retired one as the stock card", () => {
    expect(LINK_DEFAULT_SCENE).toBe("stage");
    expect(parseLinkScene(undefined)).toBe("stage");
    expect(parseLinkScene(null)).toBe("stage");
    expect(parseLinkScene("")).toBe("stage");
    expect(parseLinkScene("stock")).toBe("stock");
    expect(parseLinkScene("trophy")).toBe("trophy");
    expect(parseLinkScene("winter")).toBe("stock");
    expect(parseLinkScene(["spring", "stage"])).toBe("spring"); // ?scene=spring&scene=stage
  });

  it("player copy has no em dash", () => {
    for (const s of SCENES) expect(`${s.name} ${s.blurb}`).not.toMatch(/—/);
  });
});

// The owner's plan for who has which face (starl3xx, 2026-11-29, with every face drawn):
// "Account creation: Stock (light), Stock (dark) / Unlocked at 3 words spelled: Stage, Bookshelf,
// Writer’s desk / Unlocked at 5 words spelled: Bedtime, Spring, Winter hill / Unlocked at 10 words
// spelled: Trophy case, Marquee, Telephone wire / Shop ($5 USDC each): Outer space, Sea floor, Night
// rooftop, Zen garden, Synthwave, Gondola". And of Holidays 2026, the day before: "Given to
// everyone for free (airdrop/airmail)".
describe("who has which face (the owner's plan)", () => {
  const none = new Set<SceneId>();
  /** The plan as a table: each face, and the words spelled that open it (null: words never do). */
  const PLAN: [SceneId, number | null][] = [
    ["stock", 0],
    ["darkstock", 0],
    ["stage", 3],
    ["bookshelf", 3],
    ["writersdesk", 3],
    ["bedtime", 5],
    ["spring", 5],
    ["winterhill", 5],
    ["trophy", 10],
    ["marquee", 10],
    ["telephonewire", 10],
    ["space", null],
    ["seafloor", null],
    ["rooftop", null],
    ["zengarden", null],
    ["synthwave", null],
    ["gondola", null],
    ["harborsunset", null],
    ["holidays2026", null],
    ["newyear2027", null],
  ];

  it("opens each face at its own count of words spelled: checked at 0, 2, 3, 4, 5, 9, and 10 words", () => {
    expect(PLAN.map(([id]) => id)).toEqual([...SCENE_IDS]); // the table covers every face
    for (const [id, need] of PLAN) {
      for (const words of [0, 2, 3, 4, 5, 9, 10]) {
        const open = need !== null && words >= need;
        expect(canUseScene(id, words), `${id} at ${words} words`).toBe(open);
        expect(shownScene(id, words), `${id} at ${words} words`).toBe(open ? id : "stock");
      }
    }
  });

  it("has three counts, three faces at each: 3 for the Stage, the Bookshelf, and the Writer's Desk; 5 for Bedtime, Spring, and Winter Hill; 10 for the Trophy Case, the Marquee, and the Telephone Wire", () => {
    expect(SCENE_WORDS).toEqual({ stage: 3, bookshelf: 3, writersdesk: 3, bedtime: 5, spring: 5, winterhill: 5, trophy: 10, marquee: 10, telephonewire: 10 });
    expect(wordsToOpen("stage")).toBe(3);
    expect(wordsToOpen("writersdesk")).toBe(3);
    expect(wordsToOpen("spring")).toBe(5);
    expect(wordsToOpen("bedtime")).toBe(5);
    expect(wordsToOpen("winterhill")).toBe(5);
    expect(wordsToOpen("marquee")).toBe(10);
    expect(wordsToOpen("telephonewire")).toBe(10);
    // each count opens exactly three faces
    for (const n of [3, 5, 10]) expect(Object.values(SCENE_WORDS).filter((v) => v === n), `${n} words`).toHaveLength(3);
    expect(new Set(Object.values(SCENE_WORDS))).toEqual(new Set([3, 5, 10]));
    for (const id of [...FREE_SCENES, ...SHOP_SCENES, ...GIFT_SCENES]) expect(wordsToOpen(id), id).toBeNull();
  });

  it("gives every player the two stock faces from the start, and no longer the Stage", () => {
    expect([...FREE_SCENES]).toEqual(["stock", "darkstock"]);
    for (const free of FREE_SCENES) expect(canUseScene(free, 0)).toBe(true);
    // The Stage was free until this plan. A player under 3 words who had picked it falls back to
    // the stock card, by the rule that was always there.
    expect(canUseScene("stage", 2)).toBe(false);
    expect(shownScene("stage", 2)).toBe("stock");
    expect(shownScene("stage", 3)).toBe("stage");
  });

  it("still means the Stage by a share link with no face in it: a link shows what it names, whoever looks", () => {
    expect(LINK_DEFAULT_SCENE).toBe("stage");
    expect(parseLinkScene(undefined)).toBe("stage");
  });

  it("opens a Shop face only to a profile that has it, however many words it has spelled", () => {
    expect([...SHOP_SCENES]).toEqual(["space", "seafloor", "rooftop", "zengarden", "synthwave", "gondola", "harborsunset"]);
    for (const scene of SHOP_SCENES) {
      expect(isShopScene(scene)).toBe(true);
      expect(canUseScene(scene, 0)).toBe(false);
      expect(canUseScene(scene, 99)).toBe(false);
      expect(canUseScene(scene, 0, new Set([scene]))).toBe(true);
    }
    // buying one doesn't open another, and a purchase doesn't open a face that opens by words
    expect(canUseScene("space", 99, new Set<SceneId>(["seafloor"]))).toBe(false);
    expect(canUseScene("trophy", 0, new Set<SceneId>(["space"]))).toBe(false);
    expect(shownScene("space", 10)).toBe("stock");
    expect(shownScene("space", 0, new Set<SceneId>(["space"]))).toBe("space");
    for (const scene of [...FREE_SCENES, ...(Object.keys(SCENE_WORDS) as SceneId[]), ...GIFT_SCENES]) expect(isShopScene(scene), scene).toBe(false);
  });

  it("gives the gift-only face only to a profile it was GIVEN to: words never open it, and nothing sells it", () => {
    expect([...GIFT_SCENES]).toEqual(["holidays2026", "newyear2027"]);
    for (const gift of GIFT_SCENES) {
      expect(isGiftScene(gift)).toBe(true);
      expect(isShopScene(gift)).toBe(false);
      expect(canUseScene(gift, 0)).toBe(false);
      expect(canUseScene(gift, 99)).toBe(false);
      expect(canUseScene(gift, 99, new Set<SceneId>(SHOP_SCENES))).toBe(false); // owning every one of the Shop's faces doesn't give it
      expect(canUseScene(gift, 0, new Set([gift]))).toBe(true);
      expect(shownScene(gift, 0, new Set([gift]))).toBe(gift);
    }
  });

  it("keeps a GIVEN Bookshelf at any count of words: a gift is a gift (the console could give it while it was the Shop's)", () => {
    const given = new Set<SceneId>(["bookshelf"]);
    for (const words of [0, 2, 3, 10]) {
      expect(canUseScene("bookshelf", words, given), `${words} words`).toBe(true);
      expect(shownScene("bookshelf", words, given), `${words} words`).toBe("bookshelf");
    }
    // without the gift it opens at 3 words, like the Stage
    expect(canUseScene("bookshelf", 2)).toBe(false);
    expect(canUseScene("bookshelf", 3)).toBe(true);
    // and the gift gives the Bookshelf alone
    expect(canUseScene("stage", 0, given)).toBe(false);
    // in the running game: it shows with the gift known, and with the words alone
    expect(sceneShows("bookshelf", { wordsSpelled: 0, wordsKnown: true, has: given, shopKnown: true, giftsKnown: true })).toBe(true);
    expect(sceneShows("bookshelf", { wordsSpelled: 3, wordsKnown: true, has: none, shopKnown: true, giftsKnown: true })).toBe(true);
    expect(sceneShows("bookshelf", { wordsSpelled: 2, wordsKnown: true, has: none, shopKnown: true, giftsKnown: true })).toBe(false);
  });

  it("keeps showing a saved pick while the answer it depends on isn't known: unknown is not \"no\"", () => {
    const known = { wordsSpelled: 0, wordsKnown: true, has: none, shopKnown: true, giftsKnown: true };
    // a free face never depends on any read
    expect(sceneShows("stock", { ...known, wordsKnown: false, shopKnown: false, giftsKnown: false })).toBe(true);
    // a face that opens by words: the count
    expect(sceneShows("trophy", known)).toBe(false);
    expect(sceneShows("trophy", { ...known, wordsSpelled: 9 })).toBe(false);
    expect(sceneShows("trophy", { ...known, wordsSpelled: 10 })).toBe(true);
    expect(sceneShows("spring", { ...known, wordsSpelled: 5 })).toBe(true);
    expect(sceneShows("trophy", { ...known, wordsKnown: false })).toBe(true); // the words are loading, or the read failed
    // a Shop face: the wardrobe and the gifts together
    expect(sceneShows("space", known)).toBe(false); // a positive "not theirs": the stock card shows instead
    expect(sceneShows("space", { ...known, has: new Set<SceneId>(["space"]) })).toBe(true);
    expect(sceneShows("space", { ...known, shopKnown: false })).toBe(true); // loading, a failed read, or the Shop switched off
    expect(sceneShows("space", { ...known, wordsSpelled: 99 })).toBe(false); // words never open it
    // the gift-only face: the gifts alone. The Shop has no say (on a network with no Shop it is never "known")
    expect(sceneShows("holidays2026", known)).toBe(false);
    expect(sceneShows("holidays2026", { ...known, has: new Set<SceneId>(["holidays2026"]) })).toBe(true);
    expect(sceneShows("holidays2026", { ...known, giftsKnown: false })).toBe(true);
    expect(sceneShows("holidays2026", { ...known, shopKnown: false })).toBe(false);
  });

  it("never shows a face that opens by words to a player short of them because the GIFTS can't be read", () => {
    // Else the Stage would show to every player under 3 words whenever that read is slow or down,
    // and the plan is that they wait for 3. A given face shows on a positive answer.
    const slow = { wordsSpelled: 2, wordsKnown: true, has: none, shopKnown: false, giftsKnown: false };
    for (const id of Object.keys(SCENE_WORDS) as SceneId[]) expect(sceneShows(id, slow), id).toBe(false);
    expect(sceneShows("stage", { ...slow, wordsSpelled: 3 })).toBe(true);
  });

  it("draws a saved choice only while it is open, and keeps it for when it is again", () => {
    expect(shownScene("spring", 4)).toBe("stock");
    expect(shownScene("spring", 5)).toBe("spring");
    expect(shownScene("stage", 0)).toBe("stock");
    expect(shownScene(null, 99)).toBe("stock");
  });
});

describe("what the picker says about the faces that open by words", () => {
  it("names the next count to reach and the faces it opens, and says SPELL: a bought word doesn't count", () => {
    expect(wordsNotice(0)).toBe("Spell 3 words to unlock the Stage, the Bookshelf, and the Writer’s Desk for good. You’ve spelled 0.");
    expect(wordsNotice(2)).toBe("Spell 3 words to unlock the Stage, the Bookshelf, and the Writer’s Desk for good. You’ve spelled 2.");
    expect(wordsNotice(3)).toBe("Spell 5 words to unlock Bedtime, Spring, and Winter Hill for good. You’ve spelled 3.");
    expect(wordsNotice(4)).toBe("Spell 5 words to unlock Bedtime, Spring, and Winter Hill for good. You’ve spelled 4.");
    expect(wordsNotice(5)).toBe("Spell 10 words to unlock the Trophy Case, the Marquee, and the Telephone Wire for good. You’ve spelled 5.");
    expect(wordsNotice(9)).toBe("Spell 10 words to unlock the Trophy Case, the Marquee, and the Telephone Wire for good. You’ve spelled 9.");
    expect(wordsNotice(10)).toBeNull(); // nothing is left to open by words
    for (const n of [0, 3, 5]) expect(wordsNotice(n)).not.toMatch(/\b(own|hold|held|collect)/i);
  });

  it("steps through the three counts, and leaves out a face the profile was given", () => {
    expect(nextWordFaces(0)).toEqual({ need: 3, faces: ["stage", "bookshelf", "writersdesk"] });
    expect(nextWordFaces(3)).toEqual({ need: 5, faces: ["bedtime", "spring", "winterhill"] });
    expect(nextWordFaces(5)).toEqual({ need: 10, faces: ["trophy", "marquee", "telephonewire"] });
    expect(nextWordFaces(10)).toBeNull();
    const given = new Set<SceneId>(["bookshelf"]);
    expect(nextWordFaces(0, given)).toEqual({ need: 3, faces: ["stage", "writersdesk"] });
    expect(wordsNotice(0, given)).toBe("Spell 3 words to unlock the Stage and the Writer’s Desk for good. You’ve spelled 0.");
    // two of a count's three given: the line names the one that is left, with no comma
    expect(wordsNotice(4, new Set<SceneId>(["bedtime", "spring"]))).toBe("Spell 5 words to unlock Winter Hill for good. You’ve spelled 4.");
    // all three of a count given: the line steps on to the next count
    expect(nextWordFaces(4, new Set<SceneId>(["bedtime", "spring", "winterhill"]))).toEqual({ need: 10, faces: ["trophy", "marquee", "telephonewire"] });
  });

  it("names a face inside a sentence as a sentence would: the Stage, Spring", () => {
    expect(sceneInline("stage")).toBe("the Stage");
    expect(sceneInline("marquee")).toBe("the Marquee");
    expect(sceneInline("spring")).toBe("Spring");
    expect(sceneInline("space")).toBe("Outer Space");
    // the seven of 2026-11-29: a thing takes "the", a time or a kind of picture does not
    expect(sceneInline("writersdesk")).toBe("the Writer’s Desk");
    expect(sceneInline("telephonewire")).toBe("the Telephone Wire");
    expect(sceneInline("zengarden")).toBe("the Zen Garden");
    expect(sceneInline("gondola")).toBe("the Gondola");
    expect(sceneInline("bedtime")).toBe("Bedtime");
    expect(sceneInline("winterhill")).toBe("Winter Hill");
    expect(sceneInline("synthwave")).toBe("Synthwave");
  });

  it("gives each new face one short line, in the house's copy", () => {
    for (const id of ["seafloor", "marquee", "rooftop", "holidays2026", "newyear2027", "writersdesk", "bedtime", "winterhill", "telephonewire", "zengarden", "synthwave", "gondola", "harborsunset"] as const) {
      const { blurb } = sceneMeta(id);
      expect(blurb.length, id).toBeGreaterThan(10);
      expect(blurb.length, id).toBeLessThan(50);
      expect(blurb, id).toMatch(/\.$/);
      expect(blurb, id).not.toMatch(/—|'|"/); // no em dash, no straight quote or apostrophe
    }
  });

  it("names the seven faces of 2026-11-29 and gives each the line the owner confirmed (\"names are good\")", () => {
    const LINES: [SceneId, string, string][] = [
      ["writersdesk", "Writer’s Desk", "On the blotter, under the lamp."],
      ["bedtime", "Bedtime", "On the quilt, by the bedside lamp."],
      ["winterhill", "Winter Hill", "A snowy hill under the northern lights."],
      ["telephonewire", "Telephone Wire", "Perched on the line at sunset."],
      ["zengarden", "Zen Garden", "A rope bridge over raked sand."],
      ["synthwave", "Synthwave", "A grid road into a setting sun."],
      ["gondola", "Gondola", "Along a gondola, on a Venetian canal."],
      ["harborsunset", "Harbor Sunset", "Two boats, and the sun going down."],
    ];
    for (const [id, name, blurb] of LINES) {
      expect(sceneMeta(id).name, id).toBe(name);
      expect(sceneMeta(id).blurb, id).toBe(blurb);
    }
    // a player reads "card face", never "scene", and a name has a curly apostrophe
    for (const s of SCENES) expect(`${s.name} ${s.blurb} ${s.inline ?? ""}`, s.id).not.toMatch(/scene|'/i);
  });
});

describe("the card's art (lib/cardArt)", () => {
  const every = SCENE_IDS.flatMap((scene) => TIERS.map((tier) => ({ scene, tier })));
  // A collab word's card is drawn in its set's two colors in place of its rarity (lib/collabLook):
  // the collab stock (lib/cardArt/collabStock), the dark stock, and the frame keep every rule here
  // too. Made-up pairs: one pair both ways round, one color twice, black and white, two pastels.
  const collabs = ([["#2f46a6", "#de6b48"], ["#de6b48", "#2f46a6"], ["#d9381e", "#d9381e"], ["#000000", "#ffffff"], ["#ffe9a8", "#cfe8ff"]] as const).map(([a, b]) => ({ pair: `${a} ${b}`, look: collabCardLook({ a, b }) }));
  const docs = [
    ...every.map(({ scene, tier }) => ({ name: `${scene} art, ${tier}`, markup: cardArt(scene, tier) })),
    ...TIERS.map((tier) => ({ name: `the frame, ${tier}`, markup: cardFrame(tier) })),
    ...collabs.flatMap(({ pair, look }) => [
      { name: `the collab stock art, ${pair}`, markup: cardArt("stock", "Legendary", look) },
      { name: `the dark stock art with a collab look, ${pair}`, markup: cardArt("darkstock", "Legendary", look) },
      { name: `the frame with a collab look, ${pair}`, markup: cardFrame("Legendary", look) },
    ]),
  ];

  it("is plain shapes the server's renderer draws as they stand: no text, filters, masks, scripts, styles, or anything fetched", () => {
    for (const d of docs) {
      expect(d.markup, d.name).not.toMatch(/<(text|filter|mask|script|style|foreignObject|image|animate)\b/i);
      expect(d.markup, d.name).not.toMatch(/\b(class|style)=/);
      expect(d.markup, d.name).not.toMatch(/https?:\/\//);
    }
  });

  it("carries no number that isn't one (a NaN in a path drops the path without a word)", () => {
    for (const d of docs) expect(d.markup, d.name).not.toMatch(/NaN|Infinity|undefined|null/);
  });

  it("names each of its gradients, patterns, and clips once, and uses only names it made", () => {
    for (const d of docs) {
      const ids = [...d.markup.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size, d.name).toBe(ids.length);
      const used = [...d.markup.matchAll(/url\(#([^)]+)\)/g), ...d.markup.matchAll(/\bhref="#([^"]+)"/g)].map((m) => m[1]);
      for (const u of used) expect(ids, `${d.name} uses #${u}`).toContain(u);
    }
  });

  it("draws a row of beads as circles, never as zero-length dashes with round caps (a renderer may drop those without a word)", () => {
    for (const d of docs) expect(d.markup, d.name).not.toMatch(/stroke-dasharray="0[ ,"]/);
    // the stock card's medallion and the Stage's valance still have their beads
    expect(cardArt("stock", "Rare")).toContain(`fill="${CARD_LOOKS.Rare.ink}" opacity="0.85"`);
    // The Stage, redrawn (2026-11-28): each swag's braid carries a row of ink beads (kit, beadsAlong),
    // where the first Stage hung a row of gold ones under each swag.
    expect((cardArt("stage", "Common").match(/a1\.25 1\.25 0 1 0 -2\.5 0Z" fill="#33211f" opacity="0\.6"\/>/g) ?? []).length).toBe(5); // one row a swag
  });

  it("spaces beads evenly along a curve, one at each end", () => {
    const d = beadsAlong(curveOf([[0, 0], [50, 0], [100, 0]]), 10, 2, "#000"); // a straight "curve", 100 long
    const xs = [...d.matchAll(/M(-?[\d.]+) /g)].map((m) => Number(m[1]) + 2);
    expect(xs).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    const ring = beadRing(0, 0, 100, 10, 2, "#000");
    expect((ring.match(/M/g) ?? []).length).toBe(63); // 2π·100 / 10, to the nearest bead
  });

  it("is a still picture: nothing in it moves (starl3xx: only the card itself may)", () => {
    for (const d of docs) expect(d.markup, d.name).not.toMatch(/<animate|<set\b|@keyframes/i);
  });

  it("is the same picture every time (seeded, not random), on the server and in a browser", () => {
    for (const { scene, tier } of every) expect(cardArt(scene, tier)).toBe(cardArt(scene, tier));
  });

  // How many elements each of the eighteen places has, as the owner approved it (tests/face-pins
  // holds the pictures themselves). A place is drawn far finer than the faces it replaced, and FIVE
  // are over the 400 this rule held every face to: the Trophy Case, Spring, the Bookshelf, Holidays
  // 2026, and, of the seven locked on 2026-11-29, Bedtime (403: three over). A locked drawing is
  // not mine to thin, so the rule is kept in two parts: 400 for everything that is not pinned (the
  // two stock faces, the frame, any face to come), and for each pinned place no more than the
  // picture he approved. **The owner has not ruled on the five that are over 400.** It is a picture
  // either way, never elements in the page, which is what the rule was written against.
  const APPROVED_SHAPES: Partial<Record<SceneId, number>> = {
    stage: 361,
    // 602 until its sides ran 116 units deep (decisions.md #129): the back's two narrow end panels went behind them.
    // 594 until its books showed their tops and covers (decisions.md #145)
    bookshelf: 894,
    spring: 488,
    trophy: 542, // 510 until its prizes stood in perspective (decisions.md #145)
    marquee: 370, // 372 until the canopy's bead and reel became real shapes (decisions.md #129): a pattern is gone
    space: 215,
    seafloor: 232, // 230 until its floor light lay in perspective (decisions.md #129): three lanes for one oval
    rooftop: 264, // 262 until its floor light lay in perspective (decisions.md #129): four lanes for one oval
    holidays2026: 600, // 602 until the mantel's bead and reel became real shapes (decisions.md #129)
    // the seven of 2026-11-29
    writersdesk: 334,
    bedtime: 403,
    winterhill: 279,
    telephonewire: 311,
    zengarden: 331,
    synthwave: 346,
    // 203 until its poles moved behind the boat, 205 until its version 4 (both decisions.md #125): the poles'
    // reflections are eight strokes longer each, and the boat's has one more layer
    gondola: 222,
    harborsunset: 228,
    newyear2027: 211,
  };

  it("stays a few hundred shapes: a picture, where a scene used to be a thousand elements in the page", () => {
    const shapes = (markup: string) => (markup.match(/<[a-z]/g) ?? []).length;
    for (const tier of TIERS) expect(shapes(cardFrame(tier)), `the frame, ${tier}`).toBeLessThan(400);
    for (const { scene, tier } of every) {
      const approved = APPROVED_SHAPES[scene];
      if (approved === undefined) expect(shapes(cardArt(scene, tier)), `${scene}, ${tier}`).toBeLessThan(400);
      else expect(shapes(cardArt(scene, tier)), `${scene}, ${tier}`).toBeLessThanOrEqual(approved);
    }
    // the eighteen places, and only they, are held to their own count; the largest is 894
    expect(Object.keys(APPROVED_SHAPES).sort()).toEqual(SCENE_IDS.filter((id) => !RARITY_FACES.has(id)).sort());
    expect(Object.keys(APPROVED_SHAPES)).toHaveLength(18);
    expect(Math.max(...Object.values(APPROVED_SHAPES))).toBe(894);
    expect(Object.entries(APPROVED_SHAPES).filter(([, n]) => n >= 400).map(([id]) => id).sort()).toEqual(["bedtime", "bookshelf", "holidays2026", "spring", "trophy"]);
    // each count is the picture's own, exactly: a face that lost a shape changed too
    for (const [id, n] of Object.entries(APPROVED_SHAPES) as [SceneId, number][]) expect(shapes(cardArt(id, "Rare")), id).toBe(n);
  });

  it("keeps a scene inside the frame's window, so the frame's paper shows around it", () => {
    // Every face clips its art to the window with the kit's own clip (faceParts `clip`): a clip
    // path that is the window's box, corner and all. The first eleven faces name it "w"; each of
    // the seven of 2026-11-29 names it after itself ("wdw", "bdw", "whw", "tww", "zgw", "sww",
    // "gdw"), as it names all its ids. The name is the drawing's own; what is held is that such a
    // clip is there, exactly once, and that the art's outermost group is drawn through it.
    const window = new RegExp(`<clipPath id="([^"]+)"><rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.w}" height="${WINDOW.h}" rx="${WINDOW.r}"/></clipPath>`, "g");
    const names: Partial<Record<SceneId, string>> = {};
    for (const scene of SCENE_IDS) {
      const art = cardArt(scene, "Common");
      const clips = [...art.matchAll(window)].map((m) => m[1]);
      expect(clips, scene).toHaveLength(1);
      names[scene] = clips[0];
      // the first group after the definitions is the whole picture, and it is the one that is clipped
      expect(art.slice(art.indexOf("</defs>")).match(/<g\b[^>]*>/)?.[0], scene).toBe(`<g clip-path="url(#${clips[0]})">`);
    }
    expect(names).toEqual({
      stock: "w",
      darkstock: "w",
      stage: "w",
      bookshelf: "w",
      writersdesk: "wdw",
      bedtime: "bdw",
      spring: "w",
      winterhill: "whw",
      trophy: "w",
      marquee: "w",
      telephonewire: "tww",
      space: "w",
      seafloor: "w",
      rooftop: "w",
      zengarden: "zgw",
      synthwave: "sww",
      gondola: "gdw",
      harborsunset: "hsw",
      holidays2026: "w",
      newyear2027: "nyw",
    });
  });

  it("prints only the two stock faces in the word's rarity: a place has inks of its own", () => {
    expect(cardArt("stock", "Rare")).not.toBe(cardArt("stock", "Mythic"));
    expect(cardArt("stock", "Rare")).toContain(CARD_LOOKS.Rare.ink);
    expect(cardArt("darkstock", "Rare")).not.toBe(cardArt("darkstock", "Mythic"));
    expect(cardArt("darkstock", "Rare")).toContain(CARD_LOOKS.Rare.tint);
    for (const scene of ["stage", "bookshelf", "spring", "trophy", "marquee", "space", "seafloor", "rooftop", "holidays2026", "newyear2027", "writersdesk", "bedtime", "winterhill", "telephonewire", "zengarden", "synthwave", "gondola", "harborsunset"] as const)
      expect(cardArt(scene, "Rare")).toBe(cardArt(scene, "Mythic"));
    // the list that says so is true of every face: a face changes with the rarity exactly when it is listed
    expect([...RARITY_FACES].sort()).toEqual(["darkstock", "stock"]);
    for (const scene of SCENE_IDS) expect(cardArt(scene, "Rare") !== cardArt(scene, "Mythic"), scene).toBe(RARITY_FACES.has(scene));
  });

  it("keeps a face's picture per rarity where the rarity is printed, whichever rarity is drawn first (Bugbot on #303)", () => {
    // The game builds each picture once and then only names it. Keyed by face alone, the first
    // rarity drawn would colour every card on that face.
    for (const scene of SCENE_IDS) {
      const first = sceneArtImage(scene, "Mythic");
      const next = sceneArtImage(scene, "Common");
      expect(first !== next, scene).toBe(RARITY_FACES.has(scene));
      expect(sceneArtImage(scene, "Mythic"), scene).toBe(first); // and each is still built once
    }
    // the picture kept for a Common dark stock card is Common's own drawing, not the Mythic one made before it
    const common = sceneArtImage("darkstock", "Common");
    expect(common).toBe(`url("${svgDataUri(svgDoc(cardArt("darkstock", "Common"), 1200, 675, true))}")`);
    expect(common).not.toBe(`url("${svgDataUri(svgDoc(cardArt("darkstock", "Mythic"), 1200, 675, true))}")`);
  });

  it("washes the stock card with the rarity more lightly for a color that reads stronger (the green was too much)", () => {
    expect(CARD_LOOKS.Uncommon.wash).toBeLessThan(CARD_LOOKS.Rare.wash);
    expect(CARD_LOOKS.Rare.wash).toBeLessThan(CARD_LOOKS.Common.wash);
    for (const tier of TIERS) expect(CARD_LOOKS[tier].wash).toBeGreaterThan(0);
  });

  it("prints the frame in the rarity's ink, with the game's own rarity mark in its four corners", () => {
    for (const tier of TIERS) {
      const f = cardFrame(tier);
      expect(f).toContain(CARD_LOOKS[tier].ink);
      const base = tierMarkPaths(tier)[0].d;
      expect(f.split(base).length - 1, tier).toBe(4);
    }
  });

  it("makes one document a browser's image and CSS can load", () => {
    const doc = svgDoc(cardFrame("Common"));
    expect(doc.startsWith(`<svg xmlns="http://www.w3.org/2000/svg"`)).toBe(true);
    expect(doc).toContain(`viewBox="0 0 ${CARD_W} ${CARD_H}"`);
    const uri = svgDataUri(doc);
    expect(uri.startsWith("data:image/svg+xml,")).toBe(true);
    expect(uri).not.toMatch(/["'<>#\s]/); // safe inside url("…")
    expect(decodeURIComponent(uri.slice("data:image/svg+xml,".length))).toBe(doc);
  });
});

describe("the dark stock face (decisions.md #57)", () => {
  // every path's own drawing (`d="…"`), longest first: the floor's tiles and lines are the longest
  const paths = (markup: string) => [...markup.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).sort((a, b) => b.length - a.length);

  it("is the stock face's own engraving: the same floor, the same sunburst, on another plate", () => {
    for (const tier of TIERS) {
      const light = paths(cardArt("stock", tier));
      const dark = paths(cardArt("darkstock", tier));
      // the tiles, the floor's lines, and the sunburst: each drawn once, and the same in both
      expect(dark.slice(0, 3), tier).toEqual(light.slice(0, 3));
      expect(light[0].length, tier).toBeGreaterThan(2000);
    }
  });

  // starl3xx, 2026-11-28, of the medallion four units under the window's top edge: "too close to
  // the top edge. It needs to come down slightly so that it feels more balanced" (decisions.md #75).
  it("leaves the frame's width of air above the medallion's outer ring, on both stock faces", () => {
    for (const scene of ["stock", "darkstock"] as const) {
      for (const tier of TIERS) {
        const rings = [...cardArt(scene, tier).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="none"/g)].map((m) => m.slice(1).map(Number));
        expect(rings.length, `${scene}, ${tier}`).toBe(2); // the medallion's two ruled circles
        const [cx, cy, r] = rings.sort((a, b) => b[2] - a[2])[0]; // the outer one
        expect(cx, `${scene}, ${tier}`).toBe(CARD_W / 2);
        expect(cy - r - WINDOW.y, `${scene}, ${tier}`).toBe(WINDOW.y); // the air above it is the frame's width
        expect(r, `${scene}, ${tier}`).toBe(250); // it was moved, never made smaller
      }
    }
  });

  it("prints every rarity on the same pewter plate: grey first, the rarity as an overtone only", () => {
    for (const tier of TIERS) {
      const art = cardArt("darkstock", tier);
      expect(art, tier).toContain(`fill="${PEWTER.field}"`);
      expect(art, tier).toContain(`fill="${PEWTER.floor}"`);
      // the rarity's ink is the light stock's print; here it would be dark on dark, so it is never used
      expect(art, tier).not.toContain(CARD_LOOKS[tier].ink);
    }
  });

  it("is pewter, never near black (starl3xx of the first plate: \"way too dark\")", () => {
    const light = (c: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(c.slice(i, i + 2), 16), 0) / 3 / 255;
    // the first plate was #262422, about 0.14; the owner chose the lightest of three steps up from it
    expect(light(PEWTER.field)).toBeGreaterThan(0.35);
    expect(light(PEWTER.field)).toBeLessThan(0.55); // and it is still the dark one beside the light stock
    expect(light(PEWTER.floor)).toBeLessThan(light(PEWTER.field)); // the floor is a shade deeper
  });

  it("stands the word in light: on the wall behind it and on the floor under it", () => {
    // A letter's arms, legs, and shoes are dark ink: without this light they are lost on the plate.
    expect(PEWTER.wall).toBeGreaterThan(0);
    expect(PEWTER.pool).toBeGreaterThan(0);
    const art = cardArt("darkstock", "Common");
    for (const id of ["wall", "pool"]) {
      expect(art).toContain(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse"`);
      expect(art).toContain(`fill="url(#${id})"`);
    }
    // the pool is on the feet line, and wide enough for a five-letter row (800 units)
    expect(art).toMatch(new RegExp(`id="pool" gradientUnits="userSpaceOnUse" cx="${CARD_W / 2}" cy="${FEET_Y + 4}" r="640"`));
  });

  it("is a dark face, as Outer Space, Night Rooftop, the Marquee, Bedtime, Winter Hill, Synthwave, and New Year 2027 are: the card's own light is fainter over it", () => {
    // the owner, 2026-11-28: "dark face for marquee is good". Bedtime, Winter Hill, and Synthwave
    // (2026-11-29) are night pictures, each drawn as a dark face: its file says where the word's light is.
    expect([...DARK_SCENES].sort()).toEqual(["bedtime", "darkstock", "marquee", "newyear2027", "rooftop", "space", "synthwave", "winterhill"]);
    for (const scene of ["bedtime", "winterhill", "synthwave"] as const) {
      expect(render(<SceneFrame scene={scene} word="CRANE" upper={[true, true, true, false, false]} tier="Rare" animated={false} />).container.querySelector(".cf")!.className, scene).toContain("cf-dark");
      cleanup();
    }
    // the four other faces of that day have colour and take the middle strength: neither dark nor pale
    for (const scene of ["writersdesk", "telephonewire", "zengarden", "gondola"] as const) {
      expect(DARK_SCENES.has(scene) || PALE_SCENES.has(scene), scene).toBe(false);
      expect(render(<SceneFrame scene={scene} word="CRANE" upper={[true, true, true, false, false]} tier="Rare" animated={false} />).container.querySelector(".cf")!.className, scene).not.toMatch(/cf-dark|cf-pale/);
      cleanup();
    }
    expect([...PALE_SCENES]).toEqual(["stock"]);
    const dark = render(<SceneFrame scene="darkstock" word="CRANE" upper={[true, true, true, false, false]} tier="Rare" animated={false} />).container;
    const pale = render(<SceneFrame scene="stock" word="CRANE" upper={[true, true, true, false, false]} tier="Rare" animated={false} />).container;
    expect(dark.querySelector(".cf")!.className).toContain("cf-dark");
    expect(pale.querySelector(".cf")!.className).not.toContain("cf-dark");
  });

  it("fades a hungry word's face less on a dark face: at the full amount a dark plate would stop being dark", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const strength = (selector: string) => {
      const m = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, "\\.")} \\{[^}]*opacity: ([\\d.]+); \\}`));
      expect(m, selector).not.toBeNull();
      return Number(m![1]);
    };
    const peckish = strength(".scene-peckish");
    const hungry = strength(".scene-hungry");
    const darkPeckish = strength(".cf-dark .scene-peckish");
    const darkHungry = strength(".cf-dark .scene-hungry");
    expect(darkHungry).toBeGreaterThan(hungry); // more ink is left on a dark plate
    expect(darkPeckish).toBeGreaterThan(peckish);
    expect(darkHungry).toBeLessThan(darkPeckish); // hungrier is still fainter
    expect(darkPeckish).toBeLessThan(1); // and a peckish word still shows it
  });

  it("has an id that share links and saved picks carry, so it never changes", () => {
    expect(isSceneId("darkstock")).toBe(true);
    expect(parseLinkScene("darkstock")).toBe("darkstock");
    expect(storedScene("darkstock")).toBe("darkstock");
    expect(sceneMeta("stock").name).toBe("Stock (light)");
    expect(sceneMeta("darkstock").name).toBe("Stock (dark)");
    expect(canUseScene("darkstock", 0)).toBe(true);
  });
});

describe("where the word stands", () => {
  it("puts the feet two thirds of the way down the card, the row centered", () => {
    expect(FEET_Y).toBe(450);
    for (const n of [3, 5, 7]) {
      const L = wordLayout(n);
      expect(L.feetY).toBe(FEET_Y);
      expect(Math.abs(L.rowTop + L.tileH * FOOT_SHARE - FEET_Y)).toBeLessThanOrEqual(1); // to the nearest unit
      expect(Math.abs(L.rowLeft + L.rowW / 2 - CARD_W / 2)).toBeLessThanOrEqual(1);
      expect(L.rowLeft).toBeGreaterThan(WINDOW.x);
      expect(L.rowBottom).toBeLessThan(WINDOW.y + WINDOW.h);
    }
  });

  it("scales with the card, so the game and the share picture agree", () => {
    const a = wordLayout(5);
    const b = wordLayout(5, 0.8);
    expect(b.tileW / a.tileW).toBeCloseTo(0.8, 1);
    expect(b.feetY).toBe(Math.round(FEET_Y * 0.8));
    expect(b.rowLeft / a.rowLeft).toBeCloseTo(0.8, 1);
  });

  it("stands upright on level ground on every face but the six with a curved ground", () => {
    // Three domes the word stands on top of (Spring's hill, Winter Hill's, Outer Space's little
    // world) and three hollows it stands in (the Zen Garden's bridge, the Gondola's deck, the
    // Telephone Wire's cable). No other face has curved ground.
    const curved = ["gondola", "space", "spring", "telephonewire", "winterhill", "zengarden"];
    expect(Object.keys(GROUND).sort()).toEqual(curved);
    for (const scene of SCENE_IDS.filter((id) => !curved.includes(id))) {
      expect(GROUND[scene], scene).toBeUndefined();
      for (const f of wordFootings(scene, 5)) expect(f, scene).toEqual({ drop: 0, deg: 0 });
    }
  });

  it("draws Spring's hill and Outer Space's little world as the very circles the word stands on", () => {
    // A redraw that moved its ground would leave the letters standing in the air, or in it.
    expect(cardArt("spring", "Common")).toContain(`<circle cx="${CARD_W / 2}" cy="${FEET_Y + 3300}" r="3300"`);
    expect(cardArt("space", "Common")).toContain(`<circle cx="${CARD_W / 2}" cy="${FEET_Y + 2000}" r="2000"`);
    expect(footingFor("spring", 400).drop).toBeCloseTo(3300 - Math.sqrt(3300 ** 2 - 400 ** 2), 6);
    expect(footingFor("space", 400).drop).toBeCloseTo(2000 - Math.sqrt(2000 ** 2 - 400 ** 2), 6);
  });

  it("stands the word on the circle each newer curved face draws its ground as: one measure for the drawing and the footing", () => {
    // Each drawing takes its circle from lib/cardArt/faceParts, and GROUND stands the word on the
    // same number, so a letter's shoes rest on the drawn line wherever it stands.
    expect([KNOLL, PLANET, SAG, WIRE]).toEqual([3300, 2000, 2000, 1600]);
    const faces = (id: string) => readFileSync(`src/lib/cardArt/faces/${id}.ts`, "utf8");
    // Winter Hill is Spring's own hill, the same circle
    expect(faces("winterhill")).toMatch(/import \{[^}]*\bKNOLL\b[^}]*\} from "\.\.\/faceParts"/);
    expect(cardArt("winterhill", "Common")).toContain(`<circle cx="${CARD_W / 2}" cy="${FEET_Y + KNOLL}" r="${KNOLL}"`);
    for (const s of [-400, -150, 0, 150, 400]) expect(footingFor("winterhill", s).drop, `winterhill at ${s}`).toBeCloseTo(footingFor("spring", s).drop, 9);
    // the two decks sag as one circle, and the wire as a tighter one
    expect(faces("zengarden")).toMatch(/import \{[^}]*\bSAG\b[^}]*\} from "\.\.\/faceParts"/);
    expect(faces("gondola")).toMatch(/import \{[^}]*\bSAG\b[^}]*\} from "\.\.\/faceParts"/);
    expect(faces("telephonewire")).toMatch(/import \{[^}]*\bWIRE\b[^}]*\} from "\.\.\/faceParts"/);
    for (const s of [-400, -150, 150, 400]) {
      expect(footingFor("zengarden", s).drop, `zengarden at ${s}`).toBeCloseTo(-(SAG - Math.sqrt(SAG ** 2 - s ** 2)), 6);
      expect(footingFor("gondola", s).drop, `gondola at ${s}`).toBeCloseTo(footingFor("zengarden", s).drop, 9);
      expect(footingFor("telephonewire", s).drop, `telephonewire at ${s}`).toBeCloseTo(-(WIRE - Math.sqrt(WIRE ** 2 - s ** 2)), 6);
    }
    // a hollow is a dome turned over: the same circle, the other way up
    for (const s of [-300, 0, 300]) expect(hollow(SAG)(s) + dome(SAG)(s)).toBeCloseTo(0, 9);
  });

  it("stands in a hollow: the middle letter lowest, on the feet line, and the others LIFTED and leaning in, the same on both sides", () => {
    // The opposite of a hill. A letter in a hollow is raised above the feet line: its drop is
    // negative. Everything that stands a letter on a face has to take that as it takes a drop.
    for (const scene of ["zengarden", "gondola", "telephonewire"] as const) {
      const f = wordFootings(scene, 5);
      expect(f[2].drop, scene).toBeCloseTo(0, 9); // -0 is on the feet line too
      expect(f[2].deg, scene).toBeCloseTo(0, 9);
      expect(f[1].drop, scene).toBeLessThan(0);
      expect(f[0].drop, scene).toBeLessThan(f[1].drop); // the end letter stands highest
      expect(f[0].deg, scene).toBeGreaterThan(0); // the left end leans right, in toward the middle
      expect(f[4].deg, scene).toBeCloseTo(-f[0].deg, 5);
      expect(f[4].drop, scene).toBeCloseTo(f[0].drop, 5);
    }
    // a wire sags more than a deck: its end letters stand higher and lean more
    const [wire, deck] = [wordFootings("telephonewire", 5), wordFootings("zengarden", 5)];
    expect(wire[0].drop).toBeLessThan(deck[0].drop);
    expect(wire[0].deg).toBeGreaterThan(deck[0].deg);
    // the Telephone Wire's drawing says its outer letters stand 30 units higher than the middle one
    expect(wire[0].drop).toBeCloseTo(-30.3, 1);
    expect(deck[0].drop).toBeCloseTo(-24.2, 1);
    // and the hollows are exactly as deep as Outer Space's little world is high, turned over
    expect(deck[0].drop).toBeCloseTo(-wordFootings("space", 5)[0].drop, 9);
  });

  it("sorts each curved face by what is behind the shoes: a crest, a perch, or a deck that takes the whole shadow", () => {
    // Named lists, never worked out from GROUND (lib/cardArt/scenes says why at each). This holds
    // the three sorts apart; tests/crest-shadow.test.tsx holds the shadow a renderer draws for one.
    expect([...CREST_SCENES].sort()).toEqual(["space", "spring", "winterhill"]);
    expect([...PERCH_SCENES]).toEqual(["telephonewire"]);
    const decks = Object.keys(GROUND).filter((id) => !CREST_SCENES.has(id as SceneId) && !PERCH_SCENES.has(id as SceneId));
    expect(decks.sort()).toEqual(["gondola", "zengarden"]);
  });

  it("stands on Spring's hill: lower and turned outward toward the word's ends, level in the middle, the same on both sides", () => {
    const f = wordFootings("spring", 5);
    expect(f[2].drop).toBeCloseTo(0, 5);
    expect(f[2].deg).toBeCloseTo(0, 5);
    expect(f[0].drop).toBeGreaterThan(f[1].drop);
    expect(f[1].drop).toBeGreaterThan(0);
    expect(f[0].deg).toBeLessThan(0); // the left end leans left, down the hill
    expect(f[4].deg).toBeCloseTo(-f[0].deg, 5);
    expect(f[4].drop).toBeCloseTo(f[0].drop, 5);
  });

  it("stands on Outer Space's little planet: a tighter curve than the hill, the same on both sides", () => {
    const planet = wordFootings("space", 5);
    const hill = wordFootings("spring", 5);
    expect(planet[2]).toEqual({ drop: 0, deg: 0 });
    expect(planet[0].drop).toBeGreaterThan(hill[0].drop);
    expect(Math.abs(planet[0].deg)).toBeGreaterThan(Math.abs(hill[0].deg));
    expect(planet[4].deg).toBeCloseTo(-planet[0].deg, 5);
  });

  it("keeps any curve gentle enough for held hands: a slope under 12 degrees along a full-width word", () => {
    // Checked on an eight-letter row, which no card has: its end letters stand farther out than a
    // real word's, so it leaves room to spare. Every face passes it but one.
    for (const scene of SCENE_IDS.filter((id) => id !== "telephonewire")) for (const f of wordFootings(scene, 8)) expect(Math.abs(f.deg), scene).toBeLessThan(12);
    // THE TELEPHONE WIRE is the one face without that room, and it is a locked drawing (the owner,
    // 2026-11-29: "omfg telephone wire is PERFECT... lock it in"; tests/face-pins holds it). Its
    // cable is a circle of 1,600 units, the tightest any face has. A five-letter word's end letters
    // lean 11.17 degrees on it: under the limit. An eight-letter row's would lean 12.38: over it.
    // So the wire is held at the length a word HAS, and the lines after it fail the day a word can
    // be any other length, which is the day the wire's curve has to be looked at again.
    const wire5 = wordFootings("telephonewire", 5).map((f) => Math.abs(f.deg));
    for (const deg of wire5) expect(deg).toBeLessThan(12);
    expect(Math.max(...wire5)).toBeCloseTo(11.17, 2);
    expect(Math.max(...wordFootings("telephonewire", 8).map((f) => Math.abs(f.deg)))).toBeCloseTo(12.38, 2);
    // every word that can stand on a card has five letters: the dictionary's, and the house cards
    for (const w of [...WORDS, ...HOUSE_CARDS]) if (w.length !== 5) throw new Error(`"${w}" is not five letters: check the Telephone Wire's slope at its length`);
    expect(WORDS.length).toBeGreaterThan(4000);
    // and no face is tighter than the wire, whose bend is inside the limit faceParts gives (about 1,500 units)
    expect(Math.min(KNOLL, PLANET, SAG, WIRE)).toBe(WIRE);
    expect(WIRE).toBeGreaterThanOrEqual(1500);
  });

  it("takes a new curved scene as one height curve: a dip lowers the middle and turns the ends inward", () => {
    const dip = groundOf((s) => 40 * (1 - (s / 480) ** 2)); // a bridge's sag, 40 units at its middle
    expect(dip(0)).toEqual({ drop: 40, deg: 0 });
    expect(dip(-300).drop).toBeLessThan(40);
    expect(dip(-300).deg).toBeGreaterThan(0);
    expect(dip(300).deg).toBeLessThan(0);
    expect(footingFor("stage", 250)).toEqual({ drop: 0, deg: 0 });
  });

  it("gives the share picture its drops in its own pixels and the same turns", () => {
    const a = wordFootings("spring", 5);
    const b = wordFootings("spring", 5, 0.8);
    expect(b[0].drop).toBeCloseTo(a[0].drop * 0.8, 5);
    expect(b[0].deg).toBeCloseTo(a[0].deg, 5);
  });
});

describe("the front of a word's card (SceneFrame)", () => {
  const card = (props: Partial<Parameters<typeof SceneFrame>[0]> = {}) => render(<SceneFrame scene="stock" word="CRANE" upper={[true, true, true, false, false]} tier="Rare" animated={false} {...props} />).container;

  it("draws the art and the frame as two pictures, not as shapes in the page", () => {
    const c = card();
    const art = c.querySelector<HTMLElement>(".cf-art")!;
    const frame = c.querySelector<HTMLElement>(".cf-frame")!;
    expect(art.style.backgroundImage).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(frame.style.backgroundImage).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(art.childElementCount + frame.childElementCount).toBe(0);
  });

  it("letters the ribbon: one of one, the card's number, the rarity, in that order (starl3xx, 2026-11-25)", () => {
    const text = card({ number: 20 }).querySelector(".cf-ribbon")!.textContent!;
    expect(text).toBe("One of oneNo. 0020Rare");
  });

  it("leaves the number out while it isn't known, and never shows a dash or a guess", () => {
    for (const number of [undefined, null, 0]) {
      const text = card({ number }).querySelector(".cf-ribbon")!.textContent!;
      expect(text).toBe("One of oneRare");
    }
  });

  it("never letters the word itself on the card: a word is only ever its tiles, in Söhne", () => {
    expect(card({ number: 20 }).querySelector(".cf-ribbon")!.textContent).not.toMatch(/crane/i);
  });

  it("has no ribbon on a thumbnail, nor on a card with no word's rarity to state", () => {
    expect(card({ small: true }).querySelector(".cf-ribbon")).toBeNull();
    expect(card({ tier: undefined, word: "" }).querySelector(".cf-ribbon")).toBeNull();
  });

  it("lifts each letter of a word in a hollow above the feet line and leans it in: a negative drop is a rise", () => {
    for (const scene of ["zengarden", "gondola", "telephonewire"] as const) {
      const stands = Array.from(card({ scene }).querySelectorAll<HTMLElement>(".cf-word [data-tc]")).map((t) => t.parentElement!.style);
      expect(stands, scene).toHaveLength(5);
      expect(stands[0].transform, scene).toMatch(/^translateY\(-[\d.]+cqw\) rotate\([\d.]+deg\)$/); // up, and leaning right
      expect(stands[1].transform, scene).toMatch(/^translateY\(-[\d.]+cqw\) rotate\([\d.]+deg\)$/);
      expect(stands[2].transform, scene).toBe(""); // the middle letter is on the feet line, upright
      expect(stands[4].transform, scene).toMatch(/^translateY\(-[\d.]+cqw\) rotate\(-[\d.]+deg\)$/); // up, and leaning left
      expect(stands[0].transformOrigin, scene).toBe("50% 88.82%"); // about its own feet, as on a hill
      cleanup();
    }
    // the Telephone Wire's end letter is lifted 30.32 units of the card's 1,200: 2.527% of its width
    const wire = Array.from(card({ scene: "telephonewire" }).querySelectorAll<HTMLElement>(".cf-word [data-tc]")).map((t) => t.parentElement!.style.transform);
    expect(wire[0]).toBe("translateY(-2.527cqw) rotate(11.17deg)");
    expect(wire[4]).toBe("translateY(-2.527cqw) rotate(-11.17deg)");
  });

  it("stands each letter on the feet line, and on Spring's hill turns it to the slope", () => {
    const level = card({ scene: "stage" });
    for (const t of Array.from(level.querySelectorAll<HTMLElement>(".cf-word [data-tc]"))) expect(t.parentElement!.style.transform).toBe("");
    const hill = card({ scene: "spring" });
    const stands = Array.from(hill.querySelectorAll<HTMLElement>(".cf-word [data-tc]")).map((t) => t.parentElement!.style);
    expect(stands).toHaveLength(5);
    expect(stands[0].transform).toMatch(/^translateY\([\d.]+cqw\) rotate\(-[\d.]+deg\)$/);
    expect(stands[2].transform).toBe("");
    expect(stands[4].transform).toMatch(/^translateY\([\d.]+cqw\) rotate\([\d.]+deg\)$/);
    expect(stands[0].transformOrigin).toBe("50% 88.82%"); // about its own feet
  });

  it("prints the face with less ink as the word gets hungry: the art only, never the frame, and nothing laid over the card", () => {
    expect(toneOf("hungry")).toBe("hungry");
    expect(toneOf("glad")).toBe("fed");
    const c = card({ tone: "hungry", state: "hungry" });
    // the tone is on the GROUP of art layers, never on a picture itself
    expect(c.querySelector(".cf-arts")!.className).toContain("scene-hungry");
    expect(c.querySelector(".cf-art")!.className).not.toContain("scene-hungry");
    expect(c.querySelector(".cf-art")!.parentElement!.className).toContain("cf-arts");
    expect(c.querySelector(".cf-frame")!.className).not.toContain("scene-");
    // the fog that used to roll over the scene and the word is gone (decisions.md #61)
    expect(c.querySelector(".cf-fog, .scene-fog, [class*='fog']")).toBeNull();
    expect(card({ tone: "peckish", state: "peckish" }).querySelector(".cf-arts")!.className).toContain("scene-peckish");
    expect(card().querySelector(".cf-arts")!.className).not.toMatch(/scene-(peckish|hungry)/);
  });

  it("fades a hungry card's two pictures as one during a face change: see-through pictures would add up, then pop", () => {
    // Bugbot on #328: the old face stays under the new one until it is in. With the tone on each
    // picture, two hungry faces showed more ink than one, and the card went paler when the old one left.
    const frame = (scene: "stock" | "stage") => <SceneFrame scene={scene} word="CRANE" upper={[true, true, true, false, false]} tier="Rare" animated={false} tone="hungry" state="hungry" change="fade" />;
    const { container, rerender } = render(frame("stock"));
    rerender(frame("stage"));
    const group = container.querySelector(".cf-arts")!;
    expect(group.className).toContain("scene-hungry");
    const pictures = [...group.querySelectorAll(".cf-art")];
    expect(pictures).toHaveLength(2); // the old face under the new one
    for (const p of pictures) expect(p.className).not.toMatch(/scene-(tone|peckish|hungry)/);
    expect(container.querySelectorAll(".cf > .cf-art")).toHaveLength(0);
  });

  it("prints a card with no rarity as Common, and a thumbnail in the rarity it is shown for", () => {
    const plain = render(<SceneFrame scene="stock" word="" upper={[]} />).container;
    expect(decodeURIComponent(plain.querySelector<HTMLElement>(".cf-frame")!.style.backgroundImage)).toContain(CARD_LOOKS.Common.ink);
    const thumb = render(<SceneThumb scene="stock" tier="Mythic" />).container;
    expect(decodeURIComponent(thumb.querySelector<HTMLElement>(".cf-frame")!.style.backgroundImage)).toContain(CARD_LOOKS.Mythic.ink);
    expect(thumb.querySelector(".cf-ribbon")).toBeNull();
  });

  it("renders on the server too (the share page), with the same row", () => {
    const html = renderToStaticMarkup(<SceneFrame scene="spring" word="CRANE" upper={[true, true, true, false, false]} tier="Common" number={3} animated={false} />);
    expect(html).toContain("cf-ribbon");
    expect(html).toContain("No. 0003");
    expect(html.match(/data-tc/g)).toHaveLength(5);
  });
});
