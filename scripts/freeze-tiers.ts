/**
 * Freeze a network's word tiers (decisions.md #106): `npm run tiers:freeze -- --network base`.
 *
 * Writes `src/lib/tierTables/{network}.v1.ts` (the table WITHOUT its words: `TIER_TABLE_V1`, which the
 * browser loads) and `{network}.v1.words.ts` (its words: `TIER_WORDS_V1`, the server's record), and
 * rewrites `index.ts` and `words.ts` to register them. From then on that network's `wordTier` answers
 * from the table: every frozen word keeps its tier forever, and a word added to the dictionary later
 * takes its tier from the table's score thresholds, scored with the table's own letter frequencies.
 *
 * It REFUSES a table in which any word's tier differs from the one its score earns against the
 * thresholds (`tierTableDisagreements`: a tier's cut between two words of one score). The browser has
 * the thresholds only (decisions.md #111: it carries no word list), so they must give every frozen
 * word its frozen tier.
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
import { LETTER_ODDS, TIERS, buildTierTable, frozenTiersOf, rankWords, tierTableDisagreements, type TierTable } from "../src/lib/economy";
import { FROZEN_TIER_TABLES } from "../src/lib/tierTables";

const DIR = join(process.cwd(), "src/lib/tierTables");
const CHAIN_IDS: Record<TierTable["network"], TierTable["chainId"]> = { base: 8453, "base-sepolia": 84532 };

/** Each table file (`{network}.v1.ts`) as a registry entry. */
function entriesOf(files: readonly string[]) {
  return [...files].sort().map((f) => {
    const network = f.replace(/\.v1\.ts$/, "") as TierTable["network"];
    const name = `${network.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}V1`;
    return { f, network, name, chainId: CHAIN_IDS[network] };
  });
}

/** The registry file for these table files (`{network}.v1.ts`). The committed index.ts is this for []. */
export function renderTierIndex(files: readonly string[]): string {
  const entries = entriesOf(files);
  const imports = entries.map((e) => `import { TIER_TABLE_V1 as ${e.name} } from "./${e.f.replace(/\.ts$/, "")}";\n`).join("");
  const body = entries.length ? `{\n${entries.map((e) => `  ${e.chainId}: ${e.name},\n`).join("")}}` : "{}";
  const state = entries.length
    ? ` * FROZEN: ${entries.map((e) => `${e.network} (${e.chainId})`).join(", ")}. Every other network derives its tiers.`
    : " * NONE IS FROZEN YET: every network derives its tiers. Base mainnet is frozen at its own deploy.";
  return `/**
 * Frozen tier tables, by chain id, WITHOUT their words. decisions.md #106; see \`TierTable\` in
 * src/lib/economy.ts for what a table holds and why. The browser loads this file, so it holds no word
 * list (decisions.md #111): a table's words are the server's record, in \`words.ts\`.
 *
 * \`npm run tiers:freeze -- --network base\` writes \`base.v1.ts\` here (its export is \`TIER_TABLE_V1\`,
 * never edited) and \`base.v1.words.ts\`, and rewrites this file and \`words.ts\` to register them. A
 * network with no entry derives its tiers.
 *
${state}
 */
import type { FrozenTiers } from "../economy";
${imports}
export const FROZEN_TIER_TABLES: Readonly<Partial<Record<FrozenTiers["chainId"], FrozenTiers>>> = Object.freeze(${body});

/** The frozen table for a NEXT_PUBLIC_CHAIN_ID value (Base mainnet, 8453, when unset), or undefined. */
export function frozenTierTableFor(chainId: string | undefined): FrozenTiers | undefined {
  const id = Number(chainId?.trim() || 8453);
  return (FROZEN_TIER_TABLES as Record<number, FrozenTiers | undefined>)[id];
}
`;
}

/** The server's registry of the tables' words (\`words.ts\`). The committed words.ts is this for []. */
export function renderTierWordsIndex(files: readonly string[]): string {
  const entries = entriesOf(files);
  const imports = entries.map((e) => `import { TIER_WORDS_V1 as ${e.name} } from "./${e.f.replace(/\.ts$/, "")}.words";\n`).join("");
  const body = entries.length ? `{\n${entries.map((e) => `  ${e.chainId}: ${e.name},\n`).join("")}}` : "{}";
  return `/**
 * The frozen tier tables' WORDS, by chain id: the server's record of every word at a freeze, by tier
 * (decisions.md #106). SERVER ONLY: the browser loads \`index.ts\`, the tables without their words
 * (decisions.md #111), whose thresholds give every frozen word its frozen tier (the freeze refuses a
 * table where they don't). Written by \`npm run tiers:freeze\`, never by hand.
 */
import type { Tier, TierTable } from "../economy";
${imports}
export const FROZEN_TIER_WORDS: Readonly<Partial<Record<TierTable["chainId"], Readonly<Record<Tier, readonly string[]>>>>> = Object.freeze(${body});
`;
}

/** A table, without its words, as the file that holds it (the browser loads it). */
export function renderTierTable(table: TierTable): string {
  const counts = TIERS.map((t) => `${t.name} ${table.counts[t.name]}`).join(", ");
  return `/**
 * FROZEN tier table for ${table.network} (chain ${table.chainId}), version 1: decisions.md #106.
 * Written by \`npm run tiers:freeze\` on ${table.frozenAt}. NEVER EDIT: a word's tier is in its claim
 * proof (the (word, tier) leaf), its claim fee, and its earnings. A new table is a new version.
 *
 * The dictionary at the freeze: ${table.dictionarySize} words, sha256 ${table.dictionarySha256}.
 * ${counts}. Its words are in ${table.network}.v1.words.ts (server only, decisions.md #111).
 */
import type { FrozenTiers } from "../economy";

export const TIER_TABLE_V1: FrozenTiers = ${JSON.stringify(frozenTiersOf(table), null, 2)};
`;
}

/** A table's words, by tier, as the file that holds them (server only). */
export function renderTierWords(table: TierTable): string {
  return `/**
 * The words of the FROZEN tier table for ${table.network} (chain ${table.chainId}), version 1, by tier:
 * decisions.md #106. Written by \`npm run tiers:freeze\` on ${table.frozenAt}. NEVER EDIT. SERVER ONLY
 * (decisions.md #111): the browser loads ${table.network}.v1.ts, the table without them.
 */
import type { Tier } from "../economy";

export const TIER_WORDS_V1: Readonly<Record<Tier, readonly string[]>> = ${JSON.stringify(table.words, null, 2)};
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
  const counts = TIERS.map((t) => `${t.name} ${table.counts[t.name]}`).join(" · ");
  // The browser has the thresholds only: they must give every frozen word its frozen tier.
  const off = tierTableDisagreements(table);
  if (off > 0) {
    throw new Error(
      `${off} word(s) would take another tier from the thresholds than the table gives them (a tier's cut falls between two words of one score). Nothing written: the browser could not give them their frozen tier.`,
    );
  }
  if (process.argv.includes("--dry")) {
    console.log(`would freeze ${network}: ${table.dictionarySize} words · ${counts}`);
    return;
  }
  writeFileSync(join(DIR, file), renderTierTable(table));
  writeFileSync(join(DIR, file.replace(/\.ts$/, ".words.ts")), renderTierWords(table));
  const files = readdirSync(DIR).filter((f) => /\.v1\.ts$/.test(f));
  writeFileSync(join(DIR, "index.ts"), renderTierIndex(files));
  writeFileSync(join(DIR, "words.ts"), renderTierWordsIndex(files));
  console.log(`✓ src/lib/tierTables/${file}  (${table.dictionarySize} words · ${counts}), and its words in ${file.replace(/\.ts$/, ".words.ts")}`);
  console.log(`✓ src/lib/tierTables/index.ts and words.ts register them. Next: commit all four, then npm run derive:contracts.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
