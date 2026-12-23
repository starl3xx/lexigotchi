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
import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import PitchRoute, { dynamic as pitchDynamic, metadata } from "@/app/collab/[partner]/page";
import { CollabPage, TERMS } from "@/components/landing/CollabPage";
import { PITCHES, PITCH_SLUGS, illustrationOf, pitchOf, type Pitch } from "@/components/landing/collabPitches";
import { SEARCH_SHOWN, WordSearch, cleanQuery, searchLine, searchWords } from "@/components/landing/WordSearch";
import { WORDS, WORD_COUNT, isWord } from "@/lib/dictionary";
import { LAUNCH_HELD } from "@/lib/launchCounts";
import { TIERS, TIER_COUNTS, wordTier, type Tier } from "@/lib/economy";
import { MYTHICS } from "@/lib/ranking";
import { usd } from "@/lib/howItWorks";
import { claimFeeUsd } from "@/lib/params";
import { COLLAB_TIER, tierWith } from "@/lib/rarity";
import { collabCardLook } from "@/lib/collabLook";
import { collabSealUri } from "@/lib/cardArt/collabSeal";
import { svgDataUri, svgDoc } from "@/lib/cardArt/engrave";
import { cardArt } from "@/lib/cardArt/scenes";
import { collabFinish } from "@/lib/rarityFinish";
import { COLLAB_WORDS, GATE_HOURS_DEFAULT, STAMP_MAX_BYTES, sniffStamp } from "@/lib/sets/rules";

// The words the game offers (GET /api/dictionary/words, decisions.md #111): every word unless a test says otherwise.
const offeredMock = vi.hoisted(() => ({ words: null as readonly string[] | null }));
// the server's one-word answer, from the bundled list (decisions.md #111: the browser has none)
vi.mock("@/components/game/useWordLookup", () => import("./word-lookup-mock"));
vi.mock("@/components/landing/useOfferedWords", async () => {
  const { WORDS } = await import("@/lib/dictionary");
  offeredMock.words ??= WORDS;
  return { useOfferedWords: () => ({ words: offeredMock.words, offered: new Set(offeredMock.words), failed: false }) };
});


const ROOT = resolve(__dirname, "..");
/** The first company's page: the cases below were written of it, and "every company has a page of its own" runs them all. */
const MOCK: Pitch = PITCHES.bankr;
const ILLUSTRATION = illustrationOf(MOCK);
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
    // one mark and one back a page, and nothing else in the folder (the first mark, rebuilt in one color, is gone)
    expect(readdirSync(join(ROOT, "public/collab")).sort()).toEqual(PITCH_SLUGS.flatMap((slug) => [`${slug}-back.webp`, `${slug}-symbol.png`]).sort());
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
    const { container } = render(<CollabPage pitch={MOCK} />);
    const heroCard = container.querySelector("figure .card-stand")!;
    expect(heroCard).toBeTruthy();
    expect(heroCard.className).toContain("sc-framed");
    // Flip the hero card so both faces mount, and check neither introduces a rounded-* class inside.
    const figure = container.querySelector("figure")!;
    fireEvent.click(within(figure).getByRole("button", { name: "Back" }));
    expect(heroCard.className).toContain("is-back");
    expect(heroCard.className).toContain("is-flipping");
    const faces = [...heroCard.querySelectorAll(".sc-face")];
    expect(faces).toHaveLength(2);
    for (const face of faces) {
      expect(face.innerHTML).not.toMatch(/class="[^"]*\brounded-/);
    }
    // Flipping back to the front via the toggle keeps the back mounted during the turn (no blank face).
    fireEvent.click(within(figure).getByRole("button", { name: "Front" }));
    expect(heroCard.className).not.toContain("is-back");
    expect(heroCard.className).toContain("is-flipping");
    expect(heroCard.querySelectorAll(".sc-face")).toHaveLength(2);
    // The live word preview card also stands in .card-stand > .card-corner with no inner rounding.
    const previewBox = container.querySelector("#words .card-stand > div")!;
    expect(previewBox.className).toBe("card-corner overflow-hidden border-[3px] border-ink");
    expect(previewBox.innerHTML).not.toMatch(/class="[^"]*\brounded-/);
  });

  it("the card's letters look at the pointer, as on Today, with nothing to press", () => {
    const { container } = render(<CollabPage pitch={MOCK} />);
    const src = readFileSync(join(ROOT, "src/components/landing/CollabPage.tsx"), "utf8");
    expect(src).toContain("<SceneFrame scene=\"stock\" word={hero} upper={RAISED} tier={COLLAB_TIER} collab={look} watch />");
    // the word is not a button here: there is nothing to open
    expect(container.querySelector("figure .cf-word button")).toBeNull();
    const frame = readFileSync(join(ROOT, "src/components/scenes/SceneFrame.tsx"), "utf8");
    expect(frame).toContain("const gaze = useGaze(wordRow, lively && (!!onWord || watch));");
  });

  // The owner, 2026-11-29, of the collab stock card (lib/cardArt/collabStock: the stock card with a
  // pinstriped wall in the set's two colors): "make sure the collab pages are updates as well".
  it("shows every company the collab stock card: both live fronts stand on Stock (light), the face every word starts on", () => {
    for (const slug of PITCH_SLUGS) {
      const pitch = pitchOf(slug)!;
      const { container, unmount } = render(<CollabPage pitch={pitch} />);
      // the picture the game's own card draws for this pair of colors, on the stock face
      const art = `url("${svgDataUri(svgDoc(cardArt("stock", COLLAB_TIER, collabCardLook({ a: pitch.a, b: pitch.b })), 1200, 675, true))}")`;
      expect(art, slug).toContain(encodeURIComponent('id="csh"')); // the collab stock's own pinstripes, not the plain stock's rays
      const fronts = [...container.querySelectorAll<HTMLElement>(".cf")];
      expect(fronts, slug).toHaveLength(2); // the hero's card, and the live preview of any word
      for (const front of fronts) {
        const arts = [...front.querySelectorAll<HTMLElement>(".cf-art")];
        expect(arts.map((a) => a.style.backgroundImage), slug).toEqual([art]);
        expect(front.className, slug).toContain("cf-pale"); // Stock (light) is the pale face (lib/cardArt/scenes PALE_SCENES)
      }
      // the hero's own description says what it shows, and still begins as every picture here does
      const label = within(container.querySelector("figure")!).getByRole("img", { name: /The front of a collab card/ }).getAttribute("aria-label")!;
      expect(label, slug).toBe(`Illustration only, not a real set. The front of a collab card: the word ${pitch.words[0]} in front of a pinstriped wall, in ${pitch.partner}’s colors, with ${pitch.partner}’s logo in its seal.`);
      expect(container.querySelector("figure")!.textContent, slug).toContain("The front: your colors on the frame, the wall, and the tiles, and your mark in a seal.");
      unmount();
    }
    // neither front is left on the Stage, where the page's card stood before
    for (const file of ["CollabPage.tsx", "CollabWordsExplorer.tsx", "CollabHeroCard.tsx"]) expect(readFileSync(join(ROOT, "src/components/landing", file), "utf8"), file).not.toMatch(/scene="stage"|on a stage/);
    expect(readFileSync(join(ROOT, "src/components/landing/CollabWordsExplorer.tsx"), "utf8")).toContain('<SceneFrame scene="stock" word={selected} upper={RAISED} tier={setTier} collab={look} watch />');
  });

  it("counts the set's five on the back: draw the back again if this number moves", () => {
    // The back's picture says "One of 205 Legendary words" (189 until the 2026-11-28 re-vendor, redrawn then): the game's own count with this set's
    // five raised into it (lib/rarity tierCountsWith does the same for a real set).
    const rank = (t: string) => TIERS.findIndex((x) => x.name === t);
    const below = MOCK.words.filter((w) => rank(wordTier(w)) < rank(COLLAB_TIER)).length;
    expect(below).toBe(COLLAB_WORDS);
    expect(TIER_COUNTS[COLLAB_TIER] + below).toBe(205);
  });

  it("says so first, beside the cards, and in every picture's own description", () => {
    const { container } = render(<CollabPage pitch={MOCK} />);
    const figure = container.querySelector("figure")!;
    expect(figure.firstElementChild?.tagName).toBe("FIGCAPTION");
    expect(figure.firstElementChild?.textContent).toBe(ILLUSTRATION);
    expect(ILLUSTRATION).toContain(`${MOCK.partner} is not a partner and has not endorsed this card`);
    const front = within(figure).getByRole("img", { name: /The front of a collab card/ });
    expect(front.getAttribute("aria-label")).toMatch(/^Illustration only, not a real set\./);
    // fills .sc-front instead of collapsing to height: 0 around the absolutely positioned .cf
    expect(front.className).toBe("absolute inset-0 h-full w-full");
    const preview = within(container.querySelector<HTMLElement>("#words")!).getByRole("img", { name: /Live preview of/ });
    expect(preview.getAttribute("aria-label")).toMatch(/^Illustration only, not a real set\./);
    // Flip the hero card so the back picture mounts, then verify every picture on the page.
    fireEvent.click(within(figure).getByRole("button", { name: "Back" }));
    const pictures = [...container.querySelectorAll("img")].filter((i) => i.getAttribute("src")?.startsWith("/collab/"));
    // Both live SceneFrame fronts draw the stamp under their own Illustration-only role="img".
    expect(pictures.filter((i) => front.contains(i)).map((i) => i.getAttribute("src"))).toEqual([MOCK.stamp]);
    expect(pictures.filter((i) => preview.contains(i)).map((i) => i.getAttribute("src"))).toEqual([MOCK.stamp]);
    const alone = pictures.filter((i) => !front.contains(i) && !preview.contains(i));
    expect(alone.map((i) => i.getAttribute("src")).sort()).toEqual([MOCK.back, MOCK.stamp].sort());
    for (const i of alone) expect(i.getAttribute("alt"), i.getAttribute("src")!).toMatch(/^Illustration only/);
    // the mark is drawn in the card's own seal wherever it shows, and nothing is put on the mark itself
    const inks = collabCardLook({ a: MOCK.a, b: MOCK.b });
    const marks = pictures.filter((i) => i.getAttribute("src") === MOCK.stamp);
    expect(marks).toHaveLength(3);
    for (const m of marks) expect((m.parentElement as HTMLElement).style.backgroundImage).toBe(`url("${collabSealUri(inks.ink, inks.accent)}")`);
  });

  it("is kept out of search, and its title, description, and share picture never name the company", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(JSON.stringify(metadata).toLowerCase()).not.toContain(MOCK.partner.toLowerCase());
    expect(JSON.stringify(metadata)).toContain("/embed-image");
  });

  it("is linked from nowhere: the owner sends it", () => {
    const own = [join(ROOT, "src/app/collab"), join(ROOT, "src/app/robots.ts"), join(ROOT, "src/components/landing/CollabPage.tsx"), join(ROOT, "src/components/landing/collabPitches.ts")];
    const linking = [...sources(join(ROOT, "src/components")), ...sources(join(ROOT, "src/app")), ...sources(join(ROOT, "src/lib"))]
      .filter((f) => !own.some((o) => f.startsWith(o)))
      .filter((f) => /["'`]\/collab["'`/?#]/.test(readFileSync(f, "utf8")));
    expect(linking).toEqual([]);
    // and the company is named in this one file only
    const naming = [...sources(join(ROOT, "src"))].filter((f) => new RegExp(`\\b${MOCK.partner}\\b`).test(readFileSync(f, "utf8")));
    expect(naming.map((f) => f.slice(ROOT.length + 1))).toEqual(["src/components/landing/collabPitches.ts"]);
  });
});

describe("what the page says", () => {
  it("derives the game's numbers", () => {
    const { container } = render(<CollabPage pitch={MOCK} />);
    const text = container.textContent ?? "";
    expect(text).toContain(`The dictionary has ${WORD_COUNT.toLocaleString("en-US")} words, with ${LAUNCH_HELD.toLocaleString("en-US")} held back for themed sets and partner collabs.`);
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
    render(<CollabPage pitch={MOCK} />);
    expect(TERMS.foundingSets).toBe(3);
    expect(TERMS.sponsorUsd).toBe(2500);
    expect(screen.getByRole("heading", { name: "The first three sets are free." })).toBeTruthy();
    expect(screen.getByText("$2,500").className).toContain("fig");
    expect(screen.getByText("$0").className).toContain("fig");
    expect(screen.getByText("For each sponsor set, paid in USDC.")).toBeTruthy();
    const agreement = screen.getByRole("heading", { name: "What goes in the agreement" }).parentElement!;
    expect(within(agreement).getAllByRole("listitem").map((li) => li.textContent)).toEqual([...TERMS.agreement]);
    expect(TERMS.agreement).toHaveLength(4);
    // the mark is in color now (the owner, the same day), so the second point no longer says "one-color"
    expect(TERMS.agreement[1]).toBe("The partner supplies its colors and its logo, and gets one round of feedback on the card face.");
    expect(document.body.textContent).not.toMatch(/one-color|one color/i);
    expect(TERMS.agreement[3]).toBe("Neither side markets the words’ earnings as an investment. Both present them as collectibles that also earn.");
  });

  it("says who gets the words: players, never the partner", () => {
    const { container } = render(<CollabPage pitch={MOCK} />);
    // no heading may say the cards are the partner's: the look is theirs, the words are the players'
    expect([...container.querySelectorAll("h1, h2, h3")].map((h) => h.textContent).filter((t) => /cards? (that )?(are|is) yours/i.test(t ?? ""))).toEqual([]);
    const box = screen.getByRole("heading", { name: "Who gets the words" }).parentElement!;
    expect(box.textContent).toContain("Players do.");
    expect(box.textContent).toContain("A set does not come with its words");
  });

  it("sends a partner to the game's own account, in a new tab", () => {
    render(<CollabPage pitch={MOCK} />);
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
    const hits = searchWords("ANK", WORDS);
    expect(hits).toEqual([...WORDS.filter((w) => w.startsWith("ANK")), ...WORDS.filter((w) => w.includes("ANK") && !w.startsWith("ANK"))]);
    expect(hits).toContain(MOCK.words[0]);
    expect(searchWords("", WORDS)).toEqual([]);
  });

  it("says what it found in one line", () => {
    const all = new Set(WORDS);
    expect(searchLine("", [], all, null)).toBe("Type a few letters to see every word that has them.");
    expect(searchLine("QQ", [], all, null)).toBe("No word has “QQ” in it.");
    expect(searchLine("ANK", ["ANKLE", "BANKS"], all, null)).toBe("2 words have “ANK” in them.");
    expect(searchLine("JAZ", ["JAZZY"], all, null)).toBe("1 word has “JAZ” in it.");
    expect(searchLine("CRANE", ["CRANE"], all, null)).toBe("CRANE is in the dictionary.");
    // a whole word it didn't find: what the server says (the browser has no word list, #111)
    expect(searchLine("XXXXX", [], all, null)).toBe("Looking up XXXXX…");
    expect(searchLine("XXXXX", [], all, { status: "none" })).toBe("XXXXX is not in the dictionary.");
    expect(searchLine("CRANE", [], all, { status: "held" })).toBe("CRANE joins the game in an upcoming themed set.");
    expect(searchLine("CRANE", [], null, null)).toBe("Opening the dictionary…");
  });

  it("lists what it finds, a page of it at most, and says nothing of who owns or holds a word", () => {
    const { container } = render(<WordSearch />);
    const input = screen.getByLabelText("Search the dictionary") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "a" } });
    expect(input.value).toBe("A");
    const all = searchWords("A", WORDS);
    expect(all.length).toBeGreaterThan(SEARCH_SHOWN);
    const items = within(screen.getByRole("list", { name: "Words found" })).getAllByRole("listitem");
    expect(items.slice(0, SEARCH_SHOWN).map((li) => li.textContent)).toEqual(all.slice(0, SEARCH_SHOWN));
    expect(items[SEARCH_SHOWN].textContent).toBe(`and ${(all.length - SEARCH_SHOWN).toLocaleString("en-US")} more`);
    expect(container.textContent).not.toMatch(/owned|taken|held|available|claimed/i);
    fireEvent.change(input, { target: { value: "crane" } });
    expect(screen.getByText("CRANE is in the dictionary.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Words found" })).toBeNull();
  });

  it("searches only the words the game offers, never the whole dictionary (decisions.md #111)", () => {
    const src = readFileSync(join(ROOT, "src/components/landing/WordSearch.tsx"), "utf8");
    expect(src).toContain("useOfferedWords()");
    expect(src).not.toMatch(/searchWords\(q\)/); // the default list is the whole dictionary
  });

  it("finds no held word, and says the game's one sentence of one typed whole", () => {
    offeredMock.words = WORDS.filter((w) => w !== "CRANE");
    try {
      render(<WordSearch />);
      const input = screen.getByLabelText("Search the dictionary") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "cran" } });
      expect(screen.queryByText("CRANE")).toBeNull();
      fireEvent.change(input, { target: { value: "crane" } });
      expect(screen.getByText("CRANE joins the game in an upcoming themed set.")).toBeTruthy();
    } finally {
      offeredMock.words = WORDS;
    }
  });

  it("lets a partner tap any illustration word or searched word to preview it live on the card", () => {
    const { container } = render(<CollabPage pitch={MOCK} />);
    const wordsSection = container.querySelector<HTMLElement>("#words")!;
    expect(within(wordsSection).getByRole("img", { name: new RegExp(`Live preview of ${MOCK.words[0]}`) })).toBeTruthy();

    // Tapping another word from the illustration's five updates the live card preview.
    const secondWord = MOCK.words[1];
    fireEvent.click(within(wordsSection).getByRole("button", { name: new RegExp(secondWord, "i") }));
    expect(within(wordsSection).getByRole("img", { name: new RegExp(`Live preview of ${secondWord}`) })).toBeTruthy();

    // Searching the dictionary and picking a match previews that word on the card too.
    const input = within(wordsSection).getByLabelText("Search the dictionary") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "CRAN" } });
    fireEvent.click(within(wordsSection).getByRole("button", { name: "CRANE" }));
    expect(within(wordsSection).getByRole("img", { name: /Live preview of CRANE/ })).toBeTruthy();
  });
});

describe("every company has a page of its own", () => {
  // The owner, 2026-11-28: "can you make the bankr collab page lexigotchi.fun/collab/bankr? we'll
  // make ones for Clanker and Base as well... they help w/the pitch"
  it("the pages are the registry's entries, and no other address is one", async () => {
    expect(pitchDynamic).toBe("force-dynamic");
    expect(PITCH_SLUGS).toContain("bankr");
    expect(PITCH_SLUGS).toContain("base");
    expect(PITCH_SLUGS).not.toContain("clanker");
    expect(PITCH_SLUGS).not.toContain("doodles");
    expect(PITCHES.base.words).toEqual(["BASED", "DENIM", "BUILD", "COINS", "CHAIN"]);
    for (const slug of PITCH_SLUGS) expect(slug).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(pitchOf("bankr")).toBe(PITCHES.bankr);
    for (const no of ["", "nobody", "clanker", "doodles", "BANKR", "__proto__", "constructor", "toString"]) {
      expect(pitchOf(no), no).toBeNull();
    }
    await expect(PitchRoute({ params: Promise.resolve({ partner: "clanker" }) })).rejects.toThrow();
    await expect(PitchRoute({ params: Promise.resolve({ partner: "doodles" }) })).rejects.toThrow();
  });

  it("a page shows its own company's card and names no other", async () => {
    for (const slug of PITCH_SLUGS) {
      const pitch = pitchOf(slug)!;
      const { container, unmount } = render(await PitchRoute({ params: Promise.resolve({ partner: slug }) }));
      expect(container.querySelector("figure")!.firstElementChild!.textContent, slug).toBe(illustrationOf(pitch));
      // "is a" or "is an": which of the two a page's own rarity takes is held by the next test
      expect(container.textContent, slug).toContain(`${pitch.words[0]} is a`);
      for (const other of PITCH_SLUGS.filter((s) => s !== slug)) {
        const otherPitch = (PITCHES as Record<string, Pitch>)[other];
        // Never leak another pitch's set, disclaimer, or assets.
        expect(container.textContent, `${slug} names ${other}'s set`).not.toContain(otherPitch.set);
        expect(container.textContent, `${slug} has ${other}'s disclaimer`).not.toContain(illustrationOf(otherPitch));
        expect(container.innerHTML, `${slug} uses ${other}'s stamp`).not.toContain(otherPitch.stamp);
        expect(container.innerHTML, `${slug} uses ${other}'s back`).not.toContain(otherPitch.back);
        // Every page mentions "Base" as the blockchain network, so only check bare partner name for others.
        if (otherPitch.partner !== "Base") {
          expect(container.textContent, `${slug} names ${other}`).not.toContain(otherPitch.partner);
        }
      }
      unmount();
    }
  });

  it("a rarity in a sentence takes the article its name asks for: an Uncommon word, a Rare word", () => {
    // A page whose first word is Uncommon on its own said "… is a Uncommon word on its own": the "a"
    // was typed, and the rarity is a value. The five names and the article each takes are written
    // out here, not worked out, so this does not lean on the code's own rule.
    const ARTICLE: Record<Tier, "a" | "an"> = { Common: "a", Uncommon: "an", Rare: "a", Legendary: "a", Mythic: "a" };
    expect(Object.keys(ARTICLE), "a rarity was renamed or added: write its article here").toEqual(TIERS.map((t) => t.name));
    const check = (pitch: Pitch, what: string) => {
      const { container, unmount } = render(<CollabPage pitch={pitch} />);
      const text = container.textContent ?? "";
      const own = wordTier(pitch.words[0]);
      // the two sentences that put an article before a rarity: the first word's own, and the one a collab word is treated as
      expect(text, what).toContain(`${pitch.words[0]} is ${ARTICLE[own]} ${own} word on its own.`);
      expect(text, what).toContain(`for ${ARTICLE[COLLAB_TIER]} ${COLLAB_TIER} word)`);
      // and nowhere on the page does a rarity stand after the other article
      for (const t of TIERS) expect(text, `${what}: ${t.name}`).not.toMatch(new RegExp(`\\b${ARTICLE[t.name] === "an" ? "a" : "an"} ${t.name}\\b`, "i"));
      unmount();
    };
    // every page as it is
    for (const slug of PITCH_SLUGS) check(pitchOf(slug)!, slug);
    // and a first word of each rarity, whatever the entries hold on the day: the first entry, with its first word changed
    for (const t of TIERS) {
      const word = WORDS.find((w) => wordTier(w) === t.name && !MOCK.words.includes(w))!;
      check({ ...MOCK, words: [word, MOCK.words[1], MOCK.words[2], MOCK.words[3], MOCK.words[4]] }, `a made-up set whose first word is ${t.name}`);
    }
  });

  it("every entry keeps the rules: five dictionary words, two colors, a mark the game would take, a back with no corners of its own", () => {
    for (const slug of PITCH_SLUGS) {
      const pitch = pitchOf(slug)!;
      expect(new Set(pitch.words).size, slug).toBe(COLLAB_WORDS);
      for (const w of pitch.words) expect(isWord(w), `${slug} ${w}`).toBe(true);
      expect(pitch.a, slug).toMatch(/^#[0-9a-f]{6}$/);
      expect(pitch.b, slug).toMatch(/^#[0-9a-f]{6}$/);
      expect(pitch.stamp).toBe(`/collab/${slug}-symbol.png`);
      expect(pitch.back).toBe(`/collab/${slug}-back.webp`);
      const stamp = readFileSync(join(ROOT, "public", pitch.stamp));
      expect(sniffStamp(stamp), slug).toBe("image/png");
      expect(stamp.length, slug).toBeLessThanOrEqual(STAMP_MAX_BYTES);
      expect(readFileSync(join(ROOT, "public", pitch.back)).subarray(12, 16).toString("latin1"), slug).toBe("VP8 ");
    }
  });

  it("the illustration's five fit a phone: a row's word is a step smaller under 409 px, and the row is tighter under 360 px", () => {
    // A row is five tiles and a rarity, and neither shrinks; a grid column is never narrower than
    // its widest row. At 40 px a tile a row needed a page 409 px wide, and under that the page cut
    // the three cards of "The words" off at its right edge. jsdom lays nothing out, so this holds
    // the sizes and the classes, and the sum that says why they fit; the widths themselves were
    // measured in Chromium and WebKit, from 320 px. A change to any of them means measuring again.
    const LABEL = 62.44; // "Uncommon", the longest rarity, as the row's label sets it (12 px, medium): the same in both engines
    // what a row needs: its border, its padding, its word, the gap, and the label
    const needs = (word: number, pad: number, gap: number) => 2 * 2 + 2 * pad + word + gap + LABEL;
    // what a page gives it: the page, less its gutters and the card's border and padding, plus what the list reaches into that padding
    const has = (page: number, reach: number) => page - 2 * 20 - 2 * 3 - 2 * 24 + 2 * reach;
    for (const slug of PITCH_SLUGS) {
      const { container, unmount } = render(<CollabPage pitch={PITCHES[slug]} />);
      const list = container.querySelector<HTMLElement>('#words ul[aria-label^="Illustration only"]')!;
      const rows = [...list.querySelectorAll<HTMLElement>("button")];
      expect(rows, slug).toHaveLength(COLLAB_WORDS);
      // the spacing the sum is made of: the card's, the list's reach under 360 px, and the row's own
      expect(list.closest(".cel")!.classList.contains("p-6"), slug).toBe(true);
      expect([...list.classList].filter((c) => /mx-/.test(c)), slug).toEqual(["-mx-3", "min-[360px]:mx-0"]);
      for (const row of rows) {
        expect([...row.classList].filter((c) => /(^|:)(px|gap)-/.test(c)), slug).toEqual(["gap-2", "px-2", "min-[360px]:gap-3", "min-[360px]:px-3"]);
        expect(row.classList.contains("border-2"), slug).toBe(true);
        // the label never gives way
        expect(row.querySelector(":scope > span")!.className, slug).toBe("shrink-0 text-xs font-medium text-ink/70");
        // the word twice, one render shown at a time: the smaller under 409 px, and today's from there
        const words = [...row.querySelectorAll<HTMLElement>(":scope > div")];
        expect(words.map((w) => [...w.classList].filter((c) => /hidden|\[409px\]/.test(c)).join(" ")), slug).toEqual(["min-[409px]:hidden", "hidden min-[409px]:flex"]);
        const [narrow, wide] = words.map((w) => {
          const tiles = [...w.querySelectorAll<HTMLElement>("[data-tc]")].map((t) => parseFloat(t.style.width));
          return { tiles, width: tiles.reduce((a, b) => a + b, 0) + (tiles.length - 1) * parseFloat(w.style.gap) };
        });
        expect(narrow.tiles, slug).toEqual([30, 30, 30, 30, 30]);
        expect(wide.tiles, slug).toEqual([40, 40, 40, 40, 40]);
        // today's row fits a page of 409 px and no narrower: the fault
        expect(needs(wide.width, 12, 12), slug).toBeLessThanOrEqual(has(409, 0));
        expect(needs(wide.width, 12, 12), slug).toBeGreaterThan(has(408, 0));
        // the smaller word fits today's row from 360 px, and the tighter row at 320 px
        expect(needs(narrow.width, 12, 12), slug).toBeLessThanOrEqual(has(360, 0));
        expect(needs(narrow.width, 8, 8), slug).toBeLessThanOrEqual(has(320, 12));
        // neither step does it alone, which is why both are there
        expect(needs(narrow.width, 12, 12), slug).toBeGreaterThan(has(344, 0));
        expect(needs(narrow.width, 8, 8), slug).toBeGreaterThan(has(320, 0));
      }
      unmount();
    }
  });

  it("the Dictionary preview's words fit a phone: its dashed boxes stand one to a row under 416 px, and two from there", () => {
    // The preview draws each of the set's words as five tiles in a dashed box, with a line under
    // it. The boxes stood two to a row on every phone, and a grid's columns share its width: they
    // DO get narrower than what is in them. So under 416 px a box's content was narrower than its
    // word, under 376 px the tiles stood on the dashed border, and at 344 px and under the last
    // tile of one word covered the first tile of the next. The boxes now stand one to a row until
    // a row of two holds a whole word. jsdom lays nothing out, so this holds the classes, the
    // sizes, and the sum that gives 416; the widths themselves were measured in Chromium and
    // WebKit, from 320 px. A change to any of them means measuring again.
    const LINE = 96.38; // "Legendary · $2.50" as the box's line sets it (12 px, medium): 96.38 px in Chromium, 96.35 in WebKit
    // what a dashed box's content has: the page, less its gutters, the outer box's border and
    // padding, the set's own box's border and padding, and the gaps of a row, shared among the
    // boxes of that row; then less the box's own border and padding
    const content = (page: number, aRow: number, gutter: number, pad: number) =>
      (page - 2 * gutter - 2 * 3 - 2 * pad - 2 * 2 - 2 * 16 - (aRow - 1) * 10) / aRow - 2 * 2 - 2 * 10;
    for (const slug of PITCH_SLUGS) {
      const { container, unmount } = render(<CollabPage pitch={PITCHES[slug]} />);
      const boxes = [...container.querySelectorAll<HTMLElement>("#moments .border-dashed")];
      expect(boxes, slug).toHaveLength(COLLAB_WORDS);
      const grid = boxes[0].parentElement!;
      const setBox = grid.parentElement!;
      const outer = setBox.parentElement!;
      // how many stand in a row: one (a grid with no columns named), two from 416 px, and the wider steps as they were
      expect([...grid.classList].filter((c) => /grid-cols-/.test(c)), slug).toEqual(["min-[416px]:grid-cols-2", "sm:grid-cols-3", "lg:grid-cols-5"]);
      // the spacing the sum is made of: the page's gutter, the two boxes around the grid, the grid's gap, and a dashed box's own
      const has = (el: Element, re: RegExp) => [...el.classList].filter((c) => re.test(c));
      expect(has(outer.parentElement!, /(^|:)px-/), slug).toEqual(["px-5", "sm:px-8"]);
      expect(has(outer, /(^|:)(p-|border-\[)/), slug).toEqual(["border-[3px]", "p-5", "sm:p-6"]);
      expect(has(setBox, /(^|:)(p-|border-\d)/), slug).toEqual(["border-2", "p-4"]);
      expect(has(grid, /(^|:)gap-/), slug).toEqual(["gap-2.5"]);
      for (const box of boxes) {
        expect(has(box, /(^|:)(px-|border-\d)/), slug).toEqual(["border-2", "px-2.5"]);
        // the word once, the game's own tiles at one size: never a smaller copy, never scaled
        const words = [...box.querySelectorAll<HTMLElement>(":scope > div")];
        expect(words, slug).toHaveLength(1);
        const tiles = [...words[0].querySelectorAll<HTMLElement>("[data-tc]")].map((t) => parseFloat(t.style.width));
        expect(tiles, slug).toEqual([22, 22, 22, 22, 22]);
        const word = tiles.reduce((a, b) => a + b, 0) + (tiles.length - 1) * parseFloat(words[0].style.gap);
        // the line under it is the one that was measured, or shorter (a longer one means measuring again), and the word is the wider of the two
        const line = box.querySelector(":scope > span")!;
        expect(line.textContent, slug).toBe(`${COLLAB_TIER} · ${usd(claimFeeUsd(COLLAB_TIER))}`);
        expect(line.textContent!.length, slug).toBeLessThanOrEqual("Legendary · $2.50".length);
        expect(LINE, slug).toBeLessThanOrEqual(word);
        // two a row hold a whole word from a page of 416 px and no narrower: the fault, and where the step is
        expect(content(416, 2, 20, 20), slug).toBeGreaterThanOrEqual(word);
        expect(content(415, 2, 20, 20), slug).toBeLessThan(word);
        // one a row holds it on the narrowest phone
        expect(content(320, 1, 20, 20), slug).toBeGreaterThanOrEqual(word);
        // and the wider steps hold it where each begins, with the wider spacing from 640 px
        expect(content(640, 3, 32, 24), slug).toBeGreaterThanOrEqual(word);
        expect(content(1024, 5, 32, 24), slug).toBeGreaterThanOrEqual(word);
      }
      unmount();
    }
  });

  it("the old address goes to the first company's page, as a passing redirect", () => {
    const src = readFileSync(join(ROOT, "src/app/collab/page.tsx"), "utf8");
    expect(src).toContain("redirect(`/collab/${PITCH_SLUGS[0]}`);");
    expect(src).not.toContain("permanentRedirect");
  });

  it("a page's title, description, and share picture name no company, and it gives no canonical address", () => {
    const text = JSON.stringify(metadata).toLowerCase();
    for (const slug of PITCH_SLUGS) {
      expect(text).not.toContain(slug);
      expect(text).not.toContain(PITCHES[slug].partner.toLowerCase());
    }
    expect(metadata.alternates).toBeUndefined();
  });

  it("reflects dynamic founding-slot availability, and never marks a word as held (decisions.md #97)", () => {
    const { container, unmount } = render(
      <CollabPage
        pitch={MOCK}
        availability={{ foundingTaken: 2, foundingPartners: ["Acme", "Beta"] }}
      />,
    );
    expect(container.textContent).toContain("1 of 3 free launch sets remains, alongside Acme and Beta");
    expect(container.textContent).toContain("One free founding set left.");
    expect(container.textContent).toContain("1 of 3 slots left");

    // The search says only whether a word is in the dictionary: the page knows of no held word.
    const wordsSection = container.querySelector<HTMLElement>("#words")!;
    const input = within(wordsSection).getByLabelText("Search the dictionary") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "CRAN" } });
    expect(within(wordsSection).getByRole("button", { name: "CRANE" })).toBeTruthy();
    expect(wordsSection.textContent).not.toContain("reserved");
    fireEvent.change(input, { target: { value: "CRANE" } });
    expect(wordsSection.textContent).toContain("CRANE is in the dictionary.");
    expect(within(wordsSection).getByRole("button", { name: /Preview CRANE/ })).toBeTruthy();
    unmount();

    // When showFoundingPartners is off (empty foundingPartners), no partner name appears.
    const { container: quiet, unmount: unmountQuiet } = render(
      <CollabPage
        pitch={MOCK}
        availability={{ foundingTaken: 1, foundingPartners: [] }}
      />,
    );
    expect(quiet.textContent).toContain("2 of 3 free launch sets remain");
    expect(quiet.textContent).toContain("Two free founding sets left.");
    expect(quiet.textContent).not.toContain("alongside Acme");
    expect(quiet.textContent).not.toContain("(alongside");
    unmountQuiet();
  });
});
