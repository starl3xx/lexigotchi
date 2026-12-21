/**
 * The house copy rules, enforced on every string a player can see: no em dashes (use the mark the
 * sentence needs: a colon, a comma, a period, or brackets), curly apostrophes, and "onchain" as one
 * word. The scan reads the TypeScript syntax tree, so code comments, class names, imports, and other
 * code positions are skipped; JSX text, titles, aria-labels, toasts, and notification copy are not.
 *
 * A lone placeholder for a missing value uses an en dash ("–"), never an em dash.
 *
 * The second half is the messaging guide's word list (docs/messaging.md, decisions.md #24): the
 * never-write words and the "Instead of" terms, over a wider set of player-facing files and the player
 * docs. An exception goes in VOCAB_ALLOW with its reason, never by loosening a pattern.
 */
import { describe, it, expect } from "vitest";
import ts from "typescript";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["src/components/game", "src/components/cards", "src/lib/cardFacts.ts", "src/components/landing", "src/components/scenes", "src/lib/scenes.ts", "src/lib/howItWorks.ts", "src/lib/closestWord.ts", "src/lib/notify/templates.ts", "src/lib/market/deals.ts", "src/lib/earningsShare.ts", "src/lib/notify/kinds.ts", "src/lib/telegramCommands.ts", "src/lib/telegramRecap.ts", "src/lib/xPosts.ts", "src/lib/revealPicture.ts", "src/lib/telegramAlerts.ts", "src/lib/telegramReports.ts", "src/lib/telegramLink.ts", "src/lib/telegramWord.ts", "src/lib/telegramSales.ts", "src/lib/telegramLeaderboard.ts", "src/lib/boardInfo.ts", "src/components/legal", "src/app/terms", "src/app/privacy"];
const CODE_ATTR = /^(className|href|src|key|id|type|d|viewBox|fill|stroke|style|rel|target|role|method|name|htmlFor|transform|points|xmlns|preserveAspectRatio|mode|as|lang|dir|inputMode|autoComplete)$/;

function files(p: string): string[] {
  if (statSync(p).isDirectory()) return readdirSync(p).flatMap((f) => files(join(p, f)));
  return /\.tsx?$/.test(p) && !/\.test\./.test(p) ? [p] : [];
}

/**
 * Every rendered string in the player-facing UI, with where it lives. `jsx` marks JSX text, which is
 * always prose; a string literal can also be a code value (an enum member, a key), which the word
 * check tells apart by its shape.
 */
function renderedStrings(roots: readonly string[] = ROOTS): { where: string; text: string; jsx: boolean }[] {
  const out: { where: string; text: string; jsx: boolean }[] = [];
  for (const f of roots.flatMap(files)) {
    const src = readFileSync(f, "utf8");
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (n: ts.Node) => {
      const p = n.parent;
      let text: string | null = null;
      if (ts.isJsxText(n)) text = n.getText();
      else if (
        ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ||
        ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)
      ) {
        const code =
          (p && (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isCaseClause(p) || ts.isElementAccessExpression(p))) ||
          (p && ts.isJsxAttribute(p) && CODE_ATTR.test(p.name.getText())) ||
          (p && ts.isPropertyAssignment(p) && p.name === n);
        if (!code) text = n.text;
      }
      if (text?.trim()) out.push({ where: `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, text, jsx: ts.isJsxText(n) });
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

/** The player docs (docs-site/, served at lexigotchi.fun/docs by Mintlify): every page's prose, with
 *  fenced and inline code taken out. */
function docsProse(): { where: string; text: string }[] {
  return readdirSync("docs-site")
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => ({
      where: `docs-site/${f}`,
      text: readFileSync(join("docs-site", f), "utf8").replace(/```[\s\S]*?```/g, "").replace(/`[^`]*`/g, ""),
    }));
}

describe("player docs", () => {
  const pages = docsProse();
  it("finds the pages", () => expect(pages.length).toBeGreaterThan(5));
  it("have no em dashes", () => expect(pages.filter((p) => /—|&mdash;|&#8212;/.test(p.text)).map((p) => p.where)).toEqual([]));
  it("use curly apostrophes", () => expect(pages.filter((p) => /[A-Za-z]'[A-Za-z]/.test(p.text)).map((p) => p.where)).toEqual([]));
  it("spell onchain as one word", () => expect(pages.filter((p) => /\bon-chain\b/i.test(p.text)).map((p) => p.where)).toEqual([]));
  // Mintlify reads text between two dollar signs as LaTeX math: "paid in $WORD. As the price of $WORD"
  // rendered as an italic equation on 7 live pages. A backslash keeps a dollar sign literal in body
  // text; in frontmatter and tag attributes it would show as a backslash, so those stay bare.
  const FRONTMATTER = /^---\n[\s\S]*?\n---\n/;
  const TAG = /<\/?[A-Za-z][^>]*>/g;
  it("escape every dollar sign in body text, so Mintlify never sets it as math", () => {
    const bare = pages.filter((p) => /(?<!\\)\$/.test(p.text.replace(FRONTMATTER, "").replace(TAG, "")));
    expect(bare.map((p) => p.where)).toEqual([]);
  });
  it("leave dollar signs bare in frontmatter and tag attributes", () => {
    const escaped = pages.filter((p) => /\\\$/.test((p.text.match(FRONTMATTER)?.[0] ?? "") + (p.text.match(TAG) ?? []).join(" ")));
    expect(escaped.map((p) => p.where)).toEqual([]);
  });
});

describe("player-facing copy", () => {
  const strings = renderedStrings();

  it("finds the strings it is meant to check", () => {
    expect(strings.length).toBeGreaterThan(500);
  });

  it("has no em dashes", () => {
    expect(strings.filter((s) => /—|&mdash;|&#8212;/.test(s.text)).map((s) => s.where)).toEqual([]);
  });

  it("uses curly apostrophes", () => {
    expect(strings.filter((s) => /[A-Za-z]'[A-Za-z]|&apos;/.test(s.text)).map((s) => s.where)).toEqual([]);
  });

  it("spells onchain as one word", () => {
    expect(strings.filter((s) => /\bon-chain\b/i.test(s.text)).map((s) => s.where)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The messaging guide's words (docs/messaging.md, decisions.md #24)
// ---------------------------------------------------------------------------

/**
 * Words player-facing copy never uses: the guide's never-write list and its "Instead of" terms. The
 * Tamagotchi and Pokémon comparison stays internal (both are guarded trademarks). "Yield" is the
 * contracts' and the operators' word; a player reads "earns $WORD every day".
 */
const BANNED: readonly { term: string; re: RegExp; sample: string; everywhere?: boolean }[] = [
  { term: "lottery", re: /\blotter(y|ies)\b/i, sample: "It’s a daily lottery." },
  { term: "invest", re: /\binvest(s|ed|ing|ment|ments|or|ors)?\b/i, sample: "A smart investment." },
  { term: "NFT", re: /\bNFTs?\b/i, sample: "Your letters lock inside a Word NFT." },
  { term: "APR", re: /\bAPR\b/, sample: "Up to 40% APR." },
  { term: "APY", re: /\bAPY\b/, sample: "A 12% APY." },
  { term: "passive income", re: /\bpassive income\b/i, sample: "Earn passive income." },
  { term: "yield", re: /\byield(s|ed|ing)?\b/i, sample: "A sleepy word earns half its yield." },
  { term: "pump", re: /\bpump(s|ed|ing)?\b/i, sample: "Watch $WORD pump." },
  { term: "moon", re: /\bmoon(s|ing)?\b/i, sample: "To the moon." },
  // The card's vocabulary (decisions.md #54; starl3xx, 2026-11-27): the picture on a card's front
  // is its FACE, and the side is the FRONT. "Scene" is the code's word only (SceneId, `?scene=`,
  // the stored kind), so the pattern leaves out a class name or a key ("scene-fog", "word_scenes",
  // "lexigotchi:scene:local"). A colon after it is a key only when no space follows: "Scene: Spring"
  // is a label a player reads, and the first pattern let it through.
  { term: "scene", re: /(?<![-\w./:])scenes?(?![-\w=])(?!:\S)/i, sample: "Pick a scene." },
  // Care is SLEEP (decisions.md #63; starl3xx, 2026-11-27: "what if instead of *feeding* them, we
  // need to *wake* them? they get sleepy and then asleep - then we don't need an image or anything
  // to *give* them?"). A word is awake, sleepy, or asleep, and a player wakes it. Nothing is given,
  // so nothing is named: there is no snack. The contracts and the code keep their own names (`feed`,
  // `snack`, `hunger`, the states "peckish" and "hungry"): a bare code value is not prose.
  { term: "feed", re: /\b(un)?feed(s|ing)?\b/i, sample: "Feed your words." },
  { term: "fed", re: /\b(un)?fed\b/i, sample: "Is yours staked and fed?" },
  { term: "snack", re: /\bsnacks?\b/i, sample: "The first snack every day is free." },
  { term: "hungry", re: /\bhungr(y|ier|iest)\b/i, sample: "Your q is hungry." },
  { term: "hunger", re: /\bhunger\b/i, sample: "The hunger clock keeps running." },
  { term: "peckish", re: /\bpeckish\b/i, sample: "FUNKY is peckish." },
  // Never a code value either, so these are checked in every string, single words included: the
  // manifest's discovery tag "tamagotchi" was one (decisions.md #24).
  { term: "Lexidex", re: /\blexidex\b/i, sample: "Fill your Lexidex.", everywhere: true },
  { term: "Tamagotchi", re: /tamagotchi/i, sample: "A tamagotchi-style game.", everywhere: true },
  { term: "Pokémon", re: /pok[eé]mon/i, sample: "Like Pokemon, but letters.", everywhere: true },
  { term: "Pokédex", re: /pok[eé]dex/i, sample: "Complete your Pokédex.", everywhere: true },
  // A character of theirs is the same comparison: the Mint tab's old odds card ended on this one.
  { term: "Charizard", re: /charizard/i, sample: "Q is the Charizard.", everywhere: true },
];

/** Player-facing code: wider than the copy-rule roots, because a description or a reminder is copy too. */
const VOCAB_ROOTS = [
  "src/components",
  "src/app",
  "src/lib/howItWorks.ts",
  "src/lib/notify",
  "src/lib/site.ts",
  "src/lib/showcase.ts",
  "src/lib/scenes.ts",
  "src/lib/themes.ts",
  "src/lib/telegram.ts",
  "src/lib/telegramCommands.ts",
  "src/lib/telegramReports.ts",
  "src/lib/telegramLink.ts",
  "src/lib/telegramRecap.ts",
  "src/lib/telegramAlerts.ts",
  "src/lib/telegramWord.ts",
  "src/lib/telegramSales.ts",
  "src/lib/telegramLeaderboard.ts",
  "src/lib/boardInfo.ts",
  "src/lib/ascension.ts",
  "src/lib/market/deals.ts", // the sell forms' price ideas and the comparisons
  "src/lib/earningsShare.ts", // the earnings share card's words and the post's
];

/** Docs pages that keep their technical terms (the guide: token standards belong there). */
const DOCS_TECHNICAL = new Set(["docs-site/contracts.mdx", "docs-site/fairness.mdx"]);

/**
 * The exceptions, each with its reason. `where` is a path prefix: a folder, a file, or a file and
 * line ("src/x.tsx:12"). Keep it small: a new entry needs a reason a reviewer would accept.
 */
const VOCAB_ALLOW: readonly { where: string; term: string; reason: string }[] = [
  {
    where: "src/components/admin/",
    term: "yield",
    reason: "the operator console, not player-facing: operators read the contracts' own word (the Broadcast tab, whose text is posted, is not excused)",
  },
  {
    where: "src/components/admin/",
    term: "scene",
    reason: "the operator console names the stored kind: a card face is still kind `scene` in shop_items and word_picks (the Broadcast tab is not excused)",
  },
  // The contracts keep their own names for care (Staking.feed, snackPrice, peckishAfter, hungryAfter,
  // the Fed event), and the reminder's stored kind is still `hunger`. An operator sets and reads
  // those by name. What an operator POSTS is players' copy, so the Broadcast tab is not excused.
  ...(["fed", "snack", "peckish", "hungry", "hunger"] as const).map((term) => ({
    where: "src/components/admin/",
    term,
    reason: "the operator console names the contracts' own parameters and events and the reminder's stored kind (the Broadcast tab is not excused)",
  })),
  {
    where: "src/components/landing/CollabPage.tsx",
    term: "invest",
    reason: "the collab agreement's own clause, in the owner's words (decisions.md, \"The collab pitch page\"): \"Neither side markets the words' earnings as an investment\". It forbids the very thing this list forbids",
  },
  {
    where: "src/components/landing/collabPitches.ts",
    term: "yield",
    reason: "YIELD is one of the illustration set's five WORDS, the owner's choice (\"SMILE should be YIELD\"): a word of the dictionary, drawn in tiles. It is not copy about what a word earns, which stays \"earns $WORD every day\"",
  },
  {
    where: "src/components/landing/CollabPage.tsx",
    term: "NFT",
    reason: "the pitch page is read by a possible PARTNER, never by a player, and the owner asked for the word there (decisions.md, \"The collab pitch page\": \"collab page should mention that the cards are one-of-one NFTs on Base\"). The page's title and description stay without it (app/collab/page.tsx)",
  },
  {
    where: "src/app/terms/page.tsx",
    term: "invest",
    reason: "the Terms of Service must say in plain words that earnings are not a return on an investment and that buying letters or words is not an investment (decisions.md #96). Like the collab clause, it forbids the very thing this list forbids",
  },
  {
    where: "src/components/landing/OnchainSpecs.tsx",
    term: "NFT",
    reason: "dedicated 'Built on Base: what’s actually onchain' technical ownership block requested by the owner (2026-11-29) to explain ERC-1155 letters and 1-of-1 ERC-721 words; the rest of the landing page stays pet- and word-first without it",
  },
];
const allowed = (where: string, term: string) =>
  VOCAB_ALLOW.some((a) => a.term === term && where.startsWith(a.where) && !where.startsWith("src/components/admin/tabs/BroadcastTab.tsx"));

/** A string literal shaped like a code value (an enum member, a key, a path), not prose. */
const CODE_VALUE = /^[a-z0-9_:./#?=&-]*$/;

describe("the messaging guide's words", () => {
  it.each(BANNED)("the pattern for $term catches it", ({ re, sample }) => expect(re.test(sample)).toBe(true));
  it("the pattern for scene catches what a player reads, and leaves the code's own names alone", () => {
    const { re } = BANNED.find((b) => b.term === "scene")!;
    for (const prose of ["Pick a scene.", "Scenes, cases, and costumes stay with the seller.", "CRANE’s scene", "Scene: Spring", "Show the scene", "Scene:"]) {
      expect(re.test(prose), prose).toBe(true);
    }
    for (const code of ["cf-fog scene-fog is-hungry", "word_scenes", "/api/scenes?wallets=", "?scene=space", "lexigotchi:scene:local:CRANE", "scene:darka", "wordScenes", "scene-tone"]) {
      expect(re.test(code), code).toBe(false);
    }
  });
  it("every exception names a banned term and a reason", () => {
    for (const a of VOCAB_ALLOW) {
      expect(BANNED.map((b) => b.term)).toContain(a.term);
      expect(a.reason.length).toBeGreaterThan(20);
    }
  });

  const every = renderedStrings(VOCAB_ROOTS);
  const strings = every.filter((s) => s.jsx || !CODE_VALUE.test(s.text.trim()));
  const prose = new Set(strings);
  it("finds the strings it is meant to check", () => expect(strings.length).toBeGreaterThan(1000));

  it("player-facing code never uses them", () => {
    const hits = every.flatMap((s) =>
      BANNED.filter((b) => (b.everywhere || prose.has(s)) && b.re.test(s.text) && !allowed(s.where, b.term)).map(
        (b) => `${s.where} (${b.term}): ${s.text.trim().slice(0, 80)}`,
      ),
    );
    expect(hits).toEqual([]);
  });

  it("the player docs never use them (contracts and fairness keep their technical terms)", () => {
    const hits = docsProse()
      .filter((p) => !DOCS_TECHNICAL.has(p.where))
      .flatMap((p) =>
        p.text.split("\n").flatMap((line, i) =>
          BANNED.filter((b) => b.re.test(line) && !allowed(`${p.where}:${i + 1}`, b.term)).map((b) => `${p.where}:${i + 1} (${b.term})`),
        ),
      );
    expect(hits).toEqual([]);
  });
});
