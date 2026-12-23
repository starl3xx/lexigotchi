#!/usr/bin/env node
// Runs this sheet's command blocks, in order, against a local fork of Base mainnet:
//
//   node docs/mainnet-run-sheet/rehearse.mjs --checkout <dir> [--letterpress day|later] [--seed-usd 240]
//
// `--checkout` is a throwaway worktree of the code the day deploys (the dictionary PR with the tier
// freeze on top), with contracts/lib vendored and node_modules linked. Never the main checkout: the
// blocks write a seed file and forge's broadcast record there, and this writes the fork's addresses over
// its config/deployments.json. The fork's RPC is BASE_MAINNET_RPC_URL,
// the app's own key: it answers only our site's origin, so anvil sends that. (forge can't, which is why
// the day itself uses a key of its own: step 2.14.)
//
// It reads each block the way the page does (the values as KEY="…" lines before the block's own text),
// runs it in zsh, and then does what the page does with the output: finds the pasted addresses, prices,
// and the head. Nothing reaches the real chain. It starts its own anvil on this machine and every block's
// RPC is that anvil. The deployer is a key made for the run, the Ledger is its public address unlocked by
// anvil, the answer seed is a throwaway, and the root is economy.json's (the real one writes a database).
//
// What it can't rehearse is printed at the end: the device, the console, Vercel, and the real root.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { load } from "./build.mjs";

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const FORK = process.env.BASE_MAINNET_RPC_URL;
const CHECKOUT = resolve(arg("checkout", ""));
const LETTERPRESS = arg("letterpress", "day");
const SEED_USD = Number(arg("seed-usd", "240"));
const PORT = Number(arg("port", "8645"));
const LOCAL = `http://127.0.0.1:${PORT}`;
const MAIN = join(homedir(), ".paradev/projects/lexigotchi");
if (!FORK) throw new Error("Set BASE_MAINNET_RPC_URL (the RPC to fork).");
if (!arg("checkout") || CHECKOUT === MAIN || !existsSync(join(CHECKOUT, "contracts/lib/forge-std"))) throw new Error("--checkout must be a throwaway worktree with contracts/lib, never the main checkout.");

const require = createRequire(join(CHECKOUT, "package.json"));
const { generatePrivateKey, privateKeyToAccount } = require("viem/accounts");

const rpc = async (method, params = []) => {
  const r = await fetch(LOCAL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
};
const hex = (n) => "0x" + BigInt(n).toString(16);

const sheet = load();
const fixed = Object.fromEntries(sheet.values.filter((v) => v.kind === "fixed").map((v) => [v.key, v.src]));
const vals = { ...fixed };
const choice = { letterpress: LETTERPRESS, deployer: "hot" };
for (const s of sheet.sections) for (const st of s.steps) if (st.choice && !(st.choice.key in choice)) choice[st.choice.key] = st.choice.opts.find((o) => o[3])?.[0] ?? "";

const deployerKey = generatePrivateKey();
const deployer = privateKeyToAccount(deployerKey).address;
vals.DEPLOYER = deployer; // the throwaway key, never the day's own deployer, whose key no script has

/** The block as the page writes it. */
function blockText(b) {
  const miss = b.needs.filter((k) => !vals[k]);
  if (miss.length) throw new Error(`missing ${miss.join(", ")}`);
  const pre = b.needs.map((k) => `${k}="${vals[k]}"`);
  b.optional.forEach((k) => pre.push(`${k}="${vals[k] ?? ""}"`));
  b.choices.forEach((k) => pre.push(`CHOICE_${k.toUpperCase()}="${choice[k] ?? ""}"`));
  return [...pre, b.code].join("\n");
}

/** One zsh for each block, with what sections 3's steps leave set in the owner's terminal. */
function sh(text) {
  const env = { ...process.env, BASE_DEPLOY_RPC_URL: LOCAL };
  const terminal = `DEP=(--private-key ${deployerKey})\nLEDGER_ARGS=(--unlocked --from ${vals.LEDGER})\n`;
  const r = spawnSync("zsh", ["-c", terminal + text.replaceAll("~/.paradev/projects/lexigotchi", CHECKOUT)], { env, encoding: "utf8", maxBuffer: 1 << 26 });
  return { code: r.status, out: (r.stdout + r.stderr).replaceAll(deployerKey, "<deployer key>").replaceAll(FORK, "<rpc>") };
}

const results = [];
const note = (id, ok, what) => { results.push([id, ok, what]); console.log(`${ok ? "✓" : "✗"} ${id}: ${what}`); };
const step = (id) => { for (const s of sheet.sections) for (const st of s.steps) if (st.id === id) return st; throw new Error(`no step ${id}`); };
function run(id, check, which = 0) {
  const st = step(id);
  const { code, out } = sh(blockText(st.blocks[which]));
  if (st.paste) for (const v of sheet.values.filter((x) => x.group === st.paste)) {
    const m = v.kind === "uint" ? null : out.match(new RegExp(`(?:^|\\n)\\s*${v.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+(0x[0-9a-fA-F]{40})`));
    if (m) vals[v.key] = m[1];
  }
  const [ok, what] = check(out, code);
  note(id, ok, what);
  if (!ok) { console.log(out.split("\n").slice(-60).join("\n")); throw new Error(`stopped at ${id}`); }
  return out;
}
const read = (to, sig, ...args) => spawnSync("cast", ["call", to, sig, ...args, "--rpc-url", LOCAL], { encoding: "utf8" }).stdout.trim().split(/\s/)[0];

const anvil = spawn("anvil", ["--fork-url", FORK, "--fork-header", "Origin: https://lexigotchi.fun", "--auto-impersonate", "--port", String(PORT), "--silent"], { stdio: "ignore" });
const stop = () => anvil.kill();
process.on("exit", stop);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(1)); // or the fork outlives this
const seedFile = join(CHECKOUT, "contracts/answer-chain.base-v3-seed.secret.json");

try {
  for (let i = 0; ; i++) {
    try { if (/anvil/i.test(await rpc("web3_clientVersion"))) break; } catch { /* not up yet */ }
    if (i > 60) throw new Error("anvil never answered");
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (Number(await rpc("eth_chainId")) !== 8453) throw new Error("the fork is not Base mainnet");
  console.log(`fork of Base mainnet at block ${Number(await rpc("eth_blockNumber"))}, Letterpress ${LETTERPRESS}`);
  for (const a of [deployer, vals.LEDGER, vals.KEEPER_ADDR, vals.PRICE_KEEPER_ADDR, vals.RELAYER_ADDR]) await rpc("anvil_setBalance", [a, hex(10n ** 18n)]);

  // Sections 1 to 3. The checkout gets a .env.local that holds only the fork's address.
  const envFile = join(CHECKOUT, ".env.local");
  if (existsSync(envFile) && !readFileSync(envFile, "utf8").startsWith("BASE_DEPLOY_RPC_URL=http://127.0.0.1")) throw new Error("the checkout has a .env.local of its own: use a throwaway one");
  writeFileSync(envFile, `BASE_DEPLOY_RPC_URL=${LOCAL}\n`);
  run("deploy-rpc", (o) => [o.trim() === "8453", "chain 8453"]);
  run("rpc", (o) => [o.trim() === "8453", "chain 8453"]);
  run("w-fund", (o, c) => [c === 0 && o.trim().split("\n").length === 5 && !/error/i.test(o), "five balances read"]);
  run("key", (o) => [o.trim() === deployer, "the deployer's address prints"], 2);

  // Section 4: a throwaway seed, and economy.json's own root in place of the salted one.
  rmSync(seedFile, { force: true });
  const econ = JSON.parse(readFileSync(join(CHECKOUT, "contracts/config/economy.json"), "utf8"));
  const seedOut = run("seed", (o, c) => [c === 0 && /answerPool: "v3"/.test(o) && new RegExp(`ANSWER_CHAIN_DAYS=${econ.wordCount}`).test(o), `answer pool v3, ${econ.wordCount} days`]);
  vals.V2_HEAD = seedOut.match(/ANSWERCHAIN_HEAD=(0x[0-9a-f]{64})/)[1];
  vals.ROOT = econ.dictionaryRoot;

  // Section 5: the price ladder at the live price, as the console's Launch tab writes it.
  const priced = spawnSync("npx", ["tsx", "-e", `
    import { DEFAULT_PARAMS as P } from "./src/lib/params";
    import { readRepegPrice } from "./src/lib/oracle/repegPrice";
    (async () => {
      const p = await readRepegPrice();
      if (!p.ok) throw new Error(p.reason);
      const w = (usd: number) => (BigInt(Math.round(usd / p.onchainUsd)) * 10n ** 18n).toString();
      console.log("PRICES " + JSON.stringify({ usd: p.onchainUsd, PACK_PRICE: w(P.prices.pack), ROLL_PRICE: w(P.prices.roll), CLAIM_PRICE: w(P.prices.claim), SNACK_PRICE: w(P.prices.snack), PRESTIGE_FEE: w(P.prestige.commitFeeUsd), SEED: w(${SEED_USD}) }));
    })();`], { cwd: CHECKOUT, encoding: "utf8", env: { ...process.env, NEXT_PUBLIC_CHAIN_ID: "8453", NEXT_PUBLIC_RPC_URL: FORK } });
  const pm = priced.stdout.match(/PRICES (\{.*\})/);
  if (!pm) throw new Error("no live price: " + priced.stderr.replaceAll(FORK, "<rpc>").slice(-400));
  const { usd, SEED, ...prices } = JSON.parse(pm[1]);
  Object.assign(vals, prices);
  if (!vals.POOL_SEED_WEI) vals.POOL_SEED_WEI = SEED;
  note("prices", true, `the ladder at $${usd.toExponential(3)}: a pack is ${BigInt(prices.PACK_PRICE) / 10n ** 18n} $WORD`);

  // Step 3.4, the stop: first with nothing in the relayer and no $WORD, then funded (on the fork only).
  await rpc("anvil_setBalance", [vals.RELAYER_ADDR, "0x0"]);
  run("gate", (o) => [(o.match(/✓/g) || []).length === 5 && (o.match(/✗/g) || []).length === 2, "an empty relayer and a missing seed both show ✗"]);
  await rpc("anvil_setBalance", [vals.RELAYER_ADDR, hex(10n ** 18n)]);
  await rpc("anvil_dealERC20", [deployer, vals.WORD_TOKEN_ADDR, hex(vals.POOL_SEED_WEI)]);
  run("gate", (o) => [(o.match(/✓/g) || []).length === 7 && !/✗/.test(o), "7 of 7"]);

  const clean = (o, c) => c === 0 && !/\bError\b|reverted/i.test(o);
  run("dry", (o, c) => [clean(o, c) && /SIMULATION COMPLETE/.test(o), "the simulation completes"]);
  const nonce = async (a) => Number(await rpc("eth_getTransactionCount", [a, "latest"]));
  const n0 = await nonce(deployer);
  if (n0 !== 0) throw new Error("the dry run sent something");
  run("go", (o, c) => [clean(o, c) && !!vals.SALE_FEES_ADDR && !!vals.FEE_ROUTER_ADDR, "11 addresses read from the log"]);
  const suiteTxs = (await nonce(deployer)) - n0;
  note("go", suiteTxs === 50, `${suiteTxs} transactions sent (the sheet says 50)`);

  // Section 6.
  if (choice.shop === "day") {
    run("shop-dry", (o, c) => [clean(o, c) && /SIMULATION COMPLETE/.test(o), "the simulation completes"]);
    const n = await nonce(deployer);
    run("shop-go", (o, c) => [clean(o, c) && !!vals.SHOP_ADDR && !!vals.COSMETICS_ADDR && !!vals.ADAPTER_ADDR, "3 addresses read from the log"]);
    const sent = (await nonce(deployer)) - n;
    note("shop-go", sent === 5, `${sent} transactions sent (the sheet says 5)`);
  }
  if (LETTERPRESS === "day") {
    run("press-dry", (o, c) => [clean(o, c) && /SIMULATION COMPLETE/.test(o), "the simulation completes"]);
    run("press-go", (o, c) => [clean(o, c) && !!vals.LETTERPRESS_ADDR, "the address read from the log"]);
  }

  // Section 7.
  run("pool-read", (o, c) => { const l = o.trim().split("\n").map((x) => x.split(" ")[0]); return [c === 0 && l[0] === "0" && BigInt(l[1]) >= BigInt(vals.POOL_SEED_WEI), "the pool is empty and the deployer holds the seed"]; });
  run("pool-go", (o, c) => [c === 0 && read(vals.FEE_ROUTER_ADDR, "poolBalance()(uint256)") === vals.POOL_SEED_WEI, "the pool holds the seed exactly"]);
  run("pool-go", (o) => [/Stop: the pool already holds/.test(o), "a second run sends nothing"]);

  // Section 8, twice each: the second run must do nothing.
  run("transfer", (o, c) => [c === 0 && (o.match(/^status\s+1/gm) || []).length === 10, "10 offers"]);
  run("transfer", (o) => [(o.match(/already offered/g) || []).length === 10, "a second run sends nothing"]);
  run("accept", (o, c) => [c === 0 && (o.match(/^status\s+1/gm) || []).length === 10, "10 accepts"]);
  run("accept", (o) => [(o.match(/nothing to accept/g) || []).length === 10, "a second run sends nothing"]);

  // Section 9.
  run("checks", (o) => { const m = o.match(/(\d+) passed, (\d+) failed, (\d+) skipped/); return [!!m && m[2] === "0" && !/✗/.test(o), m ? m[0] : "no summary line"]; });
  const reg = JSON.parse(readFileSync(join(CHECKOUT, "config/deployments.json"), "utf8"));
  const flags = ["wordsGate", "claimTiers", "rollRounds", "wordRollRounds", "feeCaps", "repegDayCaps"];
  flags.forEach((f) => { reg[f] = true; });
  Object.assign(reg.contracts, {
    feeRouter: vals.FEE_ROUTER_ADDR, letters: vals.LETTERS_ADDR, words: vals.WORDS_ADDR, rolls: vals.ROLLS_ADDR, staking: vals.STAKING_ADDR, prestige: vals.PRESTIGE_ADDR,
    answerChain: vals.ANSWER_CHAIN_ADDR, jackpot: vals.JACKPOT_ADDR, yieldDistributor: vals.YIELD_ADDR, bounty: vals.BOUNTY_ADDR, saleFees: vals.SALE_FEES_ADDR,
  });
  // Written over the throwaway checkout's own registry, so the app's code there finds the rehearsed
  // contracts (scripts/repeg-fork-check.ts, the keeper).
  if (vals.SHOP_ADDR) reg.shop = { ...reg.shop, shop: vals.SHOP_ADDR, cosmetics: vals.COSMETICS_ADDR, usdc: vals.USDC_ADDR };
  writeFileSync(join(CHECKOUT, "config/deployments.json"), JSON.stringify(reg, null, 2) + "\n");
  const rc = spawnSync("npm", ["run", "-s", "registry:check", "--", "--network", "base", "--rpc", LOCAL], { cwd: CHECKOUT, encoding: "utf8" });
  note("registry-check", rc.status === 0 && /all passed/.test(rc.stdout), `${(rc.stdout.match(/^PASS/gm) || []).length} passed, ${(rc.stdout.match(/^FAIL/gm) || []).length} failed`);
  if (rc.status !== 0) throw new Error(rc.stdout + rc.stderr);

  // Section 10: the Shop's faces.
  if (choice.shop === "day") {
    run("shop-items", (o, c) => [c === 0 && o.trim().endsWith("5") && read(vals.SHOP_ADDR, "itemCount()(uint256)") === "5", "5 items added"]);
    run("shop-items", (o) => [/Stop: itemCount is '5'/.test(o), "a second run sends nothing"]);
  }

  // What the later checks need: the fork stays up with --keep, and the values go to a file.
  const out = arg("values");
  if (out) writeFileSync(out, JSON.stringify({ rpc: LOCAL, vals, seedFile }, null, 2));
  const bad = results.filter((r) => !r[1]).length;
  console.log(`\n${results.length - bad} passed, ${bad} failed`);
  console.log("Not rehearsed here: the Ledger's own screen, the console (the price lines, the held sets), the real root, Vercel, and Basescan.");
  if (process.argv.includes("--keep")) { console.log(`The fork is still up at ${LOCAL}. Stop this process to end it.`); await new Promise(() => {}); }
  process.exitCode = bad ? 1 : 0;
} catch (err) {
  console.error(String(err instanceof Error ? err.message : err).replaceAll(deployerKey, "<deployer key>").replaceAll(FORK, "<rpc>"));
  process.exitCode = 1;
} finally {
  stop();
}
