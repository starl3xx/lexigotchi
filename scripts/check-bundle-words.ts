/**
 * The built browser code carries no word list (decisions.md #111; the owner, 2026-12-02: held words
 * "shouldn't even be viewable"). Runs after every build (`postbuild`), so a deploy that would ship
 * the list fails instead. Counts only: it never prints a word.
 *
 * It counts the dictionary words in each file the browser is sent: every script chunk, every
 * prerendered page and its RSC payload, and every text file in `public/`. A word counts in any case, quoted or not, and a list joined
 * into one string counts too, with separators or without. Copy and code name a few hundred ordinary words at most; the list is 4,379,
 * so a file over `LIMIT` fails. `tests/browser-word-list.test.ts` holds the import graph that keeps
 * the list out in the first place.
 *
 *   npm run check:bundle                # after `next build`
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { WORDS } from "../src/lib/dictionary";

/** More dictionary words than this in one file is a list, not copy (the most today is about 360). */
export const LIMIT = 1000;

/**
 * How many different dictionary words a text holds, any case: each whole 5-letter run, and each
 * 5-letter slice of a long unbroken run of letters (a list packed into one string, read five at a
 * time), at whichever start finds the most.
 */
export function dictionaryWordsIn(text: string, words: ReadonlySet<string> = new Set(WORDS)): number {
  const found = new Set<string>();
  for (const m of text.matchAll(/(?<![A-Za-z])([A-Za-z]{5})(?![A-Za-z])/g)) {
    const w = m[1].toUpperCase();
    if (words.has(w)) found.add(w);
  }
  for (const m of text.matchAll(/[A-Za-z]{50,}/g)) {
    const run = m[0].toUpperCase();
    let best: string[] = [];
    for (let start = 0; start < 5; start++) {
      const hits: string[] = [];
      for (let i = start; i + 5 <= run.length; i += 5) if (words.has(run.slice(i, i + 5))) hits.push(run.slice(i, i + 5));
      if (hits.length > best.length) best = hits;
    }
    for (const w of best) found.add(w);
  }
  return found.size;
}

function files(dir: string, keep: (name: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, keep, out);
    else if (keep(name)) out.push(p);
  }
  return out;
}

function main(): void {
  const next = join(process.cwd(), ".next");
  const scripts = files(join(next, "static"), (n) => n.endsWith(".js"));
  const pages = files(join(next, "server", "app"), (n) => /\.(html|rsc|body)$/.test(n));
  const served = files(join(process.cwd(), "public"), (n) => /\.(json|txt|svg|html|js|xml|webmanifest|css|md)$/.test(n));
  if (scripts.length === 0) throw new Error("no built script chunks under .next/static: run it after `next build`");
  const words = new Set(WORDS);
  const counted = [...scripts, ...pages, ...served].map((f) => ({ f: relative(process.cwd(), f), n: dictionaryWordsIn(readFileSync(f, "utf8"), words) }));
  counted.sort((a, b) => b.n - a.n);
  const over = counted.filter((c) => c.n > LIMIT);
  const top = counted[0];
  console.log(
    `bundle words: ${scripts.length} chunks, ${pages.length} prerendered files, and ${served.length} public files; the most in one file is ${top?.n ?? 0} (${top?.f ?? "none"}), the limit ${LIMIT}`,
  );
  if (over.length) {
    for (const o of over) console.error(`✗ ${o.f}: ${o.n} dictionary words`);
    console.error("The browser would be sent the word list (decisions.md #111). Find the import with tests/browser-word-list.test.ts.");
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
