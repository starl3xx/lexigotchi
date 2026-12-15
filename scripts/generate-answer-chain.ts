/**
 * Generate the AnswerChain — the pre-committed daily jackpot-word schedule.
 *
 * Builds the reverse hash-chain `AnswerChain.sol` verifies on-chain:
 *   head = keccak256(abi.encode(word_1, salt_1, H_2))
 *   H_i  = keccak256(abi.encode(word_i, salt_i, H_{i+1}))
 *   H_N  = keccak256(abi.encode(word_N, salt_N, TERMINAL))
 * The TERMINAL is bytes32(0) ON PURPOSE: `setHead` works before the first reveal and, after that,
 * only once `currentCommit == 0`, i.e. after the chain is exhausted — any other terminal would brick
 * rotation.
 *
 * Words are drawn from a FROZEN answer pool (src/lib/answerPool.ts; `--pool`, default v3, the pool of
 * every new chain since decisions.md #136; v2 since #107 before it), UPPERCASE, matching `Words.claim` / the on-chain
 * `tokenId = keccak256(bytes(word))`, no repeats. The file records the pool, and the network's
 * registry must name the same one (`answerPool`): the keeper derives from the registry's.
 *
 *   npm run answerchain:generate                     # every word of v3 once (4,380 days) → contracts/answer-chain.secret.json
 *   npm run answerchain:generate -- --days 365
 *   npm run answerchain:generate -- --words my-schedule.txt --out other.secret.json --force
 *   npm run answerchain:generate -- --new-seed       # seeded: a 64-hex secret re-derives it all
 *   npm run answerchain:generate -- --seed <hex>     # rebuild a seeded chain's backup file (v2;
 *                                                    #   a v1 chain's backup needs --pool v1)
 *
 * The output file is the ENTIRE FUTURE ANSWER SCHEDULE — every (word, salt, next) preimage the
 * keeper reveals daily via `Jackpot.resolve`. It is a SECRET (leaking it makes every future jackpot
 * front-runnable) and it is IRREPLACEABLE (once the chain is live, `setHead` reverts `ChainLive`;
 * losing the file bricks jackpot resolution with no on-chain recovery). Back it up offline, never
 * commit it (`*.secret.json` is gitignored), and give the keeper runtime access to it.
 */
import { randomBytes, randomInt } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// The chain format, builder, verifier, and the seeded schedule live in src/lib/answerChain.ts so the
// keeper and the scheduled job share them. Re-exported here for existing callers and tests.
export {
  TERMINAL,
  buildAnswerChain,
  commitFor,
  seededSchedule,
  verifyAnswerChain,
  type BuiltChain,
  type ChainEntry,
  type ChainLink,
  type Hex32,
} from "../src/lib/answerChain";
import {
  ANSWER_POOLS,
  CURRENT_ANSWER_POOL,
  buildAnswerChain,
  fullScheduleDays,
  inAnswerPool,
  parseAnswerPool,
  schemeOf,
  seededSchedule,
  verifyAnswerChain,
  type AnswerPoolVersion,
  type ChainEntry,
  type Hex32,
} from "../src/lib/answerChain";

/** Crypto-random schedule: `days` distinct words of a frozen pool (partial Fisher–Yates). */
export function sampleSchedule(days: number, version: AnswerPoolVersion = CURRENT_ANSWER_POOL): ChainEntry[] {
  const words = ANSWER_POOLS[version];
  if (days < 1 || days > words.length) {
    throw new Error(`--days must be 1..${words.length} (distinct pool words, no repeats)`);
  }
  const pool = [...words];
  const entries: ChainEntry[] = [];
  for (let i = 0; i < days; i++) {
    const j = i + randomInt(pool.length - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
    entries.push({ word: pool[i], salt: `0x${randomBytes(32).toString("hex")}` });
  }
  return entries;
}

function arg(name: string): string | undefined {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(`--${name}=`.length);
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function main(): void {
  const version = parseAnswerPool(arg("pool") ?? CURRENT_ANSWER_POOL);
  const daysRaw = arg("days") ?? String(fullScheduleDays(version));
  const days = Number(daysRaw);
  if (!Number.isInteger(days)) throw new Error(`--days must be a whole number of days, got "${daysRaw}"`);
  const out = arg("out") ?? "contracts/answer-chain.secret.json";
  const wordsFile = arg("words");
  const force = process.argv.includes("--force");
  // Seeded mode: the whole schedule from one 32-byte secret (src/lib/answerChain.ts). --new-seed
  // makes one; --seed <hex> rebuilds from an existing one (e.g. to re-create the backup file).
  const newSeed = process.argv.includes("--new-seed");
  const seedArg = arg("seed");
  if ((newSeed || seedArg) && wordsFile) throw new Error("--words can't be combined with a seed");
  const seed = newSeed ? randomBytes(32).toString("hex") : seedArg;

  if (!out.endsWith(".secret.json")) {
    throw new Error(`--out must end in .secret.json (the gitignore guard): ${out}`);
  }
  if (existsSync(out) && !force) {
    throw new Error(`${out} already exists — a live chain's schedule must never be overwritten. ` +
      `Pass --force only if this chain has NOT been committed on-chain.`);
  }

  const entries = seed
    ? seededSchedule(seed, days, version)
    : wordsFile
    ? readFileSync(wordsFile, "utf8")
        .split("\n")
        .map((w) => w.trim().toUpperCase())
        .filter(Boolean)
        .map((word) => ({ word, salt: `0x${randomBytes(32).toString("hex")}` as Hex32 }))
    : sampleSchedule(days, version);

  // A hand-written list (--words) is checked against the live dictionary; a drawn one against its pool.
  const built = wordsFile ? buildAnswerChain(entries) : buildAnswerChain(entries, inAnswerPool(version));
  verifyAnswerChain(built);

  const payload = {
    generatedBy: "scripts/generate-answer-chain.ts",
    generatedAt: new Date().toISOString(),
    days: built.links.length,
    head: built.head,
    terminal: built.terminal,
    // The frozen pool it was drawn from; the network's registry `answerPool` must name the same one.
    ...(wordsFile ? {} : { pool: version }),
    // Present only for a seeded chain: the seed re-derives this whole file, so it IS the secret.
    ...(seed ? { scheme: schemeOf(version), seed: seed.replace(/^0x/i, "").toLowerCase() } : {}),
    schedule: built.links,
  };
  writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", { mode: 0o600 });
  chmodSync(out, 0o600); // writeFileSync's mode applies only at creation — enforce on --force overwrite too

  console.log(`✓ ${out}  (${built.links.length} days, self-verified)`);
  console.log(`  ANSWERCHAIN_HEAD=${built.head}`);
  if (!wordsFile) console.log(`  answerPool: "${version}" (the registry of the network that commits this head must say the same)`);
  if (seed) {
    console.log(`  ANSWER_CHAIN_DAYS=${built.links.length}`);
    console.log(`  ANSWER_CHAIN_SEED is in the file ("seed"). It is the keeper's only copy of the schedule:`);
    console.log(`  set it as a SECRET in the keeper's host, write it on paper, and never paste it in chat.`);
  }
  console.log(`  Publish the head for independent verification; the schedule file stays secret.`);
  console.log(`
  ⚠ CUSTODY: this file is the entire future jackpot answer schedule.
    - SECRET: leaking it makes every future jackpot front-runnable.
    - IRREPLACEABLE: once live, setHead reverts (ChainLive); losing it bricks resolution.
    Back it up offline NOW, and give the keeper service runtime access to it.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
