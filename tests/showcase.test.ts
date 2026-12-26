/**
 * Showcase shares (src/lib/showcase.ts): the link a post carries, and what its page accepts.
 *
 * A showcase is one of the player's words (starl3xx, 2026-11-24: "Showcase should only be for
 * words you own (people could tweet all sorts of crazy shit otherwise!)"), so the page and its
 * card draw dictionary words only. These tests are that guard.
 */
import { describe, it, expect } from "vitest";
import { parseShowcase } from "@/lib/showcaseServer";
import { HOUSE_CARDS, CARD_LOOK, boughtWordPostText, boughtWordXText, rarePullPostText, showcaseCardUrl, showcasePostText, showcaseText, showcaseUrl, showcaseWordText, xIntentUrl, showcaseXText, showcaseFacePath, showcaseCardPath, showcaseBackPath, parseLinkStage, parseLinkCase, caseDayOf, cardPictureCache, CARD_CACHE_LONG, CARD_CACHE_SHORT } from "@/lib/showcase";
import { BANNED, isWord } from "@/lib/dictionary";

describe("parseShowcase", () => {
  it("reads each tile's case from the path", () => {
    expect(parseShowcase("CRAne")).toEqual([
      { char: "C", upper: true },
      { char: "R", upper: true },
      { char: "A", upper: true },
      { char: "N", upper: false },
      { char: "E", upper: false },
    ]);
  });

  it("round-trips to the same path text", () => {
    for (const t of ["CRAne", "crane", "CRANE", "vIvId"]) expect(showcaseText(parseShowcase(t)!)).toBe(t);
  });

  it("draws a dictionary word in any case", () => {
    expect(isWord("CRANE")).toBe(true);
    for (const t of ["CRANE", "crane", "cRaNe"]) expect(parseShowcase(t)).not.toBeNull();
  });

  it("refuses free text: anything that isn't a dictionary word", () => {
    for (const bad of ["XQZPW", "zz", "ABCDEFGH", "jazzyy", "he llo", "héllo", "ab1", "<b>", "%3Cb%3E", "ab%2", ""]) {
      expect(parseShowcase(bad)).toBeNull();
    }
  });

  it("refuses every banned word, though it is five letters", () => {
    expect(BANNED.length).toBeGreaterThan(0);
    for (const w of BANNED) {
      expect(parseShowcase(w)).toBeNull();
      expect(parseShowcase(w.toLowerCase())).toBeNull();
    }
  });

  it("draws the game's own house cards (the beta group's HEYOO welcome)", () => {
    expect(HOUSE_CARDS).toContain("HEYOO");
    expect(parseShowcase("HEYOO")).not.toBeNull();
  });
});

describe("share links", () => {
  it("spell a word in its case", () => {
    expect(showcaseWordText("CRANE", [true, true, true, false, false])).toBe("CRAne");
    expect(showcaseWordText("CRANE", [false, false, false, false, false])).toBe("crane");
  });

  it("point at the showcase page and its two card shapes", () => {
    expect(showcaseUrl("CRAne")).toMatch(/\/s\/CRAne$/);
    expect(showcaseCardUrl("CRAne")).toMatch(new RegExp(`/s/CRAne/card\\?v=${CARD_LOOK}$`));
    expect(showcaseCardUrl("CRAne", "fc")).toMatch(new RegExp(`/s/CRAne/card\\?ratio=3x2&v=${CARD_LOOK}$`));
  });

  it("put the card's look in every card picture's address, so a redrawn card escapes every cache", () => {
    // The picture is cached for a day in a browser and a week at the edge. The share video draws
    // its front from this address, and showed the old letters after the letters changed.
    for (const url of [showcaseCardUrl("CRAne"), showcaseCardUrl("CRAne", "fc", "spring"), showcaseCardUrl("CRAne", "x", undefined, true)]) {
      expect(new URL(url).searchParams.get("v")).toBe(String(CARD_LOOK));
    }
    // the page's own address is a link people keep: it carries no version
    expect(showcaseUrl("CRAne", "spring")).not.toMatch(/[?&]v=/);
  });

  it("carry the scene, and leave it off for the Stage, so a link made before scenes is a Stage link", () => {
    expect(showcaseUrl("CRAne", "trophy")).toMatch(/\/s\/CRAne\?scene=trophy$/);
    expect(showcaseUrl("CRAne", "stage")).toMatch(/\/s\/CRAne$/);
    expect(showcaseCardUrl("CRAne", "x", "spring")).toMatch(new RegExp(`/s/CRAne/card\\?v=${CARD_LOOK}&scene=spring$`));
    expect(showcaseCardUrl("CRAne", "fc", "spring")).toMatch(new RegExp(`/s/CRAne/card\\?ratio=3x2&v=${CARD_LOOK}&scene=spring$`));
  });

  it("name the stock card in its link, though it is where a word starts: no scene in a link means the Stage", () => {
    // A word nobody picked a scene for stands on the stock card. Its link must say so, because a
    // link with no scene was made when the Stage was the default, and keeps meaning the Stage.
    expect(showcaseUrl("CRAne", "stock")).toMatch(/\/s\/CRAne\?scene=stock$/);
    expect(showcaseCardUrl("CRAne", "x", "stock")).toMatch(new RegExp(`/s/CRAne/card\\?v=${CARD_LOOK}&scene=stock$`));
  });

  it("give the share video the card's front alone, in the card's own shape", () => {
    expect(showcaseFacePath("CRAne", "spring")).toBe(`/s/CRAne/card?face=1&v=${CARD_LOOK}&scene=spring`);
    expect(showcaseFacePath("CRAne", "stage")).toBe(`/s/CRAne/card?face=1&v=${CARD_LOOK}`);
  });

  it("prefill X's composer with the words and the link, tagging @lexigotchi once", () => {
    const u = new URL(xIntentUrl(showcaseXText("CRAne"), showcaseUrl("CRAne")));
    expect(u.origin + u.pathname).toBe("https://x.com/intent/post");
    expect(u.searchParams.get("text")).toBe("CRAne ✨ spelled with letters I raised in @lexigotchi");
    expect(u.searchParams.get("url")).toBe(showcaseUrl("CRAne"));
    expect(u.searchParams.get("via")).toBeNull(); // the tag is in the text, never twice
  });

  it("tag @lexigotchi on any X post whose text doesn't name it", () => {
    const u = new URL(xIntentUrl("look at my letters", showcaseUrl("CRAne")));
    expect(u.searchParams.get("text")).toBe("look at my letters @lexigotchi");
  });

  it("keep @lexigotchi out of the cast text (on Farcaster it would be someone else)", () => {
    expect(showcasePostText("CRAne")).not.toMatch(/@lexigotchi/i);
  });

  it("post copy has no em dash", () => {
    expect(showcasePostText("CRAne")).not.toMatch(/—/);
    expect(boughtWordPostText("CRANE")).not.toMatch(/—/);
    expect(boughtWordXText("CRANE")).not.toMatch(/—/);
    expect(rarePullPostText("q", true, 5000)).not.toMatch(/—/);
  });

  it("bought-word and rare-pull share copy follow house rules (tag @lexigotchi on X only, never say post on MailSheet)", () => {
    const xBought = new URL(xIntentUrl(boughtWordXText("CRANE"), showcaseUrl("CRANE")));
    expect(xBought.searchParams.get("text")).toContain("@lexigotchi");
    expect(xBought.searchParams.get("text")?.match(/@lexigotchi/gi)).toHaveLength(1);
    expect(boughtWordPostText("CRANE")).not.toMatch(/@lexigotchi/i);

    const rarest = rarePullPostText("q", true, 5000);
    expect(rarest).toContain("5,000 in packs, ever");
    expect(rarest).toContain("rarest letter in the game");
    expect(rarest).not.toMatch(/@lexigotchi/i);
    expect(rarest).not.toMatch(/\bpost\b/i);

    const rare = rarePullPostText("k", false);
    expect(rare).toContain("One of the rarest letters in the game");
    expect(rare).not.toMatch(/@lexigotchi/i);
    expect(rare).not.toMatch(/\bpost\b/i);
  });
});

describe("a word's stage in its addresses (decisions.md #48)", () => {
  it("names the stage in the link and in every picture's address, so a word shared after an ascension gets new ones", () => {
    expect(showcaseUrl("VIVID", "spring", 3)).toMatch(/\/s\/VIVID\?g=3&scene=spring$/);
    expect(showcaseCardPath("VIVID", "x", "spring", false, 3)).toBe(`/s/VIVID/card?v=${CARD_LOOK}&g=3&scene=spring`);
    expect(showcaseCardPath("VIVID", "fc", undefined, true, 5)).toBe(`/s/VIVID/card?ratio=3x2&saved=1&v=${CARD_LOOK}&g=5`);
    expect(showcaseFacePath("VIVID", "stage", 4)).toBe(`/s/VIVID/card?face=1&v=${CARD_LOOK}&g=4`);
    expect(showcaseBackPath("VIVID", 4)).toBe(`/s/VIVID/back?v=${CARD_LOOK}&g=4`);
  });

  it("says nothing for a word that isn't ascended: its addresses are what they were", () => {
    for (const stage of [0, null, undefined]) {
      expect(showcaseUrl("CRAne", undefined, stage)).toBe(showcaseUrl("CRAne"));
      expect(showcaseCardPath("CRAne", "x", undefined, false, stage)).toBe(showcaseCardPath("CRAne"));
      expect(showcaseBackPath("CRAne", stage)).toBe(showcaseBackPath("CRAne"));
    }
  });

  it("reads a stage from an address only as 1 to 5, and nothing else as one", () => {
    expect([1, 2, 3, 4, 5].map((n) => parseLinkStage(String(n)))).toEqual([1, 2, 3, 4, 5]);
    for (const raw of ["0", "6", "-1", "3.5", "03", "five", "", null, undefined]) expect(parseLinkStage(raw), String(raw)).toBeNull();
    expect(parseLinkStage(["4", "5"])).toBe(4);
  });

  it("keeps a picture for long only when its address names the stage it shows", () => {
    const long = (o: { waiting: boolean; level: number | null; hint: number | null }) => cardPictureCache(o) === CARD_CACHE_LONG;
    // a word not ascended, at an address that names no stage; an ascended word at its own stage's address
    expect(long({ waiting: false, level: 0, hint: null })).toBe(true);
    expect(long({ waiting: false, level: 4, hint: 4 })).toBe(true);
    // an old link to a word that has since ascended; an address that names a stage the word isn't at
    expect(long({ waiting: false, level: 2, hint: null })).toBe(false);
    expect(long({ waiting: false, level: 2, hint: 5 })).toBe(false);
    expect(long({ waiting: false, level: 0, hint: 3 })).toBe(false);
    // the stage couldn't be read, or the number is still to come
    expect(long({ waiting: false, level: null, hint: null })).toBe(false);
    expect(long({ waiting: true, level: 0, hint: null })).toBe(false);
    expect(cardPictureCache({ waiting: true, level: 0, hint: null })).toBe(CARD_CACHE_SHORT);
  });
});

describe("a word's case in its addresses (decisions.md #110)", () => {
  it("names the day the word went in its case, UTC, in the link and in the picture's address", () => {
    expect(caseDayOf(Date.parse("2026-12-02T23:59:00Z"))).toBe("20261202");
    expect(caseDayOf(new Date("2026-01-09T00:00:00Z"))).toBe("20260109");
    expect(showcaseUrl("CRAne", "stock", 2, "20261202")).toMatch(/\/s\/CRAne\?g=2&k=20261202&scene=stock$/);
    expect(showcaseCardPath("CRAne", "x", "stock", true, 2, null, "light", "20261202")).toBe(`/s/CRAne/card?saved=1&ground=light&v=${CARD_LOOK}&g=2&k=20261202&scene=stock`);
    expect(showcaseCardUrl("CRAne", "fc", undefined, false, 0, null, "20261202")).toMatch(/\/s\/CRAne\/card\?ratio=3x2&v=\d+&k=20261202$/);
  });

  it("says nothing for a word in no case: its addresses are what they were", () => {
    for (const day of [null, undefined, ""]) {
      expect(showcaseUrl("CRAne", "stock", 2, day)).toBe(showcaseUrl("CRAne", "stock", 2));
      expect(showcaseCardPath("CRAne", "x", "stock", true, 2, null, "dark", day)).toBe(showcaseCardPath("CRAne", "x", "stock", true, 2, null, "dark"));
      expect(showcaseCardUrl("CRAne", "x", "stock", false, 2, null, day)).toBe(showcaseCardUrl("CRAne", "x", "stock", false, 2));
    }
  });

  it("reads a case day from an address only as eight digits, and nothing else as one", () => {
    expect(parseLinkCase("20261202")).toBe("20261202");
    expect(parseLinkCase(["20261202", "20261203"])).toBe("20261202");
    for (const raw of ["2026-12-02", "2026120", "202612021", "x0261202", " 20261202", "", null, undefined]) expect(parseLinkCase(raw), String(raw)).toBeNull();
  });

  it("keeps a picture for long only when its address names the case it shows, or none for a word in no case", () => {
    const long = (caseHint: string | null, caseDay: string | null) => cardPictureCache({ waiting: false, level: 0, hint: null, caseHint, caseDay }) === CARD_CACHE_LONG;
    expect(long(null, null)).toBe(true);
    expect(long("20261202", "20261202")).toBe(true);
    // a link made before the word went in, one made after it came out, and one from another day in it
    expect(long(null, "20261202")).toBe(false);
    expect(long("20261202", null)).toBe(false);
    expect(long("20261201", "20261202")).toBe(false);
    // a caller that never asks (the NFT's square, the video's front) names neither
    expect(cardPictureCache({ waiting: false, level: 0, hint: null })).toBe(CARD_CACHE_LONG);
  });
});
