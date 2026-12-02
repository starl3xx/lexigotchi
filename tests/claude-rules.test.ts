/**
 * The working notes for Claude sessions are split in two (2026-11-29): the root CLAUDE.md, which
 * Claude Code loads in every session, and `.claude/rules/<area>.md`, which it loads only when a
 * session reads or edits a file that the rule's `paths` names. This holds the split together.
 *
 * - The root stays lean, so the notes for one area go to that area's rule file. Its limit was
 *   48,000 characters until 2026-12-01, when the root was trimmed to about 17,500 (the owner:
 *   "keep it tight and lean"); 20,000 leaves room for a few lines, not for a second area.
 * - A rule file stays under 38,000 characters: Claude Code reads only the first 40,000 of a file it
 *   loads on demand, so the end of a longer one would be lost without a word.
 * - Its front matter parses. If it doesn't, Claude Code loads the rule in every session instead.
 * - Every `paths` pattern matches a real file. A pattern that matches nothing (a file renamed or
 *   moved) means the rule never loads, so its notes are lost in practice.
 * - The root's index names every rule file, and every file it names exists.
 */
import { describe, it, expect } from "vitest";
import { globSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const RULES_DIR = ".claude/rules";
const ROOT_LIMIT = 20_000;
const RULE_LIMIT = 38_000;

const root = readFileSync(join(ROOT, "CLAUDE.md"), "utf8");
const ruleFiles = readdirSync(join(ROOT, RULES_DIR)).filter((n) => n.endsWith(".md")).sort();

/** The `paths` list, in the one shape the rule files use: `paths:` then `  - "pattern"` lines. */
function pathsOf(text: string): string[] | null {
  const m = text.match(/^---\npaths:\n((?: {2}- "[^"\n]+"\n)+)---\n/);
  if (!m) return null;
  return [...m[1].matchAll(/ {2}- "([^"\n]+)"/g)].map((x) => x[1]);
}

describe("CLAUDE.md and .claude/rules/", () => {
  it(`keeps the root CLAUDE.md under ${ROOT_LIMIT.toLocaleString()} characters`, () => {
    expect(
      root.length,
      "CLAUDE.md is loaded in every session. Put the new note in its area's file in .claude/rules/ (the index under Architecture names them), and keep only what applies to every change here.",
    ).toBeLessThan(ROOT_LIMIT);
  });

  it("has rule files to check (a moved folder would pass on nothing)", () => {
    expect(ruleFiles.length).toBeGreaterThan(10);
  });

  for (const name of ruleFiles) {
    const text = readFileSync(join(ROOT, RULES_DIR, name), "utf8");

    it(`${name}: stays under ${RULE_LIMIT.toLocaleString()} characters`, () => {
      expect(
        text.length,
        `Claude Code reads only the first 40,000 characters of ${name}. Split it into two rule files by topic, and add the new one to the index in CLAUDE.md.`,
      ).toBeLessThan(RULE_LIMIT);
    });

    it(`${name}: opens with a paths list that every Claude Code session can read`, () => {
      const paths = pathsOf(text);
      expect(paths, `${name} must open with ---, then paths:, then one   - "pattern" line each, then ---.`).not.toBeNull();
      expect(paths!.length).toBeGreaterThan(0);
      // Braces are allowed by Claude Code, but keep patterns plain so this test reads them the same way.
      expect(paths!.filter((p) => /[{}]/.test(p)), "Write each pattern out; no braces.").toEqual([]);
    });

    it(`${name}: every paths pattern matches a file`, () => {
      const dead = (pathsOf(text) ?? []).filter((p) => globSync(p, { cwd: ROOT }).length === 0);
      expect(dead, `These patterns in ${name} match no file (renamed or moved?). Fix them, or the rule may never load.`).toEqual([]);
    });
  }

  it("the root's index names every rule file, and only files that exist", () => {
    const named = [...new Set([...root.matchAll(/^- `([a-z-]+\.md)`:/gm)].map((m) => m[1]))].sort();
    expect(named, "The index under Architecture in CLAUDE.md and the files in .claude/rules/ must list the same files.").toEqual(ruleFiles);
  });
});
