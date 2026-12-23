/**
 * The browser carries no word list (decisions.md #111; the owner, 2026-12-02: held words "shouldn't
 * even be viewable"). No module the browser can load reaches a module that holds or reads the whole
 * dictionary: from every "use client" file, through every value import (a type import is erased),
 * static or dynamic. A chunk scan can't see a list that isn't built yet (a frozen tier table's
 * words); this graph can. `scripts/check-bundle-words.ts` (run after every build) checks the built
 * code itself.
 */
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { WORDS } from "@/lib/dictionary";
import { LIMIT, dictionaryWordsIn } from "../scripts/check-bundle-words";

const ROOT = join(__dirname, "..");

/** The modules that hold or read the whole list: the server's alone. */
const SERVER_ONLY = [
  "data/guess_words_clean.ts",
  "src/lib/dictionary.ts",
  "src/lib/ranking.ts",
  "src/lib/answerPool.ts",
  "src/lib/tierTables/words.ts",
  "src/lib/admin/dictionaryPlanCheck.ts",
  "src/lib/showcaseServer.ts",
  "src/lib/sceneSavesServer.ts",
  "src/lib/examplePool.ts",
];
const isServerOnly = (rel: string) => SERVER_ONLY.includes(rel) || /^src\/lib\/tierTables\/[^/]+\.words\.ts$/.test(rel);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(rel);
  }
  return out;
}

function resolve(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(ROOT, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = join(ROOT, dirname(from), spec);
  else return null; // a package
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const p = base + ext;
    if (existsSync(p) && statSync(p).isFile()) return relative(ROOT, p);
  }
  return null;
}

const parsed = new Map<string, ts.SourceFile>();
function source(rel: string): ts.SourceFile {
  let sf = parsed.get(rel);
  if (!sf) {
    sf = ts.createSourceFile(rel, readFileSync(join(ROOT, rel), "utf8"), ts.ScriptTarget.Latest, true, rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    parsed.set(rel, sf);
  }
  return sf;
}

/** A local import (`@/` or relative) that names no file: the graph would pass over it, so it fails. */
const unresolved: string[] = [];

/** The modules a file loads at run time: value imports and re-exports, and dynamic imports. */
export function valueImports(rel: string): string[] {
  const specs: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const typeOnly =
        c?.isTypeOnly ||
        (c && !c.name && c.namedBindings && ts.isNamedImports(c.namedBindings) && c.namedBindings.elements.length > 0 && c.namedBindings.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) specs.push(n.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const typeOnly = n.isTypeOnly || (n.exportClause && ts.isNamedExports(n.exportClause) && n.exportClause.elements.length > 0 && n.exportClause.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) specs.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      specs.push(n.arguments[0].text);
    }
    ts.forEachChild(n, visit);
  };
  visit(source(rel));
  const out: string[] = [];
  for (const spec of specs) {
    const p = resolve(rel, spec);
    if (p) out.push(p);
    else if (spec.startsWith("@/") || spec.startsWith(".")) unresolved.push(`${rel}: ${spec}`);
  }
  return out;
}

const isClient = (rel: string) => {
  const first = source(rel).statements[0];
  return !!first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) && first.expression.text === "use client";
};

describe("the browser's modules", () => {
  const files = walk("src");
  const clients = files.filter(isClient);

  it("finds the client entry points and reads their imports", () => {
    expect(clients.length).toBeGreaterThan(50);
    expect(clients).toContain("src/components/game/state.tsx");
    // the reader sees a value import, and passes over a type import
    expect(valueImports("src/app/api/dictionary/word/route.ts")).toContain("src/lib/ranking.ts");
    expect(valueImports("src/components/game/useWordLookup.ts")).not.toContain("src/app/api/dictionary/word/route.ts");
  });

  it("reach no module that holds or reads the whole dictionary", () => {
    // Breadth first from every client file, keeping the way in, so a failure names the chain.
    const via = new Map<string, string | null>();
    const queue: string[] = [];
    for (const c of clients) {
      via.set(c, null);
      queue.push(c);
    }
    while (queue.length) {
      const f = queue.shift()!;
      if (isServerOnly(f)) continue;
      for (const next of valueImports(f)) {
        if (via.has(next)) continue;
        via.set(next, f);
        queue.push(next);
      }
    }
    const chains = [...via.keys()].filter(isServerOnly).map((bad) => {
      const chain: string[] = [bad];
      for (let at = via.get(bad); at; at = via.get(at) ?? null) chain.unshift(at);
      return chain.join(" → ");
    });
    expect(chains).toEqual([]);
    // and every local import on the way was found (an import the reader can't place is never passed over)
    expect(unresolved).toEqual([]);
  });

  it("names every server-only module that exists", () => {
    for (const f of SERVER_ONLY) expect(existsSync(join(ROOT, f)), f).toBe(true);
  });
});

describe("the check over the built code (scripts/check-bundle-words.ts)", () => {
  it("counts the list in any shape it could be shipped in, and copy far below the limit", () => {
    const list = [...WORDS];
    expect(dictionaryWordsIn(JSON.stringify(list))).toBe(WORDS.length);
    expect(dictionaryWordsIn(list.join("").toLowerCase())).toBe(WORDS.length); // packed, read five at a time
    expect(dictionaryWordsIn(`x${list.join("")}`)).toBe(WORDS.length); // at any start
    expect(dictionaryWordsIn(list.join(" ").toLowerCase())).toBe(WORDS.length);
    expect(dictionaryWordsIn(`const a=${JSON.stringify(list.map((w) => w.toLowerCase()))}.join("|")`)).toBe(WORDS.length);
    expect(WORDS.length).toBeGreaterThan(LIMIT * 4);
    // the game's own copy: a few hundred ordinary words at most
    const copy = readFileSync(join(ROOT, "docs/messaging.md"), "utf8");
    expect(dictionaryWordsIn(copy)).toBeLessThan(LIMIT);
  });

  it("runs after every build", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts.postbuild).toBe("npm run check:bundle");
    // first, and joined by && alone, so its failure fails the build (the drawings' check follows it)
    expect(pkg.scripts["check:bundle"]).toMatch(/^tsx scripts\/check-bundle-words\.ts( && [^&|;]+)*$/);
  });
});
