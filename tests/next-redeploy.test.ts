/**
 * docs/next-redeploy.md is the ONE list of what the next whole-suite redeploy ships and changes
 * (the owner, 2026-11-28: "make sure that's in a single location for us and that any future
 * changes make their way to wherever that info is stored"). This holds the parts of it a test can
 * see. Each failure says what to add to the file.
 *
 * It can't see held PRs, steps agreed in chat, database state, or settings outside the repo: those
 * rest on the CLAUDE.md rule.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const LIST = "docs/next-redeploy.md";
const list = readFileSync(join(ROOT, LIST), "utf8");

function walk(dir: string, keep: (path: string) => boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const path = `${dir}/${name}`;
    if (statSync(join(ROOT, path)).isDirectory()) out.push(...walk(path, keep));
    else if (keep(path)) out.push(path);
  }
  return out;
}

/**
 * What the deploy is built from: every contract and deploy script, and the constructor arguments
 * (`economy.json`: the caps, the root, the claim ladder). Never `contracts/lib` (vendored).
 */
function contractsFingerprint(): string {
  const files = [
    ...walk("contracts/src", (p) => p.endsWith(".sol")),
    ...walk("contracts/script", (p) => p.endsWith(".sol")),
    "contracts/config/economy.json",
  ].sort();
  const h = createHash("sha256");
  for (const f of files) h.update(`${f}\0${readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n")}\0`);
  return h.digest("hex").slice(0, 16);
}

/** Words that say something waits for the redeploy. Only phrases that name it: this test runs on every PR. */
const NAMES_THE_REDEPLOY =
  /held redeploy|next redeploy|until the redeploy|the redeploy['’]s PR|next test reset|rehearsal #5|testnet game keeps|keeps 2\.5×|stay at 2\.5×|Sepolia keeps|Sepolia['’]s (Words |AnswerChain )?predates/i;

/**
 * A file's text as one line of words: a line break and the comment marks or indent that start the
 * next line (` * `, `// `, `# `, `> `) become one space, so a phrase wrapped across two lines of a
 * comment or a paragraph still matches (Bugbot on #345: "held / * redeploy" in tests/actions.test.ts).
 */
function asOneLine(text: string): string {
  return text.replace(/[ \t]*\r?\n[ \t]*(?:(?:\*|\/\/+|#+|>)[ \t]*)?/g, " ").replace(/[ \t]+/g, " ");
}

/** History and the runbook's pointer are not copy to change; the list and this test name the phrases. */
const NOT_SCANNED = ["docs/decisions.md", "docs/web3-runtime-plan.md", LIST, "tests/next-redeploy.test.ts"];

const TEXT = /\.(ts|tsx|mjs|js|md|mdx|sol)$/;
function scanned(): string[] {
  const roots = ["src", "docs-site", "docs", "scripts", "tests", "contracts/src", "contracts/script", ".claude/rules"];
  const files = roots.flatMap((r) => walk(r, (p) => TEXT.test(p)));
  files.push("CLAUDE.md", "GAME_DOCUMENTATION.md", "README.md", "contracts/README.md", "contracts/AUDIT.md");
  return files.filter((f) => !NOT_SCANNED.includes(f) && !f.startsWith("docs/spec/"));
}

describe("docs/next-redeploy.md holds what the next redeploy changes", () => {
  it("names the contracts it ships: the fingerprint moves with any contract, script, or economy.json change", () => {
    const now = contractsFingerprint();
    const written = list.match(/Contracts fingerprint: `([0-9a-f]{16})`/)?.[1];
    expect(
      written,
      `The contracts changed since ${LIST} was last updated. Add the change to its "What the contracts ship" table, then set "Contracts fingerprint: \`${now}\`".`,
    ).toBe(now);
  });

  it("names every registry flag that is still false (each flips with a redeploy; none left is fine)", () => {
    const registry = JSON.parse(readFileSync(join(ROOT, "config/deployments.base-sepolia.json"), "utf8")) as Record<string, unknown>;
    const off = Object.entries(registry).filter(([, v]) => v === false).map(([k]) => k);
    for (const flag of off) expect(list.includes(`"${flag}"`), `Add "${flag}" (false in the Sepolia registry) to ${LIST}: what flips it, and when.`).toBe(true);
  });

  it("lists every file that says something waits for the redeploy", () => {
    const unlisted = scanned().filter((f) => NAMES_THE_REDEPLOY.test(asOneLine(readFileSync(join(ROOT, f), "utf8"))) && !list.includes(`\`${f}\``));
    expect(unlisted, `These say something waits for the redeploy. List each in ${LIST}, section 6, with what changes on the day.`).toEqual([]);
  });

  it("finds a phrase wrapped across two lines of a comment or a paragraph", () => {
    expect(NAMES_THE_REDEPLOY.test(asOneLine("runs the older Words until the held\n * redeploy."))).toBe(true);
    expect(NAMES_THE_REDEPLOY.test(asOneLine("until the\n  // redeploy"))).toBe(true);
    expect(NAMES_THE_REDEPLOY.test(asOneLine("Sepolia\nkeeps 2.5×"))).toBe(true);
  });

  it("docs-site/contracts.mdx shows exactly the contracts the mainnet registry holds", () => {
    // The switch PR ships this table with TODO_<key> links, so it fails here until the registry PR's
    // addresses are filled in: the docs never go live with a missing, extra, or Sepolia address.
    const registry = JSON.parse(readFileSync(join(ROOT, "config/deployments.json"), "utf8"));
    const held: Record<string, string | null | undefined> = {
      ...registry.contracts,
      shop: registry.shop?.shop,
      cosmetics: registry.shop?.cosmetics,
      itemFees: registry.shop?.itemFees,
      letterpress: registry.letterpress?.address,
    };
    const page = readFileSync(join(ROOT, "docs-site/contracts.mdx"), "utf8");
    expect(page).not.toContain("sepolia.basescan.org");
    const table = page.slice(page.indexOf("## Contracts on Base"), page.indexOf("## Claiming a word"));
    const shown = [...table.matchAll(/basescan\.org\/address\/(\w+)\)/g)].map((m) => m[1].toLowerCase());
    const want = Object.values(held).flatMap((a) => (a ? [a.toLowerCase()] : []));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.sort(), "docs-site/contracts.mdx and config/deployments.json name different contracts: update the table to the registry.").toEqual(want.sort());
  });

  it("scans real files (a moved folder would make the phrase check pass on nothing)", () => {
    expect(scanned().length).toBeGreaterThan(300);
  });
});
