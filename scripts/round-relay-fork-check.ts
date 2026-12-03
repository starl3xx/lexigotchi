/**
 * A round of rolls, end to end, on a local fork of Base Sepolia (decisions.md #94).
 *
 * The route tests mock the relayer, so they can't say whether the batch the server sends really
 * finishes every roll of a round. This does: on a fork, it puts the NEW Rolls code at the deployed
 * Rolls address (its storage and wiring kept: `fork-rolls-swap.ts` moves the values the new layout
 * shifted), gives a test buyer five letters, rolls all five in
 * one `commitLooseRolls`, asks the real route handler to finish them, and checks what the chain
 * then holds: five outcome events in the relayer's one Multicall3 transaction, each the outcome the
 * route decided, and the letters and pity to match. The round is the app's own builder with the fee
 * cap (decisions.md #118), as mainnet will send it; the pack on the deployed Letters is its older,
 * uncapped call. Then a holder contract that refuses its UPPERCASE letter (contracts/test/mocks/
 * RefusingHolder.sol, the fourteenth audit pass's `relayer-gas-drain`) rolls ten letters, and the
 * route is asked again and again: each of its successes comes back as a signature for its wallet,
 * and the relayer's nonce moves only for the reveals that can land.
 *
 *   anvil --fork-url https://sepolia.base.org --port 8612
 *   NEXT_PUBLIC_CHAIN_ID=84532 NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8612 npx tsx scripts/round-relay-fork-check.ts
 *
 * Run `npm run contracts:build` first (it reads contracts/out/Rolls.sol/Rolls.json and
 * contracts/out/RefusingHolder.sol/RefusingHolder.json). Nothing reaches
 * the real chain, and no real key is used: the buyer, the signer, and the relayer are Anvil's public
 * test accounts, and the fork's Letters and Rolls are told to trust that signer (as their owner,
 * impersonated). It refuses an RPC that isn't on this machine, and any DATABASE_URL.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createPublicClient, createTestClient, createWalletClient, decodeEventLog, encodeFunctionData, erc20Abi, http, parseAbi, toFunctionSelector, type Abi, type Hex, type TransactionReceipt } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const local = (url: string | undefined) => !!url && /^[a-z]+:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url);
if (!local(process.env.NEXT_PUBLIC_RPC_URL)) throw new Error("NEXT_PUBLIC_RPC_URL must be a fork on this machine: this check replaces a contract's code.");
if (process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED) throw new Error("Run this with no DATABASE_URL.");
if (process.env.NEXT_PUBLIC_CHAIN_ID !== "84532") throw new Error("Set NEXT_PUBLIC_CHAIN_ID=84532 (the fork is Base Sepolia).");

// Anvil's well-known test keys: public, worthless, and only ever used against a local fork.
const buyer = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const SIGNER_KEY = "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a";
const RELAYER_KEY = "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6";
const signer = privateKeyToAccount(SIGNER_KEY);
const relayer = privateKeyToAccount(RELAYER_KEY);
process.env.SIGNER_PRIVATE_KEY = SIGNER_KEY;
process.env.SIGNER_DRAW_SECRET = "fork-check-not-a-real-secret";
process.env.RELAYER_PRIVATE_KEY = RELAYER_KEY;

const FORK = process.env.NEXT_PUBLIC_RPC_URL!;
const transport = http(FORK);
const pub = createPublicClient({ chain: baseSepolia, transport });
const anvil = createTestClient({ chain: baseSepolia, transport, mode: "anvil" });
const wallet = createWalletClient({ account: buyer, chain: baseSepolia, transport });
const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
const ROUND = [0, 1, 2, 3, 4]; // a b c d e

let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail, (_k, v) => (typeof v === "bigint" ? String(v) : v))}`}`);
};

async function main() {
  // imported after the env above is set: the route's modules read it
  const A = await import("../src/lib/onchain/addresses");
  const { lettersAbi, rollsAbi } = await import("../src/lib/onchain/abis");
  const { lettersRevealDigest } = await import("../src/lib/onchain/digests");
  const { UNCAPPED_ABI, commitLooseRollsCalls } = await import("../src/lib/onchain/actions");
  const { swapInNewRolls } = await import("./fork-rolls-swap");
  const { signDigest } = await import("../src/lib/onchain/signer");
  const { BUILDER_DATA_SUFFIX } = await import("../src/lib/onchain/builderCode");
  const route = await import("../src/app/api/roll/reveal/route");

  const rolls = A.addressOf("rolls");
  const letters = A.addressOf("letters");
  const word = A.wordTokenAddress();
  type Answer = { ok: boolean; error?: string; reveals?: Record<string, unknown>[] };
  const post = async (body: unknown) => {
    const res = await route.POST(new Request("http://local/api/roll/reveal", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "127.0.0.1" }, body: JSON.stringify(body) }));
    return { status: res.status, ...((await res.json()) as Answer) };
  };
  const send = async (to: Hex, data: Hex) => {
    const hash = await wallet.sendTransaction({ to, data });
    const receipt = await pub.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`reverted: ${hash}`);
    return receipt;
  };
  const read = <T,>(functionName: string, args: readonly unknown[] = []) =>
    pub.readContract({ address: rolls, abi: rollsAbi, functionName: functionName as never, args: args as never }) as Promise<T>;
  const asOwnerOf = async (contract: Hex, abi: typeof lettersAbi | typeof rollsAbi, fn: string, args: readonly unknown[]) => {
    const owner = (await pub.readContract({ address: contract, abi, functionName: "owner" as never })) as Hex;
    await anvil.setBalance({ address: owner, value: 10n ** 18n });
    await anvil.impersonateAccount({ address: owner });
    const w = createWalletClient({ account: owner, chain: baseSepolia, transport });
    await pub.waitForTransactionReceipt({ hash: await w.writeContract({ address: contract, abi, functionName: fn as never, args: args as never }) });
    await anvil.stopImpersonatingAccount({ address: owner });
  };

  // 1. The new Rolls code at the deployed address, its storage kept. Its immutables (the token, the
  //    router, Letters, Words) are the deployed one's, so a copy deployed with them has the same code.
  const kept = async () => ({
    owner: await read<Hex>("owner"),
    signer: await read<Hex>("signer"),
    rollPrice: await read<bigint>("rollPrice"),
    commitCount: await read<bigint>("commitCount"),
    staking: await read<Hex>("staking"),
  });
  const before = await kept();
  const artifact = JSON.parse(readFileSync(resolve(process.cwd(), "contracts/out/Rolls.sol/Rolls.json"), "utf8")) as { bytecode: { object: Hex } };
  const deployHash = await wallet.deployContract({
    abi: rollsAbi,
    bytecode: artifact.bytecode.object,
    args: [await read<Hex>("word"), await read<Hex>("feeRouter"), await read<Hex>("letters"), await read<Hex>("words"), before.rollPrice, before.signer],
  });
  const fresh = (await pub.waitForTransactionReceipt({ hash: deployHash })).contractAddress!;
  await swapInNewRolls(pub, anvil, rolls, (await pub.getCode({ address: fresh }))!);
  const after = await kept();
  check("the deployed Rolls keeps its storage under the new code (owner, signer, price, commits, staking)", JSON.stringify(after, (_k, v) => (typeof v === "bigint" ? String(v) : v)) === JSON.stringify(before, (_k, v) => (typeof v === "bigint" ? String(v) : v)), { before, after });

  // 2. Both contracts trust the test signer; the relayer has gas; the buyer has test $WORD.
  await asOwnerOf(letters, lettersAbi, "setSigner", [signer.address]);
  await asOwnerOf(rolls, rollsAbi, "setSigner", [signer.address]);
  await anvil.setBalance({ address: relayer.address, value: 10n ** 18n });
  const packPrice = (await pub.readContract({ address: letters, abi: lettersAbi, functionName: "packPrice" })) as bigint;
  const mint = parseAbi(["function mint(address,uint256)"]);
  const need = packPrice + before.rollPrice * 20n;
  await send(word, encodeFunctionData({ abi: mint, functionName: "mint", args: [buyer.address, need] }));
  await send(word, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [letters, packPrice] }));
  await send(word, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [rolls, before.rollPrice * 20n] }));

  // 3. Five letters, a to e: a pack, revealed with that draw by the test signer.
  const openPack = async (draw: number[]) => {
    const commitReceipt = await send(letters, encodeFunctionData({ abi: UNCAPPED_ABI.letters, functionName: "commitPack" }));
    let packId: bigint | null = null;
    for (const log of commitReceipt.logs) {
      if (log.address.toLowerCase() !== letters.toLowerCase()) continue;
      try {
        const ev = decodeEventLog({ abi: lettersAbi, data: log.data, topics: log.topics });
        if (ev.eventName === "Committed") packId = (ev.args as unknown as { commitId: bigint }).commitId;
      } catch {
        /* another event */
      }
    }
    if (packId === null) throw new Error("no Committed event");
    const sig = await signDigest(lettersRevealDigest({ letters, commitId: packId, buyer: buyer.address, letterIndexes: draw }));
    await send(letters, encodeFunctionData({ abi: lettersAbi, functionName: "reveal", args: [packId, draw, sig] }));
  };
  await openPack(ROUND);
  const held = async (ids: number[]) =>
    ((await pub.multicall({ allowFailure: false, contracts: ids.map((i) => ({ address: letters, abi: lettersAbi, functionName: "balanceOf" as const, args: [buyer.address, BigInt(i)] as const })) })) as bigint[]).map(Number);
  const lowerBefore = await held(ROUND);
  const upperBefore = await held(ROUND.map((i) => i + 26));
  check("the buyer holds a, b, c, d, and e", lowerBefore.every((n) => n > 0), lowerBefore);

  // 4. The round: one transaction, five commits, five fees. The app's builder, capped at the price
  //    shown, with the allowance already in place (so it is the one call).
  const shown = { wei: { roll: before.rollPrice } } as unknown as Parameters<typeof commitLooseRollsCalls>[1];
  const enough = { allowance: { rolls: before.rollPrice * 20n } } as unknown as Parameters<typeof commitLooseRollsCalls>[2];
  const roundCalls = commitLooseRollsCalls(ROUND, shown, enough, { capped: true });
  check("the capped round is ONE call to Rolls, commitLooseRolls(uint8[],uint256)", roundCalls.length === 1 && roundCalls[0].data!.startsWith(toFunctionSelector("commitLooseRolls(uint8[],uint256)")), roundCalls);
  let aboveRefused = false;
  try {
    const under = commitLooseRollsCalls(ROUND, { wei: { roll: before.rollPrice - 1n } } as unknown as typeof shown, enough, { capped: true });
    await pub.call({ account: buyer, to: rolls, data: under[0].data });
  } catch (err) {
    aboveRefused = /PriceAboveMax|0x8b8675a5/.test(String((err as Error)?.message ?? err));
  }
  check("a round capped one wei under the price is refused (PriceAboveMax), and charges nothing", aboveRefused);
  const wordBefore = (await pub.readContract({ address: word, abi: erc20Abi, functionName: "balanceOf", args: [buyer.address] })) as bigint;
  const roundReceipt = await send(rolls, roundCalls[0].data!);
  const committed = (r: TransactionReceipt) => {
    const out: { id: bigint; letterIndex: number; pity: number }[] = [];
    for (const log of r.logs) {
      if (log.address.toLowerCase() !== rolls.toLowerCase()) continue;
      try {
        const ev = decodeEventLog({ abi: rollsAbi, data: log.data, topics: log.topics });
        if (ev.eventName === "RollCommitted") {
          const a = ev.args as unknown as { commitId: bigint; letterIndex: number; pity: number };
          out.push({ id: a.commitId, letterIndex: Number(a.letterIndex), pity: Number(a.pity) });
        }
      } catch {
        /* another event */
      }
    }
    return out;
  };
  const commits = committed(roundReceipt);
  const wordAfter = (await pub.readContract({ address: word, abi: erc20Abi, functionName: "balanceOf", args: [buyer.address] })) as bigint;
  check("one transaction made five commits, in the order given, with consecutive ids", commits.length === 5 && commits.every((c, k) => c.letterIndex === ROUND[k] && c.id === commits[0].id + BigInt(k)), commits);
  check("and took five full roll fees", wordBefore - wordAfter === before.rollPrice * 5n, { paid: wordBefore - wordAfter, fee: before.rollPrice });
  console.log(`NOTE  the round's commit used ${roundReceipt.gasUsed} gas`);
  let repeatRefused = false;
  try {
    await pub.simulateContract({ account: buyer, address: rolls, abi: rollsAbi, functionName: "commitLooseRolls", args: [[0], before.rollPrice] });
  } catch (err) {
    repeatRefused = /RollOpen/.test(String((err as Error)?.message ?? err));
  }
  check("a letter whose roll is open can't join another round (RollOpen)", repeatRefused);

  // 5. What the route decides, before anything is sent: one signature and one outcome per roll.
  const ids = commits.map((c) => String(c.id));
  const plain = await post({ commitIds: ids });
  const decided = (plain.reveals ?? []).map((r) => r.success as boolean);
  check("without relay: a signature and an outcome for each roll, in order", plain.ok && plain.reveals?.length === 5 && plain.reveals.every((r, k) => r.commitId === ids[k] && typeof r.signature === "string" && typeof r.success === "boolean"), plain);

  // 6. Relayed: ONE transaction finishes all five, and the chain applies each outcome decided.
  const nonce = await pub.getTransactionCount({ address: relayer.address });
  const relayed = await post({ commitIds: ids, relay: true });
  const reveals = relayed.reveals ?? [];
  check("relayed: five answers, each “mined”, no signatures", relayed.ok && reveals.length === 5 && reveals.every((r) => r.relayed === "mined" && r.signature === undefined), relayed);
  check("each outcome is the one the route decided (the chain applied every signed outcome)", reveals.every((r, k) => r.success === decided[k]), { decided, got: reveals.map((r) => r.success) });
  check("in one transaction from the relayer", (await pub.getTransactionCount({ address: relayer.address })) === nonce + 1);
  const txHash = reveals[0]?.txHash as Hex;
  const tx = await pub.getTransaction({ hash: txHash });
  const receipt = await pub.getTransactionReceipt({ hash: txHash });
  check("sent to Multicall3 by the relayer, with the builder code", tx.to?.toLowerCase() === MULTICALL3.toLowerCase() && tx.from.toLowerCase() === relayer.address.toLowerCase() && tx.input.toLowerCase().endsWith(BUILDER_DATA_SUFFIX.slice(2).toLowerCase()), { to: tx.to, from: tx.from });
  let outcomes = 0;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== rolls.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: rollsAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "RollSucceeded" || ev.eventName === "RollFailed") outcomes++;
    } catch {
      /* another event */
    }
  }
  check("the transaction carries one outcome event per roll: no reveal ran out of gas inside the batch", outcomes === 5, { outcomes });
  console.log(`NOTE  the relayed reveals used ${receipt.gasUsed} gas of a ${tx.gas} limit (${decided.filter(Boolean).length} raised)`);
  const open = await Promise.all(commits.map((c) => read<readonly unknown[]>("commits", [c.id])));
  check("the chain says every commit is revealed", open.every((c) => c[4] === true));
  const lowerAfter = await held(ROUND);
  const upperAfter = await held(ROUND.map((i) => i + 26));
  const pity = await Promise.all(ROUND.map((i) => read<number>("pityOf", [buyer.address, i])));
  check(
    "each raised letter is UPPERCASE now, each miss is untouched, and each letter's pity follows its own result",
    ROUND.every((_, k) =>
      decided[k]
        ? lowerAfter[k] === lowerBefore[k] - 1 && upperAfter[k] === upperBefore[k] + 1 && Number(pity[k]) === 0
        : lowerAfter[k] === lowerBefore[k] && upperAfter[k] === upperBefore[k] && Number(pity[k]) === commits[k].pity + 1,
    ),
    { decided, lowerBefore, lowerAfter, upperBefore, upperAfter, pity },
  );

  // 7. Asked again: done already, and the relayer sends nothing more.
  const again = await post({ commitIds: ids, relay: true });
  check("a second ask answers “already” for each, and nothing is sent", again.ok && (again.reveals ?? []).every((r) => r.relayed === "already") && (await pub.getTransactionCount({ address: relayer.address })) === nonce + 1, again);

  // 8. A holder contract that refuses its UPPERCASE letter (the fourteenth audit pass,
  //    `relayer-gas-drain`): each success reveal of its rolls reverts in its ERC-1155 hook. Before
  //    the fix, the round relay (Multicall3 with allowFailure) was mined and paid on every ask.
  const holderArtifact = JSON.parse(readFileSync(resolve(process.cwd(), "contracts/out/RefusingHolder.sol/RefusingHolder.json"), "utf8")) as { abi: Abi; bytecode: { object: Hex } };
  const holder = (await pub.waitForTransactionReceipt({ hash: await wallet.deployContract({ abi: holderArtifact.abi, bytecode: holderArtifact.bytecode.object }) })).contractAddress!;
  const holderAbi = parseAbi(["function exec(address target, bytes data) returns (bytes)"]);
  const viaHolder = (target: Hex, data: Hex) => send(holder, encodeFunctionData({ abi: holderAbi, functionName: "exec", args: [target, data] }));
  const TAKEN = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // f to o: ten rolls, so some draw a success
  await send(word, encodeFunctionData({ abi: mint, functionName: "mint", args: [buyer.address, packPrice * 2n] }));
  await send(word, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [letters, packPrice * 2n] }));
  await openPack(TAKEN.slice(0, 5));
  await openPack(TAKEN.slice(5));
  const batchTransfer = parseAbi(["function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] values, bytes data)"]);
  await send(letters, encodeFunctionData({ abi: batchTransfer, functionName: "safeBatchTransferFrom", args: [buyer.address, holder, TAKEN.map(BigInt), TAKEN.map(() => 1n), "0x"] }));
  await send(word, encodeFunctionData({ abi: mint, functionName: "mint", args: [holder, before.rollPrice * 10n] }));
  await viaHolder(word, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [rolls, before.rollPrice * 10n] }));
  const holderCommits = committed(await viaHolder(rolls, encodeFunctionData({ abi: rollsAbi, functionName: "commitLooseRolls", args: [TAKEN, before.rollPrice] })));
  check("the holder contract rolled its ten letters in one round", holderCommits.length === TAKEN.length, holderCommits);
  const hIds = holderCommits.map((c) => String(c.id));
  const hDecided = ((await post({ commitIds: hIds })).reveals ?? []).map((r) => r.success === true);
  const wins = hIds.filter((_, k) => hDecided[k]);
  const misses = hIds.filter((_, k) => !hDecided[k]);
  if (!wins.length) {
    console.log("NOTE  none of the holder's ten rolls drew a success on this fork, so the refused-reveal checks were skipped: rerun on a later block");
  } else {
    const n0 = await pub.getTransactionCount({ address: relayer.address });
    const first = await post({ commitIds: hIds, relay: true });
    const byId = new Map((first.reveals ?? []).map((r) => [String(r.commitId), r]));
    check(
      `relayed: each of the holder's ${misses.length} misses is mined, each of its ${wins.length} successes comes back as its signature (its hook would revert)`,
      first.ok && misses.every((id) => byId.get(id)?.relayed === "mined") && wins.every((id) => byId.get(id)?.relayed === undefined && typeof byId.get(id)?.signature === "string"),
      first,
    );
    const n1 = await pub.getTransactionCount({ address: relayer.address });
    check("the relayer sent one transaction, for the misses only", n1 === n0 + (misses.length ? 1 : 0), { n0, n1 });
    let repeats = true;
    for (let k = 0; k < 3; k++) {
      const r = await post({ commitIds: hIds, relay: true });
      const m = new Map((r.reveals ?? []).map((x) => [String(x.commitId), x]));
      repeats &&= r.ok && misses.every((id) => m.get(id)?.relayed === "already") && wins.every((id) => typeof m.get(id)?.signature === "string");
    }
    const single = await post({ commitId: wins[0], relay: true });
    check("asked three more times as a round, and once as a single roll, each success is a signature again", repeats && typeof (single as unknown as { reveal?: { signature?: string } }).reveal?.signature === "string", single);
    const n2 = await pub.getTransactionCount({ address: relayer.address });
    check("and the relayer sent nothing more (its nonce did not move)", n2 === n1, { sentAfter: n2 - n1 });
    const still = await Promise.all(wins.map((id) => read<readonly unknown[]>("commits", [BigInt(id)])));
    check("each refused success is still open on chain, for the holder's own wallet to send", still.every((c) => c[4] === false));
  }

  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
