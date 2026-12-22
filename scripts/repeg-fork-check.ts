/**
 * The price keeper, end to end, against the contracts this network's registry names, on a local fork
 * (decisions.md #78). Unit tests can't show the contracts' cooldown, the nonce, or what a move
 * costs: this does.
 *
 *   anvil --fork-url https://sepolia.base.org --port 8612
 *   NEXT_PUBLIC_CHAIN_ID=84532 NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8612 npx tsx scripts/repeg-fork-check.ts
 *
 * Base Sepolia's suite is the one deployed today. For mainnet's (whose contracts also hold the daily
 * band, decisions.md #118), run it with NEXT_PUBLIC_CHAIN_ID=8453 IN THE CHECKOUT of the run sheet's
 * rehearsal, against the fork it leaves up (docs/mainnet-run-sheet/rehearse.mjs --keep): the rehearsal
 * writes its contracts into that checkout's config/deployments.json, which this reads.
 *
 * Nothing reaches the real chain and no real key is used: the price keeper is Anvil's public test
 * account, wired on the fork by the contracts' owner, impersonated. The first run uses the REAL
 * checked price (Base mainnet's pool and Chainlink, and GeckoTerminal); the shock runs inject one.
 * It refuses an RPC that isn't on this machine.
 */
import { createPublicClient, createTestClient, createWalletClient, http, parseEther } from "viem";
import { base, baseSepolia } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";

const local = (url: string | undefined) => !!url && /^[a-z]+:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url);
if (!local(process.env.NEXT_PUBLIC_RPC_URL)) throw new Error("NEXT_PUBLIC_RPC_URL must be a fork on this machine: this check changes the contracts' price keeper.");
const chain = [base, baseSepolia].find((c) => String(c.id) === process.env.NEXT_PUBLIC_CHAIN_ID);
if (!chain) throw new Error("Set NEXT_PUBLIC_CHAIN_ID to the forked network: 84532 (Base Sepolia) or 8453 (Base).");

// Anvil's well-known test key: public, worthless, and only ever used against a local fork.
const KEEPER_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const keeper = privateKeyToAccount(KEEPER_KEY);
const transport = http(process.env.NEXT_PUBLIC_RPC_URL);
const pub = createPublicClient({ chain, transport });
const anvil = createTestClient({ chain, transport, mode: "anvil" });

async function main() {
  const forked = await pub.getChainId();
  if (forked !== chain!.id) throw new Error(`The fork is chain ${forked}, not ${chain!.id}.`);
  const { addressOf } = await import("../src/lib/onchain/addresses");
  const { lettersAbi } = await import("../src/lib/onchain/abis");
  const { runRepeg } = await import("../src/lib/keeper/repegRun");
  const { readRepegPrice } = await import("../src/lib/oracle/repegPrice");
  const { readGameParams } = await import("../src/lib/onchain/reads");
  const env = { ...process.env, PRICE_KEEPER_PRIVATE_KEY: KEEPER_KEY };

  // Wire the test key as every contract's priceKeeper, as their owner.
  const keys = ["letters", "rolls", "words", "staking", "prestige"] as const;
  for (const k of keys) {
    const address = addressOf(k);
    const owner = (await pub.readContract({ address, abi: lettersAbi, functionName: "owner" })) as `0x${string}`;
    await anvil.impersonateAccount({ address: owner });
    await anvil.setBalance({ address: owner, value: parseEther("1") });
    const ow = createWalletClient({ account: owner, chain, transport });
    await ow.writeContract({ address, abi: lettersAbi, functionName: "setPriceKeeper", args: [keeper.address] });
    await anvil.stopImpersonatingAccount({ address: owner });
  }
  await anvil.setBalance({ address: keeper.address, value: parseEther("1") });
  // The price keeper's 24-hour history read is kept to the fork's own blocks (`historyFrom`): a
  // fork forwards older ranges to the public RPC, 200 blocks a request, and Base Sepolia's
  // contracts have never been repegged, so there is nothing older to find.
  const historyFrom = (await pub.getBlockNumber()) + 1n;
  const skip = async (s: number) => {
    await anvil.increaseTime({ seconds: s });
    await anvil.mine({ blocks: 1 });
  };
  const pack = async () => (await readGameParams()).wei.pack / 10n ** 18n;
  const gasOf = async (tx: string | undefined) => (tx ? (await pub.getTransactionReceipt({ hash: tx as `0x${string}` })).gasUsed : null);

  const before = await pack();
  const real = await readRepegPrice();
  if (!real.ok) throw new Error(`no checked price: ${real.reason}`);
  console.log(`price: onchain $${real.onchainUsd.toExponential(4)}, ${real.checkedBy} $${real.checkUsd.toExponential(4)}; pack ${before} $WORD`);

  // 1. The real price: every contract more than 1% off moves.
  const gas: bigint[] = [];
  const a = await runRepeg({ dry: false, env, price: real, historyFrom });
  if (a.status !== "ran") throw new Error(`run 1: ${a.status}`);
  for (const c of a.contracts) {
    console.log(`run 1  ${c.key.padEnd(8)} ${c.result.padEnd(12)} ${c.moves.map((m) => `${m.item} ${m.from} to ${m.to}`).join(", ")}`);
    const g = await gasOf(c.tx);
    if (g !== null) gas.push(g);
  }
  console.log(`pack ${before} to ${await pack()} $WORD`);

  // 2. Again at once: every contract that moved is inside its five-minute cooldown; nothing is sent.
  const b = await runRepeg({ dry: false, env, price: real, historyFrom });
  if (b.status !== "ran") throw new Error(`run 2: ${b.status}`);
  const moved = a.contracts.filter((c) => c.result === "moved").map((c) => c.key);
  for (const c of b.contracts) {
    if (moved.includes(c.key) && c.result !== "cooling_down") throw new Error(`run 2: ${c.key} was ${c.result}, not cooling_down`);
  }
  console.log(`run 2 (same block time): ${b.contracts.map((c) => `${c.key} ${c.result}`).join(", ")}`);

  // 3. $WORD falls 30% at once, so the pack's target jumps about 43%. Runs five minutes apart close
  //    it 20% a run, and never past 25% over the pack's price 24 hours ago (its price before run 1).
  const shock = { ...real, live: { ...real.live, priceUsd: real.live.priceUsd * 0.7 }, onchainUsd: real.onchainUsd * 0.7 };
  const cap = (before * 12_500n) / 10_000n;
  const steps: bigint[] = [];
  for (let i = 0; i < 4; i++) {
    await skip(301);
    const r = await runRepeg({ dry: false, env, price: shock, historyFrom });
    if (r.status !== "ran") throw new Error(`shock run ${i}: ${r.status}`);
    for (const c of r.contracts) {
      const g = await gasOf(c.tx);
      if (g !== null) gas.push(g);
    }
    const now = await pack();
    steps.push(now);
    if (now > cap) throw new Error(`pack ${now} passed the day cap ${cap}`);
  }
  console.log(`30% shock, a run every 5 min: pack ${steps.join(", ")} $WORD (day cap ${cap}, target ${Math.round(1 / shock.live.priceUsd)})`);
  if (steps.at(-1) !== cap) throw new Error(`expected the pack to stop at the day cap ${cap}, got ${steps.at(-1)}`);

  // 4. A cooldown about to end is waited for in the same run (Bugbot on #368): a move lands some
  //    seconds after its run starts, so the next five-minute run starts just before its cooldown
  //    ends. Move, jump to 12 s before the cooldown ends, and run again at a new price: every
  //    contract that moved must move again in that run, after waiting, not report cooling_down.
  await skip(301);
  const back = await runRepeg({ dry: false, env, price: real, historyFrom });
  if (back.status !== "ran") throw new Error(`recovery run: ${back.status}`);
  const movedBack = back.contracts.filter((c) => c.result === "moved").map((c) => c.key);
  if (movedBack.length === 0) throw new Error("recovery run moved nothing: the wait can't be shown");
  await skip(300 - 12);
  // The fork mines only on demand; a live chain makes a block every two seconds, so make them.
  const ticker = setInterval(() => void anvil.mine({ blocks: 1 }).catch(() => {}), 1_000);
  const t0 = Date.now();
  const higher = { ...real, live: { ...real.live, priceUsd: real.live.priceUsd * 1.1 }, onchainUsd: real.onchainUsd * 1.1 };
  const soon = await runRepeg({ dry: false, env, price: higher, historyFrom });
  clearInterval(ticker);
  const waited = (Date.now() - t0) / 1000;
  if (soon.status !== "ran") throw new Error(`run at the cooldown's end: ${soon.status}`);
  for (const c of soon.contracts) {
    if (movedBack.includes(c.key) && c.result !== "moved") throw new Error(`run at the cooldown's end: ${c.key} was ${c.result}, not moved`);
  }
  if (waited < 8) throw new Error(`the run took ${waited} s: it can't have waited for the cooldown`);
  console.log(`run 12 s before the cooldown ends: waited, then moved ${movedBack.join(", ")} (${waited.toFixed(1)} s)`);

  const gasPrice = await pub.getGasPrice();
  const most = gas.reduce((m, g) => (g > m ? g : m), 0n);
  const avg = gas.reduce((s, g) => s + g, 0n) / BigInt(gas.length || 1);
  console.log(`gas per move: ${avg} average, ${most} most (${gas.length} sends); fork gas price ${gasPrice} wei`);
  console.log("ok: repeg on the fork moves, waits out its cooldown, waits for one about to end, and holds the day cap");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
