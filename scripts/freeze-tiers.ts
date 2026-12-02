/**
 * Freeze a network's word tiers (decisions.md #106): `npm run tiers:freeze -- --network base`.
 *
 * Writes `src/lib/tierTables/{network}.v1.ts` (its export is `TIER_TABLE_V1`) and rewrites
 * `src/lib/tierTables/index.ts` to register it. From then on that network's `wordTier` answers from
 * the table: every frozen word keeps its tier forever, and a word added to the dictionary later takes
 * its tier from the table's score thresholds, scored with the table's own letter frequencies.
 *
 * Run it ONCE per network, at that network's deploy, BEFORE the dictionary root is built: the root's
 * leaves are (word, tier), so `npm run derive:contracts` must read the frozen tiers. It refuses to
 * overwrite a table: a frozen table is never edited, and a new one is a new version.
 *
 *   npm run tiers:freeze -- --network base           # mainnet, at its deploy
 *   npm run tiers:freeze -- --network base --dry     # print what it would freeze, write nothing
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { WORDS } from "../src/lib/dictionary";
import { LETTER_ODDS, TIERS, buildTierTable, rankWords, type TierTable } from "../src/lib/economy";
import { FROZEN_TIER_TABLES } from "../src/lib/tierTables";

const DIR = join(process.cwd(), "src/lib/tierTables");
const CHAIN_IDS: Record<TierTable["network"], TierTable["chainId"]> = { base: 8453, "base-sepolia": 84532 };

/** The registry file for these table files (`{network}.v1.ts`). The committed index.ts is this for []. */
export function renderTierIndex(files: readonly string[]): string {
  const entries = [...files].sort().map((f) => {
    const network = f.replace(/\.v1\.ts$/, "") as TierTable["network"];
    const name = `${network.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}V1`;
    return { f, network, name, chainId: CHAIN_IDS[network] };
  });
  const imports = entries.map((e) => `import { TIER_TABLE_V1 as ${e.name} } from "./${e.f.replace(/\.ts$/, "")}";\n`).join("");
  const body = entries.length ? `{\n${entries.map((e) => `  ${e.chainId}: ${e.name},\n`).join("")}}` : "{}";
  const state = entries.length
    ? ` * FROZEN: ${entries.map((e) => `${e.network} (${e.chainId})`).join(", ")}. Every other network derives its tiers.`
    : " * NONE IS FROZEN YET: every network derives its tiers. Base mainnet is frozen at its own deploy.";
  return `/**
 * Frozen tier tables, by chain id. decisions.md #106; see \`TierTable\` in src/lib/economy.ts for what
 * a table holds and why.
 *
 * \`npm run tiers:freeze -- --network base\` writes \`base.v1.ts\` here (its export is \`TIER_TABLE_V1\`,
 * never edited) and rewrites this file to register it. A network with no entry derives its tiers.
 *
${state}
 */
import type { TierTable } from "../economy";
${imports}
export const FROZEN_TIER_TABLES: Readonly<Partial<Record<TierTable["chainId"], TierTable>>> = Object.freeze(${body});

/** The frozen table for a NEXT_PUBLIC_CHAIN_ID value (Base mainnet, 8453, when unset), or undefined. */
export function frozenTierTableFor(chainId: string | undefined): TierTable | undefined {
  const id = Number(chainId?.trim() || 8453);
  return (FROZEN_TIER_TABLES as Record<number, TierTable | undefined>)[id];
}
`;
}

/** A table as the file that holds it. */
export function renderTierTable(table: TierTable): string {
  const counts = TIERS.map((t) => `${t.name} ${table.words[t.name].length}`).join(", ");
  return `/**
 * FROZEN tier table for ${table.network} (chain ${table.chainId}), version 1: decisions.md #106.
 * Written by \`npm run tiers:freeze\` on ${table.frozenAt}. NEVER EDIT: a word's tier is in its claim
 * proof (the (word, tier) leaf), its claim fee, and its earnings. A new table is a new version.
 *
 * The dictionary at the freeze: ${table.dictionarySize} words, sha256 ${table.dictionarySha256}.
 * ${counts}.
 */
import type { TierTable } from "../economy";

export const TIER_TABLE_V1: TierTable = ${JSON.stringify(table, null, 2)};
`;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function main(): void {
  const network = arg("network");
  if (network !== "base" && network !== "base-sepolia") throw new Error(`--network must be base or base-sepolia, got ${JSON.stringify(network)}`);
  const chainId = CHAIN_IDS[network];
  const file = `${network}.v1.ts`;
  if (FROZEN_TIER_TABLES[chainId] || existsSync(join(DIR, file))) {
    throw new Error(`${network} is already frozen (src/lib/tierTables/${file}). A frozen table is never edited.`);
  }
  const table = buildTierTable(rankWords(WORDS), {
    chainId,
    network,
    frozenAt: new Date().toISOString().slice(0, 10),
    dictionarySha256: createHash("sha256").update(WORDS.join("\n")).digest("hex"),
    letterFrequency: { ...LETTER_ODDS },
  });
  const counts = TIERS.map((t) => `${t.name} ${table.words[t.name].length}`).join(" · ");
  if (process.argv.includes("--dry")) {
    console.log(`would freeze ${network}: ${table.dictionarySize} words · ${counts}`);
    return;
  }
  writeFileSync(join(DIR, file), renderTierTable(table));
  const files = readdirSync(DIR).filter((f) => /\.v1\.ts$/.test(f));
  writeFileSync(join(DIR, "index.ts"), renderTierIndex(files));
  console.log(`✓ src/lib/tierTables/${file}  (${table.dictionarySize} words · ${counts})`);
  console.log(`✓ src/lib/tierTables/index.ts registers it. Next: commit both, then npm run derive:contracts.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
