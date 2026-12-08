/**
 * The mainnet run sheet (`docs/mainnet-run-sheet/`): the steps any agent reads and changes, and the
 * page built from them. This test holds the source to what the page relies on, keeps private
 * things out of a public folder, and checks every command block parses as shell.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { load, render, HERE } from "../docs/mainnet-run-sheet/build.mjs";
import { validate, NEVER } from "../docs/mainnet-run-sheet/parse.mjs";

const ROOT = resolve(__dirname, "..");
type Block = { l: string; needs: string[]; optional: string[]; choices: string[]; code: string; include?: string };
type Step = { id: string; t: string; status: string; source: string; blocks: Block[] };
type Section = { id: string; n: number; t: string; steps: Step[] };
const sheet = load() as unknown as { meta: Record<string, string>; sections: Section[]; values: { key: string }[] };
const steps = sheet.sections.flatMap((s) => s.steps);

describe("the mainnet run sheet", () => {
  it("is sound: every step has who, a build status, and a source, and every value it needs exists", () => {
    expect(validate(sheet)).toEqual([]);
  });

  it("has real content (a moved or emptied file would pass on nothing)", () => {
    expect(sheet.sections.length).toBeGreaterThanOrEqual(8);
    expect(steps.length).toBeGreaterThan(40);
    expect(sheet.meta.title).toBe("Lexigotchi mainnet run sheet");
  });

  it("cites files that exist: a step's source names the doc item it comes from", () => {
    const missing: string[] = [];
    for (const st of steps)
      for (const m of st.source.matchAll(/`([\w./-]+\.(?:md|mdx|ts|tsx|sol|json|mjs|sh|yml))`/g))
        if (!existsSync(join(ROOT, m[1])) && !existsSync(join(HERE, m[1]))) missing.push(`${st.id}: ${m[1]}`);
    expect(missing).toEqual([]);
  });

  it("keeps out what a public folder must never hold", () => {
    const hits: string[] = [];
    for (const f of readdirSync(HERE)) {
      const text = readFileSync(join(HERE, f), "utf8");
      for (const [re, what] of NEVER as [RegExp, string][]) if (re.test(text)) hits.push(`${f}: ${what}`);
    }
    expect(hits).toEqual([]);
  });

  // The owner pastes into zsh (the macOS default), and a rehearsal may run bash: both must parse.
  const shells = ["bash", "zsh"].filter((sh) => {
    try {
      execFileSync(sh, ["-c", "true"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  });

  it("parses every command block as shell (bash -n, and zsh -n where zsh exists), with its values filled in", () => {
    expect(shells).toContain("bash");
    const broken: string[] = [];
    for (const st of steps)
      for (const b of st.blocks)
        for (const sh of shells) {
          const text = [...b.needs, ...b.optional, ...b.choices.map((k) => `CHOICE_${k.toUpperCase()}`)].map((k) => `${k}="x"`).join("\n") + "\n" + b.code;
          try {
            execFileSync(sh, ["-n"], { input: text, stdio: ["pipe", "ignore", "pipe"] });
          } catch (e) {
            broken.push(`${sh}: ${st.id} / ${b.l}: ${String((e as { stderr?: Buffer }).stderr ?? e).trim()}`);
          }
        }
    expect(broken).toEqual([]);
  });

  it("has no comment in any command block: an interactive zsh runs a # line as a command, backticks and all", () => {
    // A # that starts a word is a comment in bash; `${x#*:}` (a parameter expansion) is fine.
    const hashes = steps.flatMap((st) => st.blocks.filter((b) => /(^|\s)#/m.test(b.code)).map((b) => `${st.id} / ${b.l}`));
    expect(hashes).toEqual([]);
  });

  it("sends only what a dry run simulated: each --broadcast block is a dry-run block plus --broadcast", () => {
    // A send that leans on an earlier terminal's exports would fall back to the script's defaults
    // (DeployLetterpress: WIRE=false, owner = sender) in a new terminal, with no error.
    const all = steps.flatMap((st) => st.blocks);
    const strip = (b: Block) => ({ needs: b.needs.join(" "), code: b.code.replace(" --broadcast", "") });
    const orphans = all
      .filter((b) => b.code.includes("--broadcast"))
      .filter((b) => !all.some((d) => !d.code.includes("--broadcast") && JSON.stringify(strip(d)) === JSON.stringify(strip(b))))
      .map((b) => `${steps.find((st) => st.blocks.includes(b))!.id} / ${b.l}`);
    expect(orphans).toEqual([]);
  });

  it("never loops over an unquoted string (zsh does not split one into words)", () => {
    const loops = steps.flatMap((st) => st.blocks.flatMap((b) => [...b.code.matchAll(/for \w+ in \$[A-Za-z_]+\s*;/g)].map((m) => `${st.id}: ${m[0]}`)));
    expect(loops).toEqual([]);
  });

  it("builds a page with the sheet inlined and nothing left to fill", () => {
    const html = render(sheet) as string;
    expect(html).not.toMatch(/@@[A-Z]+@@/);
    const json = html.match(/<script type="application\/json" id="run">([\s\S]*?)<\/script>/)?.[1] ?? "";
    expect(JSON.parse(json).sections.length).toBe(sheet.sections.length);
  });
});
