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

  it("sends only what a dry run simulated: each --broadcast block is a dry-run block plus --broadcast --slow", () => {
    // A send that leans on an earlier terminal's exports would fall back to the script's defaults
    // (DeployLetterpress: WIRE=false, owner = sender) in a new terminal, with no error. And a send
    // without --slow goes on past a rejected transaction (LaunchTab.tsx), so a block that drops it
    // matches no dry run here and fails.
    const all = steps.flatMap((st) => st.blocks);
    const strip = (b: Block) => ({ needs: b.needs.join(" "), code: b.code.replace(" --broadcast --slow", "") });
    const orphans = all
      .filter((b) => b.code.includes("--broadcast"))
      .filter((b) => !all.some((d) => !d.code.includes("--broadcast") && JSON.stringify(strip(d)) === JSON.stringify(strip(b))))
      .map((b) => `${steps.find((st) => st.blocks.includes(b))!.id} / ${b.l}`);
    expect(orphans).toEqual([]);
  });

  it("sets every setting a deploy script reads, unless its default is the launch value", () => {
    // Deploy.s.sol falls back to an old constant for each price it is not given, and
    // DeployLetterpress to WIRE=false: a missing export sends the wrong contract with no error.
    // Each default kept on purpose names where the launch value is written down.
    const DEFAULTS: Record<string, string> = {
      DAILY_PRICE: "0: the daily letter is free (Deploy.s.sol, locked launch decision #1)",
      PECKISH_AFTER: "1 day: sleepy after a day (CLAUDE.md, staking)",
      HUNGRY_AFTER: "3 days: asleep after three (CLAUDE.md, staking)",
      MAX_MOVE_BPS: "2000: the documented repeg band (contracts/README.md)",
      ROYALTY_BPS: "250: the 2.5% ERC-2981 signal (CLAUDE.md, rewards first)",
      SWAP_ROUTER: "unset: $WORD only, no ETH swap at launch (docs/web3-runtime-plan.md)",
      USDC: "Circle's USDC on Base, the registry's shop.usdc",
      WETH: "Base's WETH predeploy",
      UNIVERSAL_ROUTER: "Uniswap's router on Base (DeployShop.s.sol is chain 8453 only)",
      USDC_WETH_FEE: "500: the USDC/WETH pool the adapter routes through (decisions.md, the route)",
      WORD_POOL_FEE: "the live WORD/WETH v4 pool's key",
      WORD_POOL_TICK_SPACING: "the live WORD/WETH v4 pool's key",
      WORD_POOL_HOOKS: "the live WORD/WETH v4 pool's key",
      WORD_POOL_ID: "the live WORD/WETH v4 pool's key",
      PEG_PACK_USDC: "1e6: a pack is $1",
      MAX_SLIPPAGE_BPS: "1000: the adapter's slippage cap",
      ROYALTY_RECEIVER: "the revenue wallet",
    };
    const unset: string[] = [];
    for (const st of steps)
      for (const b of st.blocks) {
        const m = b.code.match(/forge script script\/(\w+)\.s\.sol/);
        if (!m) continue;
        const reads = new Set([...readFileSync(join(ROOT, "contracts/script", `${m[1]}.s.sol`), "utf8").matchAll(/vm\.env\w*\("([A-Z0-9_]+)"/g)].map((x) => x[1]));
        const set = new Set(b.code.split("\n").filter((l) => l.startsWith("export ")).flatMap((l) => l.slice(7).match(/(?<![\w$])[A-Z_][A-Z0-9_]*(?==|\s|$)/g) || []));
        for (const k of reads) if (!set.has(k) && !DEFAULTS[k]) unset.push(`${st.id} / ${m[1]}: ${k}`);
      }
    expect(unset).toEqual([]);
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
