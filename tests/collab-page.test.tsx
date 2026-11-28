// @vitest-environment jsdom
/**
 * The collab pitch at `/collab` (decisions.md, "The collab pitch page").
 *
 * Its card is drawn in a real company's colors, as an illustration the owner asked for. That is the
 * one exception to "no real partner ships in this repository", so the limits that keep it an
 * illustration are held here: the label comes first and every picture says it too, the page is
 * kept out of search and off every other page, and its title and description never name the
 * company. The rest is the usual: the game's numbers are derived, and the owner's terms are his.
 */
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { metadata } from "@/app/collab/page";
import { CollabPage, ILLUSTRATION, MOCK, TERMS } from "@/components/landing/CollabPage";
import { SEARCH_SHOWN, WordSearch, cleanQuery, searchLine, searchWords } from "@/components/landing/WordSearch";
import { WORDS, WORD_COUNT, isWord } from "@/lib/dictionary";
import { MYTHICS, TIERS, TIER_COUNTS, wordTier } from "@/lib/economy";
import { usd } from "@/lib/howItWorks";
import { claimFeeUsd } from "@/lib/params";
import { COLLAB_TIER, tierWith } from "@/lib/rarity";
import { collabCardLook } from "@/lib/collabLook";
import { collabSealUri } from "@/lib/cardArt/collabSeal";
import { collabFinish } from "@/lib/rarityFinish";
import { COLLAB_WORDS, GATE_HOURS_DEFAULT, STAMP_MAX_BYTES, sniffStamp } from "@/lib/sets/rules";

const ROOT = resolve(__dirname, "..");
// jsdom has no matchMedia; this viewer doesn't ask for reduced motion
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
afterEach(cleanup);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? sources(p) : /\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("the illustration stays an illustration", () => {
  it("is five words of the dictionary, the first of them the card's own, in two colors", () => {
    expect(MOCK.words).toHaveLength(COLLAB_WORDS);
    expect(new Set(MOCK.words).size).toBe(COLLAB_WORDS);
    for (const w of MOCK.words) expect(isWord(w), w).toBe(true);
    expect(MOCK.a).toMatch(/^#[0-9a-f]{6}$/);
    expect(MOCK.b).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("has its two pictures: a stamp the game would take, and the back at the card's shape", () => {
    const stamp = readFileSync(join(ROOT, "public", MOCK.stamp));
    expect(sniffStamp(stamp)).toBe("image/png");
    expect(stamp.length).toBeLessThanOrEqual(STAMP_MAX_BYTES);
    const back = readFileSync(join(ROOT, "public", MOCK.back));
    expect(back.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(back.subarray(8, 12).toString("latin1")).toBe("WEBP");
    // The back has no clear corners of its own ("VP8 ", not the "VP8L"/"VP8X" kinds that carry
    // alpha): the box it stands in is the card's ONE corner (globals.css, .card-corner). With
    // clear corners in the picture, a pale sliver showed between the ink edge and the picture.
    expect(back.subarray(12, 16).toString("latin1")).toBe("VP8 ");
    // and the old mark, rebuilt from the company's icon in one color, is gone: its guide says the
    // Symbol is "always used exactly as supplied"
    expect(readdirSync(join(ROOT, "public/collab")).sort()).toEqual(["bankr-back.webp", "bankr-symbol.png"]);
  });

  it("takes the company's two colors, as its brand guide writes them: Purple and Orange", () => {
    // bankr-brand.vercel.app (September 2026): Black #09090B, Orange #FF5F39, Cream #E9E5D0, Purple
    // #7C3AED. The owner chose the two ("bankr is purple and orange... you can see it here
    // https://bankr.bot"), after a draft in Black and Orange.
    expect([MOCK.a, MOCK.b]).toEqual(["#7c3aed", "#ff5f39"]);
    // One line of the guide stands against the card, and the decision says so: its gradients are
    // "never orange to purple", and a set's tiles blend its two colors (lib/rarityFinish).
    expect(collabFinish({ a: MOCK.a, b: MOCK.b }).face).toEqual([MOCK.a, expect.any(String), MOCK.b]);
    const decision = readFileSync(join(ROOT, "docs/decisions.md"), "utf8").replace(/\s+/g, " ");
    expect(decision).toContain("Never orange to purple");
    expect(decision).toContain("it is his to weigh");
  });

  it("stands both sides in the card's one corner, with no rounding of their own", () => {
    const { container } = render(<CollabPage />);
    const sides = [...container.querySelectorAll("figure .card-stand > div")];
    expect(sides).toHaveLength(2);
    for (const box of sides) {
      expect(box.className).toBe("card-corner overflow-hidden border-[3px] border-ink");
      // nothing inside rounds itself: no Tailwind rounded-* class on the picture or its wrapper
      expect(box.innerHTML).not.toMatch(/class="[^"]*\brounded-/);
    }
  });

  it("the card's letters look at the pointer, as on Today, with nothing to press", () => {
    const { container } = render(<CollabPage />);
    const src = readFileSync(join(ROOT, "src/components/landing/CollabPage.tsx"), "utf8");
    expect(src).toContain("<SceneFrame scene=\"stage\" word={HERO} upper={RAISED} tier={COLLAB_TIER} collab={LOOK} watch />");
    // the word is not a button here: there is nothing to open
    expect(container.querySelector("figure .cf-word button")).toBeNull();
    const frame = readFileSync(join(ROOT, "src/components/scenes/SceneFrame.tsx"), "utf8");
    expect(frame).toContain("const gaze = useGaze(wordRow, lively && (!!onWord || watch));");
  });

  it("counts the set's five on the back: draw the back again if this number moves", () => {
    // The back's picture says "One of 189 Legendary words": the game's own count with this set's
    // five raised into it (lib/rarity tierCountsWith does the same for a real set).
    const rank = (t: string) => TIERS.findIndex((x) => x.name === t);
    const below = MOCK.words.filter((w) => rank(wordTier(w)) < rank(COLLAB_TIER)).length;
    expect(below).toBe(COLLAB_WORDS);
    expect(TIER_COUNTS[COLLAB_TIER] + below).toBe(189);
  });

  it("says so first, beside the cards, and in every picture's own description", () => {
    const { container } = render(<CollabPage />);
    const figure = container.querySelector("figure")!;
    expect(figure.firstElementChild?.tagName).toBe("FIGCAPTION");
    expect(figure.firstElementChild?.textContent).toBe(ILLUSTRATION);
    expect(ILLUSTRATION).toContain(`${MOCK.partner} is not a partner and has not endorsed this card`);
    const front = within(figure).getByRole("img", { name: /The front of a collab card/ });
    expect(front.getAttribute("aria-label")).toMatch(/^Illustration only, not a real set\./);
    const pictures = [...container.querySelectorAll("img")].filter((i) => i.getAttribute("src")?.startsWith("/collab/"));
    // the live front draws the stamp itself (the game's own card), under the front's one description
    expect(pictures.filter((i) => front.contains(i)).map((i) => i.getAttribute("src"))).toEqual([MOCK.stamp]);
    const alone = pictures.filter((i) => !front.contains(i));
    expect(alone.map((i) => i.getAttribute("src")).sort()).toEqual([MOCK.back, MOCK.stamp].sort());
    for (const i of alone) expect(i.getAttribute("alt"), i.getAttribute("src")!).toMatch(/^Illustration only/);
    // the mark is drawn in the card's own seal wherever it shows, and nothing is put on the mark itself
    const inks = collabCardLook({ a: MOCK.a, b: MOCK.b });
    const marks = pictures.filter((i) => i.getAttribute("src") === MOCK.stamp);
    expect(marks).toHaveLength(2);
    for (const m of marks) expect((m.parentElement as HTMLElement).style.backgroundImage).toBe(`url("${collabSealUri(inks.ink, inks.accent)}")`);
  });

  it("is kept out of search, and its title, description, and share picture never name the company", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(JSON.stringify(metadata).toLowerCase()).not.toContain(MOCK.partner.toLowerCase());
    expect(JSON.stringify(metadata)).toContain("/embed-image");
  });

  it("is linked from nowhere: the owner sends it", () => {
    const own = [join(ROOT, "src/app/collab"), join(ROOT, "src/components/landing/CollabPage.tsx")];
    const linking = [...sources(join(ROOT, "src/components")), ...sources(join(ROOT, "src/app")), ...sources(join(ROOT, "src/lib"))]
      .filter((f) => !own.some((o) => f.startsWith(o)))
      .filter((f) => /["'`]\/collab["'`/?#]/.test(readFileSync(f, "utf8")));
    expect(linking).toEqual([]);
    // and the company is named in this one file only
    const naming = [...sources(join(ROOT, "src"))].filter((f) => new RegExp(`\\b${MOCK.partner}\\b`).test(readFileSync(f, "utf8")));
    expect(naming.map((f) => f.slice(ROOT.length + 1))).toEqual(["src/components/landing/CollabPage.tsx"]);
  });
});

describe("what the page says", () => {
  it("derives the game's numbers", () => {
    const { container } = render(<CollabPage />);
    const text = container.textContent ?? "";
    expect(text).toContain(`The dictionary has ${WORD_COUNT.toLocaleString("en-US")} five-letter words.`);
    expect(text).toContain(`For the first ${GATE_HOURS_DEFAULT} hours, a player can claim one word of the set.`);
    expect(text).toContain(`pays its claim fee (${usd(claimFeeUsd(COLLAB_TIER))} for a ${COLLAB_TIER} word)`);
    expect(text).toContain(`${MOCK.words[0]} is a ${wordTier(MOCK.words[0])} word on its own.`);
    // the owner: "collab page should mention that the cards are one-of-one NFTs on Base"
    expect(text).toContain("Each card is a one-of-one NFT on Base.");
    expect(text).toContain("Each word is a one-of-one NFT on Base: it belongs to the player who claims it");
    expect(JSON.stringify(metadata)).not.toMatch(/NFT/); // the page's title and description stay without it
    // Legendary at least: a word that is rarer by itself keeps its own rarity (lib/rarity tierWith)
    expect(text).toContain(`A collab word is ${COLLAB_TIER} from the day its set is revealed, and a word that is rarer on its own keeps its rarity.`);
    expect(tierWith(MYTHICS[0], new Set([MYTHICS[0]]))).toBe("Mythic");
    expect(text).not.toMatch(/whatever it was before|all five\./);
  });

  it("gives the owner's terms as he gave them", () => {
    render(<CollabPage />);
    expect(TERMS.foundingSets).toBe(2);
    expect(TERMS.sponsorUsd).toBe(2500);
    expect(screen.getByRole("heading", { name: "The first two sets are free." })).toBeTruthy();
    expect(screen.getByText("$2,500").className).toContain("fig");
    expect(screen.getByText("$0").className).toContain("fig");
    expect(screen.getByText("For each set after launch, paid in USDC.")).toBeTruthy();
    const agreement = screen.getByRole("heading", { name: "What goes in the agreement" }).parentElement!;
    expect(within(agreement).getAllByRole("listitem").map((li) => li.textContent)).toEqual([...TERMS.agreement]);
    expect(TERMS.agreement).toHaveLength(4);
    // the mark is in color now (the owner, the same day), so the second point no longer says "one-color"
    expect(TERMS.agreement[1]).toBe("The partner supplies its colors and its logo, and gets one round of feedback on the card face.");
    expect(document.body.textContent).not.toMatch(/one-color|one color/i);
    expect(TERMS.agreement[3]).toBe("Neither side markets the words’ earnings as an investment. Both present them as collectibles that also earn.");
  });

  it("says who gets the words: players, never the partner", () => {
    const { container } = render(<CollabPage />);
    // no heading may say the cards are the partner's: the look is theirs, the words are the players'
    expect([...container.querySelectorAll("h1, h2, h3")].map((h) => h.textContent).filter((t) => /cards? (that )?(are|is) yours/i.test(t ?? ""))).toEqual([]);
    const box = screen.getByRole("heading", { name: "Who gets the words" }).parentElement!;
    expect(box.textContent).toContain("Players do.");
    expect(box.textContent).toContain("A set does not come with its words");
  });

  it("sends a partner to the game's own account, in a new tab", () => {
    render(<CollabPage />);
    const links = screen.getAllByRole("link", { name: /Message @lexigotchi on X|Start a set/ });
    expect(links.length).toBe(3);
    for (const a of links) {
      expect(a.getAttribute("href")).toBe("https://x.com/lexigotchi");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });
});

describe("the search of the dictionary", () => {
  it("keeps a query to the dictionary's own letters", () => {
    expect(cleanQuery("ank")).toBe("ANK");
    expect(cleanQuery(" b4n-k r!s")).toBe("BNKRS");
    expect(cleanQuery("")).toBe("");
  });

  it("finds every word that has the letters, the ones that begin with them first", () => {
    const hits = searchWords("ANK");
    expect(hits).toEqual([...WORDS.filter((w) => w.startsWith("ANK")), ...WORDS.filter((w) => w.includes("ANK") && !w.startsWith("ANK"))]);
    expect(hits).toContain(MOCK.words[0]);
    expect(searchWords("")).toEqual([]);
  });

  it("says what it found in one line", () => {
    expect(searchLine("", [])).toBe("Type a few letters to see every word that has them.");
    expect(searchLine("QQ", [])).toBe("No word has “QQ” in it.");
    expect(searchLine("ANK", ["ANKLE", "BANKS"])).toBe("2 words have “ANK” in them.");
    expect(searchLine("JAZ", ["JAZZY"])).toBe("1 word has “JAZ” in it.");
    expect(searchLine("CRANE", ["CRANE"])).toBe("CRANE is in the dictionary.");
    expect(searchLine("XXXXX", [])).toBe("XXXXX is not in the dictionary.");
  });

  it("lists what it finds, a page of it at most, and says nothing of who owns or holds a word", () => {
    const { container } = render(<WordSearch />);
    const input = screen.getByLabelText("Search the dictionary") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "a" } });
    expect(input.value).toBe("A");
    const all = searchWords("A");
    expect(all.length).toBeGreaterThan(SEARCH_SHOWN);
    const items = within(screen.getByRole("list", { name: "Words found" })).getAllByRole("listitem");
    expect(items.slice(0, SEARCH_SHOWN).map((li) => li.textContent)).toEqual(all.slice(0, SEARCH_SHOWN));
    expect(items[SEARCH_SHOWN].textContent).toBe(`and ${(all.length - SEARCH_SHOWN).toLocaleString("en-US")} more`);
    expect(container.textContent).not.toMatch(/owned|taken|held|available|claimed/i);
    fireEvent.change(input, { target: { value: "crane" } });
    expect(screen.getByText("CRANE is in the dictionary.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Words found" })).toBeNull();
  });

  it("is the page's own file, with no request in it: the dictionary ships with the page", () => {
    const src = readFileSync(join(ROOT, "src/components/landing/WordSearch.tsx"), "utf8");
    expect(src).not.toMatch(/fetch\(|\/api\//);
  });
});
